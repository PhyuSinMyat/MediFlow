// Auto conflict detection for the Monthly Schedule (Roster), as opposed to
// scheduleService.js's detectConflicts() which only scans the separate
// weekly-pattern Shift collection. Five hazard classes are checked here,
// all real gaps the rota generator can't catch after the fact:
//   • Double Booking     — staff rostered to work on a day they also have
//                           approved leave (only possible after a manual
//                           editRotaCell edit reintroduces "W" over "L"),
//                           OR the same staff crewing 2+ ambulances at once
//   • Understaffed Crew  — an ambulance slot has only one of its paired
//                           Driver/Paramedic working (typically because
//                           approved leave was applied to just one role's
//                           rota for that slot)
//   • Skill Mismatch     — a slot's assigned staff member's actual Staff.role
//                           no longer matches the roster document's role
//                           (e.g. a Driver ends up slotted into the
//                           Paramedic rota after a manual edit)
//   • Rest Period Breach — under ROSTER_MIN_REST_HOURS between two of a
//                           staff member's real worked shifts (any slot,
//                           any role) — the Roster is this app's primary
//                           scheduling system, so this needs its own scan
//                           independent of scheduleService's Shift-based one
//   • Overtime Breach    — over ROSTER_MAX_WEEKLY_HOURS scheduled in a
//                           Mon-Sun week, same reasoning
import Roster from "../models/Roster.js";
import Staff from "../models/Staff.js";
import Conflict from "../models/Conflict.js";
import ConflictHistory from "../models/ConflictHistory.js";
import { buildLeaveIndex, ambulanceForSlot, shiftForDate, reassignRosterSlotDay } from "./rotaService.js";
import { rankCandidates } from "./recommendationService.js";
import { notifyDirector } from "./whatsappService.js";
import { emitUpdate } from "./realtimeService.js";

const OFF_LABEL = { "": "resting", PH: "on public holiday", L: "on approved leave" };

// Deliberately separate from scheduleService.js's MIN_REST_HOURS (8) and
// MAX_WEEKLY_HOURS (44) constants, not imported from there, to avoid a
// circular import (scheduleService.js already imports detectRosterConflicts
// from this file). MIN_REST_HOURS matches the Shift-based check for
// consistency. MAX_WEEKLY_HOURS is deliberately higher here: this app's real
// rosters routinely run staff 48-72h/week (5-6 shifts of 12h) by design, so
// the same 44h legal threshold used for the sparser Shift collection would
// flag nearly every staff member every week.
const ROSTER_MIN_REST_HOURS = 8;
const ROSTER_MAX_WEEKLY_HOURS = 60;
const ROSTER_SHIFT_HOURS = 12;

