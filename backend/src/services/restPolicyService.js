// services/restPolicyService.js
// Flexible weekend rest-day policy. The auto-rota gives every crew that works
// a weekend (Sat + Sun) a set of weekdays off in the week that FOLLOWS the
// weekend. That set used to be hard-coded; this service lets the Operations
// Director pick those weekdays (e.g. Monday + Tuesday) from a chosen month
// onwards, and keeps a history of those changes so an earlier month still
// generates with whatever policy was in force at the time.
//
// A policy is stored as day OFFSETS relative to the worked Saturday. The rest
// days sit in the following week, so:
//   Monday    (day after Sun) = +2
//   Tuesday                    = +3
//   Wednesday                  = +4
//   Thursday                   = +5
//   Friday                     = +6
// i.e. offset = weekday + 1 for weekday numbers Mon=1 … Fri=5.

import Meta from "../models/Meta.js";

const META_KEY = "weekendRestPolicies";

// weekday number: 1=Mon … 5=Fri (Sat/Sun are always worked, never rest picks)
const WEEKDAY_NAME = { 1: "Monday", 2: "Tuesday", 3: "Wednesday", 4: "Thursday", 5: "Friday" };

// Default when no custom policy applies: Monday off the week after the weekend.
export const DEFAULT_REST_WEEKDAYS = [1];
export const DEFAULT_REST_OFFSETS = DEFAULT_REST_WEEKDAYS.map((w) => w + 1);
export const DEFAULT_REST_LABELS = DEFAULT_REST_WEEKDAYS.map((w) => WEEKDAY_NAME[w]);

// Turn the UI's chosen weekdays ([1..5]) into stored offsets + human labels,
// de-duplicated and ordered through the week.
export function weekdaysToPolicy(weekdays = []) {
  const clean = [...new Set(weekdays.map(Number).filter((w) => WEEKDAY_NAME[w]))].sort((a, b) => a - b);
  return {
    weekdays: clean,
    offsets: clean.map((w) => w + 1),
    labels: clean.map((w) => WEEKDAY_NAME[w]),
  };
}

// "YYYY-MM" key for comparing effective-from months.
function monthKey(year, month) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

// Full history, newest first, straight from the Meta store (empty if never set).
export async function getPolicies() {
  const doc = await Meta.findOne({ key: META_KEY }).lean();
  const list = Array.isArray(doc?.value) ? doc.value : [];
  return [...list].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
}

// The policy that governs a given month: the most recent one whose
// effectiveFrom is on or before that month. Falls back to the built-in
// default when nothing applies (months before the first change, or none set).
export async function getApplicablePolicy(year, month) {
  const key = monthKey(year, month);
  const policies = await getPolicies(); // newest first
  const applicable = policies.find((p) => p.effectiveFrom <= key);
  if (!applicable) {
    return { effectiveFrom: null, weekdays: DEFAULT_REST_WEEKDAYS, offsets: DEFAULT_REST_OFFSETS, labels: DEFAULT_REST_LABELS, isDefault: true };
  }
  return { ...applicable, isDefault: false };
}

// Convenience for the generator — just the offsets to apply for this month.
export async function getApplicableOffsets(year, month) {
  return (await getApplicablePolicy(year, month)).offsets;
}

// Save/replace the policy effective from a given month. Multiple changes over
// time all live in the same history array; setting a new one for a month that
// already has a policy replaces just that entry.
export async function setPolicy({ effectiveFrom, weekdays, setBy = "" }) {
  if (!/^\d{4}-\d{2}$/.test(effectiveFrom || "")) {
    throw new Error("effectiveFrom must be a 'YYYY-MM' month.");
  }
  const { weekdays: clean, offsets, labels } = weekdaysToPolicy(weekdays);
  if (!offsets.length) throw new Error("Pick at least one rest day.");

  const doc = await Meta.findOne({ key: META_KEY });
  const list = Array.isArray(doc?.value) ? doc.value.filter((p) => p.effectiveFrom !== effectiveFrom) : [];
  list.push({ effectiveFrom, weekdays: clean, offsets, labels, setBy, setAt: new Date().toISOString() });
  list.sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1));

  await Meta.findOneAndUpdate({ key: META_KEY }, { key: META_KEY, value: list }, { upsert: true });
  return list;
}
