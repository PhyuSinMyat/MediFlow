// Constraint Validation Engine — runs before Publish Schedule instead of
// publishing blindly. Read-only: unlike rotaConflictService.detectRosterConflicts
// (which upserts Conflict documents and can auto-resolve/mutate the roster),
// nothing here writes anything. It re-derives the same hazard classes that
// service already detects, plus 2 slot-completeness checks (an unassigned
// Driver/Paramedic slot) that gate publishing.
import Roster from "../models/Roster.js";
import Staff, { ACTIVE_STAFF_FILTER } from "../models/Staff.js";
import { buildLeaveIndex } from "./rotaService.js";
// Shared with rotaConflictService (the Smart Conflict scan) so the two can't
// answer the same question about the same roster differently — they used to,
// in two ways: the scan ignored row.subs when deciding whether an ambulance
// was short a crew member, and it counted a 10h shift per SLOT per day where
// this file counted one per DAY, producing different weekly hour totals.
// Both now go through coverFor() and buildWorkedDaysByStaff().
import {
  ROSTER_MAX_WEEKLY_HOURS, SLOT_KEYS, STANDBY_SLOT,
  ambulanceForSlot, slotNumOf, todayLocalStr, coverFor,
  buildWorkedDaysByStaff, weeklyTotalsByStaff,
} from "./rosterShiftFacts.js";

const MAX_FAILURES_SHOWN = 5; // per check — enough to act on without flooding the dialog

function check(key, label, failures) {
  return {
    key, label, pass: failures.length === 0, failCount: failures.length,
    failures: failures.slice(0, MAX_FAILURES_SHOWN),
  };
}

