import { useState, useEffect } from "react";
import http from "../http.js";
import { C, G, SCard, Badge, Card, shadow, KPI_ICONS, dateKey } from "../App.jsx";

// Staff (paramedic) Dashboard tab — extracted out of App.jsx, same
// per-feature-folder convention as StaffLeave/StaffLeaveTab.jsx.
//
// Anything that reads C/G must be built INSIDE a function body, not at
// module scope: App.jsx imports this file (PaDashboardTab), which imports
// C/G back from App.jsx — the same circular-import TDZ hazard documented in
// StaffLeave/StaffLeaveTab.jsx. shiftStatusMeta() below is a function rather
// than a plain object literal for exactly this reason.
//
// Data sources:
// - Hero, Next Shift Briefing, Upcoming Shifts (ShiftTimeline), and My Work
//   Summary's Working Days/Shift Hours/Attendance Rate/Schedule Changes all
//   read from the REAL published Monthly Schedule (GET /api/rota/my — the
//   same endpoint the Monthly Schedule tab already uses), via
//   useRealSchedule()/daysFromRotaMonth() below. Hero/Next Shift Briefing/
//   ShiftTimeline share one derived "next shift"/"today's entry"/"upcoming"
//   computation in PaDashboardTab, so they always stay consistent with
//   each other.
// - staff.station has no backing field anywhere in the backend (Staff/User
//   models — see ParamedicShell in App.jsx) and stays a hardcoded
//   placeholder until a real field exists to source it from.

