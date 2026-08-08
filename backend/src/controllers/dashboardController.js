import Staff, { ACTIVE_STAFF_FILTER } from "../models/Staff.js";
import Roster from "../models/Roster.js";
import LeaveRequest from "../models/LeaveRequest.js";
import Conflict from "../models/Conflict.js";
import { parseLeaveDates } from "../../utils/rotaLeaveDates.js";
import { shiftForDate, buildLeaveIndex, ambulanceForSlot } from "../services/rotaService.js";

// The Roster model only tracks 9 ambulance slots (D1-D8 deployable + D9
// standby) — the other 3 in the fleet aren't in the rotation system yet, so
// this stays a fixed number rather than something derived from the roster.
const AMBULANCE_FLEET_SIZE = 12;

// "Fully backed up" for the Backup Readiness metric — there's no staffing
// policy anywhere in the app that defines this, so it's a fixed target
// (team decision) rather than derived from headcount.
const BACKUP_STAFF_TARGET = 5;

// Same two roles the Monthly Schedule combines into its per-ambulance
// crew view (see crewsFor() in DirectorMonthlyTab) — slot n pairs the
// Driver and Paramedic of AMB-0n.
const ROSTER_ROLES = ["Driver", "Paramedic"];

function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function todayStr() {
  return toDateStr(new Date());
}

// Monday of the ISO week containing `dateStr` (Mon-Sun, matching the
// weekly rotation the rest of the rota system is built around).
function mondayOfWeek(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.getDay(); // 0=Sun..6=Sat
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
  return d;
}

// Fetches only the distinct (year, month, role) roster docs actually needed
// to cover every date in `dateStrs`, then returns per-date working-staff and
// deployed-ambulance counts computed the same way the Monthly Schedule's
// crewsFor() does: a slot counts as "working" if either role shows "W", or
// shows "L" with a substitute covering it.
async function getRosterStatsForDates(dateStrs) {
  const monthKeys = [...new Set(dateStrs.map((d) => `${d.slice(0, 4)}-${d.slice(5, 7)}`))];
  const rosterByKey = {};
  await Promise.all(
    monthKeys.flatMap((key) => {
      const [year, month] = key.split("-").map(Number);
      return ROSTER_ROLES.map(async (role) => {
        rosterByKey[`${key}-${role}`] = await Roster.findOne({ year, month, role }).lean();
      });
    })
  );

  return dateStrs.map((dateStr) => {
    const monthKey = `${dateStr.slice(0, 4)}-${dateStr.slice(5, 7)}`;
    let workingCount = 0;
    let deployedAmbulances = 0;
    let standbyActive = false;

    for (let n = 1; n <= 9; n++) {
      const slot = `D${n}`;
      let slotHasCrew = false;
      for (const role of ROSTER_ROLES) {
        const row = rosterByKey[`${monthKey}-${role}`]?.roster?.find((r) => r.date === dateStr);
        if (!row) continue;
        // subs is additive/overriding — same "who really worked this slot"
        // rule recommendationService.js/rotaConflictService.js already use:
        // a row.subs cover counts regardless of the cell's own value, not
        // only when it's specifically "L" (a leave-clash cover). Restricting
        // it to "L" silently dropped real one-off assignments (e.g. an
        // emergency-broadcast fill on an otherwise-empty day) from every
        // attendance/utilisation number below.
        const value = row[slot];
        if (value === "W" || row.subs?.[slot]) {
          workingCount++;
          slotHasCrew = true;
        }
      }
      if (slotHasCrew) {
        if (n <= 8) deployedAmbulances++;
        else standbyActive = true; // D9 is standby, not counted as deployed
      }
    }
    return { date: dateStr, workingCount, deployedAmbulances, standbyActive };
  });
}

