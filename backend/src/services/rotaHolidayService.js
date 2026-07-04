// services/rotaHolidayService.js
// Public-holiday loading and allocation logic for the auto-rota
// (ported from Schedule-main's holidayService.js, converted to ESM).

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { getGroupMembers } from "../../utils/rotaUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load holidays from JSON file (kept in src/data so it deploys with the app)
function loadHolidays() {
  try {
    const holidaysPath = path.join(__dirname, "..", "data", "holidays.json");
    const data = fs.readFileSync(holidaysPath, "utf8");
    return JSON.parse(data);
  } catch (error) {
    console.error("Error loading holidays:", error);
    return {};
  }
}

// Get holidays for a specific year and month
export function getHolidaysForMonth(year, month) {
  const allHolidays = loadHolidays();
  const yearHolidays = allHolidays[year] || [];

  return yearHolidays.filter((holiday) => {
    const holidayDate = new Date(holiday.date);
    return (
      holidayDate.getFullYear() === year && holidayDate.getMonth() + 1 === month
    );
  });
}

// Find all occurrences of a specific day of week in a month
function findAllDaysOfWeek(year, month, dayOfWeek) {
  const days = [];
  const daysInMonth = new Date(year, month, 0).getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day);
    if (date.getDay() === dayOfWeek) {
      days.push(day);
    }
  }

  return days;
}

// Get flexible holiday dates for a group (Tue/Wed/Thu, nth occurrence = group #)
function getFlexibleHolidaysForGroup(year, month, groupNumber, holidayCount) {
  const flexibleDays = [];
  const daysOfWeek = [2, 3, 4]; // Tuesday, Wednesday, Thursday

  for (let i = 0; i < holidayCount && i < 3; i++) {
    const dayOfWeek = daysOfWeek[i];
    const allDays = findAllDaysOfWeek(year, month, dayOfWeek);

    if (allDays.length >= groupNumber) {
      flexibleDays.push(allDays[groupNumber - 1]);
    }
  }

  return flexibleDays;
}

// Allocate flexible public holidays for groups 1-4
export function allocatePublicHolidays(roster, year, month) {
  const holidays = getHolidaysForMonth(year, month);
  const holidayCount = holidays.length;

  if (holidayCount === 0) return;

  for (let group = 1; group <= 4; group++) {
    const members = getGroupMembers(group);
    const flexibleDays = getFlexibleHolidaysForGroup(year, month, group, holidayCount);

    flexibleDays.forEach((day) => {
      const dayIndex = day - 1;
      if (dayIndex >= 0 && dayIndex < roster.length) {
        members.forEach((slotNum) => {
          roster[dayIndex]["D" + slotNum] = "PH";
        });
      }
    });
  }
}

// Allocate public holidays for the standby slot (D9):
// only Tue/Wed/Thu, and only when >= 8 of the others are working that day.
export function allocateStandbyPublicHolidays(roster, year, month) {
  const holidays = getHolidaysForMonth(year, month);
  const holidayCount = holidays.length;

  if (holidayCount === 0) return;

  let allocatedCount = 0;
  const daysInMonth = new Date(year, month, 0).getDate();

  for (let day = 1; day <= daysInMonth && allocatedCount < holidayCount; day++) {
    const dayIndex = day - 1;
    const date = new Date(year, month - 1, day);
    const dayNum = date.getDay();

    if (dayNum >= 2 && dayNum <= 4) {
      if (roster[dayIndex]["D9"] === "W") {
        let workingCount = 0;
        for (let i = 1; i <= 8; i++) {
          if (roster[dayIndex]["D" + i] === "W") workingCount++;
        }

        if (workingCount >= 8) {
          roster[dayIndex]["D9"] = "PH";
          allocatedCount++;
        }
      }
    }
  }

  if (allocatedCount < holidayCount) {
    console.warn(
      `Rota: could only allocate ${allocatedCount} of ${holidayCount} public holidays for the standby slot (D9)`
    );
  }
}