function toMs(date, time) {
  const ms = new Date(`${date}T${time}`).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function mondayOf(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.getDay();
  d.setDate(d.getDate() + ((day === 0 ? -6 : 1) - day));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

// { staffId -> [{date, slot, role, ambulance, start, end, startMs, endMs}] },
// sorted chronologically, for every day someone really worked across BOTH
// roles — mirrors calculateStaffHours's "who really worked this slot" rule:
// the slotMap holder on a "W" cell, or row.subs's cover instead/in addition.
function buildWorkedShiftsByStaff(driver, paramedic) {
  const byStaff = {};
  for (const [roleName, doc] of [["Driver", driver], ["Paramedic", paramedic]]) {
    if (!doc) continue;
    for (const row of doc.roster) {
      const { start, end } = shiftForDate(row.date);
      const startMs = toMs(row.date, start);
      let endMs = toMs(row.date, end);
      if (startMs !== null && endMs !== null && endMs <= startMs) endMs += 24 * 60 * 60 * 1000; // night shift crosses midnight
      for (let n = 1; n <= 9; n++) {
        const key = "D" + n;
        const holder = doc.slotMap?.[key];
        const sub = row.subs?.[key];
        const entry = { date: row.date, slot: key, role: roleName, ambulance: ambulanceForSlot(n), start, end, startMs, endMs };
        if (row[key] === "W" && holder?.staffId) (byStaff[holder.staffId] ??= []).push(entry);
        if (sub?.staffId) (byStaff[sub.staffId] ??= []).push({ ...entry });
      }
    }
  }
  for (const staffId in byStaff) byStaff[staffId].sort((a, b) => a.startMs - b.startMs);
  return byStaff;
}

async function autoResolveRosterRestBreach(record) {
  const meta = record.meta;
  try {
    const candidates = await rankCandidates({
      role: meta.role, date: meta.secondDate, start: meta.secondStart, end: meta.secondEnd,
      excludeStaffIds: [meta.staffId],
    });
    const top = candidates[0];
    if (!top) return; // leave open — no one free, Director handles manually

    const person = await reassignRosterSlotDay({
      year: meta.year, month: meta.month, role: meta.role, date: meta.secondDate, slot: meta.secondSlot,
      awayStaffId: meta.staffId, toStaffId: top.staffId,
    });
    await Conflict.findOneAndUpdate(
      { id: record.id },
      { status: "resolved", resolvedAt: new Date(), resolvedBy: "system (auto)", resolutionAction: "auto_resolve" }
    );
    await ConflictHistory.create({
      conflictId: record.id, type: record.type, staff: record.staff,
      detectedAt: new Date(), resolvedAt: new Date(), resolvedBy: "system (auto)",
      originalAssignment: record.staff, newAssignment: `${person.name} takes it instead (auto, ${top.score}% match)`,
      actionTaken: "auto_resolve",
    });
    emitUpdate("conflicts:updated");
  } catch (err) {
    console.error("❌ auto roster rest-breach resolve error:", err.message);
  }
}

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

  // Skill Mismatch — checked once per slot for the month, not once per date,
  // since a slotMap assignment is a single monthly fact, not a daily one.
  const staffList = await Staff.find().lean();
  const roleOf = Object.fromEntries(staffList.map((s) => [s.id, s.role]));
  const monthLabel = `${year}-${String(month).padStart(2, "0")}`;
  for (const [roleName, doc] of [["Driver", driver], ["Paramedic", paramedic]]) {
    if (!doc) continue;
    for (const [slotKey, person] of Object.entries(doc.slotMap || {})) {
      scanned++;
      const actualRole = person?.staffId ? roleOf[person.staffId] : null;
      if (!actualRole || actualRole === roleName) continue;

      const slotNum = Number(slotKey.slice(1));
      const id = `AUTO-SM-${year}-${month}-${roleName}-${slotKey}`;
      if (await upsertConflict({
        id, type: "Skill Mismatch", staff: person.name, ambulance: ambulanceForSlot(slotNum),
        shift1: `Rostered into ${ambulanceForSlot(slotNum)}'s ${roleName} slot for ${monthLabel}`,
        shift2: `${person.name}'s staff record lists their role as ${actualRole}, not ${roleName}`,
        date: `${monthLabel}-01`, severity: "Low",
        meta: { year, month, slot: slotKey, role: roleName },
      })) created++;
    }
  }

  // Skill Mismatch can also come from a one-off shift override (row.subs) —
  // a single-date assignment that bypasses the month-wide slotMap entirely
  // (see assignRotaShift in rotaService.js), so it needs its own per-date
  // check alongside the per-slot one above.
  for (const [roleName, doc] of [["Driver", driver], ["Paramedic", paramedic]]) {
    if (!doc) continue;
    for (const row of doc.roster) {
      for (const [slotKey, sub] of Object.entries(row.subs || {})) {
        scanned++;
        const actualRole = sub?.staffId ? roleOf[sub.staffId] : null;
        if (!actualRole || actualRole === roleName) continue;

        const slotNum = Number(slotKey.slice(1));
        const id = `AUTO-SMS-${year}-${month}-${roleName}-${slotKey}-${row.date}`;
        if (await upsertConflict({
          id, type: "Skill Mismatch", staff: sub.name, ambulance: ambulanceForSlot(slotNum),
          shift1: `One-off shift in ${ambulanceForSlot(slotNum)}'s ${roleName} slot on ${row.date}`,
          shift2: `${sub.name}'s staff record lists their role as ${actualRole}, not ${roleName}`,
          date: row.date, severity: "Low",
          meta: { year, month, slot: slotKey, role: roleName, date: row.date },
        })) created++;
      }
    }
  }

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
          id, type: "Double Booking", staff: person.name, ambulance: ambulanceForSlot(slot),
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
        id, type: "Understaffed Crew", staff: presentPerson.name, ambulance: ambulanceForSlot(slot),
        shift1: `${ambulanceForSlot(slot)} — ${presentRole} ${presentPerson.name} is rostered to work alone on ${date}`,
        shift2: cover
          ? `${missingRole} ${missingPerson.name} is ${OFF_LABEL[missingCell || ""] || "unscheduled"} that day — covered by ${cover.name}`
          : `${missingRole} ${missingPerson.name} is ${OFF_LABEL[missingCell || ""] || "unscheduled"} that day`,
        date, severity: "Medium",
        meta: { year, month, slot: key, date, missingRole, presentRole },
      })) created++;
    }

    // Cross-ambulance Double Booking — the same staff member effectively
    // crewing 2+ of this role's ambulance slots the same day. Two sources
    // count: (a) the month-wide slotMap holder when the cell is "W", and
    // (b) a one-off row.subs override for this single date (see
    // assignRotaShift in rotaService.js) — subs is additive, not a
    // replacement, so a manually-duplicated shift is caught the same way a
    // slotMap-level duplicate is. Distinct from the leave-clash Double
    // Booking above (AUTO-LC-), which is a work/leave contradiction on a
    // single slot, not a cross-slot duplicate assignment.
    for (const [role, doc, row] of [["Driver", driver, rowByDate.Driver[date]], ["Paramedic", paramedic, rowByDate.Paramedic[date]]]) {
      if (!doc || !row) continue;
      const workingSlotsByStaff = {};
      for (let slot = 1; slot <= 9; slot++) {
        const key = "D" + slot;
        if (row[key] === "W") {
          const person = doc.slotMap?.[key];
          if (person?.staffId) (workingSlotsByStaff[person.staffId] ??= []).push({ key, slot, name: person.name });
        }
        const sub = row.subs?.[key];
        if (sub?.staffId) (workingSlotsByStaff[sub.staffId] ??= []).push({ key, slot, name: sub.name });
      }
      for (const [staffId, entries] of Object.entries(workingSlotsByStaff)) {
        const slots = [...new Map(entries.map((e) => [e.key, e])).values()]; // dedupe same slot counted twice
        if (slots.length < 2) continue;
        const ambulances = slots.map((s) => ambulanceForSlot(s.slot)).join(", ");
        const id = `AUTO-DB2-${year}-${month}-${date}-${role}-${staffId}`;
        if (await upsertConflict({
          id, type: "Double Booking", staff: slots[0].name, ambulance: ambulances,
          shift1: `Rostered to work ${ambulances} (${role}) on ${date}`,
          shift2: `Same staff member assigned to ${slots.length} ambulances simultaneously`,
          date, severity: "High",
          meta: { year, month, role, date, staffId, keepSlot: slots[0].key, removeSlots: slots.slice(1).map((s) => s.key) },
        })) created++;
      }
    }
  }

  // Rest Period Breach & Overtime Breach against the Roster itself — the
  // Shift collection scheduleService.js checks is sparsely used; almost all
  // real work happens here, so it needs its own scan using the same
  // "who really worked" rule as calculateStaffHours. Rest Period Breach
  // auto-resolves the instant it's found, same as the Shift-based one.
  const workedByStaff = buildWorkedShiftsByStaff(driver, paramedic);
  for (const [staffId, worked] of Object.entries(workedByStaff)) {
    scanned += worked.length;
    const staffName = staffList.find((s) => s.id === staffId)?.name || staffId;
    const staffRole = roleOf[staffId];

    for (let i = 0; i < worked.length - 1; i++) {
      const a = worked[i], b = worked[i + 1];
      if (a.endMs === null || b.startMs === null) continue;
      if (a.date === b.date && a.slot === b.slot) continue; // same entry counted twice, not a real pair

      const restHours = (b.startMs - a.endMs) / (1000 * 60 * 60);
      if (restHours < ROSTER_MIN_REST_HOURS) {
        const restRecord = {
          id: `AUTO-RRB-${year}-${month}-${staffId}-${a.date}-${a.slot}-${b.date}-${b.slot}`,
          type: "Rest Period Breach", staff: staffName, ambulance: b.ambulance,
          shift1: `${a.date} ${a.start}–${a.end} · ${a.ambulance} (${a.role})`,
          shift2: `${b.date} ${b.start}–${b.end} · ${b.ambulance} (${b.role})`,
          date: b.date, severity: restHours < 4 ? "High" : "Medium",
          meta: {
            year, month, staffId, role: b.role, rosterBased: true,
            secondDate: b.date, secondSlot: b.slot, secondStart: b.start, secondEnd: b.end, secondAmbulance: b.ambulance,
          },
        };
        const isNew = await upsertConflict(restRecord);
        if (isNew) {
          created++;
          await autoResolveRosterRestBreach(restRecord);
        }
      }
    }

    const byWeek = {};
    for (const s of worked) (byWeek[mondayOf(s.date)] ??= []).push(s);
    for (const [weekStart, weekShifts] of Object.entries(byWeek)) {
      const totalHours = weekShifts.length * ROSTER_SHIFT_HOURS;
      if (totalHours <= ROSTER_MAX_WEEKLY_HOURS) continue;

      const over = totalHours - ROSTER_MAX_WEEKLY_HOURS;
      const latest = weekShifts[weekShifts.length - 1];
      if (await upsertConflict({
        id: `AUTO-ROT-${staffId}-${weekStart}`, type: "Overtime Breach", staff: staffName, ambulance: latest.ambulance,
        shift1: `${totalHours}h scheduled across ${weekShifts.length} shift(s) for the week of ${weekStart} (Monthly Schedule)`,
        shift2: `${over}h over the ${ROSTER_MAX_WEEKLY_HOURS}h weekly limit`,
        // Dated to the shift that actually gets reassigned on resolve
        // (latest.date), not weekStart — otherwise the conflict shows up on
        // a day nothing about it ever touches, which reads as "I resolved
        // this but nothing changed" when checking that date's crew.
        date: latest.date, severity: over > 24 ? "High" : "Medium",
        meta: {
          year, month, staffId, role: staffRole, rosterBased: true, weekStart, totalHours, over,
          latestDate: latest.date, latestSlot: latest.slot, latestRole: latest.role, latestAmbulance: latest.ambulance,
        },
      })) created++;
    }
  }

  return { scanned, newConflicts: created };
}

// Resolution logic for detected conflicts now lives in
// conflictResolutionService.js (resolveConflict), which supports the full
// per-type action set (auto_resolve, assign_replacement, swap_staff, etc.)
// rather than a single implicit "resolve" behavior.