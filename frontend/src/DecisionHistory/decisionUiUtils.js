import { C } from "../theme.js";

// Every one of these 8 types corresponds exactly to a real
// decisionLogService.logDecision call site on the backend (leave approve/
// reject, conflict resolution's 3 exit paths, rota generate/publish, the
// WhatsApp emergency-accept flow) — this is a label/color map, not a second
// source of truth for what counts as a decision.
export const DECISION_TYPE_LABELS = {
  leave_approved: "Leave Approved",
  leave_rejected: "Leave Rejected",
  leave_coverage_arranged: "Coverage Arranged",
  replacement_assigned: "Replacement Assigned",
  conflict_resolved: "Conflict Resolved",
  schedule_published: "Schedule Published",
  schedule_optimised: "Schedule Optimised",
  manual_shift_swap: "Manual Shift Swap",
  emergency_assignment: "Emergency Assignment",
};
export function decisionTypeLabel(type) {
  return DECISION_TYPE_LABELS[type] || type;
}

export const DECISION_TYPE_COLORS = {
  leave_approved: C.green,
  leave_rejected: C.red,
  leave_coverage_arranged: C.teal,
  replacement_assigned: C.indigo,
  conflict_resolved: C.blue,
  schedule_published: C.purple,
  schedule_optimised: C.teal,
  manual_shift_swap: C.orange,
  emergency_assignment: C.red,
};
export function decisionTypeColor(type) {
  return DECISION_TYPE_COLORS[type] || C.muted;
}

export const IMPACT_COLORS = { Low: C.green, Medium: C.orange, High: C.red };
export function impactColor(level) {
  return IMPACT_COLORS[level] || C.muted;
}
