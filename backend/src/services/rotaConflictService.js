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
import Staff, { ACTIVE_STAFF_FILTER } from "../models/Staff.js";
import Conflict from "../models/Conflict.js";
import ConflictHistory from "../models/ConflictHistory.js";
import { buildLeaveIndex } from "./rotaService.js";
import { emitUpdate } from "./realtimeService.js";
// Every fact about shift length, weekly limits, slot->ambulance mapping,
// "is this slot covered", and weekly hour totals comes from the shared leaf
// module — rosterValidationService.js (the pre-publish gate) reads the exact
// same helpers, which is what keeps the Smart Conflict scan and the publish
// validator from disagreeing about the same roster. See the header comment in
// rosterShiftFacts.js for the two ways they used to drift.
import {
  ROSTER_MAX_WEEKLY_HOURS, SLOT_KEYS, STANDBY_SLOT,
  ambulanceForSlot, slotNumOf, todayLocalStr, coverFor,
  buildWorkedDaysByStaff, weeklyTotalsByStaff, weekOverlapsMonth,
} from "./rosterShiftFacts.js";

const OFF_LABEL = { "": "resting", PH: "on public holiday", L: "on approved leave" };

// Resolutions that deliberately leave the schedule untouched — "the
// Director has seen this and chosen not to act" is a permanent decision,
// not a fix that could "wear off". Excluded from the reopen-on-recurrence
// check below so Ignore/Override actually sticks, instead of the very next
// scan finding the same never-changed condition and reopening it instantly.
const NO_SCHEDULE_CHANGE_ACTIONS = ["ignore", "override"];

