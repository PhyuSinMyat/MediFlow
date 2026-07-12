import { KpiCard } from "../LeaveManagement/legacyUi.jsx";
import { C } from "../theme.js";

const ICONS = {
  layers: <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8 1.5 1 5l7 3.5 7-3.5-7-3.5z"/><path d="M1 8.5l7 3.5 7-3.5"/><path d="M1 11.5l7 3.5 7-3.5"/></svg>,
  eye:    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><circle cx="8" cy="8" r="2"/></svg>,
  file:   <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 1.5h5.5L12.5 4.5V14.5H4z"/><path d="M9.5 1.5v3h3"/><path d="M6 9h4M6 11.5h4"/></svg>,
  block:  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="8" cy="8" r="6.5"/><path d="M3.7 3.7l8.6 8.6"/></svg>,
};

// Four operational-insight counts computed purely client-side from the
// same GET /api/leave-types response the table already renders — no new
// endpoint, no backend change. "Available for Staff" is the combined
// Released + Enabled outcome (the same rule the info banner below
// describes and the table's Staff Visibility column shows), not just
// releaseStatus alone.
export default function LeaveTypeKpis({ types }) {
  const total     = types.length;
  const available = types.filter((t) => t.releaseStatus === "Released" && t.enabledStatus === "Enabled").length;
  const draft     = types.filter((t) => t.releaseStatus === "Draft").length;
  const disabled  = types.filter((t) => t.enabledStatus === "Disabled").length;

  const cards = [
    { icon: ICONS.layers, bg: `${C.indigo}18`, fg: C.indigo, value: total,     label: "Total Leave Types",   sub: "Configured leave categories", g: "linear-gradient(135deg,#6366f1,#8b5cf6)" },
    { icon: ICONS.eye,    bg: `${C.green}18`,  fg: C.green,  value: available, label: "Available for Staff", sub: "Released + Enabled",          g: "linear-gradient(135deg,#16a34a,#0d9488)" },
    { icon: ICONS.file,   bg: `${C.orange}18`, fg: C.orange, value: draft,     label: "Draft Types",          sub: "Awaiting release",            g: "linear-gradient(135deg,#ea580c,#dc2626)" },
    { icon: ICONS.block,  bg: `${C.muted}18`,  fg: C.muted,  value: disabled,  label: "Disabled Types",       sub: "Inactive categories",         g: "linear-gradient(135deg,#9ca3af,#6b7280)" },
  ];

  return (
    <div style={{ marginBottom: 20 }}>
      <style>{`
        .lt-kpi-card { transition: box-shadow 0.18s ease, transform 0.18s ease; }
        .lt-kpi-card:hover { box-shadow: 0 10px 24px rgba(17,24,39,0.10); transform: translateY(-3px); }
        .lt-kpi-grid > * { animation: lt-kpi-in 0.35s ease backwards; }
        .lt-kpi-grid > *:nth-child(2) { animation-delay: 0.04s; }
        .lt-kpi-grid > *:nth-child(3) { animation-delay: 0.08s; }
        .lt-kpi-grid > *:nth-child(4) { animation-delay: 0.12s; }
        @keyframes lt-kpi-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
      <div className="lt-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14 }}>
        {cards.map((c) => <KpiCard key={c.label} {...c} />)}
      </div>
    </div>
  );
}
