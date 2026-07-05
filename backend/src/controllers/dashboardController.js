import Staff from "../models/Staff.js";
import Roster from "../models/Roster.js";
import LeaveRequest from "../models/LeaveRequest.js";
import Conflict from "../models/Conflict.js";
import { parseLeaveDates } from "../../utils/rotaLeaveDates.js";

// The Roster model only tracks 9 ambulance slots (D1-D8 deployable + D9
// standby) — the other 3 in the fleet aren't in the rotation system yet, so
// this stays a fixed number rather than something derived from the roster.
const AMBULANCE_FLEET_SIZE = 12;

// Same two roles the Monthly Schedule combines into its per-ambulance
// crew view (see crewsFor() in DirectorMonthlyTab) — slot n pairs the
// Driver and Paramedic of AMB-0n.
const ROSTER_ROLES = ["Driver", "Paramedic"];

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Counts who's actually rostered on today, straight from the same Roster
// data the Monthly Schedule tab renders — draft or published, since a
// freshly-generated draft is still the real working plan for the day.
async function getTodaysRosterStats(today) {
  const [year, month] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  const rosters = {};
  await Promise.all(
    ROSTER_ROLES.map(async (role) => {
      rosters[role] = await Roster.findOne({ year, month, role }).lean();
    })
  );

  let workingToday = 0;
  let deployedAmbulances = 0;
  for (let n = 1; n <= 9; n++) {
    const slot = `D${n}`;
    let slotHasCrew = false;
    for (const role of ROSTER_ROLES) {
      const row = rosters[role]?.roster?.find((r) => r.date === today);
      if (!row) continue;
      const value = row[slot];
      const coveredByLeaveSub = value === "L" && row.subs?.[slot];
      if (value === "W" || coveredByLeaveSub) {
        workingToday++;
        slotHasCrew = true;
      }
    }
    if (slotHasCrew && n <= 8) deployedAmbulances++; // D9 is standby, not deployed
  }
  return { workingToday, deployedAmbulances };
}

export async function summary(req, res) {
  const today = todayStr();
  const [staffList, leaveRequests, conflicts, { workingToday, deployedAmbulances }] = await Promise.all([
    Staff.find().lean(),
    LeaveRequest.find().lean(),
    Conflict.find().lean(),
    getTodaysRosterStats(today),
  ]);

  const staffOnLeaveToday = leaveRequests.filter(
    (r) => r.status === "approved" && parseLeaveDates(r.leaveDates).includes(today)
  ).length;
  const pendingLeaveRequests = leaveRequests.filter((r) => r.status === "pending").length;
  const openConflicts = conflicts.filter((c) => c.status === "open").length;

  res.json({
    date: today,
    totalStaff: staffList.length,
    workingToday,
    attendanceRate: staffList.length ? Math.round((workingToday / staffList.length) * 100) : 0,
    activeAmbulances: deployedAmbulances,
    ambulanceFleetSize: AMBULANCE_FLEET_SIZE,
    staffOnLeaveToday,
    pendingLeaveRequests,
    openConflicts,
  });
}
