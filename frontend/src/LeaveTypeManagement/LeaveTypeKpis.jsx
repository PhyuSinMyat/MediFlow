import { KpiCard } from "../LeaveManagement/legacyUi.jsx";
import { C } from "../theme.js";

const ICONS = {
  layers: <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8 1.5 1 5l7 3.5 7-3.5-7-3.5z"/><path d="M1 8.5l7 3.5 7-3.5"/><path d="M1 11.5l7 3.5 7-3.5"/></svg>,
  eye:    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><circle cx="8" cy="8" r="2"/></svg>,
  file:   <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 1.5h5.5L12.5 4.5V14.5H4z"/><path d="M9.5 1.5v3h3"/><path d="M6 9h4M6 11.5h4"/></svg>,
  bolt:   <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 1.5 3 9h4l-1 5.5 6-7.5H8l1-5.5z"/></svg>,
};

// Four derived counts computed purely client-side from the same
// GET /api/leave-types response the table already renders — no new
// endpoint, no backend change. "Active" reads enabledStatus, independent
// of Released/Draft, matching the model's two-independent-statuses design.
export default function LeaveTypeKpis({ types }) {
  const total    = types.length;
  const released = types.filter((t) => t.releaseStatus === "Released").length;
  const draft    = types.filter((t) => t.releaseStatus === "Draft").length;
  const active   = types.filter((t) => t.enabledStatus === "Enabled").length;

  const cards = [
    { icon: ICONS.layers, bg: `${C.indigo}18`, fg: C.indigo, value: total,    label: "Total Leave Types",  sub: "Policies in the catalog" },
    { icon: ICONS.eye,    bg: `${C.green}18`,  fg: C.green,  value: released, label: "Released Policies",  sub: "Visible to staff" },
    { icon: ICONS.file,   bg: `${C.orange}18`, fg: C.orange, value: draft,    label: "Draft Policies",     sub: "Admin-only, not yet published" },
    { icon: ICONS.bolt,   bg: `${C.teal}18`,   fg: C.teal,   value: active,   label: "Active Policies",    sub: "Available for new requests" },
  ];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 20 }}>
      {cards.map((c) => <KpiCard key={c.label} {...c} />)}
    </div>
  );
}
