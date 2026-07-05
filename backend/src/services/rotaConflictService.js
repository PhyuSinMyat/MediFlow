// Auto conflict detection for the Monthly Schedule (Roster), as opposed to
// scheduleService.js's detectConflicts() which only scans the separate
// weekly-pattern Shift collection. Two hazard classes are checked here,
// both real gaps the rota generator can't catch after the fact:
//   • Double Booking     — staff rostered to work on a day they also have
//                           approved leave (only possible after a manual
//                           editRotaCell edit reintroduces "W" over "L")
//   • Understaffed Crew  — an ambulance slot has only one of its paired
//                           Driver/Paramedic working (typically because
//                           approved leave was applied to just one role's
//                           rota for that slot)
import Roster from "../models/Roster.js";
import Conflict from "../models/Conflict.js";
import {
  buildLeaveIndex, ambulanceForSlot, patchRosterCell,
  findCoverForLeave, buildOpenConflictBlocklist, calculateFullSummary,
} from "./rotaService.js";
import { notifyDirector } from "./whatsappService.js";
import { emitUpdate } from "./realtimeService.js";

const OFF_LABEL = { "": "resting", PH: "on public holiday", L: "on approved leave" };

async function upsertConflict(record) {
  const exists = await Conflict.findOne({ id: record.id });
  if (exists) return false;

  await Conflict.create({ ...record, status: "open" });
  emitUpdate("conflicts:updated");
  if (record.severity === "High") {
    await notifyDirector(
      `⚠️ *Auto-detected conflict: ${record.type}*\n\n👤 ${record.staff}\n${record.shift1}\nvs\n${record.shift2}`
    ).catch(() => {});
  }
  return true;
}

export async function detectRosterConflicts(year, month) {
  const [driver, paramedic] = await Promise.all([
    Roster.findOne({ year, month, role: "Driver" }).lean(),
    Roster.findOne({ year, month, role: "Paramedic" }).lean(),
  ]);
  if (!driver && !paramedic) return { scanned: 0, newConflicts: 0 };

  const leaveIndex = await buildLeaveIndex(year, month);
  const rowByDate = { Driver: {}, Paramedic: {} };
  (driver?.roster || []).forEach((r) => { rowByDate.Driver[r.date] = r; });
  (paramedic?.roster || []).forEach((r) => { rowByDate.Paramedic[r.date] = r; });
  const dates = [...new Set([...Object.keys(rowByDate.Driver), ...Object.keys(rowByDate.Paramedic)])].sort();

  let scanned = 0, created = 0;
  for (const date of dates) {
    for (let slot = 1; slot <= 9; slot++) {
      const key = "D" + slot;
      const dCell = rowByDate.Driver[date]?.[key];
      const pCell = rowByDate.Paramedic[date]?.[key];
      const dPerson = driver?.slotMap?.[key];
      const pPerson = paramedic?.slotMap?.[key];
      scanned++;

      for (const [role, cell, person] of [["Driver", dCell, dPerson], ["Paramedic", pCell, pPerson]]) {
        if (cell !== "W" || !person || !leaveIndex[date]?.has(person.staffId)) continue;
        const id = `AUTO-LC-${year}-${month}-${key}-${date}-${role}`;
        if (await upsertConflict({
          id, type: "Double Booking", staff: person.name,
          shift1: `Rostered to work · ${ambulanceForSlot(slot)} (${role}) on ${date}`,
          shift2: `Approved leave on ${date}`,
          date, severity: "High",
          meta: { year, month, slot: key, date, role },
        })) created++;
      }

      // D9 is the standby seat, not a fixed Driver/Paramedic pairing, so it's
      // excluded from the crew-completeness check below.
      if (slot === 9 || !dPerson || !pPerson) continue;
      const dWorking = dCell === "W", pWorking = pCell === "W";
      if (dWorking === pWorking) continue;

      const presentRole = dWorking ? "Driver" : "Paramedic";
      const presentPerson = dWorking ? dPerson : pPerson;
      const missingRole = dWorking ? "Paramedic" : "Driver";
      const missingPerson = dWorking ? pPerson : dPerson;
      const missingCell = dWorking ? pCell : dCell;
      const missingRow = dWorking ? rowByDate.Paramedic[date] : rowByDate.Driver[date];
      const cover = missingRow?.subs?.[key];

      // Always logged — even when a substitute already covers the gap — so
      // the Director has full visibility of every leave-caused disruption,
      // not just the unresolved ones. The detail text says who's covering.
      const id = `AUTO-UC-${year}-${month}-${key}-${date}`;
      if (await upsertConflict({
        id, type: "Understaffed Crew", staff: presentPerson.name,
        shift1: `${ambulanceForSlot(slot)} — ${presentRole} ${presentPerson.name} is rostered to work alone on ${date}`,
        shift2: cover
          ? `${missingRole} ${missingPerson.name} is ${OFF_LABEL[missingCell || ""] || "unscheduled"} that day — covered by ${cover.name}`
          : `${missingRole} ${missingPerson.name} is ${OFF_LABEL[missingCell || ""] || "unscheduled"} that day`,
        date, severity: "Medium",
        meta: { year, month, slot: key, date },
      })) created++;
    }
  }
  return { scanned, newConflicts: created };
}

