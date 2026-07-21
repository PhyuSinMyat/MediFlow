import { C } from "../theme.js";
// Reused, not duplicated — severity's color mapping already exactly matches
// this feature's needs (High=red/Medium=orange/Low=yellow), relativeTime is
// generic timestamp formatting, and downloadCsv is a generic export helper —
// none of these are Leave-domain logic.
export { severityColor, relativeTime, downloadCsv } from "../LeaveManagement/leaveUiUtils.js";

export const STATUS_COLORS = { open: C.blue, resolved: C.green };
export function statusColor(status) {
  return STATUS_COLORS[status] || C.muted;
}

// Ambulance Command Center board — statuses exactly as returned by
// dashboardController.getAmbulanceCoverage (covered/at-risk/missing-driver/
// missing-medic/not-scheduled/backup), reused as-is rather than a second,
// conflict-specific coverage computation.
export const AMBULANCE_STATUS = {
  covered:          { label: "Ready",              color: C.green,  emoji: "✅" },
  "at-risk":        { label: "At Risk",             color: C.yellow, emoji: "🟡" },
  "missing-driver": { label: "No Driver Assigned",  color: C.red,    emoji: "🔴" },
  "missing-medic":  { label: "No Paramedic Assigned", color: C.red,  emoji: "🔴" },
  "not-scheduled":  { label: "Not Scheduled Today", color: C.muted,  emoji: "⚪" },
  backup:           { label: "Standby",             color: C.purple, emoji: "🅿️" },
};
export function ambulanceStatusInfo(status) {
  return AMBULANCE_STATUS[status] || { label: status, color: C.muted, emoji: "⚪" };
}

