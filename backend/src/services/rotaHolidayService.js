// services/rotaHolidayService.js
// Public-holiday loading + allocation for the auto-rota.
//
// Holidays are no longer hand-maintained: the first time a year is needed they
// are fetched automatically from a public Singapore public-holiday API and
// cached in MongoDB (the Holiday collection). The bundled holidays.json is only
// a last-resort fallback for when that fetch fails (e.g. offline). Everything
// downstream reads the cached set, so the schedule is always consistent with a
// single source of truth rather than a file someone has to remember to edit.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { getGroupMembers } from "../../utils/rotaUtils.js";
import Holiday from "../models/Holiday.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Bundled fallback list (used only if the live fetch fails).
function loadFallbackHolidays() {
  try {
    const holidaysPath = path.join(__dirname, "..", "data", "holidays.json");
    return JSON.parse(fs.readFileSync(holidaysPath, "utf8"));
  } catch (error) {
    console.error("Error loading fallback holidays.json:", error.message);
    return {};
  }
}

// Fetch a year's Singapore public holidays from the free Nager.Date API.
// Returns [{date, name}] sorted, or null if the request fails / is empty.
async function fetchHolidaysFromApi(year) {
  try {
    const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/SG`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return null;
    return data
      .map((h) => ({ date: h.date, name: h.localName || h.name || "Public Holiday" }))
      .filter((h) => /^\d{4}-\d{2}-\d{2}$/.test(h.date))
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch (err) {
    console.warn(`Rota: public-holiday fetch failed for ${year} — ${err.message}`);
    return null;
  }
}

// The cached holiday list for a year, fetching + storing it on first use.
// `forceRefresh` re-fetches even if a cached copy exists (used by the manual
// refresh endpoint). Always returns an array (possibly empty).
export async function ensureYearHolidays(year, { forceRefresh = false } = {}) {
  if (!forceRefresh) {
    const cached = await Holiday.findOne({ year }).lean();
    if (cached?.holidays?.length) return cached.holidays;
  }

  const fromApi = await fetchHolidaysFromApi(year);
  if (fromApi) {
    await Holiday.findOneAndUpdate(
      { year },
      { year, source: "api", holidays: fromApi, fetchedAt: new Date() },
      { upsert: true }
    );
    return fromApi;
  }

  // Fetch failed — fall back to the bundled JSON (and cache it so the schedule
  // is still deterministic), but don't overwrite a good API copy if one exists.
  const fallback = (loadFallbackHolidays()[year] || [])
    .map((h) => ({ date: h.date, name: h.name }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const existing = await Holiday.findOne({ year }).lean();
  if (!existing && fallback.length) {
    await Holiday.findOneAndUpdate(
      { year },
      { year, source: "fallback", holidays: fallback, fetchedAt: new Date() },
      { upsert: true }
    );
  }
  return existing?.holidays || fallback;
}

// Holidays for a specific year+month (async — reads the cached/fetched set).
export async function getHolidaysForMonth(year, month) {
  const all = await ensureYearHolidays(year);
  return all.filter((h) => {
    const [hy, hm] = h.date.split("-").map(Number);
    return hy === year && hm === month;
  });
}

// Find all occurrences of a specific day of week in a month
function findAllDaysOfWeek(year, month, dayOfWeek) {
  const days = [];
  const daysInMonth = new Date(year, month, 0).getDate();
  for (let day = 1; day <= daysInMonth; day++) {
    if (new Date(year, month - 1, day).getDay() === dayOfWeek) days.push(day);
  }
  return days;
}

// Get flexible holiday dates for a group (Tue/Wed/Thu, nth occurrence = group #)
function getFlexibleHolidaysForGroup(year, month, groupNumber, holidayCount) {
  const flexibleDays = [];
  const daysOfWeek = [2, 3, 4]; // Tuesday, Wednesday, Thursday
  for (let i = 0; i < holidayCount && i < 3; i++) {
    const allDays = findAllDaysOfWeek(year, month, daysOfWeek[i]);
    if (allDays.length >= groupNumber) flexibleDays.push(allDays[groupNumber - 1]);
  }
  return flexibleDays;
}

// Allocate flexible public holidays for groups 1-4. `holidays` is the month's
// holiday list (from getHolidaysForMonth) — passed in so generateRoster stays
// a pure, synchronous function while the async fetch happens upstream.
export function allocatePublicHolidays(roster, year, month, holidays = []) {
  const holidayCount = holidays.length;
  if (holidayCount === 0) return;

  for (let group = 1; group <= 4; group++) {
    const members = getGroupMembers(group);
    const flexibleDays = getFlexibleHolidaysForGroup(year, month, group, holidayCount);
    flexibleDays.forEach((day) => {
      const dayIndex = day - 1;
      if (dayIndex >= 0 && dayIndex < roster.length) {
        members.forEach((slotNum) => { roster[dayIndex]["D" + slotNum] = "PH"; });
      }
    });
  }
}

// Allocate public holidays for the standby slot (D9):
// only Tue/Wed/Thu, and only when >= 8 of the others are working that day.
export function allocateStandbyPublicHolidays(roster, year, month, holidays = []) {
  const holidayCount = holidays.length;
  if (holidayCount === 0) return;

  let allocatedCount = 0;
  const daysInMonth = new Date(year, month, 0).getDate();
  for (let day = 1; day <= daysInMonth && allocatedCount < holidayCount; day++) {
    const dayIndex = day - 1;
    const dayNum = new Date(year, month - 1, day).getDay();
    if (dayNum >= 2 && dayNum <= 4 && roster[dayIndex]["D9"] === "W") {
      let workingCount = 0;
      for (let i = 1; i <= 8; i++) if (roster[dayIndex]["D" + i] === "W") workingCount++;
      if (workingCount >= 8) {
        roster[dayIndex]["D9"] = "PH";
        allocatedCount++;
      }
    }
  }

  if (allocatedCount < holidayCount) {
    console.warn(`Rota: could only allocate ${allocatedCount} of ${holidayCount} public holidays for the standby slot (D9)`);
  }
}
