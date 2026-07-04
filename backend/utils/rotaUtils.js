// utils/rotaUtils.js
// Date + group utilities for the auto-rota feature (ported from Schedule-main,
// converted from CommonJS to ESM to match the rest of this backend).

// Get ISO week number of a date
export function getISOWeek(date) {
  const target = new Date(date.valueOf());
  const dayNr = (date.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  return 1 + Math.ceil((firstThursday - target) / 604800000);
}

// Get day name from date
export function getDayName(date) {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return days[date.getDay()];
}

// Determine which group works based on ISO week (cycles 1-4)
export function getWorkingGroup(isoWeek) {
  return ((isoWeek - 1) % 4) + 1;
}

// Get slot numbers for a group (slots 1-8 rotate weekends; slot 9 is standby)
export function getGroupMembers(groupNumber) {
  const groups = {
    1: [1, 2],
    2: [3, 4],
    3: [5, 6],
    4: [7, 8],
  };
  return groups[groupNumber] || [];
}
