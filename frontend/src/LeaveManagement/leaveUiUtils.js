import { C } from "../theme.js";

export function initials(name) {
  return String(name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");
}

export const RISK_COLORS = { Green: C.green, Yellow: C.yellow, Orange: C.orange, Red: C.red };
export function riskColor(level) {
  return RISK_COLORS[level] || C.muted;
}

export const ROLE_COLORS = { Driver: C.indigo, Paramedic: C.teal, EMT: C.purple };
export function roleColor(role) {
  return ROLE_COLORS[role] || C.muted;
}

export const SEVERITY_COLORS = { High: C.red, Medium: C.orange, Low: C.yellow };
export function severityColor(sev) {
  return SEVERITY_COLORS[sev] || C.muted;
}

export const DECISION_COLORS = { Approve: C.green, "Approve with Caution": C.orange, Reject: C.red };
export function decisionColor(decision) {
  return DECISION_COLORS[decision] || C.muted;
}

// Decision Score is out of 100 but rarely worth reading as pass/fail at a
// single cutoff — tiered so the drawer can show "Strong" vs "Marginal" in
// addition to the raw number.
export function scoreTier(score) {
  if (score >= 85) return { label: "Strong", color: C.green };
  if (score >= 60) return { label: "Moderate", color: C.orange };
  return { label: "Weak", color: C.red };
}

// Minimal client-side CSV export (compliance/reporting — no backend round
// trip needed since the table already has every row loaded). Values are
// quoted and internal quotes escaped so names/reasons containing commas or
// quotes don't corrupt the column layout.
function csvCell(value) {
  const s = value === null || value === undefined ? "" : String(value);
  return `"${s.replace(/"/g, '""')}"`;
}
export function downloadCsv(filename, columns, rows) {
  const header = columns.map((c) => csvCell(c.label)).join(",");
  const lines = rows.map((row) => columns.map((c) => csvCell(c.value(row))).join(","));
  const blob = new Blob([[header, ...lines].join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function relativeTime(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}
