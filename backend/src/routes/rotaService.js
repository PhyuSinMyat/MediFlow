// services/rotaService.js
// Auto-rota generation logic (ported unchanged from Schedule-main's
// rosterService.js), plus a persistence layer that saves the result into
// this app's MongoDB and maps the 9 generic slots (D1-D9) onto real staff
// from the Staff collection, filtered by role ("Driver", "Paramedic", ...).

import Staff from "../models/Staff.js";
import Roster from "../models/Roster.js";
import { getISOWeek, getDayName, getWorkingGroup, getGroupMembers } from "../utils/rotaUtils.js";
import { allocatePublicHolidays, allocateStandbyPublicHolidays } from "./rotaHolidayService.js";

// ── Pure generation logic (same rules as the assignment spec) ─────────────

// Create empty roster row
function createRosterRow(date, day, woy) {
  const row = { date, day, WOY: woy };
  for (let i = 1; i <= 9; i++) row["D" + i] = "";
  return row;
}

// Set all slots to working status
function setWeekdayWorking(row) {
  for (let i = 1; i <= 9; i++) row["D" + i] = "W";
}

// Allocate weekend work and adjust Friday/Monday off days
function allocateWeekends(roster, year, month) {
  const daysInMonth = new Date(year, month, 0).getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day);
    const dayNum = date.getDay();

    // Normal case: Saturday (Sunday falls in the same month right after)
    if (dayNum === 6) {
      const isoWeek = getISOWeek(date);
      const workingGroup = getWorkingGroup(isoWeek);
      const members = getGroupMembers(workingGroup);

      const saturdayIndex = day - 1;
      const sundayIndex = day;
      const fridayIndex = day - 2;
      const mondayIndex = day + 1;

      if (saturdayIndex >= 0 && saturdayIndex < roster.length) {
        members.forEach((n) => { roster[saturdayIndex]["D" + n] = "W"; });
      }
      if (sundayIndex < roster.length) {
        members.forEach((n) => { roster[sundayIndex]["D" + n] = "W"; });
      }
      if (fridayIndex >= 0 && fridayIndex < roster.length) {
        members.forEach((n) => { roster[fridayIndex]["D" + n] = ""; });
      }
      if (mondayIndex < roster.length) {
        members.forEach((n) => { roster[mondayIndex]["D" + n] = ""; });
      }
    }

    // EDGE CASE 1: Sunday is the FIRST day of the month
    if (dayNum === 0 && day === 1) {
      const isoWeek = getISOWeek(date);
      const workingGroup = getWorkingGroup(isoWeek);
      const members = getGroupMembers(workingGroup);

      members.forEach((n) => { roster[0]["D" + n] = "W"; });
      if (1 < roster.length) {
        members.forEach((n) => { roster[1]["D" + n] = ""; });
      }
    }

    // EDGE CASE 2: Saturday is the LAST day of the month
    if (dayNum === 6 && day === daysInMonth) {
      const isoWeek = getISOWeek(date);
      const workingGroup = getWorkingGroup(isoWeek);
      const members = getGroupMembers(workingGroup);

      const fridayIndex = day - 2;
      if (fridayIndex >= 0) {
        members.forEach((n) => { roster[fridayIndex]["D" + n] = ""; });
      }
    }
  }
}

// Generate complete roster for a month (pure, no DB)
export function generateRoster(year, month) {
  const roster = [];
  const daysInMonth = new Date(year, month, 0).getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day);
    const dateStr =
      year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");

    const row = createRosterRow(dateStr, getDayName(date), getISOWeek(date));

    const dayNum = date.getDay();
    if (dayNum >= 1 && dayNum <= 5) setWeekdayWorking(row);

    roster.push(row);
  }

  allocateWeekends(roster, year, month);
  allocatePublicHolidays(roster, year, month);
  allocateStandbyPublicHolidays(roster, year, month);

  return roster;
}

// Calculate working and off days summary (pure, no DB)
export function calculateSummary(roster) {
  const summary = {};
  for (let i = 1; i <= 9; i++) {
    summary["D" + i] = { workingDays: 0, offDays: 0 };
  }

  roster.forEach((row) => {
    for (let i = 1; i <= 9; i++) {
      if (row["D" + i] === "W") summary["D" + i].workingDays++;
      else summary["D" + i].offDays++;
    }
  });

  return summary;
}

// ── Persistence + staff mapping (new — this is the FSA integration) ───────

// Map slots D1..D9 onto real staff of the given role, in stable id order.
// If there are fewer than 9 staff with that role, the remaining slots stay
// unmapped and keep their generic D-label in the UI/CSV.
async function buildSlotMap(role) {
  const staff = await Staff.find({ role }).sort({ id: 1 }).lean();
  const slotMap = {};
  staff.slice(0, 9).forEach((person, idx) => {
    slotMap["D" + (idx + 1)] = { staffId: person.id, name: person.name };
  });
  return slotMap;
}

// Generate a rota for (year, month, role), save it (upsert), and return it.
export async function generateAndSaveRota({ year, month, role, generatedBy = "" }) {
  const roster = generateRoster(year, month);
  const summary = calculateSummary(roster);
  const slotMap = await buildSlotMap(role);

  const saved = await Roster.findOneAndUpdate(
    { year, month, role },
    { year, month, role, roster, summary, slotMap, generatedBy, generatedAt: new Date() },
    { upsert: true, new: true }
  ).lean();

  return saved;
}

// Fetch a previously saved rota (or null).
export async function getSavedRota({ year, month, role }) {
  return Roster.findOne({ year, month, role }).lean();
}