// Resolving one of these auto-detected conflicts in the Director's Conflict
// Detection tab should fix the actual Monthly Schedule immediately, not just
// flip a status flag the schedule quietly contradicts. Returns true if a
// roster cell was patched (manually-logged conflicts have no meta, so they
// fall through as a no-op — a plain status flip, same as before).
export async function applyResolutionFix(conflict) {
  const meta = conflict.meta;
  if (!meta) return false;

  if (conflict.type === "Double Booking" && meta.role) {
    // The leave clash: give the day back to approved leave, and — same as
    // the normal approval-time sync — try to assign a same-role cover so
    // the ambulance isn't left short-staffed.
    const doc = await Roster.findOne({ year: meta.year, month: meta.month, role: meta.role });
    const row = doc?.roster.find((r) => r.date === meta.date);
    if (row) {
      row[meta.slot] = "L";
      const blockedNamesByDate = await buildOpenConflictBlocklist(meta.year, meta.month);
      const cover = findCoverForLeave(row, doc.slotMap, meta.slot, blockedNamesByDate[meta.date]);
      if (cover) row.subs = { ...(row.subs || {}), [meta.slot]: { staffId: cover.staffId, name: cover.name } };
      doc.markModified("roster");
      doc.summary = calculateFullSummary(doc.roster);
      doc.markModified("summary");
      await doc.save();
      emitUpdate("schedule:updated");
    }
    return true;
  }

  if (conflict.type === "Understaffed Crew") {
    // First choice: assign another same-role staff member who's free that
    // day to cover the gap. Only if nobody's available do we fall back to
    // standing down whichever half of the pair is still marked working —
    // the ambulance can't go out with only one of Driver/Paramedic.
    const [driver, paramedic] = await Promise.all([
      Roster.findOne({ year: meta.year, month: meta.month, role: "Driver" }),
      Roster.findOne({ year: meta.year, month: meta.month, role: "Paramedic" }),
    ]);
    const dRow = driver?.roster.find((r) => r.date === meta.date);
    const pRow = paramedic?.roster.find((r) => r.date === meta.date);
    const dWorking = dRow?.[meta.slot] === "W";
    const pWorking = pRow?.[meta.slot] === "W";
    if (dWorking === pWorking) return false; // already consistent, nothing to fix

    const missingDoc = dWorking ? paramedic : driver;
    const missingRow = dWorking ? pRow : dRow;
    if (missingRow?.subs?.[meta.slot]) return true; // already covered by a substitute — nothing left to fix

    const blockedNamesByDate = await buildOpenConflictBlocklist(meta.year, meta.month);
    const cover = missingDoc && missingRow
      ? findCoverForLeave(missingRow, missingDoc.slotMap, meta.slot, blockedNamesByDate[meta.date])
      : null;

    if (cover) {
      missingRow.subs = { ...(missingRow.subs || {}), [meta.slot]: { staffId: cover.staffId, name: cover.name } };
      missingDoc.markModified("roster");
      missingDoc.summary = calculateFullSummary(missingDoc.roster);
      missingDoc.markModified("summary");
      await missingDoc.save();
      emitUpdate("schedule:updated");
      return true;
    }

    const roleToStandDown = dWorking ? "Driver" : "Paramedic";
    await patchRosterCell({ year: meta.year, month: meta.month, role: roleToStandDown, date: meta.date, slot: meta.slot, value: "" });
    return true;
  }

  return false;
}