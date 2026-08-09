import { KpiCard } from "../LeaveManagement/legacyUi.jsx";
import { C } from "../theme.js";

const ICONS = {
  people:  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="5" r="2.25"/><path d="M1.5 13c0-2.2 2-4 4.5-4s4.5 1.8 4.5 4"/><circle cx="11.5" cy="5.5" r="1.75"/><path d="M10 9.3c1.9.3 3.5 1.8 3.5 3.7"/></svg>,
  pulse:   <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 8.5h3l1.5-4 3 7 1.5-4.5H15"/></svg>,
  login:   <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6.5 1.5H3a1.5 1.5 0 0 0-1.5 1.5v10A1.5 1.5 0 0 0 3 14.5h3.5"/><path d="M10 11l3.5-3-3.5-3"/><path d="M13.5 8H6"/></svg>,
  logout:  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9.5 1.5H13A1.5 1.5 0 0 1 14.5 3v10a1.5 1.5 0 0 1-1.5 1.5H9.5"/><path d="M6 11l-3.5-3 3.5-3"/><path d="M2.5 8h7.5"/></svg>,
};

// Four workforce-lifecycle counts computed purely client-side from the same
// GET /api/staff response the table already renders — no new endpoint, no
// backend change. Archived (deletedAt set) staff are excluded from every
// count here, same as they're excluded from the default GET /api/staff
// response — a KPI row shouldn't count records that are effectively gone
// from the working directory. "Total Workforce" mirrors the backend's own
// ACTIVE_STAFF_FILTER concept (everyone except terminated), not a raw count
// of every non-archived document.
export default function EmployeeKpis({ staffList }) {
  const live = staffList.filter((s) => !s.deletedAt);
  const total = live.filter((s) => s.status !== "terminated").length;
  const active = live.filter((s) => s.status === "active").length;
  const onboarding = live.filter((s) => s.status === "onboarding").length;
  const offboarding = live.filter((s) => s.status === "offboarding").length;

  const cards = [
    { icon: ICONS.people, bg: `${C.indigo}18`, fg: C.indigo, value: total,       label: "Total Workforce", sub: "Excludes terminated & archived", g: "linear-gradient(135deg,#6366f1,#8b5cf6)" },
    { icon: ICONS.pulse,  bg: `${C.green}18`,  fg: C.green,  value: active,      label: "Active",          sub: "Currently working",             g: "linear-gradient(135deg,#16a34a,#0d9488)" },
    { icon: ICONS.login,  bg: `${C.blue}18`,   fg: C.blue,   value: onboarding,  label: "Onboarding",      sub: "Awaiting activation",           g: "linear-gradient(135deg,#2563eb,#6366f1)" },
    { icon: ICONS.logout, bg: `${C.orange}18`, fg: C.orange, value: offboarding, label: "Offboarding",     sub: "Leaving soon",                  g: "linear-gradient(135deg,#ea580c,#dc2626)" },
  ];

  return (
    <div style={{ marginBottom: 20 }}>
      {/* KpiCard (legacyUi.jsx) hardcodes className="lt-kpi-card" on its root
          div — it's not a prop, so this targets that literal class name
          rather than inventing a new one that would never actually apply.
          Harmless to duplicate alongside LeaveTypeKpis.jsx's identical block:
          only one tab is ever mounted at a time, so there's no runtime
          collision. */}
      <style>{`
        .lt-kpi-card { transition: box-shadow 0.18s ease, transform 0.18s ease; }
        .lt-kpi-card:hover { box-shadow: 0 10px 24px rgba(17,24,39,0.10); transform: translateY(-3px); }
        .ed-kpi-grid > * { animation: ed-kpi-in 0.35s ease backwards; }
        .ed-kpi-grid > *:nth-child(2) { animation-delay: 0.04s; }
        .ed-kpi-grid > *:nth-child(3) { animation-delay: 0.08s; }
        .ed-kpi-grid > *:nth-child(4) { animation-delay: 0.12s; }
        @keyframes ed-kpi-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
      <div className="ed-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14 }}>
        {cards.map((c) => <KpiCard key={c.label} {...c} />)}
      </div>
    </div>
  );
}
