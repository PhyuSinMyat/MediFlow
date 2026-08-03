// services/restPolicyService.js
// Flexible weekend rest-day policy. A crew that works a weekend (Sat + Sun)
// gets a set of surrounding weekdays off in return. The Operations Director
// picks those days from a chosen month onwards, and a history of the changes
// is kept so an earlier month still generates with whatever policy was in
// force at the time.
//
// Rest days are stored as day OFFSETS relative to the worked Saturday, which
// is exactly what the picker shows as a 12-day strip:
//   Mon Tue Wed Thu Fri  [Sat Sun]  Mon Tue Wed Thu Fri
//   -5  -4  -3  -2  -1    0   +1     +2  +3  +4  +5  +6
// Saturday (0) and Sunday (+1) are always worked and can't be rest days. The
// historic default is the Friday before (-1) + the Monday after (+2).

import Meta from "../models/Meta.js";

const META_KEY = "weekendRestPolicies";
const WEEKDAY_NAME = { 1: "Monday", 2: "Tuesday", 3: "Wednesday", 4: "Thursday", 5: "Friday" };

// Every weekday that can be a rest day, on either side of the weekend.
export const VALID_REST_OFFSETS = [-5, -4, -3, -2, -1, 2, 3, 4, 5, 6];

// Human label for an offset, e.g. -1 -> "Friday (before weekend)", +2 -> "Monday (after weekend)".
export function offsetLabel(off) {
  const weekday = off < 0 ? 6 + off : off - 1; // -1→5(Fri) … -5→1(Mon) · +2→1(Mon) … +6→5(Fri)
  const side = off < 0 ? "before weekend" : "after weekend";
  return `${WEEKDAY_NAME[weekday] || "Day"} (${side})`;
}

// Normalize a chosen offset list into stored offsets + labels (deduped,
// invalid/weekend offsets dropped, ordered chronologically around the weekend).
export function offsetsToPolicy(offsets = []) {
  const clean = [...new Set(offsets.map(Number))]
    .filter((o) => VALID_REST_OFFSETS.includes(o))
    .sort((a, b) => a - b);
  return { offsets: clean, labels: clean.map(offsetLabel) };
}

// Default when no custom policy applies. The ORIGINAL algorithm used the
// Friday before (-1) + the Monday after (+2) — but "+2" falls in the
// FOLLOWING week (Monday always starts a new week relative to that
// Saturday), so it never actually reduced the week the crew worked the
// weekend in: baseline is already Mon-Fri "W" for everyone, so removing
// only the Friday left Mon-Thu + Sat + Sun = 6 working days (60h) that
// week — a structural Overtime Breach (ROSTER_MAX_WEEKLY_HOURS=50 in
// rotaConflictService.js) every single time a crew rotated onto weekend
// duty. Both offsets now fall BEFORE the same Saturday (Thu + Fri off),
// so that week nets Mon-Wed + Sat + Sun = 5 working days (50h), matching
// every other week instead of structurally breaching the cap.
export const DEFAULT_REST_OFFSETS = [-2, -1];
export const DEFAULT_REST_LABELS = offsetsToPolicy(DEFAULT_REST_OFFSETS).labels;

function monthKey(year, month) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

// The current month (server local) — rest days for it (and any earlier month)
// are locked, since that month's schedule is already in effect.
export function currentMonthKey() {
  const d = new Date();
  return monthKey(d.getFullYear(), d.getMonth() + 1);
}

// The earliest month a rest-day change is allowed to take effect from.
export function nextMonthKey() {
  const d = new Date();
  const y = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
  const m = d.getMonth() === 11 ? 1 : d.getMonth() + 2;
  return monthKey(y, m);
}

// Full history, newest first (empty if never set).
export async function getPolicies() {
  const doc = await Meta.findOne({ key: META_KEY }).lean();
  const list = Array.isArray(doc?.value) ? doc.value : [];
  return [...list].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
}

// The policy that governs a given month: the most recent one effective on or
// before it. Falls back to the built-in default (Friday-before + Monday-after).
export async function getApplicablePolicy(year, month) {
  const key = monthKey(year, month);
  const policies = await getPolicies(); // newest first
  const applicable = policies.find((p) => p.effectiveFrom <= key);
  if (!applicable) {
    return { effectiveFrom: null, offsets: DEFAULT_REST_OFFSETS, labels: DEFAULT_REST_LABELS, isDefault: true };
  }
  return { ...applicable, isDefault: false };
}

// Convenience for the generator — just the offsets to apply for this month.
export async function getApplicableOffsets(year, month) {
  return (await getApplicablePolicy(year, month)).offsets;
}

// Save/replace the policy effective from a given month. Only future months are
// editable (the current month's schedule is already live).
export async function setPolicy({ effectiveFrom, offsets, setBy = "" }) {
  if (!/^\d{4}-\d{2}$/.test(effectiveFrom || "")) {
    throw new Error("effectiveFrom must be a 'YYYY-MM' month.");
  }
  if (effectiveFrom <= currentMonthKey()) {
    throw new Error("Rest days can only be changed for a future month — the current month has already started.");
  }
  const { offsets: clean, labels } = offsetsToPolicy(offsets);
  if (!clean.length) throw new Error("Pick at least one rest day.");

  const doc = await Meta.findOne({ key: META_KEY });
  const list = Array.isArray(doc?.value) ? doc.value.filter((p) => p.effectiveFrom !== effectiveFrom) : [];
  list.push({ effectiveFrom, offsets: clean, labels, setBy, setAt: new Date().toISOString() });
  list.sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1));

  await Meta.findOneAndUpdate({ key: META_KEY }, { key: META_KEY, value: list }, { upsert: true });
  return list;
}