// Per-slot crew for today, straight off the same Roster data the Monthly
// Schedule renders. `name` is only populated when that role is actually
// working today (leave-covered counts as working, via the substitute's
// name) — a slot with nobody working shows as unassigned regardless of who
// nominally holds it, since that's what the director needs to act on. A
// row.subs cover always wins when present — additive/overriding regardless
// of the cell's own value (see getRosterStatsForDates above), so a one-off
// fill on an otherwise-empty day still shows as real, working coverage.
function personFor(roster, row, slot) {
  if (!row) return { name: null, working: false };
  const value = row[slot];
  const cover = row.subs?.[slot];
  if (cover) return { name: cover.name, working: true, covering: true };
  if (value === "W") return { name: roster?.slotMap?.[slot]?.name || null, working: true };
  return { name: null, working: false };
}

async function getAmbulanceCoverage(today, openConflictsToday) {
  const year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7));
  const [driverRoster, medicRoster] = await Promise.all([
    Roster.findOne({ year, month, role: "Driver" }).lean(),
    Roster.findOne({ year, month, role: "Paramedic" }).lean(),
  ]);
  const driverRow = driverRoster?.roster?.find((r) => r.date === today);
  const medicRow = medicRoster?.roster?.find((r) => r.date === today);
  const todayShift = shiftForDate(today); // one shift time for the whole day — same helper the staff portal uses

  const rows = [];
  for (let n = 1; n <= 9; n++) {
    const slot = `D${n}`;
    const standby = n === 9;
    const ambulance = ambulanceForSlot(n);
    const driver = personFor(driverRoster, driverRow, slot);
    const medic = personFor(medicRoster, medicRow, slot);

    // A slow day doesn't run all 9 ambulances — if NEITHER role is staffed,
    // that's the roster's way of saying this ambulance isn't needed today,
    // not an understaffing problem. Only a *partial* crew (one role present,
    // the other missing) is an actual gap worth flagging.
    let status;
    if (standby) status = "backup";
    else if (driver.working && medic.working) status = "covered";
    else if (!driver.working && !medic.working) status = "not-scheduled";
    else if (!driver.working) status = "missing-driver";
    else status = "missing-medic";

    // Conflict.staff is free text — either the ambulance code itself
    // ("AMB-04 crew") or a staff member's name — so match either way.
    const atRisk = openConflictsToday.some(
      (c) => c.staff?.includes(ambulance) || (driver.name && c.staff === driver.name) || (medic.name && c.staff === medic.name)
    );
    if (atRisk && status === "covered") status = "at-risk";

    rows.push({ ambulance, standby, shift: standby ? null : todayShift, driver, medic, status, atRisk });
  }
  return rows;
}

