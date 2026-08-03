// Constraint Validation Engine — runs before Publish Schedule instead of
// publishing blindly. Read-only: unlike rotaConflictService.detectRosterConflicts
// (which upserts Conflict documents and can auto-resolve/mutate the roster),
// nothing here writes anything. It re-derives the same hazard classes that
// service already detects, plus 2 slot-completeness checks (an unassigned
// Driver/Paramedic slot) that gate publishing.
import Roster from "../models/Roster.js";
import Staff from "../models/Staff.js";
import { buildLeaveIndex, ambulanceForSlot } from "./rotaService.js";

const ROSTER_MAX_WEEKLY_HOURS = 50; // matches rotaConflictService.js/leaveImpactService.js
const ROSTER_SHIFT_HOURS = 10;
const MAX_FAILURES_SHOWN = 5; // per check — enough to act on without flooding the dialog

function mondayOf(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.getDay();
  d.setDate(d.getDate() + ((day === 0 ? -6 : 1) - day));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

// Same "today" cutoff detectRosterConflicts uses, so the pre-publish validator
// and the conflict scan agree on scope: only days that HAVEN'T happened yet are
// actionable. A problem on a past day is nothing the Director can still fix, so
// neither surface should block publishing on it.
function todayLocalStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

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

  const staffList = await Staff.find().lean();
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
    for (let n = 1; n <= 9; n++) {
      const key = "D" + n;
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
  // staffId -> weekStart -> { count, latest }: full weekly totals (all dates),
  // but only flagged when the week reaches into the future (latest > today) —
  // exactly how the scan's Overtime Breach decides whether a week is actionable.
  const workedByStaffWeek = {};

  for (const date of dates) {
    const future = date > today;
    for (let slot = 1; slot <= 9; slot++) {
      const key = "D" + slot;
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
      if (slot !== 9 && dPerson && pPerson && future) {
        const dWorking = dCell === "W", pWorking = pCell === "W";
        if (dWorking !== pWorking) {
          const missingRole = dWorking ? "Paramedic" : "Driver";
          const missingRow = dWorking ? rowByDate.Paramedic[date] : rowByDate.Driver[date];
          const cover = missingRow?.subs?.[key];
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
      if (!doc || !row) continue;
      const workingSlotsByStaff = {};
      for (let n = 1; n <= 9; n++) {
        const key = "D" + n;
        if (row[key] === "W") {
          const person = doc.slotMap?.[key];
          if (person?.staffId) (workingSlotsByStaff[person.staffId] ??= new Set()).add(key);
        }
        const sub = row.subs?.[key];
        if (sub?.staffId) (workingSlotsByStaff[sub.staffId] ??= new Set()).add(key);
      }
      for (const [staffId, slotSet] of Object.entries(workingSlotsByStaff)) {
        const weekStart = mondayOf(date);
        const w = ((workedByStaffWeek[staffId] ??= {})[weekStart] ??= { count: 0, latest: "" });
        w.count += 1;
        if (date > w.latest) w.latest = date;

        if (slotSet.size < 2 || !future) continue;
        const ambulances = [...slotSet].map((k) => ambulanceForSlot(Number(k.slice(1)))).join(", ");
        duplicateFailures.push({
          date, detail: `${nameOf[staffId] || staffId} is assigned to ${ambulances} (${roleName}) simultaneously on ${date}.`,
        });
      }
    }
  }

  // ── Weekly hours within limit — same ROSTER_SHIFT_HOURS-per-worked-slot
  // approximation the scan uses, and only flagged for weeks that reach into
  // the future (a fully-past over-hours week is nothing left to act on).
  const hoursFailures = [];
  for (const [staffId, weeks] of Object.entries(workedByStaffWeek)) {
    for (const [weekStart, w] of Object.entries(weeks)) {
      const hours = w.count * ROSTER_SHIFT_HOURS;
      if (hours > ROSTER_MAX_WEEKLY_HOURS && w.latest > today) {
        hoursFailures.push({
          detail: `${nameOf[staffId] || staffId} is scheduled ${hours}h in the week of ${weekStart} — over the ${ROSTER_MAX_WEEKLY_HOURS}h limit.`,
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
