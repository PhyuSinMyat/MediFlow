import { C } from "../theme.js";
// Reused, not duplicated — severity's color mapping already exactly matches
// this feature's needs (High=red/Medium=orange/Low=yellow), and
// relativeTime is generic timestamp formatting, not Leave-domain logic.
export { severityColor, relativeTime } from "../LeaveManagement/leaveUiUtils.js";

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