// A strict, mutually-exclusive partition of every staff member into exactly
// one bucket, so the 4 counts always sum to totalStaff (unlike a hand-drawn
// mockup, which doesn't have to reconcile). Priority: On Duty (D1-D8 today)
// > Available Backup (the D9 standby slot today) > On Leave (approved leave
// active today) > Off Day (everyone left over — a rest day, or simply not
// needed today).
async function getWorkforceAvailability(today, staffList) {
  const year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7));
  const [driverRoster, medicRoster, leaveIndex, approvedLeave] = await Promise.all([
    Roster.findOne({ year, month, role: "Driver" }).lean(),
    Roster.findOne({ year, month, role: "Paramedic" }).lean(),
    buildLeaveIndex(year, month),
    LeaveRequest.find({ status: "approved" }).lean(),
  ]);
  const driverRow = driverRoster?.roster?.find((r) => r.date === today);
  const medicRow = medicRoster?.roster?.find((r) => r.date === today);

  const onDuty = [], backup = [];
  const onDutyIds = new Set(), backupIds = new Set();

  function collect(roster, row, roleLabel) {
    if (!row) return;
    for (let n = 1; n <= 9; n++) {
      const slot = `D${n}`;
      const value = row[slot];
      const cover = row.subs?.[slot];
      // cover always wins when present, regardless of the cell's own value
      // — same rule as personFor/getRosterStatsForDates above.
      const person = cover || (value === "W" ? roster?.slotMap?.[slot] : null);
      if (!person?.staffId) continue;

      const entry = { staffId: person.staffId, name: person.name, role: roleLabel, context: n === 9 ? "Standby" : ambulanceForSlot(n) };
      if (n === 9) { backup.push(entry); backupIds.add(person.staffId); }
      else { onDuty.push(entry); onDutyIds.add(person.staffId); }
    }
  }
  collect(driverRoster, driverRow, "Driver");
  collect(medicRoster, medicRow, "Paramedic");

  const onLeaveIds = leaveIndex[today] || new Set();
  const byPhone = {};
  staffList.forEach((s) => { byPhone[String(s.phone).replace(/\D/g, "")] = s.id; });
  const onLeave = approvedLeave
    .filter((r) => onLeaveIds.has(byPhone[String(r.phone).replace(/\D/g, "")]))
    .map((r) => ({ staffId: byPhone[String(r.phone).replace(/\D/g, "")], name: r.fullName, role: r.role, context: r.leaveType || "Leave" }));

  const offDay = staffList
    .filter((s) => !onDutyIds.has(s.id) && !backupIds.has(s.id) && !onLeaveIds.has(s.id))
    .map((s) => ({ staffId: s.id, name: s.name, role: s.role, context: "Off Day" }));

  return [
    { key:"on-duty", label:"On Duty",          sub:"Currently assigned to active shifts", staff:onDuty },
    { key:"backup",  label:"Available Backup", sub:"Can be contacted for urgent cover",    staff:backup },
    { key:"leave",   label:"On Leave",         sub:"Approved leave active today",          staff:onLeave },
    { key:"off-day", label:"Off Day",          sub:"Rest day or not scheduled",            staff:offDay },
  ];
}

const SEVERITY_RANK = { High: 3, Medium: 2, Low: 1 };

// Highest-priority open conflicts for the "Smart Conflict Alerts" widget —
// just a sort/slice of real Conflict records (type/staff/shift1/shift2/date/
// severity, exactly as stored). No new conflict-detection logic here; the
// actual detection rules live in scheduleService/rotaConflictService.
function topOpenConflicts(openConflictRecords, limit = 3) {
  return [...openConflictRecords]
    .sort((a, b) => (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0) || new Date(b.detectedAt) - new Date(a.detectedAt))
    .slice(0, limit)
    .map((c) => ({ id: c.id, type: c.type, staff: c.staff, shift1: c.shift1, shift2: c.shift2, date: c.date, severity: c.severity }));
}

function classifyHealthBand(score) {
  if (score >= 80) return "Excellent";
  if (score >= 60) return "Good";
  if (score >= 40) return "Fair";
  if (score >= 20) return "At Risk";
  return "Poor";
}