const SCHEDULE = {
  // ── June ──────────────────────────────────────────────────────────────────
  "2026-06-01":{ type:"work", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-06-03":{ type:"work", ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-06-04":{ type:"work", ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-06-06":{ type:"work", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-06-08":{ type:"work", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-06-10":{ type:"leave_approved", leaveType:"Annual Leave" },
  "2026-06-11":{ type:"leave_approved", leaveType:"Annual Leave" },
  "2026-06-13":{ type:"work", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  "2026-06-15":{ type:"work", ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-06-16":{ type:"work", ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-06-18":{ type:"work", ambulance:"AMB-01", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-06-21":{ type:"work", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-06-22":{ type:"work", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-06-23":{ type:"work", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-06-25":{ type:"work", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-06-27":{ type:"leave_pending", leaveType:"Medical Leave" },
  "2026-06-28":{ type:"leave_pending", leaveType:"Medical Leave" },
  "2026-06-29":{ type:"work", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },

  // ── July ──────────────────────────────────────────────────────────────────
  // Wk Jun30-Jul4  (Wed-Fri shifts)
  "2026-07-01":{ type:"work", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-07-02":{ type:"work", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-07-03":{ type:"work", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Jul6-10
  "2026-07-06":{ type:"work", ambulance:"AMB-01", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-07-07":{ type:"work", ambulance:"AMB-02", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-07-08":{ type:"work", ambulance:"AMB-03", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-07-09":{ type:"work", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-07-10":{ type:"work", ambulance:"AMB-02", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Jul13-17
  "2026-07-13":{ type:"work", ambulance:"AMB-03", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-07-14":{ type:"work", ambulance:"AMB-01", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-07-15":{ type:"work", ambulance:"AMB-02", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-07-16":{ type:"leave_approved", leaveType:"Annual Leave" },
  "2026-07-17":{ type:"work", ambulance:"AMB-03", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  // Weekend
  "2026-07-18":{ type:"work", ambulance:"AMB-01", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Jul20-24
  "2026-07-20":{ type:"work", ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-07-21":{ type:"work", ambulance:"AMB-03", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-07-22":{ type:"work", ambulance:"AMB-01", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-07-23":{ type:"work", ambulance:"AMB-02", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-07-24":{ type:"work", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Jul27-31
  "2026-07-27":{ type:"work", ambulance:"AMB-01", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-07-28":{ type:"work", ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-07-29":{ type:"work", ambulance:"AMB-03", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-07-30":{ type:"work", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-07-31":{ type:"work", ambulance:"AMB-02", partner:"Reza Malik",  partnerRole:"Driver"    },

  // ── August ────────────────────────────────────────────────────────────────
  // Wk Aug3-7
  "2026-08-03":{ type:"work", ambulance:"AMB-01", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-08-04":{ type:"work", ambulance:"AMB-03", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-08-05":{ type:"work", ambulance:"AMB-02", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-08-06":{ type:"work", ambulance:"AMB-01", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-08-07":{ type:"work", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  // National Day public holiday
  "2026-08-09":{ type:"leave_approved", leaveType:"National Day" },
  // Wk Aug10-14
  "2026-08-10":{ type:"work", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-08-11":{ type:"work", ambulance:"AMB-01", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-08-12":{ type:"work", ambulance:"AMB-03", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-08-13":{ type:"work", ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-08-14":{ type:"work", ambulance:"AMB-01", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Aug17-21
  "2026-08-17":{ type:"work", ambulance:"AMB-03", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-08-18":{ type:"work", ambulance:"AMB-01", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-08-19":{ type:"work", ambulance:"AMB-02", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-08-20":{ type:"work", ambulance:"AMB-03", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-08-21":{ type:"work", ambulance:"AMB-01", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Leave block
  "2026-08-22":{ type:"leave_approved", leaveType:"Annual Leave" },
  "2026-08-23":{ type:"leave_approved", leaveType:"Annual Leave" },
  // Wk Aug24-28
  "2026-08-24":{ type:"work", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-08-25":{ type:"work", ambulance:"AMB-03", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-08-26":{ type:"work", ambulance:"AMB-01", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-08-27":{ type:"work", ambulance:"AMB-02", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-08-28":{ type:"work", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Aug31
  "2026-08-31":{ type:"work", ambulance:"AMB-01", partner:"Kumar Raj",   partnerRole:"Paramedic" },

  // ── September ─────────────────────────────────────────────────────────────
  // Wk Sep1-5
  "2026-09-01":{ type:"work", ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-09-02":{ type:"work", ambulance:"AMB-03", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-09-03":{ type:"work", ambulance:"AMB-01", partner:"Reza Malik",  partnerRole:"Driver"    },
  "2026-09-04":{ type:"work", ambulance:"AMB-02", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  // Wk Sep7-11
  "2026-09-07":{ type:"work", ambulance:"AMB-03", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-09-08":{ type:"work", ambulance:"AMB-01", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-09-09":{ type:"work", ambulance:"AMB-02", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-09-10":{ type:"work", ambulance:"AMB-03", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-09-11":{ type:"work", ambulance:"AMB-01", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Sep14-18
  "2026-09-14":{ type:"work", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-09-15":{ type:"work", ambulance:"AMB-03", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-09-16":{ type:"work", ambulance:"AMB-01", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-09-17":{ type:"leave_approved", leaveType:"Annual Leave" },
  "2026-09-18":{ type:"work", ambulance:"AMB-02", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  // Weekend
  "2026-09-19":{ type:"work", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Sep21-25
  "2026-09-21":{ type:"work", ambulance:"AMB-01", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-09-22":{ type:"work", ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-09-23":{ type:"work", ambulance:"AMB-03", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-09-24":{ type:"work", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-09-25":{ type:"leave_approved", leaveType:"Annual Leave" },
  // Wk Sep28-30
  "2026-09-28":{ type:"work", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-09-29":{ type:"work", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  "2026-09-30":{ type:"work", ambulance:"AMB-01", partner:"Daniel Tan",  partnerRole:"Driver"    },
};

// Takes the whole SCHEDULE-shaped entry, not just its `type` — real rota
// entries (see daysFromRotaMonth below) carry their OWN `time` string per
// day (a published roster's shift times aren't a fixed function of type
// the way the old all-mock data assumed), so `entry.time` wins when
// present; the hardcoded "08:00 – 18:00" only remains as a fallback for
// the mock SCHEDULE entries below, which never set `.time` themselves.
function shiftMeta(entry) {
  const type = entry?.type;
  if(type==="work")          return { label:"Shift",         time: entry.time || "08:00 – 18:00", color:C.indigo  };
  if(type==="leave_approved")return { label:"Approved Leave",time:"",             color:C.green   };
  if(type==="leave_pending") return { label:"Pending Leave", time:"",             color:C.yellow  };
  return                            { label:"Rest Day",      time:"",             color:C.muted   };
}

/* ── Real Monthly Schedule data (GET /api/rota/my) ──
   Transforms one month's published-rota response into the same
   date-keyed, SCHEDULE-shaped map the rest of this file already knows how
   to read: { "YYYY-MM-DD": { type, time, ambulance, partner, partnerRole } }.
   "ph" (public holiday) and "rest" days deliberately produce no entry —
   same "no entry = day off" convention the SCHEDULE mock uses. Real rota
   leave is always already-approved (see rotaService.getMyMonth — "L" cells
   only ever come from LeaveRequest.status==="approved"), so it only ever
   maps to "leave_approved", never "leave_pending". */
function daysFromRotaMonth(monthData) {
  const out = {};
  if (!monthData || monthData.error) return out;
  for (const d of monthData.days || []) {
    if (d.status === "work") {
      out[d.date] = {
        type: "work",
        time: `${d.shift.start} – ${d.shift.end}`,
        ambulance: d.ambulance,
        partner: d.partner?.name || null,
        partnerRole: d.partner?.role || null,
        // Real, already-published signals that the roster deviates from this
        // person's normal slot — covering = filling someone else's slot for
        // approved leave; emergency = an accepted one-off WhatsApp callout.
        // My Work Summary's "Schedule Changes" count is built from these.
        covering: !!d.covering,
        emergency: !!d.emergency,
      };
    } else if (d.status === "leave") {
      out[d.date] = { type: "leave_approved", leaveType: null };
    }
  }
  return out;
}

// Fetches the current month's published rota, and — only if it has no more
// upcoming work days left — the next month too, so "next shift" can still
// find one across a month boundary. Returns null while the first fetch is
// in flight (PaDashboardTab shows a loading state for that), or a
// SCHEDULE-shaped map once resolved (possibly empty, e.g. "not published
// yet" — every consumer already has an honest empty-state for that).
function useRealSchedule(staffId) {
  const [schedule, setSchedule] = useState(null);

  useEffect(() => {
    if (!staffId) return;
    let cancelled = false;

    async function load() {
      const now = new Date();
      const todayStr = dateKey(now.getFullYear(), now.getMonth(), now.getDate());
      const cur = await http.get(`/api/rota/my?year=${now.getFullYear()}&month=${now.getMonth() + 1}`);
      let merged = daysFromRotaMonth(cur);

      const hasUpcomingThisMonth = Object.entries(merged).some(([k, v]) => v.type === "work" && k >= todayStr);
      if (!hasUpcomingThisMonth) {
        const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const nxt = await http.get(`/api/rota/my?year=${nextMonth.getFullYear()}&month=${nextMonth.getMonth() + 1}`);
        merged = { ...merged, ...daysFromRotaMonth(nxt) };
      }

      if (!cancelled) setSchedule(merged);
    }
    load();

    return () => { cancelled = true; };
  }, [staffId]);

  return schedule;
}

/* ── Hand-drawn line icons, same visual language as App.jsx's KPI_ICONS
   (viewBox 0 0 16 16, stroke=currentColor, strokeWidth 1.5) — added here
   rather than importing more from App.jsx since these two (a location pin,
   a moon/sun pair) don't exist there yet and are only needed by the Hero
   and Next Shift Briefing. Replaces the emoji these two sections used to
   render for status dots/location/shift-type, matching the icon-only
   (no emoji) style the rest of the KPI-card-driven dashboard already uses. */
const ICON_PIN = (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 14.5s5-4.2 5-8.5a5 5 0 0 0-10 0c0 4.3 5 8.5 5 8.5z" />
    <circle cx="8" cy="6" r="1.6" />
  </svg>
);
const ICON_MOON = (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M13.5 9.5A5.8 5.8 0 0 1 6.5 2.5a6 6 0 1 0 7 7z" />
  </svg>
);
const ICON_SUN = (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="8" r="3" />
    <path d="M8 1.5v1.5M8 13v1.5M2.5 8H1M15 8h-1.5M3.5 3.5l1 1M11.5 11.5l1 1M3.5 12.5l1-1M11.5 4.5l1-1" />
  </svg>
);
const ICON_REFRESH = (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" />
    <path d="M13.5 2.5v3h-3" />
  </svg>
);
const ICON_CHECK_CIRCLE = (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="8" r="6.5" />
    <path d="M5.2 8.2l1.9 1.9 3.7-4" />
  </svg>
);
// Small solid dot — same "colored dot + tinted pill" language as
// LeaveTypeManagement/LeaveTypeTable.jsx's StatusPill, used instead of an
// emoji circle (🟢/🟣/🔴...) for every status badge in these two sections.
function StatusDot({ color }) {
  return <span style={{ width: 7, height: 7, borderRadius: "50%", background: color, flexShrink: 0 }} />;
}

/* ── Paramedic Dashboard: hero area helpers ──
   Pure presentation logic layered on top of the existing SCHEDULE/shiftMeta
   data — nothing here changes how shifts/leave are fetched or computed. */
// Same "Good morning/afternoon/evening" bucketing as StaffLeave/
// StaffLeaveTab.jsx's timeGreeting() — duplicated locally rather than
// imported (same reasoning as that file's other duplicated primitives,
// e.g. LeaveTypeTable.jsx's identityColorFor).
function heroGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

// Derives today's duty badge from whatever SCHEDULE already has for today +
// the current time of day — five states the Director-side StatusPill
// palette already covers (green/blue/purple/grey/red).
function dutyStatusFor(todayEntry) {
  if (!todayEntry) return { label: "Available for Duty", color: C.green, icon: "🟢" };
  if (todayEntry.type === "leave_approved") return { label: "On Leave", color: C.purple, icon: "🟣" };
  if (todayEntry.type === "leave_pending")  return { label: "Unavailable", color: C.red, icon: "🔴" };
  if (todayEntry.type === "work") {
    const [startStr, endStr] = shiftMeta(todayEntry).time.split(" – ");
    const toMins = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
    const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
    const onDutyNow = nowMins >= toMins(startStr) && nowMins < toMins(endStr);
    return onDutyNow ? { label: "On Duty", color: C.blue, icon: "🔵" } : { label: "Off Duty", color: C.muted, icon: "⚪" };
  }
  return { label: "Off Duty", color: C.muted, icon: "⚪" };
}

function shiftTypeLabel(timeStr) {
  const startH = Number(timeStr.split(" – ")[0].split(":")[0]);
  return (startH >= 18 || startH < 5) ? "Night Shift" : "Day Shift";
}

// A relative-day label ("Today"/"Tomorrow"/weekday name) — deliberately NOT
// a countdown ("Starts in 2 days"). Next Shift Briefing owns all next-shift
// timing detail now; the date itself already communicates when it is.
function relativeDayLabel(dateStr) {
  const today0 = new Date(); today0.setHours(0, 0, 0, 0);
  const target = new Date(dateStr + "T00:00:00");
  const diffDays = Math.round((target - today0) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  return target.toLocaleDateString("en-SG", { weekday: "long" });
}

// Supporting copy for the Hero's "Today's Status" badge — one line per
// dutyStatusFor() outcome, so the badge is never left to speak for itself.
const DUTY_STATUS_DESCRIPTIONS = {
  "Available for Duty": "You are currently available for roster assignment.",
  "On Duty":            "You are currently on duty.",
  "On Leave":            "You are on approved leave today.",
  "Unavailable":         "Your leave request for today is awaiting approval.",
  "Off Duty":            "You are off duty today.",
};

function initialsFor(name) {
  const letters = String(name || "").trim().split(/\s+/).filter(Boolean).map(w => w[0]);
  return (letters.join("").slice(0, 2) || "?").toUpperCase();
}

// Personal Status Header: identity + location on the left (with an avatar
// initial badge for a less flat, more personal first impression), today's
// duty status on the right as its own tinted sub-panel rather than plain
// text — nothing about the next shift lives here anymore (that's Next
// Shift Briefing's job) to avoid the two sections repeating the same
// date/time. Desktop = two columns; mobile stacks Greeting then Status.
function StaffDashboardHero({ staff, todayEntry }) {
  const duty = dutyStatusFor(todayEntry);
  const firstName = (staff.name || "there").split(" ")[0];

  return (
    <Card g={G.indigo} style={{ padding: "20px 24px", marginBottom: 16 }}>
      <style>{`
        .staff-hero-grid { display: grid; grid-template-columns: 1.3fr 1fr; column-gap: 24px; align-items: center; }
        @media (max-width: 860px) {
          .staff-hero-grid { grid-template-columns: 1fr; row-gap: 14px; }
        }
      `}</style>
      <div className="staff-hero-grid">
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <div style={{ width: 42, height: 42, borderRadius: "50%", background: G.indigo, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 800, flexShrink: 0, boxShadow: `0 4px 12px ${C.indigo}45` }}>
            {initialsFor(staff.name)}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 19, fontWeight: 800, color: C.text, marginBottom: 4, lineHeight: 1.2 }}>
              {heroGreeting()}, {firstName} 👋
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: C.sub, fontWeight: 600, flexWrap: "wrap" }}>
              <span>{staff.role}</span>
              <span style={{ color: C.border }}>•</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <span style={{ display: "inline-flex", color: C.muted }}>{ICON_PIN}</span>{staff.station}
              </span>
            </div>
          </div>
        </div>

        <div style={{ background: `${duty.color}09`, border: `1px solid ${duty.color}30`, borderRadius: 12, padding: "11px 14px" }}>
          <div style={{ fontSize: 10, color: C.muted, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700, marginBottom: 7 }}>Today's Status</div>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "5px 12px", borderRadius: 999, background: `${duty.color}18`, border: `1px solid ${duty.color}40`, color: duty.color, fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
            <StatusDot color={duty.color} />{duty.label}
          </span>
          <div style={{ fontSize: 11, color: C.sub, lineHeight: 1.4 }}>{DUTY_STATUS_DESCRIPTIONS[duty.label]}</div>
        </div>
      </div>
    </Card>
  );
}

/* ── Paramedic Dashboard: Next Shift Briefing helpers ──
   Pure presentation logic derived from the same SCHEDULE/shiftMeta data
   PaDashboardTab already reads — no schedule/assignment data or API calls
   are added or changed. */
// A function, not a module-scope object literal — this file imports C/G
// back from App.jsx (circular import, same as StaffLeave/StaffLeaveTab.jsx),
// so anything that reads C/G must be evaluated lazily inside a function
// body, never at module-eval time, or it hits the temporal dead zone.
function shiftStatusMeta() {
  return {
    confirmed:            { label: "Confirmed",             color: C.green,  icon: "🟢" },
    updated:              { label: "Updated",                color: C.orange, icon: "🟡" },
    pending:              { label: "Pending",                color: C.blue,   icon: "🔵" },
    replacementRequired:  { label: "Replacement Required",   color: C.red,    icon: "🔴" },
  };
}

function minusMinutes(timeStr, mins) {
  const [h, m] = timeStr.split(":").map(Number);
  let total = h * 60 + m - mins;
  if (total < 0) total += 24 * 60;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function shiftDurationHours(timeStr) {
  const [startStr, endStr] = timeStr.split(" – ");
  const toMins = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  let diff = toMins(endStr) - toMins(startStr);
  if (diff <= 0) diff += 24 * 60; // overnight shift
  return Math.round(diff / 60);
}

function AssignmentBlock({ icon, tint, value, label }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ width: 38, height: 38, borderRadius: 10, background: `${tint}16`, color: tint, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        {icon}
      </div>
      <div>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{value}</div>
        <div style={{ fontSize: 11, color: C.muted }}>{label}</div>
      </div>
    </div>
  );
}

// Label-above-value block for the briefing card's Assignment row — a
// distinct component from AssignmentBlock (which ShiftTimeline also uses)
// so this card's own small-caps-label-then-value pattern (matching its
// "Assignment"/"Report Before" section labels) doesn't change
// ShiftTimeline's look, which nobody asked to touch.
function BriefingInfoBlock({ icon, tint, value, label }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: `${tint}16`, color: tint, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 10, color: C.muted, textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 700, marginBottom: 2 }}>{label}</div>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</div>
      </div>
    </div>
  );
}

// The large featured "shift briefing" panel that replaces the two small
// Next-Shift/Assigned-Station cards — the most important section after the
// hero area. Desktop: 3 columns (Shift Timing | Assignment | Status +
// Actions); mobile: same DOM order stacked vertically via the media query
// in the injected <style> below, matching the requested Timing -> Assignment
// -> Status -> Actions order. All fields come from the existing SCHEDULE
// entry already computed by PaDashboardTab (nextShift/nextDate) plus the
// existing staff prop — no new data source.
function NextShiftBriefing({ staff, nextDate, nextShift, onReportUnavailable }) {
  const [showDetails, setShowDetails] = useState(false);

  if (!nextShift) {
    return (
      <Card g={G.indigo} style={{ padding: "18px 22px", marginBottom: 16 }}>
        <div style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700, marginBottom: 6 }}>Next Shift Briefing</div>
        <div style={{ fontSize: 13, color: C.muted }}>No upcoming shifts scheduled.</div>
      </Card>
    );
  }

  const meta        = shiftMeta(nextShift);
  const [startStr]  = meta.time.split(" – ");
  const typeLabel   = shiftTypeLabel(meta.time);
  const durationHrs = shiftDurationHours(meta.time);
  const reportBefore = minusMinutes(startStr, 15);
  const status = shiftStatusMeta().confirmed; // SCHEDULE only ever represents an already-published roster entry
  const dateLabel = new Date(nextDate + "T00:00:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "long", year: "numeric" });

  return (
    <Card g={G.indigo} style={{ padding: 0, marginBottom: 16 }}>
      <style>{`
        .briefing-assignment-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
        .briefing-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 14px; }
        .briefing-actions { display: flex; gap: 8px; }
        .briefing-btn-primary { transition: background 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease; }
        .briefing-btn-primary:hover { background: ${C.indigoDk}; transform: translateY(-1px); box-shadow: 0 6px 16px ${C.indigo}40; }
        .briefing-btn-outline { transition: background 0.15s ease, transform 0.15s ease; }
        .briefing-btn-outline:hover { background: ${C.red}0a; transform: translateY(-1px); }
        @media (max-width: 640px) {
          .briefing-assignment-grid { grid-template-columns: 1fr; gap: 12px; }
          .briefing-footer { flex-direction: column; align-items: stretch; }
          .briefing-actions { flex-direction: column; }
        }
      `}</style>

      {/* Header — status pill surfaces here so it's visible without scrolling into the timing band */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 8, padding: "13px 20px", borderBottom: `1px solid ${C.border}` }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 800, color: C.text }}>
            <span style={{ display: "inline-flex", color: C.indigo }}>{KPI_ICONS.calendar}</span>NEXT SHIFT BRIEFING
          </div>
          <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>Your upcoming assignment</div>
        </div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 999, background: `${status.color}14`, border: `1px solid ${status.color}35`, color: status.color, fontSize: 11.5, fontWeight: 700 }}>
          <StatusDot color={status.color} />{status.label}
        </span>
      </div>

      {/* Hero timing band — the single most important fact gets its own
          full-width, tinted treatment instead of sharing a column with
          everything else. */}
      <div style={{ padding: "16px 20px", background: `${C.indigo}06`, borderBottom: `1px solid ${C.border}` }}>
        <span style={{ display: "inline-block", fontSize: 10, color: C.indigo, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.07em", padding: "2px 8px", borderRadius: 5, background: `${C.indigo}14`, marginBottom: 8 }}>
          {relativeDayLabel(nextDate)}
        </span>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 12, rowGap: 3, marginBottom: 6 }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: C.text, lineHeight: 1 }}>{meta.time.replace(" – ", " - ")}</div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: C.sub, fontWeight: 700 }}>
            <span style={{ display: "inline-flex" }}>{typeLabel === "Night Shift" ? ICON_MOON : ICON_SUN}</span>{typeLabel}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: C.sub, fontWeight: 600 }}>
          <span style={{ display: "inline-flex", color: C.muted }}>{KPI_ICONS.calendar}</span>{dateLabel}
        </div>
      </div>

      {/* Assignment */}
      <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.border}` }}>
        <div style={{ fontSize: 10, color: C.muted, textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 700, marginBottom: 12 }}>Assignment</div>
        <div className="briefing-assignment-grid">
          <BriefingInfoBlock icon={KPI_ICONS.ambulance} tint={C.teal}   value={nextShift.ambulance} label="Ambulance" />
          <BriefingInfoBlock icon={ICON_PIN}             tint={C.indigo} value={staff.station}       label="Station" />
          <BriefingInfoBlock icon={KPI_ICONS.person}     tint={C.purple} value={nextShift.partner}   label={nextShift.partnerRole || "Partner"} />
        </div>
      </div>

      {/* Preparation + actions footer — report time and the two actions
          share one horizontal bar instead of stacking in a narrow column. */}
      <div className="briefing-footer" style={{ padding: "14px 20px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ display: "inline-flex", color: C.indigoDk }}>{KPI_ICONS.clock}</span>
          <div>
            <div style={{ fontSize: 10, color: C.muted, textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 700 }}>Report Before</div>
            <div style={{ fontSize: 12.5, color: C.text }}>
              <span style={{ fontWeight: 800, color: C.indigoDk }}>{reportBefore}</span>
              <span style={{ fontSize: 11, color: C.sub, fontWeight: 500 }}> · Arrive before shift start</span>
            </div>
          </div>
        </div>

        <div className="briefing-actions">
          <button className="briefing-btn-primary" onClick={() => setShowDetails(true)} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "8px 15px", borderRadius: 8, border: "none", background: C.indigo, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
            <span style={{ display: "inline-flex" }}>{KPI_ICONS.clipboard}</span>View Shift Details
          </button>
          <button className="briefing-btn-outline" onClick={onReportUnavailable} style={{ padding: "8px 15px", borderRadius: 8, border: `1px solid ${C.red}45`, background: "#fff", color: C.red, fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
            Report Unable To Attend
          </button>
        </div>
      </div>

      {showDetails && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20 }} onClick={() => setShowDetails(false)}>
          <div style={{ background: "#ffffff", border: `1px solid ${C.border}`, borderRadius: 14, padding: "26px 28px", width: 440, maxWidth: "90vw", boxShadow: "0 8px 24px rgba(0,0,0,0.16)" }} onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: C.text }}>{typeLabel}</div>
                <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{dateLabel}</div>
              </div>
              <Badge label={status.label} color={status.color} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
              {[
                ["Time", meta.time.replace(" – ", " - ")],
                ["Duration", `${durationHrs} hours`],
                ["Ambulance", nextShift.ambulance],
                ["Station", staff.station],
                ["Partner", `${nextShift.partner}${nextShift.partnerRole ? " · " + nextShift.partnerRole : ""}`],
                ["Report Before", reportBefore],
              ].map(([label, val]) => (
                <div key={label}>
                  <div style={{ fontSize: 10.5, color: C.muted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 2 }}>{label}</div>
                  <div style={{ fontSize: 13, color: C.text }}>{val}</div>
                </div>
              ))}
            </div>
            <button onClick={() => setShowDetails(false)} style={{ width: "100%", padding: "9px 20px", borderRadius: 8, background: C.cardDeep, border: `1px solid ${C.border}`, color: C.sub, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
              Close
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

/* ── Paramedic Dashboard: My Work Summary ──
   "My overall work situation" — not a second Leave Management screen.
   Leave Balance / Pending Requests were dropped because Leave Management
   already covers that ground; these four cards are workload/attendance/
   roster-stability facts instead, all real — derived in PaDashboardTab
   from the same published rota (GET /api/rota/my) Next Shift Briefing
   already fetches, no separate call:
   - Working Days / Shift Hours / completed shifts: real "work" days this
     calendar month, and their actual per-day duration.
   - Attendance Rate: worked days ÷ (worked + approved-leave days) this
     month — e.g. 24 days assigned, 2 taken as leave -> 22/24 ≈ 92%. Leave
     already baked into the published roster is the only real "missed
     attendance" signal that exists; there's no separate no-show/clock-in
     concept in this backend, so this IS the honest attendance number, not
     a proxy for one.
   - Schedule Changes: real covering/emergency-flagged work days within the
     current week — a genuine "your roster deviated from your normal slot"
     signal already in the rota response, not a fabricated count. */
// Sized to match the Operations Director dashboard's own KpiCard exactly
// (App.jsx's KpiCard: 30x30/rounded-8 icon, 14px/16px padding, value 20/800,
// label 12/600, sub 10.5/muted) — same visual weight and density as the
// Director-side KPI row, not a separate, bigger card style. `extra` (the
// optional "22 completed shifts"/"No missed shifts" line) and `onClick`
// are the only additions KpiCard itself doesn't have.
function WorkSummaryCard({ icon, tint, value, label, sub, extra, onClick }) {
  return (
    <div
      className="work-summary-card"
      onClick={onClick}
      style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, boxShadow:shadow, padding:"14px 16px", cursor:onClick?"pointer":"default" }}
    >
      <div style={{ width:30, height:30, borderRadius:8, background:`${tint}16`, color:tint, display:"flex", alignItems:"center", justifyContent:"center", marginBottom:10 }}>
        {icon}
      </div>
      <div style={{ fontSize:20, fontWeight:800, color:C.text, marginBottom:2 }}>{value}</div>
      <div style={{ fontSize:12, fontWeight:600, color:C.text, marginBottom:2 }}>{label}</div>
      <div style={{ fontSize:10.5, color:C.muted }}>{sub}</div>
      {extra && (
        <div style={{ marginTop:8 }}>
          <Badge label={extra} color={tint} />
        </div>
      )}
    </div>
  );
}

function MyWorkSummary({ workDays, shiftHours, completedShifts, leaveDaysThisMonth, attendanceRate, scheduleChanges, onNavigate }) {
  const attendanceSub = leaveDaysThisMonth === 0
    ? "No missed shifts"
    : `${leaveDaysThisMonth} day${leaveDaysThisMonth === 1 ? "" : "s"} on leave`;

  const cards = [
    { key:"workingDays",     icon:KPI_ICONS.calendar, tint:C.indigo, value:workDays,          label:"Working Days",   sub:"Scheduled this month", onClick:()=>onNavigate?.("schedule") },
    { key:"shiftHours",      icon:KPI_ICONS.clock,    tint:C.green,  value:`${shiftHours} hrs`, label:"Shift Hours",  sub:"Scheduled this month", extra:`${completedShifts} completed shift${completedShifts===1?"":"s"}`, onClick:()=>onNavigate?.("schedule") },
    { key:"attendanceRate",  icon:ICON_CHECK_CIRCLE,  tint:C.teal,   value:`${attendanceRate}%`, label:"Attendance Rate", sub:"This month", extra:attendanceSub },
    { key:"scheduleChanges", icon:ICON_REFRESH,       tint:C.muted,  value:scheduleChanges,   label:"Schedule Changes", sub:scheduleChanges===0?"No updates this week":`${scheduleChanges} update${scheduleChanges===1?"":"s"} this week`, onClick:()=>onNavigate?.("schedule") },
  ];

  return (
    <div style={{ marginBottom:20 }}>
      <style>{`
        .work-summary-card { transition: transform 0.15s ease, box-shadow 0.15s ease; }
        .work-summary-card:hover { transform: translateY(-3px); box-shadow: 0 8px 20px rgba(17,24,39,0.09); }
        .work-summary-grid { display:grid; grid-template-columns: repeat(4, 1fr); gap:14px; }
        @media (max-width: 980px) { .work-summary-grid { grid-template-columns: 1fr 1fr; } }
        @media (max-width: 560px) { .work-summary-grid { grid-template-columns: 1fr; } }
      `}</style>
      <div style={{ fontSize:15, fontWeight:800, color:C.text, marginBottom:2 }}>My Work Summary</div>
      <div style={{ fontSize:12, color:C.muted, marginBottom:14 }}>Overview of your work schedule, attendance, and recent updates.</div>
      <div className="work-summary-grid">
        {cards.map(({ key, ...c }) => <WorkSummaryCard key={key} {...c} />)}
      </div>
    </div>
  );
}

/* ── Paramedic Dashboard: Upcoming Shifts Preview ──
   A compact "quick understanding of my upcoming commitments" strip, not a
   second full schedule (Monthly Schedule already owns that) — shows only
   the next 3 shifts, each with the minimum facts not already covered by
   Next Shift Briefing (no partner/report-time repeats here). Every field
   still comes from the same `upcoming` entries PaDashboardTab already
   computes from the real published rota — no new data source.

   previewStatusFor() derives "Updated" from the same real covering/
   emergency flags daysFromRotaMonth() already attaches (a genuine "this
   shift deviates from your normal slot" signal) — everything else is an
   honest default "Confirmed", same reasoning as elsewhere in this file:
   there's no backend field for Pending/Replacement Required, so those
   two states stay defined in shiftStatusMeta() but are never fabricated
   here. */
function previewStatusFor(entry) {
  if (entry.emergency) return { ...shiftStatusMeta().updated, detail: "Added as an emergency callout." };
  if (entry.covering)  return { ...shiftStatusMeta().updated, detail: "You are covering another shift today." };
  return { ...shiftStatusMeta().confirmed, detail: null };
}

function ShiftTimelineDetailModal({ dateKey, entry, staff, onClose }) {
  const meta = shiftMeta(entry);
  const typeLabel = shiftTypeLabel(meta.time);
  const durationHrs = shiftDurationHours(meta.time);
  const [startStr] = meta.time.split(" – ");
  const reportBefore = minusMinutes(startStr, 15);
  const status = previewStatusFor(entry);
  const dateLabel = new Date(dateKey + "T00:00:00").toLocaleDateString("en-SG", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20 }} onClick={onClose}>
      <div style={{ background: "#ffffff", border: `1px solid ${C.border}`, borderRadius: 14, padding: "26px 28px", width: 440, maxWidth: "90vw", boxShadow: "0 8px 24px rgba(0,0,0,0.16)" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: C.text }}>{typeLabel}</div>
            <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{dateLabel}</div>
          </div>
          <Badge label={status.label} color={status.color} />
        </div>
        {status.detail && (
          <div style={{ display: "flex", gap: 6, alignItems: "flex-start", fontSize: 12, color: C.orange, background: `${C.orange}0c`, border: `1px solid ${C.orange}30`, borderRadius: 8, padding: "8px 10px", marginBottom: 16 }}>
            <span>⚠</span>{status.detail}
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
          {[
            ["Time", meta.time.replace(" – ", " - ")],
            ["Duration", `${durationHrs} hours`],
            ["Ambulance", entry.ambulance],
            ["Location", staff.station],
            ["Partner", `${entry.partner}${entry.partnerRole ? " · " + entry.partnerRole : ""}`],
            ["Report Before", reportBefore],
          ].map(([label, val]) => (
            <div key={label}>
              <div style={{ fontSize: 10.5, color: C.muted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 2 }}>{label}</div>
              <div style={{ fontSize: 13, color: C.text }}>{val}</div>
            </div>
          ))}
        </div>
        <button onClick={onClose} style={{ width: "100%", padding: "9px 20px", borderRadius: 8, background: C.cardDeep, border: `1px solid ${C.border}`, color: C.sub, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
          Close
        </button>
      </div>
    </div>
  );
}

// One row per shift — a real timeline (dot + connecting line), not a card.
// Date, time, shift type, ambulance, partner, and status; report time and
// station stay out (still only in Next Shift Briefing), and the full month
// lives in Monthly Schedule — this is only meant to answer "what's coming
// up, and with whom," not repeat either of those in full.
function UpcomingShiftRow({ dateKey, entry, isLast, isFirst, onOpen }) {
  const meta = shiftMeta(entry);
  const typeLabel = shiftTypeLabel(meta.time);
  const status = previewStatusFor(entry);
  const dayLabel = relativeDayLabel(dateKey);
  const dateLabel = new Date(dateKey + "T00:00:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short" });

  return (
    <div
      className="upcoming-row"
      onClick={onOpen}
      style={{
        display: "flex", gap: 14,
        paddingTop: isFirst ? 6 : 0,
        paddingBottom: (isLast ? 4 : 16) + (isFirst ? 6 : 0),
        paddingLeft: isFirst ? 8 : 0,
        paddingRight: isFirst ? 8 : 0,
        marginBottom: isLast ? 0 : 16,
        marginLeft: isFirst ? -8 : 0,
        marginRight: isFirst ? -8 : 0,
        borderBottom: isLast ? "none" : `1px solid ${C.border}`,
        background: isFirst ? `${C.indigo}07` : "transparent",
        borderRadius: isFirst ? 8 : 0,
      }}
    >
      <div style={{ width: 14, flexShrink: 0, display: "flex", justifyContent: "center", paddingTop: 4 }}>
        <span style={{ width: 10, height: 10, borderRadius: "50%", background: status.color, border: "2px solid #fff", boxShadow: `0 0 0 1px ${status.color}45`, position: "relative", zIndex: 1 }} />
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 20, rowGap: 8 }}>
        <div style={{ minWidth: 84 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: isFirst ? 800 : 700, color: isFirst ? C.indigo : C.text }}>
            {isFirst && <span style={{ width: 5, height: 5, borderRadius: "50%", background: C.indigo, flexShrink: 0 }} />}
            {dayLabel}
          </div>
          <div style={{ fontSize: 10.5, color: C.muted }}>{dateLabel}</div>
        </div>
        <div style={{ fontSize: 14.5, fontWeight: 800, color: C.indigo, minWidth: 108 }}>{meta.time.replace(" – ", " - ")}</div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, color: C.sub, fontWeight: 600, minWidth: 82 }}>
          <span style={{ display: "inline-flex" }}>{typeLabel === "Night Shift" ? ICON_MOON : ICON_SUN}</span>{typeLabel}
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: 700, color: C.text }}>
          <span style={{ display: "inline-flex", color: C.teal }}>{KPI_ICONS.ambulance}</span>{entry.ambulance}
        </div>
        {entry.partner && (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, color: C.sub }}>
            <span style={{ display: "inline-flex", color: C.purple }}>{KPI_ICONS.person}</span>{entry.partner}
          </div>
        )}
        <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 999, background: `${status.color}14`, border: `1px solid ${status.color}35`, color: status.color, fontSize: 10.5, fontWeight: 700 }}>
          <StatusDot color={status.color} />{status.label}
        </span>
      </div>
      {status.detail && (
        <div style={{ width: "100%", marginTop: -4, marginLeft: isFirst ? 36 : 28, display: "flex", gap: 5, alignItems: "flex-start", fontSize: 10.5, color: C.orange, fontWeight: 600 }}>
          <span>⚠</span>{status.detail}
        </div>
      )}
    </div>
  );
}

function ShiftTimeline({ upcoming, staff, onNavigate }) {
  const [detailEntry, setDetailEntry] = useState(null); // { dateKey, entry } | null
  const preview = upcoming.slice(0, 3);
  const exceptionCount = preview.filter(([, v]) => v.covering || v.emergency).length;
  const isStable = exceptionCount === 0;
  const statusColor = isStable ? C.green : C.orange;
  const statusLabel = isStable ? "Schedule stable" : `${exceptionCount} update${exceptionCount === 1 ? "" : "s"}`;

  return (
    <Card g={G.indigo} style={{ padding: 0, marginBottom: 20 }}>
      <style>{`
        .upcoming-row { cursor: pointer; border-radius: 8px; transition: background 0.15s ease; }
        .upcoming-row:hover { background: ${C.cardDeep}; }
        .upcoming-rows-list { position: relative; }
        .upcoming-rows-list::before { content: ""; position: absolute; left: 6px; top: 10px; bottom: 20px; width: 2px; background: ${C.border}; z-index: 0; }
      `}</style>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10, padding: "20px 24px", borderBottom: `1px solid ${C.border}` }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800, color: C.text }}>Upcoming Shifts</div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 3 }}>Your next scheduled assignments</div>
        </div>
        {preview.length > 0 && (
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: C.text }}>{preview.length} upcoming shift{preview.length === 1 ? "" : "s"}</div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, color: statusColor, fontWeight: 700, marginTop: 2 }}>
              <StatusDot color={statusColor} />{statusLabel}
            </div>
          </div>
        )}
      </div>

      <div style={{ padding: "18px 24px" }}>
        {preview.length === 0 ? (
          <div style={{ textAlign: "center", padding: "12px 0" }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: C.sub, marginBottom: 4 }}>No upcoming shifts scheduled.</div>
            <div style={{ fontSize: 12, color: C.muted }}>Your roster will appear here once assigned.</div>
          </div>
        ) : (
          <div className="upcoming-rows-list">
            {preview.map(([k, v], i) => (
              <UpcomingShiftRow key={k} dateKey={k} entry={v} isLast={i === preview.length - 1} isFirst={i === 0} onOpen={() => setDetailEntry({ dateKey: k, entry: v })} />
            ))}
          </div>
        )}
      </div>

      <div style={{ padding: "14px 24px", borderTop: `1px solid ${C.border}`, textAlign: "right" }}>
        <button onClick={() => onNavigate?.("schedule")} style={{ background: "none", border: "none", padding: 0, color: C.indigo, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
          View Monthly Schedule →
        </button>
      </div>

      {detailEntry && <ShiftTimelineDetailModal dateKey={detailEntry.dateKey} entry={detailEntry.entry} staff={staff} onClose={() => setDetailEntry(null)} />}
    </Card>
  );
}

/* ── Paramedic: Dashboard tab ── */
export default function PaDashboardTab({ staff, onReportUnavailable, onNavigateTab }) {
  const today = new Date();
  const realSchedule = useRealSchedule(staff.employeeId);

  if (realSchedule === null) {
    return <div style={{ textAlign: "center", padding: "48px 0", color: C.muted, fontSize: 13 }}>Loading your schedule…</div>;
  }

  const upcoming = Object.entries(realSchedule)
    .filter(([k,v])=> new Date(k) >= today && v.type==="work")
    .sort(([a],[b])=>a.localeCompare(b));
  const nextEntry  = upcoming[0];
  const nextShift  = nextEntry ? nextEntry[1] : null;
  const nextDate   = nextEntry ? nextEntry[0] : null;
  const todayEntry = realSchedule[dateKey(today.getFullYear(), today.getMonth(), today.getDate())];

  // My Work Summary — all real, from the same realSchedule fetched above
  // (no separate call). "This month" is a plain YYYY-MM string-prefix
  // filter, so it stays correct even when useRealSchedule also merged in
  // next month's days for the next-shift lookahead above.
  const monthPrefix = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-`;
  const thisMonthEntries = Object.entries(realSchedule).filter(([k]) => k.startsWith(monthPrefix));
  const workDays           = thisMonthEntries.filter(([,v])=>v.type==="work").length;
  const leaveDaysThisMonth = thisMonthEntries.filter(([,v])=>v.type==="leave_approved").length;
  const totalAssignedDays  = workDays + leaveDaysThisMonth;
  // Days actually worked ÷ days assigned to work before any leave was taken
  // out of that assignment — e.g. 24 assigned, 2 days' leave -> 22/24 ≈ 92%.
  // Defaults to 100% when nothing is assigned yet (an unpublished/empty
  // month isn't a missed shift).
  const attendanceRate = totalAssignedDays > 0 ? Math.round((workDays / totalAssignedDays) * 100) : 100;
  const shiftHours = thisMonthEntries
    .filter(([,v])=>v.type==="work")
    .reduce((sum,[,v])=> sum + shiftDurationHours(shiftMeta(v).time), 0);
  const completedShifts = thisMonthEntries
    .filter(([k,v])=> v.type==="work" && new Date(k) < today)
    .length;

  // Schedule Changes: real covering/emergency-flagged work days within the
  // current Mon-Sun week — a genuine "roster deviated from your normal
  // slot" signal already in the rota response.
  const dow = today.getDay();
  const weekStart = new Date(today); weekStart.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1)); weekStart.setHours(0, 0, 0, 0);
  const weekEnd = new Date(weekStart); weekEnd.setDate(weekStart.getDate() + 6);
  const scheduleChanges = Object.entries(realSchedule).filter(([k, v]) => {
    if (v.type !== "work" || !(v.covering || v.emergency)) return false;
    const d = new Date(k + "T00:00:00");
    return d >= weekStart && d <= weekEnd;
  }).length;

  return (
    <>
      <StaffDashboardHero staff={staff} todayEntry={todayEntry} />

      <NextShiftBriefing staff={staff} nextDate={nextDate} nextShift={nextShift} onReportUnavailable={onReportUnavailable} />

      <MyWorkSummary
        workDays={workDays}
        shiftHours={shiftHours}
        completedShifts={completedShifts}
        leaveDaysThisMonth={leaveDaysThisMonth}
        attendanceRate={attendanceRate}
        scheduleChanges={scheduleChanges}
        onNavigate={onNavigateTab}
      />

      <ShiftTimeline upcoming={upcoming} staff={staff} onNavigate={onNavigateTab} />
    </>
  );
}
