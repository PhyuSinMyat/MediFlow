import Staff from "../models/Staff.js";
import Roster from "../models/Roster.js";
import LeaveRequest from "../models/LeaveRequest.js";
import Conflict from "../models/Conflict.js";
import { parseLeaveDates } from "../../utils/rotaLeaveDates.js";

// The Roster model only tracks 9 ambulance slots (D1-D8 deployable + D9
// standby) — the other 3 in the fleet aren't in the rotation system yet, so
// this stays a fixed number rather than something derived from the roster.
const AMBULANCE_FLEET_SIZE = 12;

// "Fully backed up" for the Backup Readiness metric — there's no staffing
// policy anywhere in the app that defines this, so it's a fixed target
// (team decision) rather than derived from headcount.
const BACKUP_STAFF_TARGET = 5;

// Schedule Coverage and Overtime Risk have no backing calculation yet in
// either roster or shift data — hardcoded until those features stabilize.
// Centralized here (rather than in the frontend) so every section of the
// dashboard that shows these numbers stays in sync.
const HARDCODED_SCHEDULE_COVERAGE_PCT = 93.3;
const HARDCODED_OVERTIME_RISK_COUNT = 1;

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
        const value = row[slot];
        const coveredByLeaveSub = value === "L" && row.subs?.[slot];
        if (value === "W" || coveredByLeaveSub) {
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
    Staff.find().lean(),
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
  const openConflicts = conflicts.filter((c) => c.status === "open").length;

  const attendanceRate = totalStaff ? Math.round((workingToday / totalStaff) * 100) : 0;
  const ambulanceUtilisationPct = Math.round(
    ((deployedAmbulances + (todayStats.standbyActive ? 1 : 0)) / AMBULANCE_FLEET_SIZE) * 100
  );
  const backupStaff = Math.max(0, totalStaff - workingToday - staffOnLeaveToday);
  const backupReadinessPct = Math.min(100, Math.round((backupStaff / BACKUP_STAFF_TARGET) * 100));
  const scheduleCoveragePct = HARDCODED_SCHEDULE_COVERAGE_PCT;

  const healthScoreRaw =
    (attendanceRate + ambulanceUtilisationPct + backupReadinessPct + scheduleCoveragePct) / 4 -
    openConflicts * 2;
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
    overtimeRiskCount: HARDCODED_OVERTIME_RISK_COUNT,
    staffOnLeaveToday,
    pendingLeaveRequests,
    openConflicts,
    healthScore,
    healthBand,
    healthSummary,
    weeklyTrend,
  });
}