// `reopenable: false` marks a record that describes a condition the Director
// has ALREADY acted on — specifically an Understaffed Crew whose gap now has
// a substitute in row.subs. The record is still written (the Director keeps
// full visibility of every leave-caused disruption, even the fixed ones), but
// it must never flip back to "open" once resolved.
//
// Without this, the Conflict Center had a resolution loop with no exit: the
// only two actions that made an Understaffed Crew stay closed were `ignore`
// and `override`, the two that change nothing. Assigning a replacement —
// resolveUnderstaffedCrew writes row.subs but deliberately leaves the cell
// alone, since the holder genuinely isn't working — counted as a
// schedule-changing action, so the next scan re-detected the same
// deterministic id and reopened the conflict the Director had just fixed.
async function upsertConflict(record) {
  const { reopenable = true, ...fields } = record;
  const exists = await Conflict.findOne({ id: record.id });
  if (exists) {
    if (exists.status === "resolved" && !reopenable) {
      // Still true, but already dealt with — refresh the descriptive fields
      // and leave it resolved.
      const { id, ...rest } = fields;
      await Conflict.findOneAndUpdate({ id }, rest);
      return false;
    }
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
        { ...fields, status: "open", resolvedAt: null, resolvedBy: null, resolutionAction: null, detectedAt: new Date() }
      );
      emitUpdate("conflicts:updated");
      return true;
    }
    // Still open — refresh the descriptive fields (shift1/shift2/meta/etc.)
    // so a backend change to what gets computed for this same fact (e.g.
    // meta.workedDays) reaches an existing record on the next scan, instead
    // of staying frozen at whatever it looked like when first detected.
    // status/detectedAt/resolution fields are deliberately left untouched.
    const { id, ...rest } = fields;
    await Conflict.findOneAndUpdate({ id }, rest);
    return false;
  }

  await Conflict.create({ ...fields, status: "open" });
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
//
// `weekStartsInScope` covers the Overtime Breach records separately. Those are
// keyed by Mon-Sun week, and a week that straddles a month boundary is scanned
// by BOTH months — so its meta.year/meta.month is whichever scan ran last, and
// filtering on those fields alone would leave a straddling week's stale
// conflict permanently unreachable by the month that didn't write it last.
// Matching on the week itself is stable regardless of which scan is running.
async function reconcileStaleConflicts(year, month, stillValidIds, weekStartsInScope = new Set()) {
  const openInScope = await Conflict.find({
    status: "open",
    $or: [
      { "meta.year": year, "meta.month": month },
      { id: /^AUTO-ROT-/, "meta.weekStart": { $in: [...weekStartsInScope] } },
    ],
  }).lean();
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
    // Split the "YYYY-MM-DD" string rather than round-tripping it through
    // `new Date(today)` — that parses a bare date as UTC midnight, so reading
    // local getters back off it rolls to the previous day (and so the
    // previous month, on the 1st) in any negative UTC offset. todayLocalStr
    // deliberately builds this string from local parts; re-parsing it threw
    // that away.
    const [y, m] = today.split("-").map(Number);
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

function shiftMonth(year, month, delta) {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export async function detectRosterConflicts(year, month) {
  const [driver, paramedic] = await Promise.all([
    Roster.findOne({ year, month, role: "Driver" }).lean(),
    Roster.findOne({ year, month, role: "Paramedic" }).lean(),
  ]);
  if (!driver && !paramedic) return { scanned: 0, newConflicts: 0, cleared: 0 };

  // Needed by the Overtime Breach pass below, which has to see whole Mon-Sun
  // weeks rather than just the slice of them that falls inside this month.
  const prevMonth = shiftMonth(year, month, -1);
  const nextMonth = shiftMonth(year, month, 1);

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

  // ACTIVE_STAFF_FILTER excludes archived and terminated staff — a slot
  // still pointing at either one is exactly the "no longer exists" case
  // Missing Staff is meant to catch. `offboarding` is deliberately still
  // included: they're still working their notice period, so their slot
  // isn't missing anyone yet.
  const staffList = await Staff.find(ACTIVE_STAFF_FILTER).lean();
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
    for (const key of SLOT_KEYS) {
      const slot = slotNumOf(key);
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
        date: `${monthLabel}-01`, severity: key === STANDBY_SLOT ? "Medium" : "High",
        meta: { year, month, slot: key, role: roleName },
      })) created++;
    }
  }

  for (const date of dates) {
    if (date <= today) continue;
    for (const key of SLOT_KEYS) {
      const slot = slotNumOf(key);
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
        const cover = coverFor(row, key);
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
      if (key === STANDBY_SLOT || !dPerson || !pPerson) continue;
      const dWorking = dCell === "W", pWorking = pCell === "W";
      if (dWorking === pWorking) continue;

      const presentRole = dWorking ? "Driver" : "Paramedic";
      const presentPerson = dWorking ? dPerson : pPerson;
      const missingRole = dWorking ? "Paramedic" : "Driver";
      const missingPerson = dWorking ? pPerson : dPerson;
      const missingCell = dWorking ? pCell : dCell;
      const missingRow = dWorking ? rowByDate.Paramedic[date] : rowByDate.Driver[date];
      // The missing role's OWN row may have a one-off sub covering this exact
      // slot — if so, the ambulance is genuinely fully crewed right now, so
      // claiming presentPerson is "working alone" would be false. Read through
      // the shared coverFor() predicate rather than touching row.subs directly,
      // so rosterValidationService's "Ambulance operational" pre-publish check
      // answers this question identically (that divergence is exactly why
      // publishing could pass while the Conflict Center still showed the same
      // day as a problem).
      const cover = coverFor(missingRow, key);

      // Still logged even when a substitute covers the gap, so the Director
      // keeps full visibility of every leave-caused disruption — but a covered
      // gap is not the same problem as an uncovered one, and the record now
      // says which it is:
      //
      //   • uncovered — Medium, and what the pre-publish validator blocks on;
      //   • covered   — Low, and NOT reopenable, because a substitute in
      //     row.subs IS the fix.
      //
      // That last part closes a resolution loop with no exit:
      // resolveUnderstaffedCrew writes row.subs and deliberately leaves the
      // cell alone (the holder really isn't working), so while the detector
      // ignored subs the very next scan reopened the conflict the Director had
      // just resolved — the only two actions that stuck were ignore/override,
      // the two that change nothing.
      const id = `AUTO-UC-${year}-${month}-${key}-${date}`;
      stillValidIds.add(id);
      if (await upsertConflict({
        id, type: "Understaffed Crew", staff: presentPerson.name, ambulance: ambulanceForSlot(slot),
        shift1: cover
          ? `${ambulanceForSlot(slot)} — ${presentRole} ${presentPerson.name} is crewed alongside a one-off cover on ${date}`
          : `${ambulanceForSlot(slot)} — ${presentRole} ${presentPerson.name} is rostered to work alone on ${date}`,
        shift2: `${missingRole} ${missingPerson.name} is ${OFF_LABEL[missingCell || ""] || "unscheduled"} that day`,
        date, severity: cover ? "Low" : "Medium",
        reopenable: !cover,
        meta: { year, month, slot: key, date, missingRole, presentRole, covered: Boolean(cover) },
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
      for (const key of SLOT_KEYS) {
        const slot = slotNumOf(key);
        if (row[key] === "W") {
          const person = doc.slotMap?.[key];
          if (person?.staffId) (workingSlotsByStaff[person.staffId] ??= []).push({ key, slot, name: person.name });
        }
        const sub = coverFor(row, key);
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

  // ── Overtime Breach ────────────────────────────────────────────────────
  // Against the Roster itself — the Shift collection scheduleService.js
  // checks is sparsely used; almost all real work happens here.
  //
  // A Mon-Sun week does not respect month boundaries, so scanning only this
  // month's roster undercounted every week that straddles one: the week of
  // 29 Jul - 4 Aug came out as 3 days from July's scan and 4 from August's,
  // and a genuine 6-shift breach in it was invisible to both. Worse, the id
  // carries only the week (it has to — the week is the fact), so both scans
  // wrote conflicting hour totals to the same record and it flapped.
  //
  // Loading the adjacent months makes every week's total complete and
  // identical no matter which month triggered the scan; weekOverlapsMonth
  // then limits what THIS scan is responsible for reporting.
  const [prevDriver, prevParamedic, nextDriver, nextParamedic] = await Promise.all([
    Roster.findOne({ year: prevMonth.year, month: prevMonth.month, role: "Driver" }).lean(),
    Roster.findOne({ year: prevMonth.year, month: prevMonth.month, role: "Paramedic" }).lean(),
    Roster.findOne({ year: nextMonth.year, month: nextMonth.month, role: "Driver" }).lean(),
    Roster.findOne({ year: nextMonth.year, month: nextMonth.month, role: "Paramedic" }).lean(),
  ]);

  // buildWorkedDaysByStaff gives at most ONE entry per staff member per date
  // — a person can only physically work one 10h shift a day, and a second
  // slot the same day is a Double Booking already reported above, not 10
  // extra hours. rosterValidationService's pre-publish hours check reads the
  // identical helper, so the two can no longer produce different weekly
  // totals for the same roster.
  const workedDaysByStaff = buildWorkedDaysByStaff([
    { role: "Driver", doc: prevDriver }, { role: "Paramedic", doc: prevParamedic },
    { role: "Driver", doc: driver }, { role: "Paramedic", doc: paramedic },
    { role: "Driver", doc: nextDriver }, { role: "Paramedic", doc: nextParamedic },
  ]);
  const weeksByStaff = weeklyTotalsByStaff(workedDaysByStaff);

  // Every week this scan is responsible for, breaching or not — handed to
  // reconcileStaleConflicts so a week that has since dropped back under the
  // limit gets its conflict cleared instead of sitting open with stale hours.
  const weekStartsInScope = new Set();

  for (const [staffId, weeks] of Object.entries(weeksByStaff)) {
    const staffName = staffList.find((s) => s.id === staffId)?.name || staffId;
    const staffRole = roleOf[staffId];

    for (const [weekStart, week] of Object.entries(weeks)) {
      if (!weekOverlapsMonth(weekStart, year, month)) continue;
      weekStartsInScope.add(weekStart);
      scanned += week.days.length;

      if (week.hours <= ROSTER_MAX_WEEKLY_HOURS) continue;
      const over = week.hours - ROSTER_MAX_WEEKLY_HOURS;
      const latest = week.days[week.days.length - 1];
      if (latest.date <= today) continue;

      const overtimeId = `AUTO-ROT-${staffId}-${weekStart}`;
      stillValidIds.add(overtimeId);
      if (await upsertConflict({
        id: overtimeId, type: "Overtime Breach", staff: staffName, ambulance: latest.ambulance,
        shift1: `${week.hours}h scheduled across ${week.days.length} shift(s) for the week of ${weekStart} (Monthly Schedule)`,
        shift2: `${over}h over the ${ROSTER_MAX_WEEKLY_HOURS}h weekly limit`,
        // Dated to the shift that actually gets reassigned on resolve
        // (latest.date), not weekStart — otherwise the conflict shows up on
        // a day nothing about it ever touches, which reads as "I resolved
        // this but nothing changed" when checking that date's crew.
        date: latest.date, severity: over > 24 ? "High" : "Medium",
        meta: {
          year, month, staffId, role: staffRole, rosterBased: true, weekStart,
          totalHours: week.hours, over,
          latestDate: latest.date, latestSlot: latest.slot, latestRole: latest.role, latestAmbulance: latest.ambulance,
          // Every shift that made up this week's total — lets the Conflict
          // Detail drawer show exactly which day/slot/ambulance the person
          // was actually rostered to, not just the aggregate hour count.
          workedDays: week.days.map((s) => ({ date: s.date, slot: s.slot, role: s.role, ambulance: s.ambulance })),
        },
      })) created++;
    }
  }

  const clearedThisMonth = await reconcileStaleConflicts(year, month, stillValidIds, weekStartsInScope);
  const clearedPastMonths = await expirePastConflicts(today);
  return { scanned, newConflicts: created, cleared: clearedThisMonth + clearedPastMonths };
}

// Resolution logic for detected conflicts now lives in
// conflictResolutionService.js (resolveConflict), which supports the full
// per-type action set (auto_resolve, assign_replacement, swap_staff, etc.)
// rather than a single implicit "resolve" behavior.