export async function validateRosterForPublish(year, month) {
  const [driver, paramedic] = await Promise.all([
    Roster.findOne({ year, month, role: "Driver" }).lean(),
    Roster.findOne({ year, month, role: "Paramedic" }).lean(),
  ]);
  if (!driver && !paramedic) {
    return {
      year, month, checks: [], score: 0, readyToPublish: false,
      blockedReason: "No schedule has been generated for this month yet.",
    };
  }

  const staffList = await Staff.find(ACTIVE_STAFF_FILTER).lean();
  const nameOf = Object.fromEntries(staffList.map((s) => [s.id, s.name]));
  const staffIdSet = new Set(staffList.map((s) => s.id));
  const leaveIndex = await buildLeaveIndex(year, month);
  const today = todayLocalStr();

  const rowByDate = { Driver: {}, Paramedic: {} };
  (driver?.roster || []).forEach((r) => { rowByDate.Driver[r.date] = r; });
  (paramedic?.roster || []).forEach((r) => { rowByDate.Paramedic[r.date] = r; });
  const dates = [...new Set([...Object.keys(rowByDate.Driver), ...Object.keys(rowByDate.Paramedic)])].sort();

  // ── Driver/Paramedic assigned — mirrors detectRosterConflicts' Missing
  // Staff check exactly: a slot is only a failure if it's rostered to work on
  // a still-FUTURE day and has no valid staff member (nobody assigned, or the
  // assigned person no longer exists in the database). Slots only worked in
  // the past aren't actionable, so they never block publishing.
  const driverAssignedFailures = [];
  const paramedicAssignedFailures = [];
  for (const [roleName, doc, failures] of [["Driver", driver, driverAssignedFailures], ["Paramedic", paramedic, paramedicAssignedFailures]]) {
    if (!doc) { failures.push({ detail: `No ${roleName} rota has been generated for this month.` }); continue; }
    for (const key of SLOT_KEYS) {
      const n = slotNumOf(key);
      const workedFuture = doc.roster.some((r) => r.date > today && r[key] === "W");
      if (!workedFuture) continue;
      const holder = doc.slotMap?.[key];
      const valid = holder?.staffId && staffIdSet.has(holder.staffId);
      if (!valid) {
        failures.push({ ambulance: ambulanceForSlot(n), detail: `${ambulanceForSlot(n)}'s ${roleName} slot has nobody assigned.` });
      }
    }
  }

  // ── Leave respected, No duplicate shifts, Ambulance operational — mirrors
  // rotaConflictService.detectRosterConflicts' per-date/slot pass (same
  // today-cutoff, minus the Conflict-document side effects) so the two never
  // disagree on what's actually a problem.
  const leaveFailures = [];
  const duplicateFailures = [];
  const operationalFailures = [];

  for (const date of dates) {
    const future = date > today;
    for (const key of SLOT_KEYS) {
      const slot = slotNumOf(key);
      const dCell = rowByDate.Driver[date]?.[key];
      const pCell = rowByDate.Paramedic[date]?.[key];
      const dPerson = driver?.slotMap?.[key];
      const pPerson = paramedic?.slotMap?.[key];

      for (const [roleName, cell, person] of [["Driver", dCell, dPerson], ["Paramedic", pCell, pPerson]]) {
        if (cell !== "W" || !person || !leaveIndex[date]?.has(person.staffId)) continue;
        if (!future) continue;
        leaveFailures.push({
          ambulance: ambulanceForSlot(slot), date,
          detail: `${person.name} is rostered to work ${ambulanceForSlot(slot)} (${roleName}) on ${date} despite approved leave.`,
        });
      }

      // D9 is the standby seat, not a fixed Driver/Paramedic pairing — same
      // exclusion detectRosterConflicts applies to its Understaffed Crew check.
      if (key !== STANDBY_SLOT && dPerson && pPerson && future) {
        const dWorking = dCell === "W", pWorking = pCell === "W";
        if (dWorking !== pWorking) {
          const missingRole = dWorking ? "Paramedic" : "Driver";
          const missingRow = dWorking ? rowByDate.Paramedic[date] : rowByDate.Driver[date];
          const cover = coverFor(missingRow, key);
          if (!cover) {
            operationalFailures.push({
              ambulance: ambulanceForSlot(slot), date,
              detail: `${ambulanceForSlot(slot)} has no ${missingRole} on ${date}, and no cover has been assigned.`,
            });
          }
        }
      }
    }

    for (const [roleName, doc, row] of [["Driver", driver, rowByDate.Driver[date]], ["Paramedic", paramedic, rowByDate.Paramedic[date]]]) {
      if (!doc || !row || !future) continue;
      const workingSlotsByStaff = {};
      for (const key of SLOT_KEYS) {
        if (row[key] === "W") {
          const person = doc.slotMap?.[key];
          if (person?.staffId) (workingSlotsByStaff[person.staffId] ??= new Set()).add(key);
        }
        const sub = coverFor(row, key);
        if (sub?.staffId) (workingSlotsByStaff[sub.staffId] ??= new Set()).add(key);
      }
      for (const [staffId, slotSet] of Object.entries(workingSlotsByStaff)) {
        if (slotSet.size < 2) continue;
        const ambulances = [...slotSet].map((k) => ambulanceForSlot(slotNumOf(k))).join(", ");
        duplicateFailures.push({
          date, detail: `${nameOf[staffId] || staffId} is assigned to ${ambulances} (${roleName}) simultaneously on ${date}.`,
        });
      }
    }
  }

  // ── Weekly hours within limit ──────────────────────────────────────────
  // Built from the SAME helper the Smart Conflict scan's Overtime Breach uses
  // (one 10h shift per staff member per date, never per slot), so the two can
  // no longer report different weekly totals for the same roster — this check
  // used to pass while an Overtime Breach conflict was open on the same week,
  // and vice versa. Only weeks reaching into the future are flagged; a fully
  // elapsed over-hours week is nothing left to act on.
  //
  // Unlike the scan, this deliberately does NOT load the adjacent months: a
  // publish decision is about this month's document, and blocking it on hours
  // that come from a neighbouring month the Director isn't publishing would be
  // unactionable from this dialog.
  const weeksByStaff = weeklyTotalsByStaff(buildWorkedDaysByStaff([
    { role: "Driver", doc: driver }, { role: "Paramedic", doc: paramedic },
  ]));
  const hoursFailures = [];
  for (const [staffId, weeks] of Object.entries(weeksByStaff)) {
    for (const [weekStart, w] of Object.entries(weeks)) {
      if (w.hours > ROSTER_MAX_WEEKLY_HOURS && w.latest > today) {
        hoursFailures.push({
          detail: `${nameOf[staffId] || staffId} is scheduled ${w.hours}h in the week of ${weekStart} — over the ${ROSTER_MAX_WEEKLY_HOURS}h limit.`,
        });
      }
    }
  }

  const checks = [
    check("driverAssigned", "Driver assigned", driverAssignedFailures),
    check("paramedicAssigned", "Paramedic assigned", paramedicAssignedFailures),
    check("leaveRespected", "Leave respected", leaveFailures),
    check("noDuplicateShifts", "No duplicate shifts", duplicateFailures),
    check("weeklyHoursWithinLimit", "Weekly hours within limit", hoursFailures),
    check("ambulanceOperational", "Ambulance operational", operationalFailures),
  ];

  const score = Math.round((checks.filter((c) => c.pass).length / checks.length) * 100);
  return { year, month, checks, score, readyToPublish: checks.every((c) => c.pass) };
}
