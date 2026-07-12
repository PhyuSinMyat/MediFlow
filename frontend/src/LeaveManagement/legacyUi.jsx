import { C } from "../theme.js";

// Local copies of App.jsx's hand-rolled primitives (Card/SCard/Badge/TH/TD) —
// duplicated rather than imported, same reasoning as the C/G/shadow tokens
// in theme.js: App.jsx doesn't export them, and this keeps the "exactly two
// edits to App.jsx" boundary from the plan intact. Keep in sync with
// App.jsx's GTop/Card/SCard/Badge/TH/TD if those ever change.
export const shadow = "0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)";
export const shadowMd = "0 4px 16px rgba(99,102,241,0.10), 0 2px 6px rgba(0,0,0,0.06)";

const G = {
  indigo: "linear-gradient(135deg,#6366f1,#8b5cf6)",
  teal: "linear-gradient(135deg,#0d9488,#16a34a)",
  orange: "linear-gradient(135deg,#ea580c,#dc2626)",
};
export { G };

function GTop({ g }) {
  return <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 3, background: g, borderRadius: "12px 12px 0 0" }} />;
}

export function Card({ g = G.indigo, style = {}, children }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, position: "relative", overflow: "hidden", boxShadow: shadow, ...style }}>
      <GTop g={g} />
      {children}
    </div>
  );
}

export function SCard({ title, sub, g = G.indigo, children }) {
  return (
    <Card g={g} style={{ padding: "22px 24px", marginBottom: 20 }}>
      {title && <div style={{ fontSize: 15, fontWeight: 700, color: C.text, marginBottom: sub ? 4 : 14 }}>{title}</div>}
      {sub && <div style={{ fontSize: 12, color: C.muted, marginBottom: 16 }}>{sub}</div>}
      {children}
    </Card>
  );
}

export function Badge({ label, color }) {
  return (
    <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 600, color, background: `${color}18`, border: `1px solid ${color}40` }}>
      {label}
    </span>
  );
}

export const TH = { color: C.muted, fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", padding: "8px 14px", textAlign: "left", borderBottom: `1px solid ${C.border}` };
export const TD = { padding: "12px 14px", borderBottom: `1px solid ${C.border}`, color: C.sub, fontSize: 13 };

// Local copy of App.jsx's KpiCard, extended with the same GTop gradient
// accent Card/SCard use and a hover-lift (see the `.lt-kpi-card` class —
// scoped hover styles injected via a plain <style> tag is this codebase's
// established pattern for hand-rolled components, e.g. App.jsx's
// `.wf-card:hover`). Used by feature screens (e.g. LeaveTypeManagement)
// that want dashboard-grade summary cards without importing across the
// App.jsx boundary.
export function KpiCard({ icon, bg, fg, value, label, sub, g = G.indigo }) {
  return (
    <div className="lt-kpi-card" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, boxShadow: shadow, padding: "16px 18px", position: "relative", overflow: "hidden" }}>
      <GTop g={g} />
      <div style={{ width: 32, height: 32, borderRadius: 9, background: bg, color: fg, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>{icon}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: C.text, marginBottom: 2, letterSpacing: "-0.02em" }}>{value}</div>
      <div style={{ fontSize: 12, fontWeight: 600, color: C.text, marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 10.5, color: C.muted }}>{sub}</div>
    </div>
  );
}