// avgResolutionMinutes (from GET /api/conflicts/kpis) as a compact label —
// null (no data in the window) renders as an em dash, never "0m" (which
// would misleadingly imply instant resolution).
export function formatMinutes(mins) {
  if (mins === null || mins === undefined) return "—";
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function severityBg(sev) {
  return `${severityColor(sev)}1a`;
}

// Which action the "Assign"/"Apply Recommendation" button on a ranked
// candidate should use — the one staffId-accepting action each type's
// resolver supports for a direct pick (see
// conflictResolutionService.ACTIONS_BY_TYPE); Quick Actions offers the rest
// (swap_staff, etc.) explicitly. Shared by ConflictDrawer.jsx and
// SmartRecommendations.jsx so both agree on what "Apply" actually does.
export function defaultAssignAction(conflict) {
  switch (conflict.type) {
    case "Understaffed Crew": return "assign_candidate";
    case "Missing Staff": return "assign_candidate";
    case "Skill Mismatch": return "replace";
    default: return "assign_replacement";
  }
}

// Categorical (never fake-precise) resolution-time estimate for a
// conflict's default assign action — "Apply Recommendation" always needs a
// human to have picked a candidate first, so it's never truly instant, but
// it also never involves the multi-minute round trip a broadcast does.
export function estimatedResolutionTime(conflict) {
  const action = defaultAssignAction(conflict);
  if (action === "assign_candidate") return "Under a minute — restores full crew coverage on confirmation";
  return "Under a minute — requires confirmation";
}

const ROSTER_MAX_WEEKLY_HOURS = 50;
const ROSTER_MIN_REST_HOURS = 8;

// Every line below reads a real field already returned by
// recommendationService.rankCandidates or conflictInsightService — same
// "rule-weighted, not invented" convention throughout this feature. Explains
// a single candidate (`target`) against this conflict, so callers can render
// one explanation panel per recommendation card rather than one shared panel
// for whichever candidate happens to be selected.
export function buildChecks(conflict, target, remainingRisks) {
  const checks = [];
  const impact = conflict.insight?.operationalImpact;

  if (impact && impact.coveragePct !== null && impact.coveragePct !== undefined) {
    const restoresFullCoverage = Boolean(target?.available);
    checks.push({
      pass: restoresFullCoverage,
      label: restoresFullCoverage
        ? `${impact.affectedAmbulances?.[0] || conflict.ambulance || "The ambulance"} would return to full crew coverage (100%)`
        : `No available candidate would restore full crew coverage yet`,
    });
  }

  if (target) {
    checks.push({
      pass: target.available,
      label: target.available ? `${target.name} is available now` : `${target.name} is not currently available`,
    });
    checks.push({
      pass: target.weeklyHours <= ROSTER_MAX_WEEKLY_HOURS,
      label: target.weeklyHours <= ROSTER_MAX_WEEKLY_HOURS
        ? `${target.name} would work ${target.weeklyHours}h this week (within the ${ROSTER_MAX_WEEKLY_HOURS}h limit)`
        : `${target.name} would exceed the ${ROSTER_MAX_WEEKLY_HOURS}h weekly limit (${target.weeklyHours}h)`,
    });
    if (target.restHours != null) {
      checks.push({
        pass: target.restHours >= ROSTER_MIN_REST_HOURS,
        label: target.restHours >= ROSTER_MIN_REST_HOURS
          ? `${target.name} would have ${target.restHours}h rest beforehand (at least ${ROSTER_MIN_REST_HOURS}h required)`
          : `${target.name} would have only ${target.restHours}h rest beforehand (under the ${ROSTER_MIN_REST_HOURS}h minimum)`,
      });
    }
  }

  checks.push({
    pass: remainingRisks.length === 0,
    label: remainingRisks.length === 0
      ? "No other open conflicts share this staff member or ambulance"
      : `${remainingRisks.length} other open conflict(s) share this staff member or ambulance`,
  });

  return checks;
}

const ROSTER_SHIFT_HOURS = 10; // matches rotaService.js's fixed 10h roster shift

// Client-side "what if I apply this" preview — deliberately not a backend
// round trip, since it's simple, deterministic arithmetic over data the
// drawer already has (conflict.meta), and nothing here mutates anything.
// Metric shown depends on conflict type, same reasoning as
// OperationalImpact.jsx — a coverage % only makes sense for Understaffed
// Crew, not a double-booking or fatigue-compliance issue.
export function projected(conflict, resolved) {
  const meta = conflict.meta || {};
  switch (conflict.type) {
    case "Understaffed Crew":
      return { metric: "Crew Coverage", before: "50%", after: resolved ? "100%" : "50%", unit: "" };
    case "Missing Staff":
      return { metric: "Slot Coverage", before: "0%", after: resolved ? "100%" : "0%", unit: "" };
    case "Overtime Breach": {
      const before = meta.totalHours ?? null;
      if (before === null) return { metric: "Weekly Hours", before: "—", after: "—" };
      const after = Math.max(0, before - ROSTER_SHIFT_HOURS);
      return { metric: "Weekly Hours", before: `${before}h`, after: resolved ? `${after}h` : `${before}h` };
    }
    case "Double Booking":
      return { metric: "Assignment Clarity", before: "Ambiguous", after: resolved ? "Resolved" : "Ambiguous" };
    case "Skill Mismatch":
      return { metric: "Role Match", before: "Mismatched", after: resolved ? "Matched" : "Mismatched" };
    default:
      return { metric: "Status", before: "Open", after: resolved ? "Resolved" : "Open" };
  }
}

// The one quantifiable outcome every conflict type can show, even the ones
// above whose primary metric is categorical (Double Booking and Skill
// Mismatch don't have a meaningful "%" of their own) — real
// count of OTHER open conflicts sharing this staff member or ambulance
// (same scoping as ResolutionSimulator's remainingRisks and the backend's
// conflictResolutionService.computeOutcome, so preview and post-resolve
// toast never disagree). resolved=false always returns a flat before/after
// (nothing to project until a candidate/action is actually chosen).
export function projectedRelatedConflicts(remainingRisksCount, resolved) {
  const before = remainingRisksCount + 1; // this conflict itself, still open
  return { metric: "Related Open Conflicts", before, after: resolved ? remainingRisksCount : before };
}
