// SLA / Aging Breach Detection — how long an open conflict has been sitting
// unresolved against a severity-scaled threshold, the same "time to act"
// concept an ITSM tool (ServiceNow/Jira-style) tracks for incidents. Purely
// derived from fields the Conflict document already has (detectedAt,
// severity, status) — no new persistence, recomputed on every read so it's
// always accurate to "right now" rather than a stale snapshot.
export const SLA_HOURS_BY_SEVERITY = { High: 4, Medium: 24, Low: 72 };
const DEFAULT_THRESHOLD_HOURS = 24;

// { ageHours, thresholdHours, breached } — resolved conflicts are never
// "breached" (there's nothing left to act on), so ageHours/thresholdHours
// are null rather than a number that would misleadingly suggest an ongoing
// clock.
export function computeSla(conflict) {
  if (conflict.status !== "open") {
    return { ageHours: null, thresholdHours: null, breached: false };
  }
  const thresholdHours = SLA_HOURS_BY_SEVERITY[conflict.severity] ?? DEFAULT_THRESHOLD_HOURS;
  const ageHours = (Date.now() - new Date(conflict.detectedAt).getTime()) / (1000 * 60 * 60);
  return {
    ageHours: Math.round(ageHours * 10) / 10,
    thresholdHours,
    breached: ageHours > thresholdHours,
  };
}