export async function summary(req, res) {
  const today = todayStr();
  const monday = mondayOfWeek(today);
  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    return toDateStr(d);
  });

  const [staffList, leaveRequests, conflicts, rosterStatsByDate] = await Promise.all([
    Staff.find(ACTIVE_STAFF_FILTER).lean(),
    LeaveRequest.find().lean(),
    Conflict.find().lean(),
    getRosterStatsForDates(weekDates),
  ]);

  const totalStaff = staffList.length;
  const todayStats = rosterStatsByDate.find((r) => r.date === today);
  const workingToday = todayStats.workingCount;
  const deployedAmbulances = todayStats.deployedAmbulances;

  const staffOnLeaveToday = leaveRequests.filter(
    (r) => r.status === "approved" && parseLeaveDates(r.leaveDates).includes(today)
  ).length;
  const pendingLeaveRequests = leaveRequests.filter((r) => r.status === "pending").length;
  const openConflictRecords = conflicts.filter((c) => c.status === "open");
  const openConflicts = openConflictRecords.length;
  const openConflictsToday = openConflictRecords.filter((c) => c.date === today);
  const ambulanceCoverage = await getAmbulanceCoverage(today, openConflictsToday);
  const topConflicts = topOpenConflicts(openConflictRecords);
  const workforceAvailability = await getWorkforceAvailability(today, staffList);

  const attendanceRate = totalStaff ? Math.round((workingToday / totalStaff) * 100) : 0;
  const ambulanceUtilisationPct = Math.round(
    ((deployedAmbulances + (todayStats.standbyActive ? 1 : 0)) / AMBULANCE_FLEET_SIZE) * 100
  );
  const backupStaff = Math.max(0, totalStaff - workingToday - staffOnLeaveToday);
  const backupReadinessPct = Math.min(100, Math.round((backupStaff / BACKUP_STAFF_TARGET) * 100));

  // Real average of this week's daily working-coverage ratio (same per-day
  // calculation weeklyTrend uses below), rather than a fixed placeholder —
  // reuses rosterStatsByDate, already fetched above, no new queries.
  const scheduleCoveragePct = totalStaff
    ? Math.round((rosterStatsByDate.reduce((sum, r) => sum + r.workingCount, 0) / (rosterStatsByDate.length * totalStaff)) * 1000) / 10
    : 0;
  // Real count of open Overtime Breach conflicts — openConflictRecords is
  // already computed above.
  const overtimeRiskCount = openConflictRecords.filter((c) => c.type === "Overtime Breach").length;

  // A hard cap (an earlier version of this line) creates its OWN dead zone:
  // min(openConflicts*2, 40) is identical for every count above 20, so
  // resolving conflicts 28 -> 21 would move the score by exactly zero. What
  // actually guarantees visible per-conflict movement is arithmetic, not a
  // cap: Math.round(x + n) === Math.round(x) + n always holds, so a plain
  // linear penalty reliably shows every single resolution — UNLESS the raw
  // score before clamping has already gone deeply negative (or past 100),
  // since Math.max(0, ...)/Math.min(100, ...) below swallow any movement
  // that happens entirely within the saturated zone. Weighting each open
  // conflict at 1 point (not 2) keeps the raw score inside [0, 100] for
  // realistic conflict counts (e.g. today's real 28 -> raw stays positive
  // instead of crashing to -15), so every resolution keeps landing inside
  // the visible range instead of being absorbed by clamping.
  const healthScoreRaw =
    (attendanceRate + ambulanceUtilisationPct + backupReadinessPct + scheduleCoveragePct) / 4 -
    openConflicts;
  const healthScore = Math.max(0, Math.min(100, Math.round(healthScoreRaw)));
  const healthBand = classifyHealthBand(healthScore);
  const isHealthy = healthBand === "Excellent" || healthBand === "Good";
  const healthSummary = openConflicts
    ? `${isHealthy ? "Stable overall" : "Needs attention"}, but ${openConflicts} conflict${openConflicts === 1 ? "" : "s"} require review before final approval.`
    : `${isHealthy ? "Stable overall" : "Needs attention"} — no outstanding conflicts.`;

  const weeklyTrend = rosterStatsByDate.map((r) => ({
    date: r.date,
    day: new Date(`${r.date}T00:00:00`).toLocaleDateString("en-US", { weekday: "short" }),
    coveragePct: totalStaff ? Math.round((r.workingCount / totalStaff) * 1000) / 10 : 0,
  }));

  res.json({
    date: today,
    generatedAt: new Date().toISOString(),
    totalStaff,
    workingToday,
    attendanceRate,
    activeAmbulances: deployedAmbulances,
    ambulanceFleetSize: AMBULANCE_FLEET_SIZE,
    ambulanceUtilisationPct,
    backupStaff,
    backupStaffTarget: BACKUP_STAFF_TARGET,
    backupReadinessPct,
    scheduleCoveragePct,
    overtimeRiskCount,
    staffOnLeaveToday,
    pendingLeaveRequests,
    openConflicts,
    healthScore,
    healthBand,
    healthSummary,
    weeklyTrend,
    ambulanceCoverage,
    topConflicts,
    workforceAvailability,
  });
}
