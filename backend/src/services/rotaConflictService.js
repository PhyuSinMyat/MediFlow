// Auto conflict detection for the Monthly Schedule (Roster), as opposed to
// scheduleService.js's detectConflicts() which only scans the separate
// weekly-pattern Shift collection. Four hazard classes are checked here,
// all real gaps the rota generator can't catch after the fact:
//   • Double Booking     — staff rostered to work on a day they also have
//                           approved leave (only possible after a manual
//                           editRotaCell edit reintroduces "W" over "L", or a
//                           one-off cover assigned onto their own leave day),
//                           OR the same staff crewing 2+ ambulances at once
//   • Missing Staff      — an ambulance slot is rostered to work but has
//                           nobody assigned (fewer staff of that role exist
//                           than there are slots), or its assigned person no
//                           longer exists in the Staff database at all
//   • Understaffed Crew  — an ambulance slot has only one of its paired
//                           Driver/Paramedic working (typically because
//                           approved leave was applied to just one role's
//                           rota for that slot)
//   • Overtime Breach    — over ROSTER_MAX_WEEKLY_HOURS scheduled in a
//                           Mon-Sun week, same reasoning
import Roster from "../models/Roster.js";
import Staff from "../models/Staff.js";
import Conflict from "../models/Conflict.js";
import ConflictHistory from "../models/ConflictHistory.js";
import { buildLeaveIndex, ambulanceForSlot, shiftForDate } from "./rotaService.js";
import { emitUpdate } from "./realtimeService.js";

const OFF_LABEL = { "": "resting", PH: "on public holiday", L: "on approved leave" };

// Deliberately separate from scheduleService.js's MAX_WEEKLY_HOURS (44)
// constant, not imported from there, to avoid a circular import
// (scheduleService.js already imports detectRosterConflicts from this file).
// Deliberately higher here: this app's real rosters routinely run staff
// 40-50h/week (4-5 shifts of 10h) by design, so the same 44h legal threshold
// used for the sparser Shift collection would flag nearly every staff member
// every week. Set to flag once a 6th shift (60h) is scheduled in the same week.
const ROSTER_MAX_WEEKLY_HOURS = 50;
const ROSTER_SHIFT_HOURS = 10;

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

