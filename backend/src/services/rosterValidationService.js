// Constraint Validation Engine — runs before Publish Schedule instead of
// publishing blindly. Read-only: unlike rotaConflictService.detectRosterConflicts
// (which upserts Conflict documents and can auto-resolve/mutate the roster),
// nothing here writes anything. It re-derives the same 5 hazard classes that
// service already detects, plus 2 checks that have no Conflict-type
// equivalent (an outright unassigned slot isn't a "conflict" — nothing's
// wrong with a specific assignment, there just isn't one yet).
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
  const roleOf = Object.fromEntries(staffList.map((s) => [s.id, s.role]));
  const nameOf = Object.fromEntries(staffList.map((s) => [s.id, s.name]));
  const leaveIndex = await buildLeaveIndex(year, month);

  const rowByDate = { Driver: {}, Paramedic: {} };
  (driver?.roster || []).forEach((r) => { rowByDate.Driver[r.date] = r; });
  (paramedic?.roster || []).forEach((r) => { rowByDate.Paramedic[r.date] = r; });
  const dates = [...new Set([...Object.keys(rowByDate.Driver), ...Object.keys(rowByDate.Paramedic)])].sort();

  // ── Driver/Paramedic assigned — an empty slot has no Conflict-type
  // equivalent (nothing was ever assigned to flag as wrong), so this is
  // purely a slotMap-completeness check.
  const driverAssignedFailures = [];
  const paramedicAssignedFailures = [];
  for (const [roleName, doc, failures] of [["Driver", driver, driverAssignedFailures], ["Paramedic", paramedic, paramedicAssignedFailures]]) {
    if (!doc) { failures.push({ detail: `No ${roleName} rota has been generated for this month.` }); continue; }
    for (let n = 1; n <= 9; n++) {
      const key = "D" + n;
      if (!doc.slotMap?.[key]?.staffId) {
        failures.push({ ambulance: ambulanceForSlot(n), detail: `${ambulanceForSlot(n)}'s ${roleName} slot has nobody assigned.` });
      }
    }
  }

  // ── Leave respected, No duplicate shifts, Ambulance operational — mirrors
  // rotaConflictService.detectRosterConflicts' per-date/slot pass, minus the
  // Conflict-document side effects.
  const leaveFailures = [];
  const duplicateFailures = [];
  const operationalFailures = [];
  const workedCountByStaffWeek = {}; // staffId -> weekStart -> slot count, for the hours check below

  for (const date of dates) {
    for (let slot = 1; slot <= 9; slot++) {
      const key = "D" + slot;
      const dCell = rowByDate.Driver[date]?.[key];
      const pCell = rowByDate.Paramedic[date]?.[key];
      const dPerson = driver?.slotMap?.[key];
      const pPerson = paramedic?.slotMap?.[key];

      for (const [roleName, cell, person] of [["Driver", dCell, dPerson], ["Paramedic", pCell, pPerson]]) {
        if (cell !== "W" || !person || !leaveIndex[date]?.has(person.staffId)) continue;
        leaveFailures.push({
          ambulance: ambulanceForSlot(slot), date,
          detail: `${person.name} is rostered to work ${ambulanceForSlot(slot)} (${roleName}) on ${date} despite approved leave.`,
        });
      }

      // D9 is the standby seat, not a fixed Driver/Paramedic pairing — same
      // exclusion detectRosterConflicts applies to its Understaffed Crew check.
      if (slot !== 9 && dPerson && pPerson) {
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
        (workedCountByStaffWeek[staffId] ??= {})[weekStart] = ((workedCountByStaffWeek[staffId]?.[weekStart]) || 0) + 1;

        if (slotSet.size < 2) continue;
        const ambulances = [...slotSet].map((k) => ambulanceForSlot(Number(k.slice(1)))).join(", ");
        duplicateFailures.push({
          date, detail: `${nameOf[staffId] || staffId} is assigned to ${ambulances} (${roleName}) simultaneously on ${date}.`,
        });
      }
    }
  }

  // ── Certification valid (Skill Mismatch equivalent) — slotMap + one-off subs.
  const certFailures = [];
  for (const [roleName, doc] of [["Driver", driver], ["Paramedic", paramedic]]) {
    if (!doc) continue;
    for (const [slotKey, person] of Object.entries(doc.slotMap || {})) {
      const actualRole = person?.staffId ? roleOf[person.staffId] : null;
      if (!actualRole || actualRole === roleName) continue;
      certFailures.push({
        ambulance: ambulanceForSlot(Number(slotKey.slice(1))),
        detail: `${person.name} is rostered into the ${roleName} slot on ${ambulanceForSlot(Number(slotKey.slice(1)))}, but their staff record lists role ${actualRole}.`,
      });
    }
    for (const row of doc.roster) {
      for (const [slotKey, sub] of Object.entries(row.subs || {})) {
        const actualRole = sub?.staffId ? roleOf[sub.staffId] : null;
        if (!actualRole || actualRole === roleName) continue;
        certFailures.push({
          ambulance: ambulanceForSlot(Number(slotKey.slice(1))), date: row.date,
          detail: `${sub.name} covers a one-off ${roleName} shift on ${row.date}, but their staff record lists role ${actualRole}.`,
        });
      }
    }
  }

  // ── Weekly hours below limit — same ROSTER_SHIFT_HOURS-per-worked-slot
  // approximation rotaConflictService.detectRosterConflicts uses.
  const hoursFailures = [];
  for (const [staffId, weeks] of Object.entries(workedCountByStaffWeek)) {
    for (const [weekStart, count] of Object.entries(weeks)) {
      const hours = count * ROSTER_SHIFT_HOURS;
      if (hours > ROSTER_MAX_WEEKLY_HOURS) {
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
    check("weeklyHoursBelowLimit", "Weekly hours below limit", hoursFailures),
    check("certificationValid", "Certification valid", certFailures),
    check("ambulanceOperational", "Ambulance operational", operationalFailures),
  ];

  const score = Math.round((checks.filter((c) => c.pass).length / checks.length) * 100);
  return { year, month, checks, score, readyToPublish: checks.every((c) => c.pass) };
}