// "Today" from local date parts, not toISOString() (same UTC-rollback risk
// scheduleService.js's own todayLocalStr avoids). Conflicts are only
// actionable for days that haven't happened yet — a Double Booking or
// Understaffed Crew dated in the past is nothing the Director can still do
// anything about, so this scan never surfaces one for today or earlier.
function todayLocalStr() {
  const d = new Date();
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
      if (startMs !== null && endMs !== null && endMs <= startMs) endMs += 24 * 60 * 60 * 1000; // guard in case a shift ever crosses midnight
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

// Resolutions that deliberately leave the schedule untouched — "the
// Director has seen this and chosen not to act" is a permanent decision,
// not a fix that could "wear off". Excluded from the reopen-on-recurrence
// check below so Ignore/Override actually sticks, instead of the very next
// scan finding the same never-changed condition and reopening it instantly.
const NO_SCHEDULE_CHANGE_ACTIONS = ["ignore", "override"];

async function upsertConflict(record) {
  const exists = await Conflict.findOne({ id: record.id });
  if (exists) {
    // The exact same fact (same deterministic id) has been detected again
    // after previously being resolved via an action that actually changed
    // the schedule — the underlying problem has genuinely recurred (e.g. a
    // staff member goes back over the weekly hour limit after new shifts
    // stack onto them), so it must reopen rather than stay silently
    // "resolved" forever. An already-open conflict is untouched (still
    // exactly one row, never duplicated).
    if (exists.status === "resolved" && !NO_SCHEDULE_CHANGE_ACTIONS.includes(exists.resolutionAction)) {
      await Conflict.findOneAndUpdate(
        { id: record.id },
        { ...record, status: "open", resolvedAt: null, resolvedBy: null, resolutionAction: null, detectedAt: new Date() }
      );
      emitUpdate("conflicts:updated");
      return true;
    }
    // Still open — refresh the descriptive fields (shift1/shift2/meta/etc.)
    // so a backend change to what gets computed for this same fact (e.g.
    // meta.workedDays) reaches an existing record on the next scan, instead
    // of staying frozen at whatever it looked like when first detected.
    // status/detectedAt/resolution fields are deliberately left untouched.
    const { id, ...rest } = record;
    await Conflict.findOneAndUpdate({ id }, rest);
    return false;
  }

  await Conflict.create({ ...record, status: "open" });
  emitUpdate("conflicts:updated");
  return true;
}

// Every conflict this scan re-detects (new or already-open) is confirmed
// still true right now — anything left over in `open` for this (year, month)
// that ISN'T in that set means the schedule has since changed and the
// condition no longer holds (e.g. a one-off sub was reassigned away from
// whoever a cross-ambulance Double Booking originally flagged). Without
// this, a resolved-by-schedule-change conflict just sits open forever,
// showing facts that no longer match the real roster.
async function reconcileStaleConflicts(year, month, stillValidIds) {
  const openInScope = await Conflict.find({ status: "open", "meta.year": year, "meta.month": month }).lean();
  let cleared = 0;
  for (const c of openInScope) {
    if (stillValidIds.has(c.id)) continue;
    await Conflict.findOneAndUpdate(
      { id: c.id },
      { status: "resolved", resolvedAt: new Date(), resolvedBy: "system (auto)", resolutionAction: "auto_resolve" }
    );
    await ConflictHistory.create({
      conflictId: c.id, type: c.type, staff: c.staff,
      detectedAt: c.detectedAt, resolvedAt: new Date(), resolvedBy: "system (auto)",
      originalAssignment: c.staff, newAssignment: "Schedule changed since this was detected — condition no longer applies (auto-cleared on rescan)",
      actionTaken: "auto_resolve",
    });
    cleared++;
  }
  if (cleared) emitUpdate("conflicts:updated");
  return cleared;
}

// reconcileStaleConflicts above only ever looks at the (year, month) this
// particular scan was called for — an open conflict from a month nobody's
// rescanned since (e.g. last month's Overtime Breach, once that week has
// fully elapsed) never gets revisited by it and sits open forever, even
// though it's no longer actionable by the same "date <= today" rule this
// file already applies to every NEW detection. This sweeps every
// auto-detected conflict (id starts with "AUTO-"), regardless of which
// month it belongs to, and closes out anything whose relevant date has
// already passed. Missing Staff has no single incident date (it's a
// month-wide fact) — a month/year strictly before the current one means
// that whole month is over, so it's compared on (year, month) instead.
function conflictIsPast(c, today) {
  if (c.type === "Missing Staff") {
    const y = new Date(today).getFullYear(), m = new Date(today).getMonth() + 1;
    return c.meta?.year < y || (c.meta?.year === y && c.meta?.month < m);
  }
  const relevantDate = c.meta?.latestDate || c.meta?.date || c.date;
  return Boolean(relevantDate) && relevantDate <= today;
}

async function expirePastConflicts(today) {
  const openAuto = await Conflict.find({ status: "open", id: /^AUTO-/ }).lean();
  let cleared = 0;
  for (const c of openAuto) {
    if (!conflictIsPast(c, today)) continue;
    await Conflict.findOneAndUpdate(
      { id: c.id },
      { status: "resolved", resolvedAt: new Date(), resolvedBy: "system (auto)", resolutionAction: "auto_resolve" }
    );
    await ConflictHistory.create({
      conflictId: c.id, type: c.type, staff: c.staff,
      detectedAt: c.detectedAt, resolvedAt: new Date(), resolvedBy: "system (auto)",
      originalAssignment: c.staff, newAssignment: "The date this conflict applied to has passed — no longer actionable (auto-cleared).",
      actionTaken: "auto_resolve",
    });
    cleared++;
  }
  if (cleared) emitUpdate("conflicts:updated");
  return cleared;
}

export async function detectRosterConflicts(year, month) {
  const [driver, paramedic] = await Promise.all([
    Roster.findOne({ year, month, role: "Driver" }).lean(),
    Roster.findOne({ year, month, role: "Paramedic" }).lean(),
  ]);
  if (!driver && !paramedic) return { scanned: 0, newConflicts: 0, cleared: 0 };

  const leaveIndex = await buildLeaveIndex(year, month);
  const rowByDate = { Driver: {}, Paramedic: {} };
  (driver?.roster || []).forEach((r) => { rowByDate.Driver[r.date] = r; });
  (paramedic?.roster || []).forEach((r) => { rowByDate.Paramedic[r.date] = r; });
  const dates = [...new Set([...Object.keys(rowByDate.Driver), ...Object.keys(rowByDate.Paramedic)])].sort();

  let scanned = 0, created = 0;
  // Every id this scan re-detects — fed to reconcileStaleConflicts at the
  // end so anything open from a PAST scan that's no longer confirmed here
  // (the schedule changed since) gets auto-cleared instead of lingering
  // with stale facts forever.
  const stillValidIds = new Set();
  // Only conflicts for days that haven't happened yet are actionable — one
  // dated today or earlier is nothing the Director can still act on.
  // Missing Staff's month-wide variant (below) is exempt: it's dated to the
  // 1st of the month as a nominal anchor, not a real incident day — it
  // describes an ONGOING gap (a slot with nobody in it all month), not
  // something that did or didn't happen on a specific date, so it stays
  // visible as long as any future day still relies on that empty slot.
  const today = todayLocalStr();

  const staffList = await Staff.find().lean();
  const roleOf = Object.fromEntries(staffList.map((s) => [s.id, s.role]));
  const staffIdSet = new Set(staffList.map((s) => s.id));
  const monthLabel = `${year}-${String(month).padStart(2, "0")}`;

  // Missing Staff — a slot is rostered to work on at least one future day but
  // has no valid person filling it: either nobody is mapped to the slot at
  // all (there are fewer real staff of that role than there are ambulances),
  // or the mapped person no longer exists in the Staff database (they were
  // deleted after the rota was generated). Checked once per slot for the
  // month, since slotMap is a single monthly fact. D9 (standby) is included
  // but flagged lower severity than a frontline ambulance.
  for (const [roleName, doc] of [["Driver", driver], ["Paramedic", paramedic]]) {
    if (!doc) continue;
    for (let slot = 1; slot <= 9; slot++) {
      const key = "D" + slot;
      // Does any FUTURE day actually schedule this slot to work?
      const workedFuture = doc.roster.some((r) => r.date > today && r[key] === "W");
      if (!workedFuture) continue;
      scanned++;

      const holder = doc.slotMap?.[key];
      const holderExists = holder?.staffId && staffIdSet.has(holder.staffId);
      if (holderExists) continue;

      const slotDeleted = Boolean(holder?.staffId) && !staffIdSet.has(holder.staffId);
      const id = `AUTO-MISS-${year}-${month}-${roleName}-${key}`;
      stillValidIds.add(id);
      if (await upsertConflict({
        id, type: "Missing Staff", staff: holder?.name || `${ambulanceForSlot(slot)} ${roleName} slot`,
        ambulance: ambulanceForSlot(slot),
        shift1: `${ambulanceForSlot(slot)}'s ${roleName} slot is rostered to work in ${monthLabel}`,
        shift2: slotDeleted
          ? `Its assigned ${roleName}, ${holder.name}, no longer exists in the staff database`
          : `No ${roleName} is assigned to this slot — a crew member is missing`,
        date: `${monthLabel}-01`, severity: slot === 9 ? "Medium" : "High",
        meta: { year, month, slot: key, role: roleName },
      })) created++;
    }
  }

  for (const date of dates) {
    if (date <= today) continue;
    for (let slot = 1; slot <= 9; slot++) {
      const key = "D" + slot;
      const dCell = rowByDate.Driver[date]?.[key];
      const pCell = rowByDate.Paramedic[date]?.[key];
      const dPerson = driver?.slotMap?.[key];
      const pPerson = paramedic?.slotMap?.[key];
      scanned++;

      for (const [role, cell, person, row] of [
        ["Driver", dCell, dPerson, rowByDate.Driver[date]],
        ["Paramedic", pCell, pPerson, rowByDate.Paramedic[date]],
      ]) {
        // (a) The slot's nominal holder is rostered to work ("W") on a day
        // they hold approved leave — the two records contradict each other.
        if (cell === "W" && person && leaveIndex[date]?.has(person.staffId)) {
          const id = `AUTO-LC-${year}-${month}-${key}-${date}-${role}`;
          stillValidIds.add(id);
          if (await upsertConflict({
            id, type: "Double Booking", staff: person.name, ambulance: ambulanceForSlot(slot),
            shift1: `Rostered to work · ${ambulanceForSlot(slot)} (${role}) on ${date}`,
            shift2: `Approved leave on ${date}`,
            date, severity: "High",
            meta: { year, month, slot: key, date, role },
          })) created++;
        }

        // (b) A one-off cover (row.subs) was assigned onto this ambulance on a
        // day the COVER themselves is on approved leave — findCoverForLeave
        // avoids this automatically, but a manual assignRotaShift can put
        // someone on leave into a slot, and it must still be caught.
        const cover = row?.subs?.[key];
        if (cover?.staffId && leaveIndex[date]?.has(cover.staffId)) {
          const id = `AUTO-LCS-${year}-${month}-${key}-${date}-${role}`;
          stillValidIds.add(id);
          if (await upsertConflict({
            id, type: "Double Booking", staff: cover.name, ambulance: ambulanceForSlot(slot),
            shift1: `Assigned a one-off shift · ${ambulanceForSlot(slot)} (${role}) on ${date}`,
            shift2: `Approved leave on ${date}`,
            date, severity: "High",
            meta: { year, month, slot: key, date, role },
          })) created++;
        }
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
      // The missing role's OWN row may have a one-off sub covering this
      // exact slot (row.subs, same mechanism findCoverForLeave already
      // uses) — if so, the ambulance is genuinely fully crewed right now,
      // so claiming presentPerson is "working alone" would be false.
      const missingRow = dWorking ? rowByDate.Paramedic[date] : rowByDate.Driver[date];
      const coveredBy = missingRow?.subs?.[key];

      // Always logged — even when a substitute already covers the gap — so
      // the Director has full visibility of every leave-caused disruption,
      // not just the unresolved ones.
      const id = `AUTO-UC-${year}-${month}-${key}-${date}`;
      stillValidIds.add(id);
      if (await upsertConflict({
        id, type: "Understaffed Crew", staff: presentPerson.name, ambulance: ambulanceForSlot(slot),
        shift1: coveredBy
          ? `${ambulanceForSlot(slot)} — ${presentRole} ${presentPerson.name} is crewed alongside a one-off cover on ${date}`
          : `${ambulanceForSlot(slot)} — ${presentRole} ${presentPerson.name} is rostered to work alone on ${date}`,
        shift2: `${missingRole} ${missingPerson.name} is ${OFF_LABEL[missingCell || ""] || "unscheduled"} that day`,
        date, severity: coveredBy ? "Low" : "Medium",
        meta: { year, month, slot: key, date, missingRole, presentRole, covered: Boolean(coveredBy) },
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
        stillValidIds.add(id);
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

  // Overtime Breach against the Roster itself — the Shift collection
  // scheduleService.js checks is sparsely used; almost all real work happens
  // here, so it needs its own scan using the same "who really worked" rule
  // as calculateStaffHours.
  const workedByStaff = buildWorkedShiftsByStaff(driver, paramedic);
  for (const [staffId, worked] of Object.entries(workedByStaff)) {
    scanned += worked.length;
    const staffName = staffList.find((s) => s.id === staffId)?.name || staffId;
    const staffRole = roleOf[staffId];

    const byWeek = {};
    for (const s of worked) (byWeek[mondayOf(s.date)] ??= []).push(s);
    for (const [weekStart, weekShifts] of Object.entries(byWeek)) {
      const totalHours = weekShifts.length * ROSTER_SHIFT_HOURS;
      if (totalHours <= ROSTER_MAX_WEEKLY_HOURS) continue;

      const over = totalHours - ROSTER_MAX_WEEKLY_HOURS;
      const latest = weekShifts[weekShifts.length - 1];
      if (latest.date <= today) continue;
      const overtimeId = `AUTO-ROT-${staffId}-${weekStart}`;
      stillValidIds.add(overtimeId);
      if (await upsertConflict({
        id: overtimeId, type: "Overtime Breach", staff: staffName, ambulance: latest.ambulance,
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
          // Every shift that made up this week's total — lets the Conflict
          // Detail drawer show exactly which day/slot/ambulance the person
          // was actually rostered to, not just the aggregate hour count.
          workedDays: weekShifts.map((s) => ({ date: s.date, slot: s.slot, role: s.role, ambulance: s.ambulance })),
        },
      })) created++;
    }
  }

  const clearedThisMonth = await reconcileStaleConflicts(year, month, stillValidIds);
  const clearedPastMonths = await expirePastConflicts(today);
  return { scanned, newConflicts: created, cleared: clearedThisMonth + clearedPastMonths };
}

// Resolution logic for detected conflicts now lives in
// conflictResolutionService.js (resolveConflict), which supports the full
// per-type action set (auto_resolve, assign_replacement, swap_staff, etc.)
// rather than a single implicit "resolve" behavior.