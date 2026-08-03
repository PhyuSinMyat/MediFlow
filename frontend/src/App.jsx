import { useState, useEffect, useRef, Fragment } from "react";
import { io } from "socket.io-client";
import http, { BASE } from "./http.js";
import { showToast } from "./toast.js";
import LeaveManagement from "./LeaveManagement/LeaveManagement.jsx";
import AvailabilityManagement from "./AvailabilityManagement/AvailabilityManagement.jsx";
import LeaveTypeManagement from "./LeaveTypeManagement/LeaveTypeManagement.jsx";
import ConflictCenter from "./ConflictCenter/ConflictCenter.jsx";
import GlobalSearch from "./GlobalSearch/GlobalSearch.jsx";
import ScheduleValidationDialog from "./MonthlySchedule/ScheduleValidationDialog.jsx";
import StaffLeaveTab from "./StaffLeave/StaffLeaveTab.jsx";
import PaDashboardTab from "./StaffDashboard/PaDashboardTab.jsx";

// Single shared socket instance. In local dev BASE is empty, so this connects
// to the page's own origin, which the Vite dev-server proxy (see
// vite.config.js) forwards to the backend, exactly like http.js's
// relative-path fetches. In production the frontend and backend are on
// different Render domains, so BASE (VITE_API_BASE_URL) points it at the
// real backend host instead.
export const socket = io(BASE || undefined, { path: "/socket.io", autoConnect: true });

/* ── Light theme: white background + indigo accents ── */
// C/G/SCard/Badge/TH/TD are exported so extracted feature modules (e.g.
// StaffLeave/StaffLeaveTab.jsx) can reuse the same hand-rolled UI kit instead
// of forking a second copy — same cross-import already used for `socket`.
export const C = {
  bg:       "#f5f5ff",
  sidebar:  "#1e1b4b",
  sidebarB: "#17144a",
  card:     "#ffffff",
  cardDeep: "#f3f4f6",
  border:   "#e5e7eb",
  indigo:   "#6366f1",
  indigoDk: "#4f46e5",
  purple:   "#8b5cf6",
  teal:     "#0d9488",
  green:    "#16a34a",
  orange:   "#ea580c",
  red:      "#dc2626",
  blue:     "#2563eb",
  yellow:   "#d97706",
  text:     "#111827",
  sub:      "#4b5563",
  muted:    "#9ca3af",
  white:    "#ffffff",
};

export const G = {
  indigo:     "linear-gradient(135deg,#6366f1,#8b5cf6)",
  indigoSoft: "linear-gradient(135deg,#818cf8,#a78bfa)",
  teal:       "linear-gradient(135deg,#0d9488,#16a34a)",
  blue:       "linear-gradient(135deg,#2563eb,#6366f1)",
  orange:     "linear-gradient(135deg,#ea580c,#dc2626)",
  heroBg:     "linear-gradient(135deg,#1e1b4b 0%,#312e81 45%,#4338ca 100%)",
};

export const shadow = "0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)";
const shadowMd = "0 4px 16px rgba(99,102,241,0.10), 0 2px 6px rgba(0,0,0,0.06)";

/* ── tiny helpers ── */
function GTop({ g }) {
  return <div style={{ position:"absolute",top:0,left:0,right:0,height:3,background:g,borderRadius:"12px 12px 0 0" }} />;
}
export function Card({ g=G.indigo, style={}, children }) {
  return (
    <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,position:"relative",overflow:"hidden",boxShadow:shadow,...style }}>
      <GTop g={g} />
      {children}
    </div>
  );
}
export function SCard({ title, sub, g=G.indigo, children }) {
  return (
    <Card g={g} style={{ padding:"22px 24px",marginBottom:20 }}>
      {title && <div style={{ fontSize:15,fontWeight:700,color:C.text,marginBottom:sub?4:14 }}>{title}</div>}
      {sub   && <div style={{ fontSize:12,color:C.muted,marginBottom:16 }}>{sub}</div>}
      {children}
    </Card>
  );
}
export function Badge({ label, color }) {
  return <span style={{ display:"inline-block",padding:"3px 10px",borderRadius:20,fontSize:11,fontWeight:600,color,background:`${color}18`,border:`1px solid ${color}40` }}>{label}</span>;
}
export const TH = { color:C.muted,fontWeight:500,fontSize:11,textTransform:"uppercase",letterSpacing:"0.06em",padding:"8px 14px",textAlign:"left",borderBottom:`1px solid ${C.border}` };
export const TD = { padding:"12px 14px",borderBottom:`1px solid ${C.border}`,color:C.sub,fontSize:13 };

/* ═══════════════════════════════
   LOGIN PAGE
   ═══════════════════════════════ */
function LoginPage({ onLogin }) {
  const [email,setEmail]=useState("");
  const [pw,setPw]=useState("");
  const [err,setErr]=useState("");
  const [loading,setLoading]=useState(false);

  async function handleLogin(overrideEmail, overridePw) {
    const useEmail = overrideEmail ?? email;
    const usePw = overridePw ?? pw;
    if(!useEmail||!usePw){ setErr("Please enter both email and password."); return; }

    setErr(""); setLoading(true);
    const res = await http.post("/api/auth/login", { email: useEmail, password: usePw });
    setLoading(false);

    if (res?.error) { setErr(res.error); return; }
    http.setToken(res.token);
    onLogin(res.user);
  }

  const inputStyle = {
    width:"100%",background:"#ffffff",border:"1.5px solid #d1d5db",
    borderRadius:8,padding:"11px 14px",color:"#111827",fontSize:14,
    outline:"none",boxSizing:"border-box",fontFamily:"'Inter','Segoe UI',sans-serif",
  };

  return (
    <div style={{ display:"flex",height:"100vh",fontFamily:"'Inter','Segoe UI',sans-serif",overflow:"hidden" }}>
      {/* LEFT — dark indigo panel */}
      <div style={{ flex:"0 0 58%",background:G.heroBg,position:"relative",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",overflow:"hidden" }}>
        <div style={{ position:"absolute",top:"-12%",right:"-8%",width:"52%",paddingBottom:"52%",borderRadius:"50%",background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.08)" }} />
        <div style={{ position:"absolute",bottom:"-18%",left:"-12%",width:"62%",paddingBottom:"62%",borderRadius:"50%",background:"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.06)" }} />
        <div style={{ position:"relative",zIndex:1,textAlign:"center",padding:"0 60px" }}>
          <div style={{ fontSize:88,fontWeight:900,color:"rgba(255,255,255,0.13)",lineHeight:1,marginBottom:22,letterSpacing:"-4px" }}>+</div>
          <div style={{ fontSize:54,fontWeight:900,color:"#ffffff",letterSpacing:"-1px",marginBottom:14 }}>EFAR</div>
          <div style={{ fontSize:16,color:"rgba(255,255,255,0.55)",lineHeight:1.65,maxWidth:300,margin:"0 auto" }}>
            Intelligent Ambulance Workforce<br />Management System
          </div>
        </div>
      </div>

      {/* RIGHT — white form panel */}
      <div style={{ flex:1,background:"#ffffff",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"48px 40px",overflowY:"auto" }}>
        <div style={{ width:"100%",maxWidth:380 }}>
          <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:36 }}>
            <div style={{ width:36,height:36,borderRadius:"50%",background:"#6366f1",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center" }}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
            </div>
            <span style={{ fontSize:18,fontWeight:700,color:"#1f2937" }}>EFAR</span>
          </div>
          <h1 style={{ fontSize:28,fontWeight:700,color:"#111827",marginBottom:6 }}>Welcome back</h1>
          <p style={{ fontSize:14,color:"#6b7280",marginBottom:28 }}>Sign in to your account to continue</p>
          {err && <div style={{ background:"#fee2e2",border:"1px solid #fca5a5",borderRadius:8,padding:"10px 14px",fontSize:12,color:"#dc2626",marginBottom:14 }}>{err}</div>}
          <div style={{ marginBottom:16 }}>
            <label style={{ fontSize:13,fontWeight:500,color:"#374151",display:"block",marginBottom:6 }}>Email Address</label>
            <input type="email" placeholder="you@efar.com.sg" value={email} onChange={e=>setEmail(e.target.value)} style={inputStyle} />
          </div>
          <div style={{ marginBottom:8 }}>
            <label style={{ fontSize:13,fontWeight:500,color:"#374151",display:"block",marginBottom:6 }}>Password</label>
            <input type="password" placeholder="••••••••" value={pw} onChange={e=>setPw(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleLogin()} style={inputStyle} />
          </div>
          <div style={{ textAlign:"right",marginBottom:26 }}>
            <span style={{ fontSize:13,color:"#6366f1",cursor:"pointer",fontWeight:500 }}>Forgot password?</span>
          </div>
          <button onClick={()=>handleLogin()} disabled={loading} style={{ width:"100%",padding:"13px",borderRadius:10,background:"#6366f1",color:"#fff",fontWeight:600,fontSize:14,border:"none",cursor:"pointer",marginBottom:16 }}>
            {loading ? "Signing in..." : "Sign In"}
          </button>

          <div style={{ borderTop:"1px solid #ececf5",paddingTop:22,display:"flex",flexDirection:"column",gap:16,alignItems:"center" }}>
            <div style={{ fontSize:11,fontWeight:700,color:"#9ca3af",letterSpacing:"0.14em",textTransform:"uppercase",textAlign:"center",width:"100%" }}>
              Quick Demo Access
            </div>
            <button
              type="button"
              onClick={() => {
                setEmail("kumar.raj@efar.com.sg"); setPw("paramedic123");
                handleLogin("kumar.raj@efar.com.sg", "paramedic123");
              }}
              disabled={loading}
              style={{ width:"100%",padding:"14px 16px",borderRadius:10,background:"#6366f1",color:"#fff",fontWeight:700,fontSize:14.5,border:"none",cursor:"pointer",boxShadow:"0 4px 14px rgba(99,102,241,0.35)" }}>
              Sign In as Paramedic / Driver
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail("director@efar.com.sg"); setPw("director123");
                handleLogin("director@efar.com.sg", "director123");
              }}
              disabled={loading}
              style={{ width:"100%",padding:"14px 16px",borderRadius:10,background:"#fff",color:"#6366f1",fontWeight:700,fontSize:14.5,border:"1.5px solid #6366f1",cursor:"pointer" }}>
              Sign In as Operations Director
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════
   DASHBOARD TABS
   ═══════════════════════════════ */
const TAB_ICONS = {
  dashboard: <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="1" width="6" height="6" rx="1"/><rect x="9" y="1" width="6" height="6" rx="1"/><rect x="1" y="9" width="6" height="6" rx="1"/><rect x="9" y="9" width="6" height="6" rx="1"/></svg>,
  scheduler: <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="3" width="14" height="12" rx="2"/><path d="M1 7h14"/><path d="M5 1v4M11 1v4"/></svg>,
  roster:    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M3 4h10M3 8h10M3 12h6"/></svg>,
  leave:     <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="1" width="10" height="14" rx="1.5"/><path d="M6 5h4M6 8h4M6 11h2"/></svg>,
  conflicts: <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2L14.5 13.5H1.5L8 2z"/><path d="M8 6.5v3"/><circle cx="8" cy="11.5" r="0.5" fill="currentColor"/></svg>,
  employees: <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="5" r="2.5"/><path d="M1 14c0-3 2-5 5-5s5 2 5 5"/><circle cx="12" cy="5" r="2"/><path d="M15 14c0-2.5-1.5-4-3-4.5"/></svg>,
  schedule:  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="3" width="14" height="12" rx="2"/><path d="M1 7h14"/><path d="M5 1v4M11 1v4"/></svg>,
  profile:   <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="8" cy="5" r="3"/><path d="M2 15c0-4 2.5-6 6-6s6 2 6 6"/></svg>,
  settings:  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="8" cy="8" r="2.5"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3.05 3.05l1.41 1.41M11.54 11.54l1.41 1.41M12.95 3.05l-1.41 1.41M4.46 11.54l-1.41 1.41"/></svg>,
};

const TABS = [
  { id:"dashboard",  label:"Dashboard" },
  { id:"scheduler",  label:"Auto Scheduler" },
  { id:"monthly",    label:"Monthly Schedule" },
  { id:"leave",      label:"Leave & Emergency" },
  { id:"leaveTypes", label:"Leave Types" },
  { id:"availability", label:"Part-Time Availability" },
  { id:"conflicts",  label:"Conflict Detection" },
  { id:"employees",  label:"Employee Database" },
];

export const KPI_ICONS = {
  people:     <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="5" r="2.5"/><path d="M1 14c0-3 2-5 5-5s5 2 5 5"/><circle cx="12" cy="5" r="2"/><path d="M15 14c0-2.5-1.5-4-3-4.5"/></svg>,
  person:     <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="8" cy="5" r="3"/><path d="M2 15c0-4 2.5-6 6-6s6 2 6 6"/></svg>,
  ambulance:  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="14" height="8" rx="1.5"/><path d="M8 6.5v3M6.5 8h3"/></svg>,
  chart:      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 14h14"/><path d="M3 14V9M7 14V4M11 14v-6"/></svg>,
  calendar:   <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="1.5" y="3" width="13" height="11" rx="1.5"/><path d="M1.5 6.5h13M5 1.5v3M11 1.5v3"/></svg>,
  clipboard:  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="2.5" width="10" height="12" rx="1.5"/><path d="M6 2.5V2a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v.5M5.5 7h5M5.5 10h5"/></svg>,
  warning:    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2L14.5 13.5H1.5L8 2z"/><path d="M8 6.5v3"/><circle cx="8" cy="11.5" r="0.5" fill="currentColor"/></svg>,
  clock:      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="8" cy="8" r="6.5"/><path d="M8 4.5V8l3 1.5"/></svg>,
};

function KpiCard({ icon, bg, fg, value, label, sub, badge, trend }) {
  return (
    <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,boxShadow:shadow,padding:"14px 16px" }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10 }}>
        <div style={{ width:30,height:30,borderRadius:8,background:bg,color:fg,display:"flex",alignItems:"center",justifyContent:"center" }}>{icon}</div>
        {badge ? <Badge label={badge.label} color={badge.color} /> : trend ? <span style={{ color:C.green,fontSize:13 }}>↗</span> : null}
      </div>
      <div style={{ fontSize:20,fontWeight:800,color:C.text,marginBottom:2 }}>{value}</div>
      <div style={{ fontSize:12,fontWeight:600,color:C.text,marginBottom:2 }}>{label}</div>
      <div style={{ fontSize:10.5,color:C.muted }}>{sub}</div>
    </div>
  );
}

// All real-data KPIs — including Schedule Coverage and Overtime Risk, which
// have no backing calculation yet and come back hardcoded — are read from
// GET /api/dashboard/summary, so every section that shows them (KPI cards,
// Schedule Health) stays in sync off one response.

function relativeTime(ts) {
  if (!ts) return "";
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 10) return "Updated just now";
  if (diffSec < 60) return `Updated ${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `Updated ${diffMin} min${diffMin === 1 ? "" : "s"} ago`;
  const diffHr = Math.round(diffMin / 60);
  return `Updated ${diffHr} hr${diffHr === 1 ? "" : "s"} ago`;
}

const HEALTH_BANDS = [
  { key:"Poor",      color:C.red },
  { key:"At Risk",   color:C.orange },
  { key:"Fair",      color:"#facc15" }, // C.yellow (#d97706) is a dark amber, reads as near-identical to At Risk's orange
  { key:"Good",      color:C.green },
  { key:"Excellent", color:C.indigo },
];

// score 0 -> 180° (left/9 o'clock), score 100 -> 0° (right/3 o'clock), via
// the top (90°) — standard-math angle with y flipped for screen coords.
function gaugeAngle(score) { return 180 - (score / 100) * 180; }
function gaugePoint(cx, cy, r, score) {
  const rad = (gaugeAngle(score) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy - r * Math.sin(rad) };
}
// Arc always runs from a lower score (left-ish) to a higher score (right-ish)
// via the top — that's a clockwise sweep in screen coordinates, so sweep-flag
// is fixed at 1; every span here is well under 180° so large-arc-flag is 0.
function describeGaugeArc(cx, cy, r, startScore, endScore) {
  const start = gaugePoint(cx, cy, r, startScore);
  const end = gaugePoint(cx, cy, r, endScore);
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

// Real SVG arcs (not a CSS conic-gradient hack) — strokeLinecap="round" gives
// clean rounded pill ends for free, and viewBox+overflow:visible means tick
// labels can never get clipped by a container edge.
function HealthGauge({ score, band }) {
  const clamped = Math.max(0, Math.min(100, score));
  const VB_W = 360, VB_H = 210, cx = 180, cy = 155;
  const RING_R = 110, RING_W = 24, GAP = 2.5; // GAP = score-units of gap at each internal seam
  const TICK_R1 = RING_R + RING_W / 2 + 6;
  const TICK_R2 = RING_R + RING_W / 2 + 14;
  const LABEL_R = RING_R + RING_W / 2 + 28;
  // Short on purpose: at score~50 the needle points nearly straight up, right
  // through the score text's column — length is capped so its worst-case tip
  // (57 = ring inner peak, 87 = score block center, 117 = needle max reach)
  // stays clear of both the ring above and the score block below it.
  const NEEDLE_LEN = 38;
  const NEEDLE_COLOR = C.sidebar; // dark navy, matches the app's own sidebar tone
  const SCORE_CENTER_Y = 87;

  const bandRanges = HEALTH_BANDS.map((b, i) => ({
    ...b,
    start: i === 0 ? 0 : i * 20 + GAP / 2,
    end: i === HEALTH_BANDS.length - 1 ? 100 : (i + 1) * 20 - GAP / 2,
  }));
  const needleTip = gaugePoint(cx, cy, NEEDLE_LEN, clamped);

  return (
    <div>
      <div style={{ position:"relative", width:"100%", maxWidth:320, margin:"0 auto" }}>
        <svg viewBox={`0 0 ${VB_W} ${VB_H}`} width="100%" style={{ display:"block", overflow:"visible" }}>
          {bandRanges.map(b => (
            <path key={b.key} d={describeGaugeArc(cx, cy, RING_R, b.start, b.end)}
              fill="none" stroke={b.color} strokeWidth={RING_W} strokeLinecap="round" />
          ))}
          {[0, 20, 40, 60, 80, 100].map(tick => {
            const p1 = gaugePoint(cx, cy, TICK_R1, tick);
            const p2 = gaugePoint(cx, cy, TICK_R2, tick);
            const lp = gaugePoint(cx, cy, LABEL_R, tick);
            return (
              <g key={tick}>
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={C.muted} strokeWidth="1.5" />
                <text x={lp.x} y={lp.y} textAnchor="middle" dominantBaseline="middle" fontSize="11" fontWeight="600" fill={C.muted}>{tick}</text>
              </g>
            );
          })}
          <line x1={cx} y1={cy} x2={needleTip.x} y2={needleTip.y} stroke={NEEDLE_COLOR} strokeWidth="4" strokeLinecap="round" />
          <circle cx={cx} cy={cy} r="11" fill={C.card} stroke={NEEDLE_COLOR} strokeWidth="4" />
        </svg>
        <div style={{ position:"absolute", left:0, right:0, top:`${(SCORE_CENTER_Y / VB_H) * 100}%`, transform:"translateY(-50%)",
          display:"flex", flexDirection:"column", alignItems:"center", gap:2 }}>
          <div style={{ fontSize:40, fontWeight:900, color:C.text, lineHeight:1 }}>{clamped}</div>
          <div style={{ fontSize:12, fontWeight:700, color:C.sub, lineHeight:1 }}>/100</div>
        </div>
      </div>
      <div style={{ display:"flex", justifyContent:"center", gap:8, flexWrap:"wrap", marginTop:16 }}>
        {HEALTH_BANDS.map(b => {
          const active = b.key === band;
          return (
            <span key={b.key} style={{ display:"flex", alignItems:"center", gap:4, fontSize:10.5, padding:active ? "3px 9px" : "3px 2px",
              borderRadius:12, background:active ? `${b.color}18` : "transparent", border:active ? `1px solid ${b.color}50` : "1px solid transparent",
              color:active ? b.color : C.muted, fontWeight:active ? 700 : 500 }}>
              <span style={{ width:7, height:7, borderRadius:"50%", background:b.color, display:"inline-block" }} />{b.key}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function UtilisationBar({ label, pct, sub, color }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div style={{ marginBottom:16 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:5 }}>
        <span style={{ fontSize:12.5, fontWeight:700, color:C.text }}>{label}</span>
        <span style={{ fontSize:12.5, fontWeight:800, color }}>{pct}%</span>
      </div>
      <div style={{ height:8, borderRadius:6, background:C.cardDeep, overflow:"hidden" }}>
        <div style={{ height:"100%", width:`${clamped}%`, borderRadius:6, background:color }} />
      </div>
      <div style={{ fontSize:10.5, color:C.muted, marginTop:4 }}>{sub}</div>
    </div>
  );
}

// Monotone cubic interpolation (same technique as d3's curveMonotoneX) — smooths
// the line without letting it overshoot past a segment's actual min/max, which a
// naive Catmull-Rom spline would do (e.g. bulging above 100% between two high points).
function monotoneSplinePath(points) {
  const n = points.length;
  if (n < 2) return "";
  if (n === 2) return `M ${points[0].x},${points[0].y} L ${points[1].x},${points[1].y}`;

  const dx = [], dy = [], d = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1].x - points[i].x);
    dy.push(points[i + 1].y - points[i].y);
    d.push(dy[i] / dx[i]);
  }

  const m = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    m[i] = d[i - 1] === 0 || d[i] === 0 || (d[i - 1] > 0) !== (d[i] > 0) ? 0 : (d[i - 1] + d[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const alpha = m[i] / d[i], beta = m[i + 1] / d[i];
    const s = alpha * alpha + beta * beta;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      m[i] = tau * alpha * d[i];
      m[i + 1] = tau * beta * d[i];
    }
  }

  let path = `M ${points[0].x},${points[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const cx1 = points[i].x + dx[i] / 3, cy1 = points[i].y + (m[i] * dx[i]) / 3;
    const cx2 = points[i + 1].x - dx[i] / 3, cy2 = points[i + 1].y - (m[i + 1] * dx[i]) / 3;
    path += ` C ${cx1.toFixed(2)},${cy1.toFixed(2)} ${cx2.toFixed(2)},${cy2.toFixed(2)} ${points[i + 1].x},${points[i + 1].y}`;
  }
  return path;
}

function WeeklyTrendChart({ data }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  if (!data?.length) return <div style={{ fontSize:11, color:C.muted, padding:"14px 0" }}>No data yet.</div>;
  const W = 280, H = 64, PAD = 8;
  const vals = data.map(d => d.coveragePct);
  const min = Math.min(...vals), max = Math.max(...vals);
  const range = max - min || 1;
  const stepX = data.length > 1 ? (W - 2 * PAD) / (data.length - 1) : 0;
  const points = data.map((d, i) => ({
    ...d,
    x: PAD + i * stepX,
    y: PAD + (1 - (d.coveragePct - min) / range) * (H - 2 * PAD),
  }));
  const pathD = monotoneSplinePath(points);
  const minIdx = vals.indexOf(min), maxIdx = vals.indexOf(max);
  const hovered = hoverIdx != null ? points[hoverIdx] : null;

  return (
    <div style={{ position:"relative" }}>
      <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ display:"block", overflow:"visible" }}>
        <path d={pathD} fill="none" stroke={C.indigo} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {hovered && <line x1={hovered.x} y1={0} x2={hovered.x} y2={H} stroke={C.border} strokeWidth="1" strokeDasharray="2 2" />}
        {points.map((p, i) => {
          const isMin = i === minIdx, isMax = i === maxIdx, isHovered = i === hoverIdx;
          const fill = isMin ? C.red : isMax ? C.green : C.indigo;
          const r = isHovered ? (isMin || isMax ? 6 : 4.5) : (isMin || isMax ? 4 : 2.5);
          return (
            <g key={p.date}>
              <circle cx={p.x} cy={p.y} r={r} fill={fill} stroke={C.card} strokeWidth={isMin || isMax || isHovered ? 1.5 : 0} />
              {/* invisible hit target, bigger than the visible dot, so hovering near a point still registers */}
              <circle cx={p.x} cy={p.y} r={11} fill="transparent"
                onMouseEnter={() => setHoverIdx(i)} onMouseLeave={() => setHoverIdx(null)} style={{ cursor:"pointer" }} />
            </g>
          );
        })}
      </svg>
      {hovered && (
        <div style={{ position:"absolute", left:`${(hovered.x / W) * 100}%`, top:`${(hovered.y / H) * 100}%`, transform:"translate(-50%, -135%)",
          background:C.text, color:"#fff", fontSize:11, fontWeight:700, padding:"4px 9px", borderRadius:6, whiteSpace:"nowrap", pointerEvents:"none", boxShadow:shadowMd, zIndex:5 }}>
          {hovered.day}: {hovered.coveragePct}%
        </div>
      )}
      <div style={{ display:"flex", justifyContent:"space-between", padding:"0 2px", marginTop:2 }}>
        {data.map((d, i) => <span key={d.date} style={{ fontSize:9.5, color:i === hoverIdx ? C.indigo : C.muted, fontWeight:i === hoverIdx ? 800 : 600 }}>{d.day}</span>)}
      </div>
    </div>
  );
}

function ScheduleHealthSection({ data, lastFetchedAt, onRefresh, refreshing }) {
  const trend = data.weeklyTrend || [];
  const vals = trend.map(t => t.coveragePct);
  const minDay = trend.find(t => t.coveragePct === Math.min(...vals));
  const maxDay = trend.find(t => t.coveragePct === Math.max(...vals));
  const monthLabel = `${ROTA_MONTHS[Number(data.date.slice(5, 7)) - 1]} ${data.date.slice(0, 4)}`;

  return (
    <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, boxShadow:shadow, padding:"22px 24px", marginTop:16 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:22, flexWrap:"wrap", gap:12 }}>
        <div>
          <div style={{ fontSize:16, fontWeight:800, color:C.text, marginBottom:4 }}>Schedule Health & Utilisation</div>
          <div style={{ fontSize:12, color:C.muted }}>Quick view of roster stability, manpower usage, and operational readiness</div>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:12 }}>
          <span style={{ fontSize:11, color:C.muted }}>{relativeTime(lastFetchedAt)}</span>
          <button onClick={onRefresh} disabled={refreshing}
            style={{ padding:"6px 14px", borderRadius:7, border:`1px solid ${C.border}`, background:"#fff", color:C.sub, fontSize:12, fontWeight:600, cursor:refreshing?"default":"pointer" }}>
            {refreshing ? "Refreshing…" : "↻ Refresh"}
          </button>
          <button disabled title="Full report view isn't built yet"
            style={{ padding:"6px 4px", border:"none", background:"transparent", color:C.muted, fontSize:12, fontWeight:600, cursor:"not-allowed" }}>
            View Full Report
          </button>
        </div>
      </div>

      <div style={{ display:"grid", gridTemplateColumns:"minmax(240px,1fr) minmax(280px,1.3fr)", gap:32 }}>
        <div>
          <div style={{ fontSize:11, fontWeight:700, color:C.muted, letterSpacing:"0.05em", marginBottom:10 }}>SCHEDULE HEALTH SCORE</div>
          <HealthGauge score={data.healthScore} band={data.healthBand} />
          <div style={{ fontSize:12.5, color:C.sub, marginTop:14, lineHeight:1.6, textAlign:"center" }}>{data.healthSummary}</div>
        </div>
        <div>
          <div style={{ fontSize:11, fontWeight:700, color:C.muted, letterSpacing:"0.05em", marginBottom:12 }}>UTILISATION ANALYTICS</div>
          <UtilisationBar label="Staff Utilisation" pct={data.attendanceRate} color={C.green}
            sub={`${data.workingToday} of ${data.totalStaff} staff active or assigned today`} />
          <UtilisationBar label="Ambulance Utilisation" pct={data.ambulanceUtilisationPct} color={C.purple}
            sub={`${data.activeAmbulances} of ${data.ambulanceFleetSize} ambulances deployed or on standby`} />
          <UtilisationBar label="Backup Readiness" pct={data.backupReadinessPct} color={C.purple}
            sub={`${data.backupStaff} backup staff available for urgent cover`} />
          <UtilisationBar label="Schedule Coverage" pct={data.scheduleCoveragePct} color={C.green}
            sub={`${monthLabel} roster coverage`} />

          <div style={{ fontSize:11, fontWeight:700, color:C.muted, letterSpacing:"0.05em", margin:"18px 0 8px" }}>7-DAY COVERAGE TREND</div>
          {trend.length > 0 && (
            <div style={{ fontSize:11, color:C.muted, marginBottom:6 }}>
              Lowest on {minDay.day} ({minDay.coveragePct}%) · Best on {maxDay.day} ({maxDay.coveragePct}%)
            </div>
          )}
          <WeeklyTrendChart data={trend} />
        </div>
      </div>
    </div>
  );
}

const AMB_STATUS_META = {
  "covered":        { label:"Covered",       color:C.green },
  "missing-medic":  { label:"Missing Medic", color:C.red },
  "missing-driver": { label:"Missing Driver",color:C.red },
  "not-scheduled":  { label:"Not Scheduled", color:C.muted },
  "backup":         { label:"Backup",        color:C.purple },
  "at-risk":        { label:"At Risk",       color:C.orange },
};

const AMB_FILTERS = [
  { key:"all",          label:"All" },
  { key:"covered",      label:"Covered" },
  { key:"understaffed", label:"Understaffed" },
  { key:"at-risk",      label:"At Risk" },
  { key:"backup",       label:"Backup" },
];

// "not-scheduled" (neither role staffed) means the ambulance just isn't
// needed today — that's not an understaffing problem, so it's excluded from
// the Understaffed bucket entirely, unlike a genuine partial crew gap.
function ambulanceMatchesFilter(row, filterKey) {
  if (filterKey === "all") return true;
  if (filterKey === "covered") return row.status === "covered";
  if (filterKey === "understaffed") return ["missing-medic", "missing-driver"].includes(row.status);
  if (filterKey === "at-risk") return row.status === "at-risk";
  if (filterKey === "backup") return row.standby;
  return true;
}

function personLabel(person) {
  return person?.working ? person.name || "Unnamed" : "Not Assigned";
}

// Reassignment ("Resolve" / "Assign Replacement" / "Review") is a real
// workflow (picking an available substitute, writing back to the roster) —
// out of scope for now, so these are placeholders that say so rather than
// silently doing nothing.
function AmbulanceCoverageSection({ coverage, lastFetchedAt, onRefresh, refreshing }) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const stats = {
    covered: coverage.filter(r => r.status === "covered").length,
    understaffed: coverage.filter(r => ["missing-medic", "missing-driver"].includes(r.status)).length,
    backup: coverage.filter(r => r.standby).length,
    atRisk: coverage.filter(r => r.status === "at-risk").length,
  };
  const immediateAction = stats.understaffed + stats.atRisk;

  const filtered = coverage
    .filter(r => ambulanceMatchesFilter(r, filter))
    .filter(r => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return [r.ambulance, r.driver?.name, r.medic?.name].some(v => (v || "").toLowerCase().includes(q));
    });

  return (
    <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, boxShadow:shadow, padding:"22px 24px", marginTop:16 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:20, flexWrap:"wrap", gap:12 }}>
        <div>
          <div style={{ fontSize:16, fontWeight:800, color:C.text, marginBottom:4 }}>Today's Ambulance Coverage</div>
          <div style={{ fontSize:12, color:C.muted }}>Live overview of ambulance crew assignments and operational readiness for today</div>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:12 }}>
          <span style={{ display:"flex", alignItems:"center", gap:5, fontSize:11.5, fontWeight:700, color:C.green }}>
            <span style={{ width:7, height:7, borderRadius:"50%", background:C.green, display:"inline-block" }} />LIVE
          </span>
          <span style={{ fontSize:11, color:C.muted }}>{relativeTime(lastFetchedAt)}</span>
          <button onClick={onRefresh} disabled={refreshing}
            style={{ padding:"6px 14px", borderRadius:7, border:`1px solid ${C.border}`, background:"#fff", color:C.sub, fontSize:12, fontWeight:600, cursor:refreshing ? "default" : "pointer" }}>
            {refreshing ? "Refreshing…" : "↻ Refresh"}
          </button>
        </div>
      </div>

      <div style={{ display:"grid", gridTemplateColumns:"repeat(4, minmax(0,1fr))", gap:12, marginBottom:18 }}>
        {[
          { value:stats.covered, label:"Fully Covered", fg:C.green },
          { value:stats.understaffed, label:"Understaffed", fg:C.yellow },
          { value:stats.backup, label:"Backup Units", fg:C.purple },
          { value:immediateAction, label:"Immediate Action", fg:C.red },
        ].map(t => (
          <div key={t.label} style={{ background:`${t.fg}12`, border:`1px solid ${t.fg}30`, borderRadius:10, padding:"14px 16px", textAlign:"center" }}>
            <div style={{ fontSize:24, fontWeight:800, color:t.fg }}>{t.value}</div>
            <div style={{ fontSize:11.5, fontWeight:600, color:C.sub }}>{t.label}</div>
          </div>
        ))}
      </div>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:10, marginBottom:14 }}>
        <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
          {AMB_FILTERS.map(f => (
            <button key={f.key} onClick={() => setFilter(f.key)}
              style={{ padding:"6px 14px", borderRadius:20, border:`1px solid ${filter === f.key ? C.indigo : C.border}`,
                background:filter === f.key ? C.indigo : "#fff", color:filter === f.key ? "#fff" : C.sub, fontSize:12, fontWeight:600, cursor:"pointer" }}>
              {f.label}
            </button>
          ))}
        </div>
        <input type="text" placeholder="Search ambulance or crew" value={search} onChange={e => setSearch(e.target.value)}
          style={{ padding:"8px 14px", borderRadius:8, border:`1px solid ${C.border}`, fontSize:12.5, minWidth:220, outline:"none" }} />
      </div>

      <div style={{ overflowX:"auto" }}>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
          <thead>
            <tr>{["Ambulance", "Shift", "Driver", "Medic / EMT / Paramedic", "Status", "Action"].map(h => <th key={h} style={TH}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={6} style={{ ...TD, textAlign:"center", color:C.muted, padding:"24px 0" }}>No ambulances match this filter.</td></tr>
            ) : filtered.map(row => {
              const meta = AMB_STATUS_META[row.status];
              const notScheduled = row.status === "not-scheduled";
              const driverOk = row.driver?.working, medicOk = row.medic?.working;
              return (
                <tr key={row.ambulance} style={notScheduled ? { opacity:0.55 } : undefined}>
                  <td style={{ ...TD, fontWeight:700, color:C.indigo }}>{row.ambulance}</td>
                  <td style={TD}>
                    {row.standby
                      ? <Badge label="Standby" color={C.muted} />
                      : <Badge label={`${row.shift.start}–${row.shift.end}`} color={C.indigo} />}
                  </td>
                  <td style={{ ...TD, color:notScheduled ? C.muted : driverOk ? C.text : C.red, fontWeight:notScheduled ? 500 : driverOk ? 500 : 600 }}>
                    {notScheduled ? "—" : personLabel(row.driver)}
                  </td>
                  <td style={{ ...TD, color:notScheduled ? C.muted : medicOk ? C.text : C.red, fontWeight:notScheduled ? 500 : medicOk ? 500 : 600 }}>
                    {notScheduled ? "—" : personLabel(row.medic)}
                  </td>
                  <td style={TD}><Badge label={meta.label} color={meta.color} /></td>
                  <td style={TD}>
                    {row.status === "missing-driver" ? (
                      <button onClick={() => showToast("Reassignment tools aren't built yet — coming soon.", "info")}
                        style={{ padding:"5px 12px", borderRadius:6, background:C.red, color:"#fff", border:"none", fontSize:11.5, fontWeight:700, cursor:"pointer" }}>
                        Assign Replacement
                      </button>
                    ) : row.status === "missing-medic" ? (
                      <button onClick={() => showToast("Reassignment tools aren't built yet — coming soon.", "info")}
                        style={{ padding:"5px 12px", borderRadius:6, background:C.orange, color:"#fff", border:"none", fontSize:11.5, fontWeight:700, cursor:"pointer" }}>
                        Resolve
                      </button>
                    ) : row.status === "at-risk" ? (
                      <button onClick={() => showToast("Conflict review flow isn't built yet — check Conflict Detection for now.", "info")}
                        style={{ padding:"5px 12px", borderRadius:6, background:C.orange, color:"#fff", border:"none", fontSize:11.5, fontWeight:700, cursor:"pointer" }}>
                        Review
                      </button>
                    ) : notScheduled ? (
                      <span style={{ color:C.muted, fontSize:12.5 }}>—</span>
                    ) : (
                      <span onClick={() => showToast("Detailed ambulance view isn't built yet.", "info")}
                        style={{ color:C.indigo, fontSize:12.5, fontWeight:600, cursor:"pointer" }}>
                        View
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Titles/descriptions/action-button wording here are presentational only —
// the actual conflict-detection rules (what counts as a conflict, how it's
// raised) live in scheduleService/rotaConflictService and aren't touched by
// this widget. This just surfaces the top 3 real open Conflict records
// (type/staff/shift1/shift2/date/severity, straight from the DB) most
// prominently. Revisit the hardcoded bits below once that logic is settled.
const CONFLICT_ALERT_ACTION = {
  High:   { label:"Find Replacement", bg:C.red },
  Medium: { label:"Resolve",          bg:C.orange },
  Low:    { label:"Review",           bg:C.cardDeep, fg:C.sub, border:C.border },
};

function ConflictAlertsSection({ conflicts, openConflictsCount, goToConflicts }) {
  return (
    <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, boxShadow:shadow, padding:"16px 18px", marginTop:14 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
        <div>
          <div style={{ fontSize:15, fontWeight:800, color:C.text, marginBottom:3 }}>Smart Conflict Alerts</div>
          <div style={{ fontSize:11.5, color:C.muted }}>Highest-priority roster issues requiring action today</div>
        </div>
        <Badge label={`${openConflictsCount} Active`} color={openConflictsCount > 0 ? C.red : C.green} />
      </div>

      {conflicts.length === 0 ? (
        <div style={{ textAlign:"center", padding:"22px 0", color:C.muted, fontSize:12.5 }}>No active conflicts — schedule looks clean.</div>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
          {conflicts.map(c => {
            const sevColor = SEVERITY_COLOR[c.severity] || C.muted;
            const action = CONFLICT_ALERT_ACTION[c.severity] || CONFLICT_ALERT_ACTION.Low;
            const tags = [c.shift1, c.shift2, c.date === new Date().toISOString().slice(0, 10) ? "Today" : c.date].filter(Boolean);
            return (
              <div key={c.id} style={{ display:"flex", alignItems:"center", gap:11, padding:"10px 13px", borderRadius:9,
                border:`1px solid ${C.border}`, borderLeft:`4px solid ${sevColor}` }}>
                <span style={{ color:sevColor, flexShrink:0 }}>{c.severity === "High" ? KPI_ICONS.warning : KPI_ICONS.clock}</span>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:7, marginBottom:3, flexWrap:"wrap" }}>
                    <Badge label={c.severity?.toUpperCase() || "LOW"} color={sevColor} />
                    <span style={{ fontSize:12.5, fontWeight:700, color:C.text }}>{c.type}</span>
                  </div>
                  <div style={{ fontSize:11, color:C.sub, marginBottom:4 }}>{c.staff}</div>
                  <div style={{ display:"flex", gap:5, flexWrap:"wrap" }}>
                    {tags.map((t, i) => (
                      <span key={i} style={{ padding:"1.5px 6px", borderRadius:5, background:C.cardDeep, color:C.muted, fontSize:10, fontWeight:600 }}>{t}</span>
                    ))}
                  </div>
                </div>
                <button onClick={() => showToast("Conflict resolution isn't built yet — check Conflict Detection for now.", "info")}
                  style={{ padding:"5px 12px", borderRadius:6, border:action.border ? `1px solid ${action.border}` : "none",
                    background:action.bg, color:action.fg || "#fff", fontSize:11, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap", flexShrink:0 }}>
                  {action.label}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:12, paddingTop:10, borderTop:`1px solid ${C.border}` }}>
        <span style={{ fontSize:11, color:C.muted }}>
          {openConflictsCount > conflicts.length ? `Showing top ${conflicts.length} urgent conflicts` : `Showing all ${conflicts.length} conflict${conflicts.length === 1 ? "" : "s"}`}
        </span>
        <span onClick={goToConflicts} style={{ fontSize:12, fontWeight:600, color:C.indigo, cursor:"pointer" }}>View All Conflicts →</span>
      </div>
    </div>
  );
}

function initials(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || name[0].toUpperCase();
}

// Each card's badge is a function of its own count — "backup" and "leave"
// flip meaning depending on whether that's good or bad news for staffing.
const WORKFORCE_CARD_STYLE = {
  "on-duty": {
    fg:C.green, icon:KPI_ICONS.person,
    badge:() => ({ label:"ACTIVE", color:C.green }),
    emptyText:"No staff on duty right now",
  },
  "backup": {
    fg:C.purple, icon:KPI_ICONS.people,
    badge:(n) => n === 0 ? { label:"LOW COVERAGE", color:C.red } : { label:"AVAILABLE", color:C.purple },
    emptyText:"No backup staff available today",
    warnWhenEmpty:"Backup coverage is low",
  },
  "leave": {
    fg:C.orange, icon:KPI_ICONS.calendar,
    badge:(n) => n === 0 ? { label:"CLEAR", color:C.green } : { label:"LEAVE ACTIVE", color:C.orange },
    emptyText:"No staff on leave today",
  },
  "off-day": {
    fg:C.muted, icon:KPI_ICONS.clock,
    badge:() => ({ label:"RESTING", color:C.muted }),
    emptyText:"No one is off today",
  },
};

function WorkforceCard({ category }) {
  const [expanded, setExpanded] = useState(false);
  const style = WORKFORCE_CARD_STYLE[category.key];
  const count = category.staff.length;
  const visible = expanded ? category.staff : category.staff.slice(0, 2);
  const remaining = count - visible.length;
  const badge = style.badge(count);

  return (
    <div className="wf-card" style={{ background:`${style.fg}0a`, border:`1px solid ${style.fg}30`, borderRadius:11, padding:11,
      display:"flex", flexDirection:"column", minHeight:202 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:9 }}>
        <div style={{ width:28, height:28, borderRadius:9, background:style.fg, color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", boxShadow:`0 3px 8px ${style.fg}45` }}>
          {style.icon}
        </div>
        <Badge label={badge.label} color={badge.color} />
      </div>
      <div style={{ fontSize:21, fontWeight:800, color:C.text, marginBottom:1 }}>{count}</div>
      <div style={{ fontSize:11.5, fontWeight:700, color:C.text, marginBottom:1 }}>{category.label}</div>
      <div style={{ fontSize:9.5, color:C.muted, marginBottom:9 }}>{category.sub}</div>

      <div style={{ display:"flex", flexDirection:"column", gap:5, flex:1 }}>
        {count === 0 ? (
          <div style={{ textAlign:"center", padding:"12px 8px", background:C.card, borderRadius:8, border:`1px dashed ${style.fg}40` }}>
            <div style={{ fontSize:10, color:C.muted }}>{style.emptyText}</div>
            {style.warnWhenEmpty && (
              <div style={{ fontSize:9.5, fontWeight:700, color:C.red, marginTop:4 }}>⚠ {style.warnWhenEmpty}</div>
            )}
          </div>
        ) : visible.map(p => (
          <div key={p.staffId} style={{ display:"flex", alignItems:"center", gap:7, background:C.card, borderRadius:7, padding:"5px 8px", border:`1px solid ${C.border}` }}>
            <div style={{ width:20, height:20, borderRadius:"50%", background:style.fg, color:"#fff", fontSize:9, fontWeight:700, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
              {initials(p.name)}
            </div>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:10.5, fontWeight:700, color:C.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{p.name}</div>
              <div style={{ fontSize:9, color:C.muted }}>{p.role} · {p.context}</div>
            </div>
          </div>
        ))}
      </div>

      {count > 2 && (
        <div onClick={() => setExpanded(e => !e)} style={{ fontSize:9.5, fontWeight:700, color:style.fg, cursor:"pointer", marginTop:8 }}>
          {expanded ? "Show less ↑" : `+${remaining} more · View all`}
        </div>
      )}
    </div>
  );
}

function WorkforceAvailabilitySection({ categories, lastFetchedAt, onRefresh, refreshing }) {
  const backupCount = categories.find(c => c.key === "backup")?.staff.length || 0;
  const leaveCount = categories.find(c => c.key === "leave")?.staff.length || 0;
  const totalStaff = categories.reduce((sum, c) => sum + c.staff.length, 0);
  const lowBackup = backupCount === 0;

  return (
    <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, boxShadow:shadow, padding:"14px 16px", marginTop:14 }}>
      <style>{`
        .wf-grid { display:grid; grid-template-columns:repeat(4, minmax(0,1fr)); gap:10px; }
        .wf-card { transition:box-shadow 0.15s ease, transform 0.15s ease; }
        .wf-card:hover { box-shadow:0 8px 20px rgba(17,24,39,0.09); transform:translateY(-2px); }
        @media (max-width:900px) { .wf-grid { grid-template-columns:repeat(2, minmax(0,1fr)); } }
        @media (max-width:520px) { .wf-grid { grid-template-columns:1fr; } }
      `}</style>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:11, flexWrap:"wrap", gap:10 }}>
        <div>
          <div style={{ fontSize:14.5, fontWeight:800, color:C.text, marginBottom:2 }}>Workforce Availability Board</div>
          <div style={{ fontSize:11, color:C.muted }}>Live staff availability for today's roster and backup coverage</div>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <span style={{ fontSize:10.5, color:C.muted }}>{relativeTime(lastFetchedAt)}</span>
          <button onClick={onRefresh} disabled={refreshing}
            style={{ padding:"5px 12px", borderRadius:7, border:`1px solid ${C.border}`, background:"#fff", color:C.sub, fontSize:11.5, fontWeight:600, cursor:refreshing ? "default" : "pointer" }}>
            {refreshing ? "Refreshing…" : "↻ Refresh"}
          </button>
        </div>
      </div>

      {lowBackup && (
        <div style={{ display:"flex", alignItems:"center", gap:7, background:`${C.red}0d`, border:`1px solid ${C.red}30`, borderRadius:8,
          padding:"7px 11px", marginBottom:11, fontSize:11, color:C.red, fontWeight:600 }}>
          <span>⚠</span> Backup coverage is low today. Consider assigning at least 1 standby staff.
        </div>
      )}

      <div className="wf-grid">
        {categories.map(cat => <WorkforceCard key={cat.key} category={cat} />)}
      </div>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:12, paddingTop:10, borderTop:`1px solid ${C.border}`, flexWrap:"wrap", gap:8 }}>
        <div style={{ display:"flex", gap:15, flexWrap:"wrap", alignItems:"center" }}>
          <span style={{ display:"flex", alignItems:"center", gap:4, fontSize:11, fontWeight:700, color:lowBackup ? C.red : C.purple }}>
            {KPI_ICONS.people} Backup Available: {backupCount}
          </span>
          <span style={{ display:"flex", alignItems:"center", gap:4, fontSize:11, fontWeight:600, color:C.sub }}>
            {KPI_ICONS.calendar} Unavailable Staff: {leaveCount}
          </span>
          {lowBackup && <span style={{ fontSize:10.5, fontWeight:600, color:C.red }}>· Backup coverage needs review</span>}
        </div>
        <span style={{ fontSize:11, color:C.muted, fontWeight:600 }}>Total Staff: {totalStaff}</span>
      </div>
    </div>
  );
}

function DashboardTab({ goToConflicts }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState("");
  const [lastFetchedAt, setLastFetchedAt] = useState(null);
  const [, forceTick] = useState(0);

  function load({ isRefresh = false } = {}) {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    http.get("/api/dashboard/summary").then(res => {
      if (res?.error) { setErr(res.error); setLoading(false); setRefreshing(false); return; }
      setData(res); setErr(""); setLoading(false); setRefreshing(false); setLastFetchedAt(Date.now());
    }).catch(() => { setErr("Could not load dashboard data."); setLoading(false); setRefreshing(false); });
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    socket.on("conflicts:updated", load);
    socket.on("schedule:updated", load);
    socket.on("emergency:updated", load);
    return () => {
      socket.off("conflicts:updated", load);
      socket.off("schedule:updated", load);
      socket.off("emergency:updated", load);
    };
  }, []);
  // Keeps "Updated X mins ago" ticking forward without needing a re-fetch.
  useEffect(() => {
    const id = setInterval(() => forceTick(t => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  if (loading) return <div style={{ textAlign:"center",padding:"48px 0",color:C.muted,fontSize:13 }}>Loading dashboard…</div>;
  if (err) return <div style={{ textAlign:"center",padding:"48px 0",color:C.red,fontSize:13 }}>{err}</div>;

  const reserveAmbulances = data.ambulanceFleetSize - data.activeAmbulances;
  const monthLabel = `${ROTA_MONTHS[Number(data.date.slice(5, 7)) - 1]} ${data.date.slice(0, 4)}`;

  const cards = [
    { icon:KPI_ICONS.people,    bg:`${C.indigo}18`, fg:C.indigo, value:data.totalStaff, label:"Total Staff", sub:"Paramedics, Drivers & EMTs", trend:true },
    { icon:KPI_ICONS.person,    bg:`${C.green}18`,  fg:C.green,  value:data.workingToday, label:"Working Today", sub:`${data.attendanceRate}% attendance rate`, trend:true },
    { icon:KPI_ICONS.ambulance, bg:`${C.teal}18`,   fg:C.teal,   value:`${data.activeAmbulances} / ${data.ambulanceFleetSize}`, label:"Active Ambulances", sub:`${data.activeAmbulances} deployed · ${reserveAmbulances} in reserve`, badge:{label:"LIVE",color:C.teal} },
    { icon:KPI_ICONS.chart,     bg:`${C.purple}18`, fg:C.purple, value:`${data.scheduleCoveragePct}%`, label:"Schedule Coverage", sub:`${monthLabel} roster coverage`, trend:true },
    { icon:KPI_ICONS.calendar,  bg:`${C.orange}18`, fg:C.orange, value:data.staffOnLeaveToday, label:"Staff On Leave", sub:"Approved leave active today", badge:{label:"ACTIVE",color:C.orange} },
    { icon:KPI_ICONS.clipboard, bg:`${C.purple}18`, fg:C.purple, value:data.pendingLeaveRequests, label:"Leave Requests", sub:"Pending Approval", badge:{label:"REVIEW",color:C.purple} },
    { icon:KPI_ICONS.warning,   bg:`${C.red}18`,    fg:C.red,    value:data.openConflicts, label:"Coverage Conflicts", sub:"Require action today", badge:{label:"ACTION",color:C.red} },
    { icon:KPI_ICONS.clock,     bg:`${C.orange}18`, fg:C.orange, value:data.overtimeRiskCount, label:"Overtime Risk", sub:"Exceeds 12 hr / rest rule", badge:{label:"REVIEW",color:C.orange} },
  ];

  return (
    <>
      <div style={{ display:"grid",gridTemplateColumns:"repeat(4, minmax(0,1fr))",gap:12 }}>
        {cards.map((c,i) => <KpiCard key={i} {...c} />)}
      </div>
      <ScheduleHealthSection data={data} lastFetchedAt={lastFetchedAt} onRefresh={() => load({ isRefresh:true })} refreshing={refreshing} />
      <AmbulanceCoverageSection coverage={data.ambulanceCoverage} lastFetchedAt={lastFetchedAt} onRefresh={() => load({ isRefresh:true })} refreshing={refreshing} />
      <ConflictAlertsSection conflicts={data.topConflicts} openConflictsCount={data.openConflicts} goToConflicts={goToConflicts} />
      <WorkforceAvailabilitySection categories={data.workforceAvailability} lastFetchedAt={lastFetchedAt} onRefresh={() => load({ isRefresh:true })} refreshing={refreshing} />
    </>
  );
}
/* ═══════════════════════════════
   AUTO SCHEDULER (Ops Director) — generates the monthly rota via /api/rota
   ═══════════════════════════════ */
const ROTA_MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

// The rest-day picker shows the two weeks around a worked weekend as a 12-day
// strip, each day carrying its OFFSET from the worked Saturday:
//   Mon Tue Wed Thu Fri  [Sat Sun]  Mon Tue Wed Thu Fri
//   -5  -4  -3  -2  -1    0   +1     +2  +3  +4  +5  +6
// Sat (0) and Sun (+1) are always worked. Clicking any other day toggles it as
// a rest day (offset). Default rest days = Thursday + Friday before the
// weekend (-2, -1) — both fall in the SAME week as the worked Sat/Sun, so
// that week nets 5 working days (50h) instead of structurally breaching
// the weekly hour cap (see restPolicyService.js's DEFAULT_REST_OFFSETS).
const REST_STRIP = [
  { off:-5, letter:"M" }, { off:-4, letter:"T" }, { off:-3, letter:"W" }, { off:-2, letter:"T" }, { off:-1, letter:"F" },
  { off:0, letter:"S", work:true }, { off:1, letter:"S", work:true },
  { off:2, letter:"M" }, { off:3, letter:"T" }, { off:4, letter:"W" }, { off:5, letter:"T" }, { off:6, letter:"F" },
];
const REST_WEEKDAY_NAME = { 1:"Monday", 2:"Tuesday", 3:"Wednesday", 4:"Thursday", 5:"Friday" };
function offsetLabelClient(off) {
  const wd = off < 0 ? 6 + off : off - 1;
  return `${REST_WEEKDAY_NAME[wd] || "Day"} (${off < 0 ? "before" : "after"} weekend)`;
}

// Visual weekend rest-day picker (the 12-day strip). Selected rest days are
// purple; the weekend is pinned as WORK and can't be toggled.
function RestDayPicker({ offsets, onToggle, disabled }) {
  return (
    <div>
      <div style={{ display:"flex",gap:6,marginBottom:5,fontSize:9,color:C.muted,fontWeight:700,letterSpacing:"0.03em" }}>
        <span style={{ width:38*5+6*4,textAlign:"center" }}>◄ WEEK BEFORE</span>
        <span style={{ width:38*2+6,textAlign:"center",color:C.indigo }}>WEEKEND</span>
        <span style={{ width:38*5+6*4,textAlign:"center" }}>WEEK AFTER ►</span>
      </div>
      <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
        {REST_STRIP.map(({ off,letter,work })=>{
          const selected = offsets.includes(off);
          const border = work ? C.indigo : selected ? C.purple : C.border;
          const bg = work ? C.indigo : selected ? C.purple : "#fff";
          const fg = (work || selected) ? "#fff" : C.sub;
          return (
            <div key={off} onClick={()=>{ if(!disabled && !work) onToggle(off); }}
              title={work ? "Weekend — always worked" : offsetLabelClient(off)}
              style={{ width:38,height:48,borderRadius:9,border:`1.5px solid ${border}`,background:bg,color:fg,
                display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
                cursor:(disabled||work)?"default":"pointer",opacity:(disabled&&!work)?0.5:1,userSelect:"none",transition:"all 0.1s" }}>
              <div style={{ fontSize:15,fontWeight:800 }}>{letter}</div>
              <div style={{ fontSize:7,fontWeight:800,marginTop:1,letterSpacing:"0.02em" }}>{work?"WORK":selected?"OFF":""}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Visible pipeline of what the backend is actually doing during generation —
// reading staff + approved leave from MongoDB, applying the rotation rules.
const GEN_STEPS = [
  "Reading staff database (Drivers & Paramedics)…",
  "Loading approved leave requests from database…",
  "Applying 4-group weekend rotation (ISO weeks)…",
  "Applying the configured weekend rest days…",
  "Fetching & allocating public holidays automatically…",
  "Applying standby (D9) holiday & leave-cover rules…",
  "Saving draft rota to database…",
];

function SchedulerTab({ goToMonthly }) {
  const now = new Date();
  const [year,setYear]   = useState(now.getFullYear());
  const [month,setMonth] = useState(now.getMonth()+1); // 1-12
  const [running,setRunning] = useState(false);
  const [stepIdx,setStepIdx] = useState(-1);
  const [result,setResult]   = useState(null);
  const [restOffsets,setRestOffsets] = useState([-2,-1]);      // rest-day offsets for the chosen month (default Thu+Fri before the weekend — see restPolicyService.js's DEFAULT_REST_OFFSETS)
  const [restApplicable,setRestApplicable] = useState(null);   // saved policy governing that month
  const [restNextEditable,setRestNextEditable] = useState(null); // "YYYY-MM" — earliest editable month

  const monthKey = `${year}-${String(month).padStart(2,"0")}`;
  const restLocked = restNextEditable && monthKey < restNextEditable; // current/past months can't change rest days

  // Load the rest-day rule that governs the chosen month, and pre-fill the
  // picker with it (so it shows the real saved days, or the default).
  useEffect(() => {
    http.get(`/api/rota/rest-policy?year=${year}&month=${month}`).then(res=>{
      if (!res || res.error) return;
      setRestApplicable(res.applicable || null);
      setRestNextEditable(res.nextEditableMonth || null);
      setRestOffsets(res.applicable?.offsets?.length ? res.applicable.offsets : [-2,-1]);
    }).catch(()=>{});
  }, [year, month]);

  function toggleRestOff(off) {
    setRestOffsets(prev => (prev.includes(off) ? prev.filter(o=>o!==off) : [...prev, off]).sort((a,b)=>a-b));
  }

  // Default to the next month that still needs scheduling: start at the current
  // month and skip forward over any that are already fully published, so once
  // you've published a month, reopening this tab lands on the next one.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let y = now.getFullYear(), m = now.getMonth()+1;
      for (let i = 0; i < 12; i++) {
        const [d,p] = await Promise.all([
          http.get(`/api/rota?year=${y}&month=${m}&role=Driver`),
          http.get(`/api/rota?year=${y}&month=${m}&role=Paramedic`),
        ]);
        const published = d && !d.error && p && !p.error && d.status==="published" && p.status==="published";
        if (!published) break;
        if (m === 12) { m = 1; y++; } else m++;
      }
      if (!cancelled) { setYear(y); setMonth(m); }
    })();
    return () => { cancelled = true; };
  }, []);

  async function generate() {
    setRunning(true); setResult(null); setStepIdx(0);

    // If the rest days were changed (and this month is editable), save that
    // policy first so the generated schedule actually uses it.
    if (!restLocked && restOffsets.length) {
      const saved = restApplicable?.offsets || [];
      const changed = JSON.stringify([...saved].sort((a,b)=>a-b)) !== JSON.stringify([...restOffsets].sort((a,b)=>a-b));
      if (changed) {
        const r = await http.put("/api/rota/rest-policy", { effectiveFrom: monthKey, offsets: restOffsets });
        if (r?.error) { showToast(r.error, "error"); setRunning(false); setStepIdx(-1); return; }
        setRestApplicable({ offsets: restOffsets });
      }
    }

    // Walk through the pipeline steps at a readable pace, and make sure the
    // full animation plays out even if the server responds almost instantly.
    const STEP_MS = 950;
    const started = Date.now();
    const timer = setInterval(()=>setStepIdx(i=>Math.min(i+1, GEN_STEPS.length-1)), STEP_MS);
    const res = await http.post("/api/rota/generate", { year, month });

    const minDuration = GEN_STEPS.length * STEP_MS;
    const elapsed = Date.now() - started;
    if (elapsed < minDuration) await new Promise(r=>setTimeout(r, minDuration - elapsed));

    clearInterval(timer);
    setStepIdx(GEN_STEPS.length-1);
    setTimeout(()=>{
      setRunning(false); setStepIdx(-1);
      if (res?.error) { showToast(res.error, "error"); return; }
      setResult(res);
      showToast(`Draft schedule generated for ${ROTA_MONTHS[month-1]} ${year}.`, "success");
    }, 500);
  }

  const mappedCount = (rota) => Object.keys(rota?.slotMap||{}).length;
  const leaveDays   = (rota) => Object.values(rota?.summary||{}).reduce((a,s)=>a+(s.leaveDays||0),0);

  return (
    <>
      <SCard title="🗓 Generate Monthly Schedule" g={G.indigo}
        sub="Generates the full month for Drivers and Paramedics using the 4-group weekend rotation, public-holiday allocation and approved-leave data — saved as a DRAFT until you publish it.">
        {/* 1 — pick the month + year to schedule */}
        <div style={{ display:"flex",gap:12,alignItems:"flex-end",flexWrap:"wrap",marginBottom:16 }}>
          <div>
            <div style={{ fontSize:11,fontWeight:600,color:C.muted,marginBottom:4 }}>MONTH</div>
            <select value={month} onChange={e=>setMonth(+e.target.value)} disabled={running}
              style={{ padding:"9px 12px",borderRadius:8,border:`1px solid ${C.border}`,fontSize:13,background:"#fff" }}>
              {ROTA_MONTHS.map((m,i)=><option key={m} value={i+1}>{m}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize:11,fontWeight:600,color:C.muted,marginBottom:4 }}>YEAR</div>
            <select value={year} onChange={e=>setYear(+e.target.value)} disabled={running}
              style={{ padding:"9px 12px",borderRadius:8,border:`1px solid ${C.border}`,fontSize:13,background:"#fff" }}>
              {[now.getFullYear(),now.getFullYear()+1].map(y=><option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>

        {/* 2 — the weekend rest days that will apply to this month */}
        <div style={{ borderRadius:10,border:`1px solid ${C.border}`,background:C.cardDeep,padding:"14px 16px",marginBottom:16 }}>
          <div style={{ fontSize:11.5,fontWeight:700,color:C.sub,marginBottom:4 }}>🛌 WEEKEND REST DAYS FOR {ROTA_MONTHS[month-1].toUpperCase()} {year}</div>
          <div style={{ fontSize:11.5,color:C.muted,marginBottom:12,lineHeight:1.5 }}>
            A crew works the <strong style={{ color:C.indigo }}>weekend (Sat + Sun)</strong>. Click the days
            around it to give them off — they turn <strong style={{ color:C.purple }}>purple</strong>. By default
            it's the Thursday + Friday before the weekend. Change them here before generating, or leave the default.
          </div>
          <RestDayPicker offsets={restOffsets} onToggle={toggleRestOff} disabled={running||restLocked} />
          <div style={{ fontSize:11,color:C.sub,marginTop:9 }}>
            → Weekend crews work Sat &amp; Sun, then get off: <strong style={{ color:C.purple }}>{restOffsets.length ? restOffsets.map(offsetLabelClient).join(", ") : "no days selected"}</strong>
          </div>
          {restLocked && (
            <div style={{ fontSize:11.5,color:C.muted,marginTop:10 }}>
              🔒 {ROTA_MONTHS[month-1]} {year} has already started, so its rest days are locked. Pick a future month to change them.
            </div>
          )}
        </div>

        {/* 3 — generate */}
        <div style={{ marginBottom:18 }}>
          <button onClick={generate} disabled={running}
            style={{ padding:"11px 28px",borderRadius:8,border:"none",background:running?C.muted:C.indigo,color:"#fff",fontWeight:700,fontSize:13.5,cursor:running?"default":"pointer" }}>
            {running ? "Generating…" : "⚡ Generate Schedule"}
          </button>
        </div>

        {running && (
          <div style={{ borderRadius:10,border:`1px solid ${C.indigo}30`,background:`${C.indigo}06`,padding:"14px 18px" }}>
            {GEN_STEPS.map((s,i)=>(
              <div key={s} style={{ display:"flex",alignItems:"center",gap:9,padding:"4px 0",fontSize:12.5,
                color:i<stepIdx?C.green:i===stepIdx?C.indigo:C.muted,fontWeight:i===stepIdx?700:500,opacity:i>stepIdx?0.45:1 }}>
                <span style={{ width:16,textAlign:"center" }}>{i<stepIdx?"✓":i===stepIdx?"◌":"·"}</span>{s}
              </div>
            ))}
          </div>
        )}

        {result && (
          <div style={{ borderRadius:10,border:`1px solid ${C.green}40`,background:`${C.green}08`,padding:"16px 18px" }}>
            <div style={{ fontSize:14,fontWeight:800,color:C.green,marginBottom:10 }}>
              ✅ Draft generated for {ROTA_MONTHS[month-1]} {year}
            </div>
            <div style={{ display:"flex",gap:20,flexWrap:"wrap",marginBottom:14 }}>
              {[["Drivers mapped to slots", mappedCount(result.driver)],
                ["Paramedics mapped to slots", mappedCount(result.paramedic)],
                ["Days in roster", result.driver?.roster?.length||0],
                ["Approved-leave days applied", leaveDays(result.driver)+leaveDays(result.paramedic)]].map(([l,v])=>(
                <div key={l}>
                  <div style={{ fontSize:20,fontWeight:800,color:C.text }}>{v}</div>
                  <div style={{ fontSize:11,color:C.muted }}>{l}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize:12,color:C.sub,marginBottom:12 }}>
              Status: <strong style={{ color:"#d97706" }}>DRAFT — not visible to staff.</strong> Review it in Monthly Schedule, edit if needed, then publish.
            </div>
            <button onClick={goToMonthly}
              style={{ padding:"9px 20px",borderRadius:8,border:"none",background:C.indigo,color:"#fff",fontWeight:700,fontSize:13,cursor:"pointer" }}>
              Review in Monthly Schedule →
            </button>
          </div>
        )}
      </SCard>
    </>
  );
}

/* ═══════════════════════════════
   MONTHLY SCHEDULE (Ops Director) — review, edit, publish
   ═══════════════════════════════ */
const CELL_STYLES = {
  "W":  { label:"W",   bg:"#6366f1", fg:"#fff",    title:"Working" },
  "PH": { label:"PH",  bg:"#0d9488", fg:"#fff",    title:"Public Holiday (off)" },
  "L":  { label:"L",   bg:"#16a34a", fg:"#fff",    title:"Approved Leave" },
  "":   { label:"—",   bg:"#f3f4f6", fg:"#9ca3af", title:"Rest day" },
};
const CELL_CYCLE = ["W","","PH","L"];

function DirectorMonthlyTab({ goToConflicts }) {
  const now = new Date();
  const [year,setYear]   = useState(now.getFullYear());
  const [month,setMonth] = useState(now.getMonth()+1);
  const [view,setView]   = useState("calendar"); // "calendar" = combined Driver+Paramedic | "grid" = per-role, editable
  const [role,setRole]   = useState("Driver");   // which role the grid view shows/edits
  const [rotas,setRotas] = useState(null);       // { Driver: rota|null, Paramedic: rota|null }
  const [err,setErr]     = useState(null);
  const [selDay,setSelDay] = useState(null);     // "YYYY-MM-DD" selected in the calendar
  const [editMode,setEditMode] = useState(false);
  const [editSnapshot,setEditSnapshot] = useState(null); // rotas captured when edit mode began, for Discard
  const [discarding,setDiscarding] = useState(false);
  const [validationOpen,setValidationOpen] = useState(false);
  const [scanning,setScanning] = useState(false);
  const [staffList,setStaffList] = useState([]);
  const [shiftOverride,setShiftOverride] = useState(null); // { date, slot } | null
  const [overrideStaffId,setOverrideStaffId] = useState("");
  const [conflicts,setConflicts] = useState([]);
  const [conflictDrawer,setConflictDrawer] = useState(null); // conflict object shown in the schedule-side drawer, or null
  const [drawerRecs,setDrawerRecs] = useState([]);
  const [drawerLoading,setDrawerLoading] = useState(false);
  const [drawerResolving,setDrawerResolving] = useState(false);
  const [restOpen,setRestOpen] = useState(false);              // Rest-day policy modal
  const [restApplicable,setRestApplicable] = useState(null);   // policy currently governing the viewed month
  const [restHistory,setRestHistory] = useState([]);           // all saved policies (newest first)
  const [restNextEditable,setRestNextEditable] = useState(null); // "YYYY-MM" — earliest month a change may take effect
  const [restDraft,setRestDraft] = useState({ effMonth: now.getMonth()+1, effYear: now.getFullYear(), offsets:[-2,-1] });
  const [hoursOpen,setHoursOpen] = useState(false);   // workload board toggle
  const [hoursData,setHoursData] = useState(null);
  const [hoursLoading,setHoursLoading] = useState(false);

  function toggleWorkload() {
    setHoursOpen(o=>{
      const next = !o;
      if (next) {
        setHoursLoading(true);
        http.get(`/api/rota/hours?year=${year}&month=${month}`)
          .then(d=>setHoursData(Array.isArray(d)?d:[]))
          .catch(()=>setHoursData([]))
          .finally(()=>setHoursLoading(false));
      }
      return next;
    });
  }
  // Refetch the workload figures if the month changes while the board is open.
  useEffect(() => {
    if (!hoursOpen) return;
    setHoursLoading(true);
    http.get(`/api/rota/hours?year=${year}&month=${month}`)
      .then(d=>setHoursData(Array.isArray(d)?d:[]))
      .catch(()=>setHoursData([]))
      .finally(()=>setHoursLoading(false));
  }, [year,month]);

  useEffect(() => {
    if (!conflictDrawer) { setDrawerRecs([]); return; }
    setDrawerLoading(true);
    http.get(`/api/conflicts/${conflictDrawer.id}/recommendations`)
      .then(recs => setDrawerRecs(Array.isArray(recs) ? recs : []))
      .catch(() => setDrawerRecs([]))
      .finally(() => setDrawerLoading(false));
  }, [conflictDrawer?.id]);

  // Default one-click resolve action per type for the schedule drawer — the
  // full action picker (with Ignore/Override/Swap etc.) lives in Conflict
  // Detection; this is the fast path for "just fix it" from the schedule
  // itself. Types that need a staff member use the top-ranked recommendation
  // automatically.
  const DRAWER_DEFAULT_ACTION = {
    "Double Booking": "auto_resolve", "Overtime Breach": "auto_balance",
    "Understaffed Crew": "assign_candidate", "Missing Staff": "assign_candidate",
  };
  async function resolveFromDrawer() {
    const action = DRAWER_DEFAULT_ACTION[conflictDrawer.type];
    const needsStaff = ["Understaffed Crew", "Missing Staff"].includes(conflictDrawer.type);
    const staffId = needsStaff ? drawerRecs[0]?.staffId : undefined;
    if (needsStaff && !staffId) { showToast("No qualified candidate available to auto-assign — resolve this one from Conflict Detection instead.", "error"); return; }
    setDrawerResolving(true);
    try {
      const res = await http.post(`/api/conflicts/${conflictDrawer.id}/resolve`, { action, staffId });
      setDrawerResolving(false);
      if (res?.error) { showToast(res.error, "error"); return; }
      showToast(res.message || "Conflict resolved.", "success");
      setConflictDrawer(null);
      loadConflicts();
    } catch {
      setDrawerResolving(false);
      showToast("Couldn't reach the server — please try again.", "error");
    }
  }

  useEffect(() => { http.get("/api/staff").then(list=>setStaffList(Array.isArray(list)?list:[])); }, []);

  function loadConflicts() {
    http.get("/api/conflicts").then(list=>setConflicts(Array.isArray(list)?list:[])).catch(()=>{});
  }
  useEffect(loadConflicts, []);
  useEffect(() => {
    socket.on("conflicts:updated", loadConflicts);
    return () => socket.off("conflicts:updated", loadConflicts);
  }, []);

  function load() {
    setRotas(null); setErr(null); setSelDay(null);
    Promise.all([
      http.get(`/api/rota?year=${year}&month=${month}&role=Driver`),
      http.get(`/api/rota?year=${year}&month=${month}&role=Paramedic`),
    ]).then(([d,p])=>{
      const driver    = d && !d.error ? d : null;
      const paramedic = p && !p.error ? p : null;
      if (!driver && !paramedic) { setErr(d?.error || "No rota generated for this month"); return; }
      setRotas({ Driver: driver, Paramedic: paramedic });
    });
  }
  useEffect(load, [year,month]);
  useEffect(() => {
    socket.on("schedule:updated", load);
    return () => socket.off("schedule:updated", load);
  }, [year,month]);

  // Which weekend rest-day rule currently governs the month being viewed, plus
  // the full history and the earliest month a change may take effect from.
  function loadRestPolicy() {
    http.get(`/api/rota/rest-policy?year=${year}&month=${month}`)
      .then(res => {
        if (!res || res.error) return;
        setRestApplicable(res.applicable || null);
        setRestHistory(Array.isArray(res.history) ? res.history : []);
        setRestNextEditable(res.nextEditableMonth || null);
      })
      .catch(()=>{});
  }
  useEffect(loadRestPolicy, [year,month]);

  // The rest-day offsets that apply to a given month, mirroring the backend's
  // getApplicablePolicy: the most recent saved policy effective on or before
  // that month, else the default (Fri-before + Mon-after). So opening the
  // picker on, say, September always shows the days actually saved for
  // September — not random.
  function offsetsForMonth(effYear, effMonth) {
    const key = `${effYear}-${String(effMonth).padStart(2,"0")}`;
    const applicable = restHistory.find(p => p.effectiveFrom <= key); // history is newest-first
    return applicable?.offsets?.length ? applicable.offsets : [-2,-1];
  }

  // Open the modal defaulting to the next editable month (the current month is
  // locked once it's started), pre-filled with that month's saved rest days.
  function openRestModal() {
    let ey = year, em = month;
    if (restNextEditable) { const [ny,nm] = restNextEditable.split("-").map(Number); ey = ny; em = nm; }
    setRestDraft({ effMonth: em, effYear: ey, offsets: offsetsForMonth(ey, em) });
    setRestOpen(true);
  }
  // Change the effective month/year and re-fill the picker with that month's
  // currently-saved rest days.
  function setRestEff({ effMonth, effYear }) {
    setRestDraft(d => {
      const em = effMonth ?? d.effMonth, ey = effYear ?? d.effYear;
      return { effMonth: em, effYear: ey, offsets: offsetsForMonth(ey, em) };
    });
  }
  const isRestMonthLocked = (ey, em) => restNextEditable && `${ey}-${String(em).padStart(2,"0")}` < restNextEditable;
  function toggleRestOffset(off) {
    setRestDraft(d => ({ ...d, offsets: (d.offsets.includes(off) ? d.offsets.filter(o=>o!==off) : [...d.offsets, off]).sort((a,b)=>a-b) }));
  }
  async function saveRestPolicy() {
    if (!restDraft.offsets.length) { showToast("Pick at least one rest day.","error"); return; }
    const effectiveFrom = `${restDraft.effYear}-${String(restDraft.effMonth).padStart(2,"0")}`;
    const res = await http.put("/api/rota/rest-policy", { effectiveFrom, offsets: restDraft.offsets });
    if (res?.error) { showToast(res.error,"error"); return; }
    showToast(res.message || "Rest-day policy saved.","success");
    setRestOpen(false);
    loadRestPolicy();
  }

  // Enter/leave edit mode. Entering snapshots the schedule as it is right now
  // (both roles) so "Discard Changes" can put it back exactly, since every
  // edit persists to the database immediately.
  function toggleEditMode() {
    setEditMode(prev => {
      if (!prev) setEditSnapshot(rotas ? JSON.parse(JSON.stringify(rotas)) : null);
      return !prev;
    });
  }

  // Discard every edit made since edit mode began, restoring the snapshot.
  async function discardChanges() {
    if (!editSnapshot) { setEditMode(false); return; }
    if (!confirm("Discard all changes made since you started editing? This restores the schedule to how it was when you opened the editor.")) return;
    setDiscarding(true);
    try {
      for (const r of ["Driver","Paramedic"]) {
        const snap = editSnapshot[r];
        if (!snap) continue;
        const res = await http.put("/api/rota/restore", {
          year, month, role: r, roster: snap.roster, slotMap: snap.slotMap || {}, status: snap.status,
        });
        if (res?.error) { showToast(res.error, "error"); setDiscarding(false); return; }
      }
      showToast("Changes discarded — schedule restored.", "success");
      setEditMode(false);
      setEditSnapshot(null);
      load();
    } catch {
      showToast("Couldn't reach the server — please try again.", "error");
    } finally {
      setDiscarding(false);
    }
  }

  async function editCell(date, slot, current) {
    const next = CELL_CYCLE[(CELL_CYCLE.indexOf(current)+1)%CELL_CYCLE.length];
    const res = await http.put("/api/rota/cell", { year, month, role, date, slot, value: next });
    if (res?.error) { showToast(res.error, "error"); return; }
    setRotas(r=>({ ...r, [role]: res }));
    if (res.status === "draft") showToast("Edited — schedule is back to DRAFT. Publish again when done.", "info");
  }

  // One-off shift override for a SINGLE date — unlike a slot's regular
  // recurring assignment, this never touches any other day. Additive: it
  // doesn't replace whoever's
  // normally in that slot, so assigning someone already working elsewhere
  // that day is exactly how a deliberate same-day double-booking gets
  // recorded (and then caught by Conflict Detection's auto-scan).
  async function assignShift() {
    if (!overrideStaffId || !shiftOverride) return;
    const res = await http.put("/api/rota/shift", { year, month, role, ...shiftOverride, staffId: overrideStaffId });
    if (res?.error) { showToast(res.error, "error"); return; }
    setRotas(r=>({ ...r, [role]: res }));
    showToast("Shift override saved for that day only — schedule is back to DRAFT. Publish again when done.", "info");
    setShiftOverride(null); setOverrideStaffId("");
  }

  async function clearShift() {
    if (!shiftOverride) return;
    const res = await http.put("/api/rota/shift/clear", { year, month, role, ...shiftOverride });
    if (res?.error) { showToast(res.error, "error"); return; }
    setRotas(r=>({ ...r, [role]: res }));
    showToast("Shift override cleared.", "info");
    setShiftOverride(null); setOverrideStaffId("");
  }

  async function scanForConflicts() {
    setScanning(true);
    const res = await http.post("/api/conflicts/scan", { year, month });
    setScanning(false);
    if (res?.error) { showToast(res.error, "error"); return; }
    // "success" (green) only when the scan confirms nothing is actually
    // open — a message like "17 conflict(s) still open" is real, unresolved
    // work regardless of whether any of them are NEW this scan, so it needs
    // the same red "error" toast a genuine problem gets, not a green one.
    showToast(res.message, res.openTotal > 0 ? "error" : "success");
    // Confirming ALREADY-open conflicts (not new, not cleared) fires no
    // "conflicts:updated" socket event — nothing else would ever refresh
    // `conflicts`, so the DRAFT/PUBLISHED banner above could keep showing
    // stale green even when the scan just confirmed real open conflicts.
    loadConflicts();
  }

  // Pull a published month back to draft so staff can no longer see it.
  async function unpublish() {
    if (!confirm("Unpublish this schedule? Staff will no longer be able to see it until you publish it again.")) return;
    const res = await http.post("/api/rota/unpublish", { year, month });
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Schedule unpublished — hidden from staff.", "success");
    load();
  }

  async function downloadCsv() {
    const resp = await fetch(`/api/rota/csv?year=${year}&month=${month}&role=${role}`,
      { headers: { Authorization: `Bearer ${http.getToken()}` } });
    if (!resp.ok) { showToast("CSV download failed", "error"); return; }
    const blob = await resp.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `rota-${role.toLowerCase()}-${year}-${month}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  }

  // Open a clean, printable roster in a new tab and trigger the print dialog
  // (from which the browser can "Save as PDF"). Built from the loaded rotas so
  // no extra dependency is needed.
  function printRoster() {
    if (!rotas) { showToast("Nothing to print yet.", "error"); return; }
    const esc = (s) => String(s).replace(/[&<>]/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;" }[c]));
    const CELL = { W:["W","w"], PH:["PH","ph"], L:["L","l"], "":["–","off"] };
    const roleTables = ["Driver","Paramedic"].map(r=>{
      const rt = rotas[r];
      if (!rt) return `<h3>${r}s — no schedule generated</h3>`;
      const head = Array.from({length:9},(_,i)=>{
        const s="D"+(i+1), label=(r==="Paramedic"?"P":"D")+(i+1);
        return `<th>${label}${i===8?" ·SB":""}<div class="nm">${esc(rt.slotMap?.[s]?.name||"—")}</div></th>`;
      }).join("");
      const body = rt.roster.map(row=>{
        const cells = Array.from({length:9},(_,i)=>{ const [txt,cls]=CELL[row["D"+(i+1)]||""]||CELL[""]; return `<td class="${cls}">${txt}</td>`; }).join("");
        const wknd = (row.day==="Sat"||row.day==="Sun") ? " class='wknd'" : "";
        return `<tr${wknd}><td class="date">${row.date.slice(8)} ${row.day}</td>${cells}</tr>`;
      }).join("");
      return `<h3>${r}s</h3><table><thead><tr><th class="date">Date</th>${head}</tr></thead><tbody>${body}</tbody></table>`;
    }).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>EFAR Roster — ${ROTA_MONTHS[month-1]} ${year}</title>
      <style>
        *{ -webkit-print-color-adjust:exact; print-color-adjust:exact; }
        body{ font-family:Arial,Helvetica,sans-serif; color:#111; margin:24px; }
        h1{ font-size:18px; margin:0 0 2px; } h3{ font-size:13px; margin:18px 0 6px; }
        .sub{ font-size:11px; color:#666; margin:0 0 8px; }
        table{ border-collapse:collapse; width:100%; margin-bottom:10px; }
        th,td{ border:1px solid #ccc; padding:3px 4px; text-align:center; font-size:10px; }
        th{ background:#f0f0f5; } th.date,td.date{ text-align:left; white-space:nowrap; }
        .nm{ font-weight:normal; color:#555; font-size:8px; }
        tr.wknd td{ background:#eef; } td.w{ background:#e0e7ff; font-weight:bold; }
        td.ph{ background:#ccfbf1; } td.l{ background:#dcfce7; } td.off{ color:#bbb; }
        .legend{ font-size:10px; color:#666; margin-top:10px; }
        @media print{ h3{ page-break-after:avoid; } }
      </style></head><body>
      <h1>EFAR Monthly Roster — ${ROTA_MONTHS[month-1]} ${year}</h1>
      <div class="sub">${published?"PUBLISHED":"DRAFT"} · printed ${new Date().toLocaleString("en-SG")}</div>
      ${roleTables}
      <div class="legend">W = Working · PH = Public Holiday · L = Approved Leave · – = Rest day · SB = standby (D9/P9)</div>
      <script>window.onload=function(){setTimeout(function(){window.print();},250);}</script>
      </body></html>`;
    const w = window.open("", "_blank");
    if (!w) { showToast("Allow pop-ups to print the roster.", "error"); return; }
    w.document.write(html); w.document.close();
  }

  const slots = Array.from({length:9},(_,i)=>"D"+(i+1));
  // Slots are stored internally as D1–D9 for both roles, but the grid labels
  // them per role: Drivers show D1…D9, Paramedics show P1…P9.
  const slotLabel = (s) => (role === "Paramedic" ? "P" : "D") + s.slice(1);
  const rota = rotas?.[role]; // rota shown in the per-role grid view
  const existing = rotas ? Object.values(rotas).filter(Boolean) : [];
  const published = existing.length>0 && existing.every(r=>r.status==="published");

  // Open, roster-based conflicts (has meta.slot) for this exact role/month —
  // Shift-based conflicts (Double Booking overlap, Overtime Breach) have no
  // single roster slot to highlight, so they're left off the grid; they're
  // still fully visible in the Conflict Detection tab.
  // Keyed by date -> slot, with a whole-month Missing Staff conflict (no
  // meta.date) applying to every date. Highest severity wins if more than one matches.
  const conflictsByDateSlot = {};
  for (const c of conflicts) {
    if (c.status === "resolved" || !c.meta?.slot) continue;
    if (c.meta.year !== year || c.meta.month !== month) continue;
    if ((c.meta.role || c.meta.missingRole) !== role) continue;
    // No meta.date (Missing Staff) only actually applies to days this slot is
    // rostered to work — marking rest/leave/PH days too would show a
    // conflict on days nobody was ever scheduled there in the first place.
    const dates = c.meta.date ? [c.meta.date] : (rota?.roster || []).filter(r => r[c.meta.slot] === "W").map(r => r.date);
    for (const d of dates) {
      const bucket = (conflictsByDateSlot[d] ??= {});
      const existingC = bucket[c.meta.slot];
      if (!existingC || (existingC.severity !== "High" && c.severity === "High")) bucket[c.meta.slot] = c;
    }
  }

  // ── Combined calendar data (both roles merged per date/ambulance) ──
  const byDate = { Driver:{}, Paramedic:{} };
  ["Driver","Paramedic"].forEach(r=>{ (rotas?.[r]?.roster||[]).forEach(row=>{ byDate[r][row.date]=row; }); });

  // Which (date, slot) pairs still have a genuinely OPEN Understaffed Crew
  // conflict, and which role it's missing — merges both roles' conflicts
  // (unlike conflictsByDateSlot above, which is filtered to whichever role
  // the Role Grid is currently showing). A cover assigned for the gap
  // doesn't clear this on its own — the ambulance still shows unstaffed on
  // the calendar until the Director actually resolves the conflict through
  // Conflict Detection, not just because a one-off sub happens to exist.
  const openUnderstaffedMissingRole = {};
  for (const c of conflicts) {
    if (c.status !== "open" || c.type !== "Understaffed Crew") continue;
    if (c.meta?.year !== year || c.meta?.month !== month) continue;
    openUnderstaffedMissingRole[`${c.meta.date}|${c.meta.slot}`] = c.meta.missingRole;
  }

  // Everyone rostered on a date: crews per ambulance (slot n = AMB-0n pairs the
  // Driver and Paramedic of the same slot), plus anyone on approved leave.
  // If leave left a slot short, row.subs records who's covering it instead —
  // see findCoverForLeave on the backend — so that ambulance still shows a
  // crew instead of going unstaffed.
  function crewsFor(dateStr) {
    const crews = [], onLeave = [];
    for (let n=1;n<=9;n++){
      const slot = "D"+n;
      const entry = { amb:`AMB-0${n}`, slot, standby:n===9 };
      let working = false;
      const stillOpenMissingRole = openUnderstaffedMissingRole[`${dateStr}|${slot}`];
      for (const r of ["Driver","Paramedic"]) {
        const row = byDate[r][dateStr];
        const v = row?.[slot];
        const name = rotas?.[r]?.slotMap?.[slot]?.name;
        const cover = row?.subs?.[slot];
        if (v==="W") {
          entry[r] = name || slot;
          working = true;
          // subs on a slot that's already "W" isn't a leave-cover — it's a
          // one-off shift override (assignRotaShift) additively duplicating
          // someone into this ambulance on top of its normal holder. Surface
          // both, since this is exactly the case Double Booking
          // auto-detection is built to catch.
          if (cover) entry[r+"Extra"] = cover.name;
        }
        // A cover can fill a slot left empty either by approved leave ("L")
        // or just a normal rest day ("") — e.g. the Understaffed Crew
        // auto-fix assigns a cover even when the gap wasn't a leave day.
        // But if THIS role still has a genuinely open Understaffed Crew
        // conflict for this exact day, the gap hasn't actually been
        // resolved yet — show it as unstaffed ("—") rather than the
        // cover's name, so the calendar doesn't quietly look fine for
        // something the Director hasn't actually acted on.
        else if ((v==="L" || v==="") && cover) {
          if (stillOpenMissingRole === r) { entry[r] = "—"; }
          else { entry[r] = cover.name; working = true; }
        }
        if (v==="L" && name) onLeave.push({ name, role:r, covered: Boolean(cover) });
      }
      if (working) crews.push(entry);
    }
    return { crews, onLeave };
  }

  // At-a-glance coverage health for a day: green = every running ambulance has
  // both a Driver and a Paramedic; amber = a crew is short a role; red = a
  // staff member is on approved leave with nobody covering. Null = nothing
  // rostered (weekend off / rest day).
  const HEALTH = { full:{c:C.green,t:"Fully crewed"}, partial:{c:C.orange,t:"A crew is short a role"}, risk:{c:C.red,t:"Uncovered leave"} };
  function dayHealth(dateStr) {
    const { crews, onLeave } = crewsFor(dateStr);
    if (crews.length === 0) return null;
    if (onLeave.some(p => !p.covered)) return "risk";
    if (crews.some(c => !c.standby && (!c.Driver || !c.Paramedic))) return "partial";
    return "full";
  }

  // What changed in the draft since it was last published — a plain-object
  // diff of the current rota against its publishedSnapshot. Cell changes
  // (a day's W/off/PH/L flipped) and slot reassignments (who fills a slot).
  function diffRota(r) {
    const snap = r?.publishedSnapshot;
    if (!r || !snap) return null;
    const cellChanges = [], slotChanges = [];
    const snapByDate = {}; (snap.roster||[]).forEach(row => { snapByDate[row.date] = row; });
    for (const row of (r.roster||[])) {
      const old = snapByDate[row.date]; if (!old) continue;
      for (let n=1;n<=9;n++){ const k="D"+n; if ((row[k]||"") !== (old[k]||"")) cellChanges.push({ date:row.date, slot:k, from:old[k]||"", to:row[k]||"" }); }
    }
    for (let n=1;n<=9;n++){
      const k="D"+n; const a=snap.slotMap?.[k]?.name||"", b=r.slotMap?.[k]?.name||"";
      if (a !== b) slotChanges.push({ slot:k, from:a||"(unassigned)", to:b||"(unassigned)" });
    }
    return { cellChanges, slotChanges };
  }

  const firstDay  = new Date(year,month-1,1).getDay();
  const daysInMo  = new Date(year,month,0).getDate();
  const calCells  = Array(firstDay).fill(null).concat(Array.from({length:daysInMo},(_,i)=>i+1));
  while(calCells.length%7) calCells.push(null);
  const dstr = d => `${year}-${String(month).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  const todayStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
  const inp = { width:"100%",background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:8,padding:"9px 12px",color:C.text,fontSize:13,outline:"none",boxSizing:"border-box" };

  return (
    <>
      <SCard title={`📋 ${ROTA_MONTHS[month-1]} ${year} — Monthly Schedule`} g={G.indigo}
        sub={
          <div style={{ display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",marginTop:6 }}>
            <select value={month} onChange={e=>setMonth(+e.target.value)} style={{ padding:"6px 10px",borderRadius:6,border:`1px solid ${C.border}`,fontSize:12.5,background:"#fff" }}>
              {ROTA_MONTHS.map((m,i)=><option key={m} value={i+1}>{m}</option>)}
            </select>
            <select value={year} onChange={e=>setYear(+e.target.value)} style={{ padding:"6px 10px",borderRadius:6,border:`1px solid ${C.border}`,fontSize:12.5,background:"#fff" }}>
              {[year-1,year,year+1].filter((v,i,a)=>a.indexOf(v)===i).map(y=><option key={y} value={y}>{y}</option>)}
            </select>
            <div style={{ display:"flex",borderRadius:6,overflow:"hidden",border:`1px solid ${C.border}` }}>
              {[["calendar","📅 Calendar"],["grid","✏️ Role Grid"]].map(([v,label])=>(
                <button key={v} onClick={()=>setView(v)}
                  style={{ padding:"6px 14px",border:"none",background:view===v?C.indigo:"#fff",color:view===v?"#fff":C.sub,fontSize:12.5,fontWeight:600,cursor:"pointer" }}>
                  {label}
                </button>
              ))}
            </div>
            {view==="grid" && ["Driver","Paramedic"].map(r=>(
              <button key={r} onClick={()=>setRole(r)}
                style={{ padding:"6px 14px",borderRadius:6,border:`1px solid ${role===r?C.indigo:C.border}`,background:role===r?C.indigo:"#fff",color:role===r?"#fff":C.sub,fontSize:12.5,fontWeight:600,cursor:"pointer" }}>
                {r}s
              </button>
            ))}
          </div>
        }>

        {err && (
          <div style={{ textAlign:"center",padding:"40px 0",color:C.muted }}>
            <div style={{ fontSize:40,opacity:0.2,marginBottom:12 }}>🗓</div>
            <div style={{ fontSize:14,fontWeight:600,color:C.sub,marginBottom:4 }}>{err}</div>
            <div style={{ fontSize:12 }}>Generate it first from the Auto Scheduler tab.</div>
          </div>
        )}

        {!err && !rotas && (
          <div style={{ textAlign:"center",padding:"40px 0",color:C.muted,fontSize:13 }}>Loading schedule…</div>
        )}

        {rotas && (
          <>
            {/* Status + actions */}
            <div style={{ display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",marginBottom:14 }}>
              {(() => {
                const monthConflictCount = conflicts.filter(c => c.status === "open" && c.meta?.year === year && c.meta?.month === month).length;
                // Only the PUBLISHED (green) state flips to red on a conflict —
                // staff can already see this schedule, so it's the one that
                // actually needs the alert. DRAFT (amber) stays amber: a
                // conflict there is expected/normal to still be fixing before
                // publish, not a "this went live wrong" situation.
                const alert = published && monthConflictCount > 0;
                const bannerColor = alert ? C.red : (published ? C.green : "#d97706");
                const bannerBg = alert ? `${C.red}15` : (published ? `${C.green}15` : "#fef3c7");
                const bannerBorder = alert ? `${C.red}50` : (published ? `${C.green}50` : "#fcd34d");
                const label = alert
                  ? `● PUBLISHED — ${monthConflictCount} conflict${monthConflictCount === 1 ? "" : "s"} need attention`
                  : (published ? "● PUBLISHED — visible to staff" : "● DRAFT — hidden from staff");
                return (
                  <span style={{ padding:"4px 12px",borderRadius:14,fontSize:11.5,fontWeight:800,letterSpacing:"0.04em",
                    background:bannerBg,color:bannerColor,border:`1px solid ${bannerBorder}` }}>
                    {label}
                  </span>
                );
              })()}
              <div style={{ flex:1 }} />
              <button onClick={scanForConflicts} disabled={scanning}
                style={{ padding:"7px 16px",borderRadius:7,border:`1px solid ${C.border}`,background:"#fff",color:C.sub,fontSize:12.5,fontWeight:600,cursor:"pointer",opacity:scanning?0.6:1 }}>
                {scanning?"Scanning…":"🔍 Scan for Conflicts"}
              </button>
              <button onClick={printRoster}
                style={{ padding:"7px 16px",borderRadius:7,border:`1px solid ${C.border}`,background:"#fff",color:C.sub,fontSize:12.5,fontWeight:600,cursor:"pointer" }}>
                🖨 Print / PDF
              </button>
              <button onClick={toggleWorkload}
                style={{ padding:"7px 16px",borderRadius:7,border:`1px solid ${hoursOpen?C.indigo:C.border}`,background:hoursOpen?`${C.indigo}12`:"#fff",color:hoursOpen?C.indigo:C.sub,fontSize:12.5,fontWeight:600,cursor:"pointer" }}>
                📊 Workload
              </button>
              {view==="grid" && (
                <>
                  <button onClick={toggleEditMode}
                    style={{ padding:"7px 16px",borderRadius:7,border:`1px solid ${editMode?C.indigo:C.border}`,background:editMode?`${C.indigo}12`:"#fff",color:editMode?C.indigo:C.sub,fontSize:12.5,fontWeight:700,cursor:"pointer" }}>
                    {editMode?"✓ Done Editing":"✏️ Edit Schedule"}
                  </button>
                  {editMode && (
                    <>
                      <button onClick={openRestModal}
                        title={restApplicable?.labels?.length ? `Weekend crews currently rest: ${restApplicable.labels.join(", ")}` : "Set which days weekend crews get off"}
                        style={{ padding:"7px 16px",borderRadius:7,border:`1px solid ${C.border}`,background:"#fff",color:C.sub,fontSize:12.5,fontWeight:600,cursor:"pointer" }}>
                        🛌 Rest Days
                      </button>
                      <button onClick={discardChanges} disabled={discarding}
                        style={{ padding:"7px 16px",borderRadius:7,border:`1px solid ${C.red}`,background:`${C.red}10`,color:C.red,fontSize:12.5,fontWeight:700,cursor:discarding?"default":"pointer",opacity:discarding?0.6:1 }}>
                        {discarding?"Discarding…":"↩ Discard Changes"}
                      </button>
                    </>
                  )}
                  <button onClick={downloadCsv}
                    style={{ padding:"7px 16px",borderRadius:7,border:`1px solid ${C.border}`,background:"#fff",color:C.sub,fontSize:12.5,fontWeight:600,cursor:"pointer" }}>
                    ⬇ CSV
                  </button>
                </>
              )}
              {published ? (
                <button onClick={unpublish}
                  style={{ padding:"7px 20px",borderRadius:7,border:`1px solid ${C.orange}`,background:`${C.orange}12`,color:C.orange,fontSize:12.5,fontWeight:700,cursor:"pointer" }}>
                  ↩ Unpublish
                </button>
              ) : (
                <button onClick={()=>setValidationOpen(true)}
                  style={{ padding:"7px 20px",borderRadius:7,border:"none",background:C.green,color:"#fff",fontSize:12.5,fontWeight:700,cursor:"pointer" }}>
                  🚀 Publish Schedule
                </button>
              )}
            </div>

            {view==="grid" && editMode && restApplicable && (
              <div style={{ fontSize:11.5,color:C.muted,marginBottom:12 }}>
                🛌 Weekend crews rest on: <strong style={{ color:C.sub }}>{(restApplicable.labels||[]).join(", ")}</strong>
                {restApplicable.isDefault ? " (default rule)" : ` (custom, from ${restApplicable.effectiveFrom})`}
              </div>
            )}

            {/* ── Combined calendar: Drivers + Paramedics per ambulance, per day ── */}
            {view==="calendar" && (
              <>
                <div style={{ display:"flex",gap:14,flexWrap:"wrap",alignItems:"center",marginBottom:10 }}>
                  <span style={{ display:"flex",alignItems:"center",gap:5,fontSize:11,color:C.sub }}>
                    <span style={{ width:10,height:10,borderRadius:2,background:C.indigo,display:"inline-block" }} />Driver
                  </span>
                  <span style={{ display:"flex",alignItems:"center",gap:5,fontSize:11,color:C.sub }}>
                    <span style={{ width:10,height:10,borderRadius:2,background:C.teal,display:"inline-block" }} />Paramedic
                  </span>
                  <span style={{ width:1,height:12,background:C.border }} />
                  {[["full","Fully crewed"],["partial","Short a role"],["risk","Uncovered leave"]].map(([k,label])=>(
                    <span key={k} style={{ display:"flex",alignItems:"center",gap:5,fontSize:11,color:C.sub }}>
                      <span style={{ width:8,height:8,borderRadius:"50%",background:HEALTH[k].c,display:"inline-block" }} />{label}
                    </span>
                  ))}
                  <span style={{ fontSize:11,color:C.muted }}>· click a day for the full crew list</span>
                </div>
                <div style={{ display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:3,marginBottom:3 }}>
                  {DAY_NAMES.map(d=><div key={d} style={{ textAlign:"center",fontSize:11,fontWeight:600,color:C.muted,padding:"4px 0" }}>{d}</div>)}
                </div>
                <div style={{ display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:3 }}>
                  {calCells.map((day,i)=>{
                    if(!day) return <div key={`e${i}`} />;
                    const date = dstr(day);
                    const { crews } = crewsFor(date);
                    const isSel = selDay===date;
                    const isToday = date===todayStr;
                    const health = dayHealth(date);
                    return (
                      <div key={date} onClick={()=>setSelDay(isSel?null:date)}
                        style={{ minHeight:100,borderRadius:8,padding:"5px 6px",background:isSel?`${C.indigo}14`:(isToday?`${C.indigo}0a`:(crews.length?"#fff":"#f9fafb")),border:`${isToday?2:1.5}px solid ${isSel?C.indigo:(isToday?C.indigo:C.border)}`,cursor:"pointer",overflow:"hidden" }}>
                        <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:3 }}>
                          <div style={{ fontSize:11,fontWeight:700,color:isToday?C.indigo:C.text }}>{day}{isToday&&<span style={{ fontSize:8,marginLeft:3,color:C.indigo,fontWeight:800 }}>TODAY</span>}</div>
                          {health && <span title={HEALTH[health].t} style={{ width:8,height:8,borderRadius:"50%",background:HEALTH[health].c,flexShrink:0 }} />}
                        </div>
                        {crews.length===0 && <div style={{ fontSize:9.5,color:C.muted }}>No crews rostered</div>}
                        {crews.map(c=>(
                          <div key={c.amb} style={{ display:"flex",gap:4,alignItems:"baseline",whiteSpace:"nowrap",overflow:"hidden",lineHeight:1.55 }}>
                            <span style={{ fontSize:8.5,fontWeight:800,color:C.text,flexShrink:0 }}>{c.amb.replace("AMB-0","A")}</span>
                            <span style={{ fontSize:8.5,fontWeight:600,color:C.indigo,overflow:"hidden",textOverflow:"ellipsis" }}>{c.Driver||"—"}{c.DriverExtra&&<span style={{color:C.orange}}> +{c.DriverExtra}</span>}</span>
                            <span style={{ fontSize:8.5,fontWeight:600,color:C.teal,overflow:"hidden",textOverflow:"ellipsis" }}>{c.Paramedic||"—"}{c.ParamedicExtra&&<span style={{color:C.orange}}> +{c.ParamedicExtra}</span>}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {view==="grid" && !rota && (
              <div style={{ textAlign:"center",padding:"30px 0",color:C.muted,fontSize:13 }}>No {role} rota generated for this month yet.</div>
            )}

            {view==="grid" && rota && (
              <>
            {editMode && (
              <div style={{ fontSize:12,color:C.indigo,background:`${C.indigo}08`,border:`1px solid ${C.indigo}25`,borderRadius:8,padding:"8px 12px",marginBottom:12 }}>
                Edit mode: click any cell to cycle its value → Working (W) → Rest (—) → Public Holiday (PH) → Leave (L). Use the dropdown under each ambulance to reassign who fills that slot. Edits put the schedule back into draft.
              </div>
            )}

            {/* Draft-vs-published changes — what staff will see differently once re-published */}
            {rota.status==="draft" && (()=>{
              const d = diffRota(rota);
              if (!d || (!d.cellChanges.length && !d.slotChanges.length)) return null;
              const total = d.cellChanges.length + d.slotChanges.length;
              return (
                <details style={{ marginBottom:12,border:`1px solid ${C.orange}40`,background:`${C.orange}0a`,borderRadius:8,padding:"8px 12px" }}>
                  <summary style={{ cursor:"pointer",fontSize:12,fontWeight:700,color:"#b45309" }}>
                    📝 {total} unpublished change{total===1?"":"s"} to {role}s since staff last saw this schedule — re-publish to make them live.
                  </summary>
                  <div style={{ marginTop:8,display:"flex",flexDirection:"column",gap:3,fontSize:11.5,color:C.sub }}>
                    {d.slotChanges.map((c,i)=>(
                      <div key={"s"+i}>· <strong>{slotLabel(c.slot)}</strong> reassigned: {c.from} → <strong>{c.to}</strong></div>
                    ))}
                    {d.cellChanges.slice(0,10).map((c,i)=>(
                      <div key={"c"+i}>· {c.date.slice(8)} {slotLabel(c.slot)}: {CELL_STYLES[c.from]?.title||"—"} → <strong>{CELL_STYLES[c.to]?.title||"—"}</strong></div>
                    ))}
                    {d.cellChanges.length>10 && <div>· +{d.cellChanges.length-10} more day change(s)</div>}
                  </div>
                </details>
              );
            })()}

            {/* Legend + jump-to-today */}
            <div style={{ display:"flex",gap:14,flexWrap:"wrap",alignItems:"center",marginBottom:10 }}>
              {Object.entries(CELL_STYLES).map(([k,s])=>(
                <span key={k||"off"} style={{ display:"flex",alignItems:"center",gap:5,fontSize:11,color:C.sub }}>
                  <span style={{ width:14,height:14,borderRadius:3,background:s.bg,display:"inline-block" }} />{s.title}
                </span>
              ))}
              <div style={{ flex:1 }} />
              {year===now.getFullYear() && month===now.getMonth()+1 && (
                <button onClick={()=>document.getElementById(`grid-row-${todayStr}`)?.scrollIntoView({ block:"center", behavior:"smooth" })}
                  style={{ padding:"5px 12px",borderRadius:6,border:`1px solid ${C.indigo}`,background:`${C.indigo}0c`,color:C.indigo,fontSize:11.5,fontWeight:700,cursor:"pointer" }}>
                  ⤓ Jump to Today
                </button>
              )}
            </div>

            {/* Grid — scrolls within a fixed height so the header row + date column stay pinned */}
            <div style={{ overflow:"auto",maxHeight:"62vh",border:`1px solid ${C.border}`,borderRadius:8 }}>
              <table style={{ borderCollapse:"separate",borderSpacing:2,width:"100%",fontSize:11.5 }}>
                <thead>
                  <tr>
                    <th style={{ textAlign:"left",padding:"6px 8px",color:C.muted,fontSize:10.5,minWidth:86,position:"sticky",top:0,left:0,zIndex:3,background:"#fff" }}>DATE</th>
                    {slots.map(s=>(
                      <th key={s} style={{ padding:"6px 4px",color:C.sub,fontSize:10.5,minWidth:72,position:"sticky",top:0,zIndex:2,background:"#fff" }}>
                        <div style={{ fontWeight:800 }}>{slotLabel(s)}{s==="D9"&&<span style={{ color:C.muted,fontWeight:500 }}> · standby</span>}</div>
                        <div style={{ fontWeight:500,color:C.muted,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:90 }}>
                          {rota.slotMap?.[s]?.name || "unassigned"}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rota.roster.map(row=>{
                    const weekend = row.day==="Sat"||row.day==="Sun";
                    const rowToday = row.date===todayStr;
                    return (
                      <tr key={row.date} id={`grid-row-${row.date}`}>
                        <td style={{ padding:"4px 8px",whiteSpace:"nowrap",color:rowToday?C.indigo:(weekend?C.indigo:C.sub),fontWeight:(weekend||rowToday)?700:500,background:rowToday?`${C.indigo}14`:(weekend?`${C.indigo}08`:"#fff"),borderRadius:6,position:"sticky",left:0,zIndex:1 }}>
                          {row.date.slice(8)} {row.day} <span style={{ color:C.muted,fontSize:9.5 }}>w{row.WOY}</span>{rowToday&&<span style={{ fontSize:8,marginLeft:3,color:C.indigo,fontWeight:800 }}>•</span>}
                        </td>
                        {slots.map(s=>{
                          const v = row[s] ?? "";
                          const st = CELL_STYLES[v] || CELL_STYLES[""];
                          const sub = row.subs?.[s];
                          const conflict = conflictsByDateSlot[row.date]?.[s];
                          const borderColor = conflict ? (conflict.severity === "High" ? "#dc2626" : "#ea580c") : "transparent";
                          return (
                            <td key={s} onClick={()=>{ if (!editMode) return; if (conflict) setConflictDrawer(conflict); else editCell(row.date,s,v); }}
                              title={conflict ? `⚠ ${conflict.type} — click to view` : (sub ? `${st.title} — plus one-off shift for ${sub.name}` : st.title)}
                              style={{ position:"relative",textAlign:"center",padding:"5px 0",borderRadius:5,background:st.bg,color:st.fg,fontWeight:700,cursor:editMode?"pointer":"default",userSelect:"none",border:`2px solid ${borderColor}`,boxSizing:"border-box" }}>
                              {st.label}
                              {editMode && (
                                <span
                                  onClick={e=>{ e.stopPropagation(); setShiftOverride({ date: row.date, slot: s }); setOverrideStaffId(sub?.staffId || ""); }}
                                  title="Add/edit a one-off shift for just this day"
                                  style={{ position:"absolute",top:-3,right:-3,width:13,height:13,borderRadius:"50%",background:sub?"#f59e0b":"rgba(255,255,255,0.6)",border:"1px solid rgba(0,0,0,0.15)",fontSize:9,lineHeight:"12px",display:"flex",alignItems:"center",justifyContent:"center",color:"#000",cursor:"pointer" }}>
                                  {sub ? "•" : "+"}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Summary */}
            <div style={{ display:"flex",gap:14,flexWrap:"wrap",marginTop:16 }}>
              {slots.map(s=>{
                const sum = rota.summary?.[s]; if(!sum) return null;
                return (
                  <div key={s} style={{ borderRadius:8,border:`1px solid ${C.border}`,padding:"8px 12px",minWidth:110 }}>
                    <div style={{ fontSize:11,fontWeight:800,color:C.text }}>{rota.slotMap?.[s]?.name || slotLabel(s)}</div>
                    <div style={{ fontSize:10.5,color:C.muted }}>
                      {sum.workingDays} work · {sum.offDays} off{sum.phDays?` · ${sum.phDays} PH`:""}{sum.leaveDays?` · ${sum.leaveDays} leave`:""}
                    </div>
                  </div>
                );
              })}
            </div>
              </>
            )}
          </>
        )}
      </SCard>

      {/* Workload fairness board — real per-staff hours for the month */}
      {hoursOpen && (
        <SCard title={`📊 Workload — ${ROTA_MONTHS[month-1]} ${year}`} g={G.indigo}
          sub="Real hours each staff member is scheduled this month (roster shifts + covers + emergency shifts). Use it to spread load fairly.">
          {hoursLoading && <div style={{ textAlign:"center",padding:"24px 0",color:C.muted,fontSize:13 }}>Loading workload…</div>}
          {!hoursLoading && (!hoursData || hoursData.length===0) && (
            <div style={{ textAlign:"center",padding:"24px 0",color:C.muted,fontSize:13 }}>No workload data — generate a schedule first.</div>
          )}
          {!hoursLoading && hoursData && hoursData.length>0 && (()=>{
            const worked = hoursData.filter(s=>s.totalHours>0);
            const maxH = Math.max(1, ...worked.map(s=>s.totalHours));
            const avg = worked.length ? worked.reduce((a,s)=>a+s.totalHours,0)/worked.length : 0;
            return (
              <>
                <div style={{ fontSize:11.5,color:C.muted,marginBottom:10 }}>
                  {worked.length} staff scheduled · avg <strong style={{ color:C.sub }}>{avg.toFixed(1)}h</strong> · bars relative to the busiest person.
                  Amber = well above average, so consider rebalancing.
                </div>
                <div style={{ overflowX:"auto" }}>
                  <table style={{ width:"100%",borderCollapse:"collapse",fontSize:12.5 }}>
                    <thead><tr>{["Staff","Role","Days","Extra","Emerg.","Total Hours",""].map(h=><th key={h} style={{ ...TH,textAlign:h==="Staff"||h==="Role"?"left":"right" }}>{h}</th>)}</tr></thead>
                    <tbody>
                      {hoursData.map(s=>{
                        const heavy = s.totalHours > avg*1.25 && s.totalHours>0;
                        return (
                          <tr key={s.staffId}>
                            <td style={{ ...TD,fontWeight:600,color:C.text }}>{s.name}</td>
                            <td style={{ ...TD,color:C.sub }}><Badge label={s.role} color={s.role==="Driver"?C.indigo:s.role==="Paramedic"?C.teal:C.muted} /></td>
                            <td style={{ ...TD,textAlign:"right",color:C.sub }}>{s.rosterDays}</td>
                            <td style={{ ...TD,textAlign:"right",color:C.sub }}>{s.rosterExtraDays||0}</td>
                            <td style={{ ...TD,textAlign:"right",color:C.sub }}>{s.shiftCount||0}</td>
                            <td style={{ ...TD,textAlign:"right",fontWeight:700,color:heavy?C.orange:C.text }}>{s.totalHours}h</td>
                            <td style={{ ...TD,width:120 }}>
                              <div style={{ height:8,borderRadius:4,background:"#eef",overflow:"hidden" }}>
                                <div style={{ height:"100%",width:`${Math.round((s.totalHours/maxH)*100)}%`,background:heavy?C.orange:C.indigo }} />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}
        </SCard>
      )}

      {/* Day detail — full crew list for the selected calendar day */}
      {view==="calendar" && selDay && rotas && (()=>{
        const { crews, onLeave } = crewsFor(selDay);
        // Missing Staff is a month-wide gap (an ambulance slot nobody fills),
        // so surface any open ones for this month on every day's detail card.
        const missingStaff = conflicts.filter(c => c.type==="Missing Staff" && c.status!=="resolved" && c.meta?.year===year && c.meta?.month===month);
        const d = new Date(selDay+"T00:00:00");
        return (
          <SCard title={`🚑 Crews on ${d.toLocaleDateString("en-SG",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}`} g={G.indigo}>
            {crews.length===0 ? (
              <div style={{ fontSize:13,color:C.muted }}>No crews rostered on this day.</div>
            ) : (
              <table style={{ width:"100%",borderCollapse:"collapse",fontSize:13 }}>
                <thead><tr>{["Ambulance","Driver","Paramedic"].map(h=><th key={h} style={TH}>{h}</th>)}</tr></thead>
                <tbody>
                  {crews.map(c=>(
                    <tr key={c.amb}>
                      <td style={{ ...TD,fontWeight:700,color:C.text }}>{c.amb}{c.standby && <span style={{ color:C.muted,fontWeight:500 }}> · standby</span>}</td>
                      <td style={TD}>
                        {c.Driver ? <><span style={{ fontWeight:600,color:C.text }}>{c.Driver}</span> <Badge label="Driver" color={C.indigo} /></> : <span style={{ color:C.muted }}>—</span>}
                        {c.DriverExtra && <div style={{ fontSize:11,color:C.orange,marginTop:2 }}>⚠ + {c.DriverExtra} (extra shift)</div>}
                      </td>
                      <td style={TD}>
                        {c.Paramedic ? <><span style={{ fontWeight:600,color:C.text }}>{c.Paramedic}</span> <Badge label="Paramedic" color={C.teal} /></> : <span style={{ color:C.muted }}>—</span>}
                        {c.ParamedicExtra && <div style={{ fontSize:11,color:C.orange,marginTop:2 }}>⚠ + {c.ParamedicExtra} (extra shift)</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {onLeave.length>0 && (
              <div style={{ marginTop:12,fontSize:12,color:C.sub }}>
                🌴 On approved leave: {onLeave.map(p=>`${p.name} (${p.role})${p.covered?" — covered":" — ⚠ uncovered"}`).join(", ")}
              </div>
            )}
            {missingStaff.length>0 && (
              <div style={{ marginTop:12,fontSize:12,color:C.red }}>
                ⚠️ Missing staff this month: {missingStaff.map(c=>`${c.ambulance} ${c.meta?.role||""} slot unassigned`).join(", ")}
              </div>
            )}
          </SCard>
        );
      })()}

      {restOpen && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100 }}>
          <div style={{ background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:14,padding:"28px 32px",width:460,maxWidth:"92vw",boxShadow:shadowMd }}>
            <div style={{ fontSize:16,fontWeight:700,color:C.text,marginBottom:6 }}>🛌 Weekend Rest Days</div>
            <div style={{ fontSize:12.5,color:C.muted,marginBottom:18,lineHeight:1.5 }}>
              When a crew works a weekend (Sat + Sun), tick the weekdays they get off — by default
              the <strong>Thursday</strong> and <strong>Friday before</strong> it, so that week still
              stays at 5 working days instead of 6. The rule
              applies from the chosen month onwards and stays until you change it again. Only future
              months can be changed — the current month has already started. Regenerate an affected
              month to apply it.
            </div>

            <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:6 }}>Apply from</label>
            <div style={{ display:"flex",gap:10,marginBottom:18 }}>
              <select value={restDraft.effMonth} onChange={e=>setRestEff({ effMonth:+e.target.value })} style={{ ...inp,flex:2 }}>
                {ROTA_MONTHS.map((m,i)=><option key={m} value={i+1} disabled={isRestMonthLocked(restDraft.effYear, i+1)}>{m}{isRestMonthLocked(restDraft.effYear, i+1)?" (locked)":""}</option>)}
              </select>
              <select value={restDraft.effYear} onChange={e=>setRestEff({ effYear:+e.target.value })} style={{ ...inp,flex:1 }}>
                {[now.getFullYear(),now.getFullYear()+1].map(y=><option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            {isRestMonthLocked(restDraft.effYear, restDraft.effMonth) && (
              <div style={{ fontSize:11.5,color:C.red,marginTop:-10,marginBottom:14 }}>
                That month has already started — pick a later month.
              </div>
            )}

            <div style={{ fontSize:11.5,fontWeight:700,color:C.sub,marginBottom:8 }}>Rest days — click the days off around the weekend</div>
            <div style={{ marginBottom:16 }}>
              <RestDayPicker offsets={restDraft.offsets} onToggle={toggleRestOffset} disabled={isRestMonthLocked(restDraft.effYear, restDraft.effMonth)} />
            </div>

            <div style={{ fontSize:11.5,color:C.muted,background:"#f9fafb",border:`1px solid ${C.border}`,borderRadius:8,padding:"8px 12px",marginBottom:18 }}>
              Selected rest days: <strong style={{ color:C.sub }}>{
                restDraft.offsets.map(offsetLabelClient).join(", ") || "none — pick at least one"
              }</strong>
            </div>

            <div style={{ display:"flex",gap:10,justifyContent:"flex-end" }}>
              <button onClick={()=>setRestOpen(false)} style={{ padding:"9px 16px",borderRadius:8,background:"transparent",border:`1px solid ${C.border}`,color:C.sub,fontWeight:700,fontSize:12.5,cursor:"pointer" }}>
                Cancel
              </button>
              <button onClick={saveRestPolicy} disabled={isRestMonthLocked(restDraft.effYear, restDraft.effMonth)}
                style={{ padding:"9px 18px",borderRadius:8,background:isRestMonthLocked(restDraft.effYear, restDraft.effMonth)?C.muted:C.indigo,color:"#fff",fontWeight:700,fontSize:12.5,border:"none",cursor:isRestMonthLocked(restDraft.effYear, restDraft.effMonth)?"default":"pointer" }}>
                Save Policy
              </button>
            </div>
          </div>
        </div>
      )}

      {shiftOverride && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100 }}>
          <div style={{ background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:14,padding:"28px 32px",width:380,boxShadow:shadowMd }}>
            <div style={{ fontSize:16,fontWeight:700,color:C.text,marginBottom:6 }}>One-off Shift</div>
            <div style={{ fontSize:12.5,color:C.muted,marginBottom:16 }}>
              {slotLabel(shiftOverride.slot)} ({role}) on {shiftOverride.date} only — doesn't touch any other day or the usual slot assignment.
            </div>
            <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Assign staff member</label>
            <select value={overrideStaffId} onChange={e=>setOverrideStaffId(e.target.value)} style={{ ...inp,width:"100%",boxSizing:"border-box",marginBottom:16 }}>
              <option value="">— none —</option>
              {staffList.filter(p=>p.role===role).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <div style={{ display:"flex",gap:10,justifyContent:"flex-end",marginBottom:4 }}>
              <button onClick={clearShift} style={{ padding:"9px 16px",borderRadius:8,background:C.red+"18",border:`1px solid ${C.red}`,color:C.red,fontWeight:700,fontSize:12.5,cursor:"pointer" }}>
                Clear
              </button>
              <button onClick={()=>{ setShiftOverride(null); setOverrideStaffId(""); }} style={{ padding:"9px 16px",borderRadius:8,background:"transparent",border:`1px solid ${C.border}`,color:C.sub,fontWeight:700,fontSize:12.5,cursor:"pointer" }}>
                Cancel
              </button>
              <button onClick={assignShift} disabled={!overrideStaffId} style={{ padding:"9px 16px",borderRadius:8,background:C.indigo,color:"#fff",fontWeight:700,fontSize:12.5,border:"none",cursor:overrideStaffId?"pointer":"default",opacity:overrideStaffId?1:0.5 }}>
                Assign
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule-side conflict drawer — click a red/orange-bordered cell to open */}
      {conflictDrawer && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",display:"flex",alignItems:"center",justifyContent:"flex-end",zIndex:100 }}
          onClick={()=>setConflictDrawer(null)}>
          <div onClick={e=>e.stopPropagation()} style={{ background:"#ffffff",width:400,height:"100%",boxShadow:shadowMd,padding:"28px 26px",overflowY:"auto",display:"flex",flexDirection:"column" }}>
            <div style={{ fontSize:16,fontWeight:700,color:C.text,marginBottom:4 }}>
              <span style={{ color: conflictDrawer.severity==="High"?"#dc2626":"#ea580c" }}>⚠</span> {conflictDrawer.type}
            </div>
            <div style={{ fontSize:11,color:C.muted,marginBottom:18 }}>{conflictDrawer.id}</div>

            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:10.5,color:C.muted,fontWeight:700,textTransform:"uppercase",marginBottom:3 }}>Staff / Unit</div>
              <div style={{ fontSize:13,color:C.text }}>{conflictDrawer.staff}</div>
            </div>
            <div style={{ marginBottom:14 }}>
              <div style={{ fontSize:10.5,color:C.muted,fontWeight:700,textTransform:"uppercase",marginBottom:3 }}>Reason</div>
              <div style={{ fontSize:13,color:C.text }}>{conflictDrawer.shift1}</div>
            </div>
            <div style={{ marginBottom:20 }}>
              <div style={{ fontSize:10.5,color:C.muted,fontWeight:700,textTransform:"uppercase",marginBottom:3 }}>Suggested Fix</div>
              <div style={{ fontSize:13,color:C.text }}>{conflictDrawer.shift2}</div>
            </div>

            <div style={{ fontSize:10.5,color:C.muted,fontWeight:700,textTransform:"uppercase",marginBottom:8 }}>Recommended Staff</div>
            {drawerLoading ? (
              <div style={{ fontSize:12.5,color:C.muted,marginBottom:20 }}>Ranking candidates...</div>
            ) : drawerRecs.length===0 ? (
              <div style={{ fontSize:12.5,color:C.muted,marginBottom:20 }}>No ranked candidates for this conflict.</div>
            ) : (
              <div style={{ display:"flex",flexDirection:"column",gap:8,marginBottom:20 }}>
                {drawerRecs.slice(0,3).map((c,i)=>(
                  <div key={c.staffId} style={{ border:`1px solid ${C.border}`,borderRadius:8,padding:"8px 12px",background:i===0?`${C.indigo}08`:"#fff" }}>
                    <div style={{ display:"flex",justifyContent:"space-between" }}>
                      <span style={{ fontWeight:700,fontSize:12.5,color:C.text }}>{c.name}</span>
                      <span style={{ fontWeight:800,fontSize:12.5,color:C.indigo }}>{c.score}%</span>
                    </div>
                    <div style={{ fontSize:10.5,color:C.sub }}>
                      {c.available?"✓":"✗"} Available · {c.weeklyHours}h this week{c.restHours!=null?` · ${c.restHours}h rest`:""}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop:"auto",display:"flex",gap:10 }}>
              <button onClick={()=>setConflictDrawer(null)} style={{ flex:1,padding:"10px 16px",borderRadius:8,background:"transparent",border:`1px solid ${C.border}`,color:C.sub,fontWeight:700,fontSize:12.5,cursor:"pointer" }}>
                Close
              </button>
              <button onClick={resolveFromDrawer} disabled={drawerResolving} style={{ flex:1,padding:"10px 16px",borderRadius:8,background:C.indigo,color:"#fff",fontWeight:700,fontSize:12.5,border:"none",cursor:"pointer" }}>
                {drawerResolving ? "Resolving..." : "Resolve"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ScheduleValidationDialog
        open={validationOpen} year={year} month={month}
        onClose={()=>setValidationOpen(false)} onPublished={load} onGoToConflicts={goToConflicts}
      />
    </>
  );
}

// Redesigned as the Leave Decision Support System — see
// ./LeaveManagement/LeaveManagement.jsx. Kept as a thin wrapper here so the
// content.leave:<LeaveTab/> wiring below needs no change.
function LeaveTab() {
  return <LeaveManagement />;
}

const SEVERITY_COLOR  = { High: "#dc2626", Medium: "#ea580c", Low: "#d97706" };


const PATTERN_DAYS = [
  { key:"mon", label:"Monday" }, { key:"tue", label:"Tuesday" }, { key:"wed", label:"Wednesday" },
  { key:"thu", label:"Thursday" }, { key:"fri", label:"Friday" }, { key:"sat", label:"Saturday" }, { key:"sun", label:"Sunday" },
];
const BLANK_PATTERN = Object.fromEntries(PATTERN_DAYS.map(d => [d.key, null]));

function summarizePattern(pattern) {
  if (!pattern) return "No pattern set";
  const working = PATTERN_DAYS.filter(d => pattern[d.key]).map(d => d.label.slice(0,3));
  return working.length ? working.join(", ") : "All days OFF";
}

function EmployeesTab() {
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [form, setForm]           = useState({ name:"", phone:"", role:"Paramedic", employmentType:"full-time" });
  const [saving, setSaving]       = useState(false);

  const [editingStaff, setEditingStaff] = useState(null); // staff object being edited, or null
  const [patternDraft, setPatternDraft] = useState(BLANK_PATTERN);
  const [savingPattern, setSavingPattern] = useState(false);

  const [editingInfo, setEditingInfo] = useState(null); // staff object whose basic info is being edited, or null
  const [infoDraft, setInfoDraft]     = useState({ name:"", phone:"", role:"Paramedic", employmentType:"full-time" });
  const [savingInfo, setSavingInfo]   = useState(false);

  function fetchStaff() {
    setLoading(true);
    http.get("/api/staff").then(data => { setStaffList(data); setLoading(false); }).catch(()=>setLoading(false));
  }
  useEffect(() => { fetchStaff(); }, []);

  async function addStaff(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) return;
    setSaving(true);
    const res = await http.post("/api/staff", form);
    setSaving(false);
    if (res?.error) { showToast(res.error, "error"); return; }
    setForm({ name:"", phone:"", role:"Paramedic", employmentType:"full-time" });
    showToast(`${res.name} added to the staff directory.`, "success");
    fetchStaff();
  }

  function openPatternEditor(person) {
    setEditingStaff(person);
    setPatternDraft(person.pattern || BLANK_PATTERN);
  }

  function toggleDay(key, working) {
    setPatternDraft(p => ({ ...p, [key]: working ? { start:"08:00", end:"20:00", ambulance:"AMB-01" } : null }));
  }

  function updateDaySlot(key, field, value) {
    setPatternDraft(p => ({ ...p, [key]: { ...p[key], [field]: value } }));
  }

  async function savePattern() {
    setSavingPattern(true);
    const res = await http.put(`/api/staff/${editingStaff.id}/pattern`, { pattern: patternDraft });
    setSavingPattern(false);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(`Weekly pattern updated for ${editingStaff.name}.`, "success");
    setEditingStaff(null);
    fetchStaff();
  }

  function openInfoEditor(person) {
    setEditingInfo(person);
    setInfoDraft({ name: person.name, phone: person.phone, role: person.role, employmentType: person.employmentType || "full-time" });
  }

  async function saveInfo() {
    setSavingInfo(true);
    const res = await http.put(`/api/staff/${editingInfo.id}`, infoDraft);
    setSavingInfo(false);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(`${res.name}'s details updated.`, "success");
    setEditingInfo(null);
    fetchStaff();
  }

  async function deleteStaff(person) {
    if (!confirm(`Remove ${person.name} from the staff directory? This cannot be undone.`)) return;
    const res = await http.del(`/api/staff/${person.id}`);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || `${person.name} removed.`, "success");
    fetchStaff();
  }

  const inp = { background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:8,padding:"9px 12px",color:C.text,fontSize:13,outline:"none" };

  return (
    <>
      <SCard title="➕ Add Staff Member" sub="Their WhatsApp number is used for leave, schedule, and emergency shift notifications" g={G.purple}>
        <form onSubmit={addStaff} style={{ display:"flex",gap:10,flexWrap:"wrap",alignItems:"flex-end" }}>
          <div style={{ flex:"1 1 180px" }}>
            <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Full Name</label>
            <input value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="e.g. Sarah Lim" style={{ ...inp,width:"100%",boxSizing:"border-box" }} required />
          </div>
          <div style={{ flex:"1 1 160px" }}>
            <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>WhatsApp Number</label>
            <input value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))} placeholder="e.g. 6591234567" style={{ ...inp,width:"100%",boxSizing:"border-box" }} required />
          </div>
          <div style={{ flex:"1 1 140px" }}>
            <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Role</label>
            <select value={form.role} onChange={e=>setForm(f=>({...f,role:e.target.value}))} style={{ ...inp,width:"100%" }}>
              <option>Paramedic</option><option>EMT</option><option>Driver</option>
            </select>
          </div>
          <div style={{ flex:"1 1 140px" }}>
            <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Employment Type</label>
            <select value={form.employmentType} onChange={e=>setForm(f=>({...f,employmentType:e.target.value}))} style={{ ...inp,width:"100%" }}>
              <option value="full-time">Full-Time</option>
              <option value="part-time">Part-Time</option>
            </select>
          </div>
          <button type="submit" disabled={saving} style={{ padding:"10px 22px",borderRadius:8,background:C.indigo,color:"#fff",fontWeight:700,fontSize:13,border:"none",cursor:"pointer" }}>
            {saving ? "Adding..." : "Add Staff"}
          </button>
        </form>
      </SCard>

      <SCard title="👥 Staff Directory" sub={`${staffList.length} staff on record — set a weekly pattern once and their schedule is sent automatically, every week`} g={G.blue}>
        {loading ? (
          <div style={{ textAlign:"center",padding:"32px 0",color:C.muted,fontSize:13 }}>Loading...</div>
        ) : staffList.length===0 ? (
          <div style={{ textAlign:"center",padding:"32px 0",color:C.muted,fontSize:13 }}>No staff added yet.</div>
        ) : (
          <table style={{ width:"100%",borderCollapse:"collapse",fontSize:13 }}>
            <thead><tr>{["ID","Name","Role","Type","WhatsApp Number","Weekly Pattern",""].map(h=><th key={h} style={TH}>{h}</th>)}</tr></thead>
            <tbody>
              {staffList.map(s=>(
                <tr key={s.id}>
                  <td style={{ ...TD,fontWeight:700,color:C.muted,fontSize:11 }}>{s.id}</td>
                  <td style={{ ...TD,fontWeight:600,color:C.text }}>{s.name}</td>
                  <td style={TD}><Badge label={s.role} color={C.indigo} /></td>
                  <td style={TD}>{s.employmentType === "part-time" ? <Badge label="Part-Time" color={C.orange} /> : <Badge label="Full-Time" color={C.teal} />}</td>
                  <td style={TD}>{s.phone}</td>
                  <td style={{ ...TD,fontSize:11.5,color:C.muted }}>{s.employmentType === "part-time" ? "No recurring pattern — set by availability" : summarizePattern(s.pattern)}</td>
                  <td style={TD}>
                    <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
                      <button onClick={()=>openPatternEditor(s)} style={{ padding:"5px 12px",borderRadius:6,background:C.indigo+"18",border:`1px solid ${C.indigo}`,color:C.indigo,fontSize:11,fontWeight:600,cursor:"pointer" }}>
                        Set Pattern
                      </button>
                      <button onClick={()=>openInfoEditor(s)} style={{ padding:"5px 12px",borderRadius:6,background:C.teal+"18",border:`1px solid ${C.teal}`,color:C.teal,fontSize:11,fontWeight:600,cursor:"pointer" }}>
                        Edit
                      </button>
                      <button onClick={()=>deleteStaff(s)} style={{ padding:"5px 12px",borderRadius:6,background:C.red+"18",border:`1px solid ${C.red}`,color:C.red,fontSize:11,fontWeight:600,cursor:"pointer" }}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SCard>

      {editingStaff && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100 }}>
          <div style={{ background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:14,padding:"28px 32px",width:520,maxHeight:"80vh",overflowY:"auto",boxShadow:shadowMd }}>
            <div style={{ fontSize:16,fontWeight:700,color:C.text,marginBottom:4 }}>Weekly Shift Pattern — {editingStaff.name}</div>
            <div style={{ fontSize:12,color:C.muted,marginBottom:16 }}>This repeats every week. The system auto-sends it to {editingStaff.name} — no manual release needed.</div>
            {PATTERN_DAYS.map(({ key, label }) => {
              const slot = patternDraft[key];
              return (
                <div key={key} style={{ display:"flex",alignItems:"center",gap:10,padding:"8px 0",borderBottom:`1px solid ${C.border}` }}>
                  <label style={{ display:"flex",alignItems:"center",gap:6,width:110,fontSize:12.5,color:C.text,cursor:"pointer" }}>
                    <input type="checkbox" checked={!!slot} onChange={e=>toggleDay(key, e.target.checked)} />
                    {label}
                  </label>
                  {slot ? (
                    <div style={{ display:"flex",gap:6,flex:1 }}>
                      <input type="time" value={slot.start} onChange={e=>updateDaySlot(key,"start",e.target.value)} style={{ ...inp,flex:1 }} />
                      <input type="time" value={slot.end} onChange={e=>updateDaySlot(key,"end",e.target.value)} style={{ ...inp,flex:1 }} />
                      <input value={slot.ambulance} onChange={e=>updateDaySlot(key,"ambulance",e.target.value)} placeholder="AMB-01" style={{ ...inp,flex:1 }} />
                    </div>
                  ) : (
                    <div style={{ flex:1,fontSize:12,color:C.muted }}>OFF</div>
                  )}
                </div>
              );
            })}
            <div style={{ display:"flex",gap:10,marginTop:20,justifyContent:"flex-end" }}>
              <button onClick={()=>setEditingStaff(null)} style={{ padding:"9px 20px",borderRadius:8,background:"transparent",border:`1px solid ${C.border}`,color:C.sub,fontSize:13,cursor:"pointer" }}>Cancel</button>
              <button onClick={savePattern} disabled={savingPattern} style={{ padding:"9px 20px",borderRadius:8,background:C.indigo,border:"none",color:"#fff",fontSize:13,fontWeight:600,cursor:"pointer" }}>
                {savingPattern ? "Saving..." : "Save Pattern"}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingInfo && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100 }}>
          <div style={{ background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:14,padding:"28px 32px",width:420,boxShadow:shadowMd }}>
            <div style={{ fontSize:16,fontWeight:700,color:C.text,marginBottom:16 }}>Edit Staff — {editingInfo.name}</div>
            <div style={{ marginBottom:12 }}>
              <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Full Name</label>
              <input value={infoDraft.name} onChange={e=>setInfoDraft(d=>({...d,name:e.target.value}))} style={{ ...inp,width:"100%",boxSizing:"border-box" }} />
            </div>
            <div style={{ marginBottom:12 }}>
              <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>WhatsApp Number</label>
              <input value={infoDraft.phone} onChange={e=>setInfoDraft(d=>({...d,phone:e.target.value}))} style={{ ...inp,width:"100%",boxSizing:"border-box" }} />
            </div>
            <div style={{ marginBottom:12 }}>
              <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Role</label>
              <select value={infoDraft.role} onChange={e=>setInfoDraft(d=>({...d,role:e.target.value}))} style={{ ...inp,width:"100%" }}>
                <option>Paramedic</option><option>EMT</option><option>Driver</option>
              </select>
            </div>
            <div style={{ marginBottom:4 }}>
              <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Employment Type</label>
              <select value={infoDraft.employmentType} onChange={e=>setInfoDraft(d=>({...d,employmentType:e.target.value}))} style={{ ...inp,width:"100%" }}>
                <option value="full-time">Full-Time</option>
                <option value="part-time">Part-Time</option>
              </select>
            </div>
            <div style={{ display:"flex",gap:10,marginTop:20,justifyContent:"flex-end" }}>
              <button onClick={()=>setEditingInfo(null)} style={{ padding:"9px 20px",borderRadius:8,background:"transparent",border:`1px solid ${C.border}`,color:C.sub,fontSize:13,cursor:"pointer" }}>Cancel</button>
              <button onClick={saveInfo} disabled={savingInfo} style={{ padding:"9px 20px",borderRadius:8,background:C.indigo,border:"none",color:"#fff",fontSize:13,fontWeight:600,cursor:"pointer" }}>
                {savingInfo ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ═══════════════════════════════
   DASHBOARD SHELL
   ═══════════════════════════════ */
function DashboardShell({ user, onLogout }) {
  const [tab,setTab]=useState("dashboard");
  const directorName = user?.name || "Operations Director";
  const [showSignOut,setShowSignOut]=useState(false);
  const [conflictDeepLinkId, setConflictDeepLinkId] = useState(null);
  const leaveTypeMgmtRef = useRef(null);
  const content = { dashboard:<DashboardTab goToConflicts={()=>setTab("conflicts")}/>,scheduler:<SchedulerTab goToMonthly={()=>setTab("monthly")}/>,monthly:<DirectorMonthlyTab goToConflicts={()=>setTab("conflicts")}/>,leave:<LeaveTab/>,leaveTypes:<LeaveTypeManagement ref={leaveTypeMgmtRef}/>,availability:<AvailabilityManagement/>,conflicts:<ConflictCenter initialSelectedId={conflictDeepLinkId} onDeepLinkConsumed={()=>setConflictDeepLinkId(null)}/>,employees:<EmployeesTab/> };
  const titles  = { dashboard:"Workforce Dashboard",scheduler:"Auto Scheduler",monthly:"Monthly Schedule",leave:"Leave & Emergency",leaveTypes:"Leave Type Management",conflicts:"Conflict Intelligence Center",employees:"Employee Database" };
  const subs    = { dashboard:"Real-time ambulance manpower visibility and roster coverage",scheduler:"AI-powered shift scheduling based on availability and demand",monthly:"Review the generated rota, make edits, and publish it to staff",leave:"Manage leave applications and broadcast emergency shift coverage via WhatsApp",leaveTypes:"Manage leave categories and configure rules for staff applications.",conflicts:"Monitor, analyse and resolve workforce scheduling conflicts before they impact operations.",employees:"Staff profiles, certifications and employment records" };

  return (
    <div style={{ display:"flex",height:"100vh",background:C.bg,fontFamily:"'Inter','Segoe UI',sans-serif",color:C.text,overflow:"hidden" }} onClick={()=>setShowSignOut(false)}>
      {/* SIDEBAR — dark indigo matching login left panel */}
      <div style={{ width:220,background:C.sidebar,display:"flex",flexDirection:"column",flexShrink:0 }}>
        <div style={{ padding:"18px 16px 14px",borderBottom:"1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ width:38,height:38,borderRadius:"50%",background:"rgba(255,255,255,0.15)",marginBottom:8,display:"flex",alignItems:"center",justifyContent:"center" }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
          </div>
          <div style={{ fontSize:13.5,fontWeight:700,color:"#ffffff",lineHeight:1.2 }}>MediFlow</div>
          <div style={{ fontSize:10.5,color:"rgba(255,255,255,0.4)",marginTop:2 }}>Emergencies F&amp;R</div>
        </div>
        <nav style={{ flex:1,padding:"10px 8px" }}>
          {TABS.map(t=>(
            <div key={t.id} onClick={()=>setTab(t.id)} style={{ display:"flex",alignItems:"center",padding:"9px 12px",borderRadius:8,cursor:"pointer",marginBottom:2,background:tab===t.id?"rgba(255,255,255,0.12)":"transparent",color:tab===t.id?"#ffffff":"rgba(255,255,255,0.5)",fontWeight:tab===t.id?700:400,fontSize:13,border:tab===t.id?"1px solid rgba(255,255,255,0.15)":"1px solid transparent",transition:"all 0.15s" }}>
              {t.label}
            </div>
          ))}
        </nav>
        <div style={{ padding:"12px 14px",borderTop:"1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize:10.5,color:"rgba(255,255,255,0.25)",textAlign:"center" }}>v1.0 · emergencies.com.sg</div>
        </div>
      </div>

      {/* MAIN — white content area */}
      <div style={{ flex:1,display:"flex",flexDirection:"column",overflow:"hidden" }}>
        {/* TOPBAR */}
        <div style={{ background:"#ffffff",borderBottom:`1px solid ${C.border}`,padding:"0 28px",height:56,display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0,boxShadow:shadow }}>
          <div style={{ fontSize:11,color:C.muted }}>
            <div style={{ fontSize:10 }}>Today</div>
            <div style={{ fontWeight:600,color:C.sub }}>Mon, May 25</div>
          </div>
          <div style={{ flex:1,display:"flex",justifyContent:"center" }} onClick={e=>e.stopPropagation()}>
            <GlobalSearch
              onNavigate={(t)=>setTab(t)}
              onOpenConflict={(id)=>{ setConflictDeepLinkId(id); setTab("conflicts"); }}
            />
          </div>
          <div style={{ position:"relative" }} onClick={e=>{ e.stopPropagation(); setShowSignOut(v=>!v); }}>
            <div style={{ display:"flex",alignItems:"center",gap:8,cursor:"pointer",padding:"4px 6px",borderRadius:8,transition:"background 0.15s" }}>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:12,fontWeight:600,color:C.text }}>{directorName}</div>
                <div style={{ fontSize:10,color:C.muted }}>Operations Director</div>
              </div>
              <div style={{ width:34,height:34,borderRadius:"50%",background:C.indigo,display:"flex",alignItems:"center",justifyContent:"center" }}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
              </div>
            </div>
            {showSignOut && (
              <div style={{ position:"absolute",top:"calc(100% + 6px)",right:0,background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:10,boxShadow:"0 8px 24px rgba(0,0,0,0.12)",minWidth:160,zIndex:100,overflow:"hidden" }}>
                <div style={{ padding:"10px 14px 6px",borderBottom:`1px solid ${C.border}` }}>
                  <div style={{ fontSize:11,fontWeight:600,color:C.text }}>{directorName}</div>
                  <div style={{ fontSize:10,color:C.muted }}>Operations Director</div>
                </div>
                <div style={{ padding:"6px" }}>
                  <button onClick={onLogout} style={{ width:"100%",padding:"8px 10px",borderRadius:7,border:"none",background:"transparent",color:"#e53e3e",fontSize:12,fontWeight:500,cursor:"pointer",display:"flex",alignItems:"center",gap:7,textAlign:"left" }}>
                    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M6 2H3a1 1 0 00-1 1v10a1 1 0 001 1h3"/><path d="M11 11l3-3-3-3"/><path d="M14 8H6"/></svg>
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* CONTENT */}
        <div style={{ flex:1,overflowY:"auto",padding:"28px 32px",background:C.bg }}>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:16,marginBottom:4 }}>
            <div style={{ fontSize:24,fontWeight:800,color:C.text }}>{titles[tab]}</div>
            {tab==="leaveTypes" && (
              <button
                onClick={()=>leaveTypeMgmtRef.current?.openAdd()}
                onMouseEnter={e=>{ e.currentTarget.style.background=C.indigoDk; }}
                onMouseLeave={e=>{ e.currentTarget.style.background=C.indigo; }}
                style={{ display:"flex",alignItems:"center",gap:6,padding:"10px 18px",borderRadius:8,background:C.indigo,color:"#fff",fontWeight:700,fontSize:13,border:"none",cursor:"pointer",flexShrink:0,transition:"background 0.15s ease" }}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="8" y1="2" x2="8" y2="14"/><line x1="2" y1="8" x2="14" y2="8"/></svg>
                Add Leave Type
              </button>
            )}
          </div>
          <div style={{ fontSize:12.5,color:C.muted,marginBottom:24 }}>{subs[tab]}</div>
          {content[tab]}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════
   PARAMEDIC / DRIVER PORTAL
   ═══════════════════════════════ */
const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAY_NAMES   = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];


export function dateKey(y,m,d){ return `${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`; }

const CREW_PAIRS = [
  [{ name:"Marcus Ho",      role:"Driver"    }, { name:"Priya Nair",     role:"Paramedic" }],
  [{ name:"Wei Jian",       role:"EMT"       }, { name:"Siti Rahimah",   role:"Paramedic" }],
  [{ name:"Jamal Hassan",   role:"Driver"    }, { name:"Mei Lin",        role:"EMT"       }],
  [{ name:"Ryan Chong",     role:"Paramedic" }, { name:"Fatimah Zahra",  role:"Driver"    }],
  [{ name:"Lim Kah Wai",   role:"EMT"       }, { name:"Deepa Krishnan", role:"Paramedic" }],
];

function getDayCrews(dateStr, myAmbulance) {
  const d   = new Date(dateStr + "T00:00:00");
  const dow = d.getDay();
  if (dow === 0 || dow === 6) return [];
  const others = ["AMB-01","AMB-02","AMB-03"].filter(a => a !== myAmbulance);
  const seed   = d.getDate() + d.getMonth() * 7;
  return others.map((amb, i) => ({ ambulance: amb, members: CREW_PAIRS[(seed + i * 2) % CREW_PAIRS.length] }));
}


/* ── Paramedic: Monthly Schedule tab ── */
function PaScheduleTab() {
  const now = new Date();
  const [year,setYear]   = useState(now.getFullYear());
  const [month,setMonth] = useState(now.getMonth()); // 0-indexed for the calendar math
  const [data,setData]   = useState(null);   // published rota payload from /api/rota/my
  const [errMsg,setErrMsg] = useState(null); // "Schedule not published yet" etc.
  const [sel,setSel]     = useState(null);   // selected day entry
  const [view,setView]   = useState("calendar"); // "calendar" | "list"

  function load(y,m0) {
    setData(null); setErrMsg(null); setSel(null);
    http.get(`/api/rota/my?year=${y}&month=${m0+1}`).then(res=>{
      if (res?.error) setErrMsg(res.error); else setData(res);
    });
  }
  useEffect(()=>{ load(year,month); }, [year,month]);
  // Without this, a conflict resolved elsewhere (Conflict Center, the
  // Director's schedule grid, or a leave approval that auto-syncs into the
  // roster) never reaches this view — the Director's own Monthly Schedule
  // tab already refetches on "schedule:updated" (see DirectorMonthlyTab
  // above), but staff previously only ever saw a stale schedule until they
  // changed month or reloaded the page.
  useEffect(() => {
    const refresh = () => load(year, month);
    socket.on("schedule:updated", refresh);
    return () => socket.off("schedule:updated", refresh);
  }, [year, month]);

  function prevMonth(){ if(month===0){setMonth(11);setYear(y=>y-1);}else setMonth(m=>m-1); }
  function nextMonth(){ if(month===11){setMonth(0);setYear(y=>y+1);}else setMonth(m=>m+1); }

  const firstDay = new Date(year,month,1).getDay();
  const daysInMo = new Date(year,month+1,0).getDate();
  const cells = Array(firstDay).fill(null).concat(Array.from({length:daysInMo},(_,i)=>i+1));
  while(cells.length%7) cells.push(null);

  const byDate = {};
  (data?.days||[]).forEach(d=>{ byDate[d.date] = d; });

  const todayKey = dateKey(now.getFullYear(), now.getMonth(), now.getDate());

  const dayColor = (entry) => {
    if (!entry || entry.status==="rest") return C.muted;
    if (entry.status==="leave") return C.green;
    if (entry.status==="ph") return C.teal;
    if (entry.emergency) return C.orange;
    return C.indigo; // work
  };

  // ── Derived views over the loaded month ──
  const pad = (n) => String(n).padStart(2,"0");
  const days = data?.days || [];
  const workDays = days.filter(d => d.status==="work");
  const counts = {
    work:  workDays.length,
    rest:  days.filter(d=>d.status==="rest").length,
    leave: days.filter(d=>d.status==="leave").length,
    ph:    days.filter(d=>d.status==="ph").length,
  };
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
  const nextShift = workDays.find(d => d.date >= todayStr) || null; // first upcoming shift this month
  const isThisMonth = year===now.getFullYear() && month===now.getMonth();

  const prettyDate = (dateStr, opts={weekday:"short",day:"numeric",month:"short"}) =>
    new Date(dateStr+"T00:00:00").toLocaleDateString("en-SG", opts);

  // Export the month's working shifts as a calendar file (.ics) staff can
  // import into Google/Apple/Outlook Calendar.
  function downloadIcs() {
    if (!workDays.length) { showToast("No shifts to export this month.", "info"); return; }
    const stamp = (date, time) => `${date.replace(/-/g,"")}T${time.replace(":","")}00`;
    const dtstamp = new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z"); // e.g. 20260802T120000Z
    const lines = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//EFAR//Schedule//EN","CALSCALE:GREGORIAN"];
    workDays.forEach(d => {
      const desc = [
        d.ambulance ? `Ambulance ${d.ambulance}` : "",
        d.partner ? `With ${d.partner.name} (${d.partner.role})` : "",
        d.covering ? "Covering a colleague's leave" : "",
      ].filter(Boolean).join(", ");
      lines.push(
        "BEGIN:VEVENT",
        `UID:efar-${d.date}-${data.slot||"x"}@efar.com.sg`,
        `DTSTAMP:${dtstamp}`,
        `SUMMARY:${d.emergency ? "EFAR Emergency Shift" : "EFAR Shift"}${d.ambulance?` - ${d.ambulance}`:""}`,
        `DTSTART:${stamp(d.date, d.shift.start)}`,
        `DTEND:${stamp(d.date, d.shift.end)}`,
        ...(desc ? [`DESCRIPTION:${desc}`] : []),
        "END:VEVENT",
      );
    });
    lines.push("END:VCALENDAR");
    const blob = new Blob([lines.join("\r\n")], { type:"text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `efar-schedule-${year}-${pad(month+1)}.ics`;
    a.click(); URL.revokeObjectURL(a.href);
  }

  // Clean printable / save-as-PDF view of the month's working shifts.
  function printSchedule() {
    if (!workDays.length) { showToast("No shifts to print this month.", "info"); return; }
    const esc = (s) => String(s).replace(/[&<>]/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;" }[c]));
    const rows = workDays.map(d =>
      `<tr><td>${esc(prettyDate(d.date, {weekday:"short",day:"numeric",month:"short",year:"numeric"}))}</td>`
      + `<td>${d.shift.start}–${d.shift.end}</td>`
      + `<td>${esc(d.ambulance||"—")}${d.covering?" <em>(covering)</em>":""}${d.emergency?" 🚨":""}</td>`
      + `<td>${d.partner?esc(d.partner.name):"—"}</td></tr>`
    ).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>My EFAR Schedule — ${MONTH_NAMES[month]} ${year}</title>
      <style>*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:28px}
      h1{font-size:18px;margin:0 0 2px}.sub{font-size:12px;color:#666;margin:0 0 12px}
      table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:5px 8px;text-align:left;font-size:12px}th{background:#eef}</style></head>
      <body><h1>${esc(data.role||"")} Schedule — ${MONTH_NAMES[month]} ${year}</h1>
      <div class="sub">${workDays.length} working shift(s) · exported ${new Date().toLocaleDateString("en-SG")}</div>
      <table><thead><tr><th>Date</th><th>Shift</th><th>Ambulance</th><th>Paired crew</th></tr></thead><tbody>${rows}</tbody></table>
      <script>window.onload=function(){setTimeout(function(){window.print()},250)}</script></body></html>`;
    const w = window.open("", "_blank");
    if (!w) { showToast("Allow pop-ups to print your schedule.", "error"); return; }
    w.document.write(html); w.document.close();
  }

  return (
    <>
      <SCard title={`📅 ${MONTH_NAMES[month]} ${year}`} g={G.indigo}
        style={{ marginBottom:20 }}
        sub={
          <div style={{ display:"flex",gap:12,alignItems:"center",marginTop:4 }}>
            <button onClick={prevMonth} style={{ padding:"5px 14px",borderRadius:6,background:C.cardDeep,border:`1px solid ${C.border}`,cursor:"pointer",fontSize:13 }}>‹ Prev</button>
            <button onClick={nextMonth} style={{ padding:"5px 14px",borderRadius:6,background:C.cardDeep,border:`1px solid ${C.border}`,cursor:"pointer",fontSize:13 }}>Next ›</button>
            {!isThisMonth && (
              <button onClick={()=>{ setYear(now.getFullYear()); setMonth(now.getMonth()); }}
                style={{ padding:"5px 12px",borderRadius:6,background:`${C.indigo}0c`,border:`1px solid ${C.indigo}`,color:C.indigo,cursor:"pointer",fontSize:12.5,fontWeight:700 }}>Today</button>
            )}
            {data && (
              <span style={{ fontSize:11.5,fontWeight:700,color:C.green,background:`${C.green}12`,border:`1px solid ${C.green}40`,borderRadius:12,padding:"3px 11px" }}>
                ● Published{data.ambulance?` · ${data.ambulance}`:""}
              </span>
            )}
          </div>
        }>

        {/* Not published yet (or no rota) — staff can only see PUBLISHED schedules */}
        {errMsg && (
          <div style={{ textAlign:"center",padding:"48px 0",color:C.muted }}>
            <div style={{ fontSize:44,opacity:0.18,marginBottom:14 }}>🔒</div>
            <div style={{ fontSize:15,fontWeight:700,color:C.sub,marginBottom:6 }}>
              {errMsg==="Schedule not published yet" ? `The ${MONTH_NAMES[month]} ${year} schedule hasn't been published yet` : errMsg}
            </div>
            <div style={{ fontSize:12.5,maxWidth:360,margin:"0 auto",lineHeight:1.6 }}>
              Your roster will appear here once the Operations Director publishes it. Check back later.
            </div>
          </div>
        )}

        {!errMsg && !data && (
          <div style={{ textAlign:"center",padding:"48px 0",color:C.muted,fontSize:13 }}>Loading your schedule…</div>
        )}

        {data && (
          <>
            {/* Next shift — quick glance at the upcoming working day */}
            {isThisMonth && (
              <div style={{ borderRadius:10,border:`1px solid ${C.indigo}30`,background:`${C.indigo}08`,padding:"12px 16px",marginBottom:14,display:"flex",alignItems:"center",gap:14,flexWrap:"wrap" }}>
                <div style={{ fontSize:22 }}>{nextShift?.emergency ? "🚨" : "🚑"}</div>
                <div style={{ flex:1,minWidth:180 }}>
                  <div style={{ fontSize:10.5,fontWeight:700,color:C.muted,letterSpacing:"0.05em" }}>YOUR NEXT SHIFT</div>
                  {nextShift ? (
                    <div style={{ fontSize:14,fontWeight:700,color:C.text }}>
                      {prettyDate(nextShift.date, {weekday:"long",day:"numeric",month:"long"})} · {nextShift.shift.start}–{nextShift.shift.end}
                      <span style={{ color:C.indigo }}> · {nextShift.ambulance}</span>
                      {nextShift.covering && <span style={{ color:C.orange,fontWeight:700,fontSize:12 }}> · covering</span>}
                      {nextShift.partner && <span style={{ color:C.sub,fontWeight:600,fontSize:12.5 }}> · with {nextShift.partner.name}</span>}
                    </div>
                  ) : (
                    <div style={{ fontSize:13.5,fontWeight:600,color:C.sub }}>No more shifts scheduled this month — enjoy the rest!</div>
                  )}
                </div>
              </div>
            )}

            {/* Month summary + actions */}
            <div style={{ display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",marginBottom:14 }}>
              {[["Working",counts.work,C.indigo],["Rest",counts.rest,C.muted],["Leave",counts.leave,C.green],["Public Hol.",counts.ph,C.teal]].map(([l,v,c])=>(
                <div key={l} style={{ borderRadius:8,border:`1px solid ${C.border}`,padding:"6px 12px",minWidth:74 }}>
                  <div style={{ fontSize:17,fontWeight:800,color:c }}>{v}</div>
                  <div style={{ fontSize:10.5,color:C.muted }}>{l}</div>
                </div>
              ))}
              <div style={{ flex:1 }} />
              <div style={{ display:"flex",borderRadius:7,overflow:"hidden",border:`1px solid ${C.border}` }}>
                {[["calendar","📅 Calendar"],["list","📋 List"]].map(([v,label])=>(
                  <button key={v} onClick={()=>setView(v)}
                    style={{ padding:"6px 12px",border:"none",background:view===v?C.indigo:"#fff",color:view===v?"#fff":C.sub,fontSize:12,fontWeight:600,cursor:"pointer" }}>{label}</button>
                ))}
              </div>
              <button onClick={downloadIcs} title="Import your shifts into Google / Apple / Outlook Calendar"
                style={{ padding:"6px 13px",borderRadius:7,border:`1px solid ${C.border}`,background:"#fff",color:C.sub,fontSize:12,fontWeight:600,cursor:"pointer" }}>📅 Add to Calendar</button>
              <button onClick={printSchedule}
                style={{ padding:"6px 13px",borderRadius:7,border:`1px solid ${C.border}`,background:"#fff",color:C.sub,fontSize:12,fontWeight:600,cursor:"pointer" }}>🖨 Print</button>
            </div>

            {/* Legend */}
            <div style={{ display:"flex",gap:12,flexWrap:"wrap",marginBottom:16 }}>
              {[["Working Day",C.indigo],["Emergency Shift",C.orange],["Approved Leave",C.green],["Public Holiday",C.teal],["Rest Day","#9ca3af"]].map(([l,c])=>(
                <span key={l} style={{ display:"flex",alignItems:"center",gap:5,fontSize:11.5,color:C.sub }}>
                  <span style={{ width:10,height:10,borderRadius:2,background:c,display:"inline-block" }} />{l}
                </span>
              ))}
            </div>

            {/* Calendar view */}
            {view==="calendar" && (<>
            {/* Day headers */}
            <div style={{ display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:3,marginBottom:3 }}>
              {DAY_NAMES.map(d=><div key={d} style={{ textAlign:"center",fontSize:11,fontWeight:600,color:C.muted,padding:"4px 0" }}>{d}</div>)}
            </div>
            {/* Calendar cells */}
            <div style={{ display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:3 }}>
              {cells.map((day,i)=>{
                if(!day) return <div key={`e${i}`} />;
                const key = dateKey(year,month,day);
                const entry = byDate[key];
                const status = entry?.status || "rest";
                const col = dayColor(entry);
                const isSelected = sel?.date===key;
                const isToday = key===todayKey;
                return (
                  <div key={key} onClick={()=>{ if(status!=="rest") setSel(isSelected?null:entry); }}
                    style={{ minHeight:72,borderRadius:8,padding:"6px 8px",background:isSelected?`${col}28`:`${col}10`,border:`1.5px solid ${isSelected?col:col+"40"}`,cursor:status==="rest"?"default":"pointer",transition:"all 0.12s" }}>
                    <div style={{ fontSize:11,fontWeight:700,color:isToday?C.indigo:C.text,marginBottom:2 }}>
                      {day}{isToday&&<span style={{ fontSize:9,marginLeft:3,color:C.indigo,fontWeight:800 }}>TODAY</span>}
                    </div>
                    <div style={{ fontSize:10,fontWeight:600,color:col,lineHeight:1.45 }}>
                      {status==="work" && (
                        <>
                          {entry.emergency && <div>🚨 Emergency</div>}
                          <div style={{ fontWeight:700 }}>{entry.shift.start}–{entry.shift.end}</div>
                          <div style={{ color:C.teal,fontWeight:700,fontSize:9 }}>{entry.ambulance}{entry.covering && " (cover)"}</div>
                          {entry.partner && <div style={{ color:C.sub,fontWeight:600,fontSize:9 }}>{entry.partner.name.split(" ")[0]}</div>}
                        </>
                      )}
                      {status==="leave" && <div>✅ Leave<br/><span style={{ fontSize:9 }}>Approved</span></div>}
                      {status==="ph" && <div>🎉 Public Holiday</div>}
                      {status==="rest" && <div style={{ color:C.muted,fontWeight:500 }}>Rest Day</div>}
                    </div>
                  </div>
                );
              })}
            </div>
            </>)}

            {/* List (agenda) view — just the days you're on, in order */}
            {view==="list" && (
              <div style={{ display:"flex",flexDirection:"column",gap:6 }}>
                {days.filter(d=>d.status!=="rest").length===0 && (
                  <div style={{ textAlign:"center",padding:"24px 0",color:C.muted,fontSize:13 }}>No working days, leave or public holidays this month.</div>
                )}
                {days.filter(d=>d.status!=="rest").map(d=>{
                  const col = dayColor(d);
                  const isToday = d.date===todayStr;
                  return (
                    <div key={d.date} onClick={()=>{ if(d.status==="work") setSel(d); }}
                      style={{ display:"flex",alignItems:"center",gap:12,padding:"9px 12px",borderRadius:9,border:`1px solid ${isToday?C.indigo:C.border}`,background:isToday?`${C.indigo}08`:"#fff",cursor:d.status==="work"?"pointer":"default" }}>
                      <div style={{ width:44,textAlign:"center",flexShrink:0 }}>
                        <div style={{ fontSize:16,fontWeight:800,color:isToday?C.indigo:C.text }}>{d.date.slice(8)}</div>
                        <div style={{ fontSize:9.5,color:C.muted,fontWeight:600 }}>{d.day}</div>
                      </div>
                      <div style={{ width:4,alignSelf:"stretch",borderRadius:2,background:col }} />
                      <div style={{ flex:1,minWidth:0 }}>
                        {d.status==="work" && (
                          <>
                            <div style={{ fontSize:13,fontWeight:700,color:C.text }}>
                              {d.emergency && <span style={{ color:C.orange }}>🚨 </span>}{d.shift.start}–{d.shift.end}
                              <span style={{ color:C.indigo }}> · {d.ambulance}</span>
                              {d.covering && <span style={{ fontSize:10.5,fontWeight:700,color:C.orange,background:`${C.orange}15`,borderRadius:10,padding:"1px 7px",marginLeft:6 }}>covering</span>}
                            </div>
                            {d.partner && <div style={{ fontSize:11.5,color:C.sub }}>with {d.partner.name} ({d.partner.role})</div>}
                          </>
                        )}
                        {d.status==="leave" && <div style={{ fontSize:13,fontWeight:700,color:C.green }}>✅ Approved Leave</div>}
                        {d.status==="ph" && <div style={{ fontSize:13,fontWeight:700,color:C.teal }}>🎉 Public Holiday</div>}
                      </div>
                      {isToday && <span style={{ fontSize:9,color:C.indigo,fontWeight:800 }}>TODAY</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </SCard>

      {/* Detail panel — who you're working with that day */}
      {sel && (()=>{
        const d = new Date(sel.date+"T00:00:00");
        return (
          <SCard title="Shift Details" g={G.indigo}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",flexWrap:"wrap",gap:12 }}>
              <div>
                <div style={{ fontSize:18,fontWeight:800,color:C.text,marginBottom:6 }}>
                  {d.toLocaleDateString("en-SG",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}
                </div>
                {sel.status==="work" && (
                  <>
                    {sel.emergency && (
                      <div style={{ display:"inline-block",padding:"7px 18px",borderRadius:18,background:`${C.orange}12`,color:C.orange,fontWeight:800,fontSize:13.5,marginBottom:12 }}>
                        🚨 Emergency Shift
                      </div>
                    )}
                    <div style={{ display:"flex",gap:26,flexWrap:"wrap",marginBottom:14 }}>
                      <div>
                        <div style={{ fontSize:10.5,fontWeight:700,color:C.muted,letterSpacing:"0.05em" }}>SHIFT HOURS</div>
                        <div style={{ fontSize:15,fontWeight:700,color:C.text }}>{sel.shift.start} – {sel.shift.end}</div>
                      </div>
                      <div>
                        <div style={{ fontSize:10.5,fontWeight:700,color:C.muted,letterSpacing:"0.05em" }}>AMBULANCE UNIT</div>
                        <div style={{ fontSize:15,fontWeight:700,color:C.text }}>{sel.ambulance}{sel.covering && <span style={{ color:C.orange,fontWeight:700,fontSize:11 }}> (covering leave)</span>}</div>
                      </div>
                    </div>
                    {sel.partner ? (
                      <div style={{ borderRadius:10,background:`${C.indigo}08`,border:`1px solid ${C.indigo}25`,padding:"12px 16px",maxWidth:340 }}>
                        <div style={{ fontSize:10.5,fontWeight:700,color:C.muted,letterSpacing:"0.05em",marginBottom:8 }}>
                          PAIRED {sel.partner.role.toUpperCase()}
                        </div>
                        <div style={{ display:"flex",alignItems:"center",gap:10 }}>
                          <div style={{ width:36,height:36,borderRadius:"50%",background:C.indigo,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,fontSize:13 }}>
                            {sel.partner.name.split(" ").map(w=>w[0]).slice(0,2).join("")}
                          </div>
                          <div>
                            <div style={{ fontSize:14,fontWeight:700,color:C.text }}>{sel.partner.name}</div>
                            <div style={{ fontSize:11.5,color:C.indigo,fontWeight:600 }}>{sel.partner.role}</div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize:12,color:C.muted }}>
                        {sel.emergency ? "One-off emergency callout — no paired crew assignment." : "No paired crew member assigned for your unit this month."}
                      </div>
                    )}
                  </>
                )}
                {sel.status==="leave" && <div style={{ fontSize:14,color:C.green,fontWeight:700 }}>✅ Approved Leave — enjoy your day off.</div>}
                {sel.status==="ph" && <div style={{ fontSize:14,color:C.teal,fontWeight:700 }}>🎉 Public Holiday allocation — you are off this day.</div>}
              </div>
              <button onClick={()=>setSel(null)} style={{ padding:"6px 14px",borderRadius:6,border:`1px solid ${C.border}`,background:"transparent",color:C.muted,cursor:"pointer",fontSize:12 }}>✕ Close</button>
            </div>
          </SCard>
        );
      })()}
    </>
  );
}

/* ── Paramedic: Profile tab ── */
function PaProfileTab({ staff }) {
  return (
    <>
      <Card g={G.indigo} style={{ padding:"28px 28px",marginBottom:20,display:"flex",alignItems:"center",gap:24 }}>
        <div style={{ width:72,height:72,borderRadius:"50%",background:G.indigo,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
          <svg width="28" height="28" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
        </div>
        <div>
          <div style={{ fontSize:22,fontWeight:800,color:C.text,marginBottom:4 }}>{staff.name}</div>
          <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
            <Badge label={staff.role} color={C.indigo} />
            <Badge label={staff.station} color={C.teal} />
            <Badge label="Active" color={C.green} />
          </div>
        </div>
      </Card>
      <div style={{ background:`${C.yellow}12`,border:`1px solid ${C.yellow}40`,borderRadius:10,padding:"12px 18px",marginBottom:20,fontSize:13,color:C.sub }}>
        ℹ️ Profile updates require HR approval. Contact your Operations Director for any changes.
      </div>
      <SCard title="Employee Information" g={G.indigo}>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:0 }}>
          {[
            ["Employee ID",    staff.employeeId],
            ["Full Name",      staff.name],
            ["Email Address",  staff.email],
            ["Phone Number",   staff.phone],
            ["Role",           staff.role],
            ["Assigned Station",staff.station],
            ["Emergency Contact",staff.emergencyContact,"full"],
          ].map(([label,val,span])=>(
            <div key={label} style={{ gridColumn:span==="full"?"1/-1":"auto",padding:"14px 0",borderBottom:`1px solid ${C.border}`,display:"flex",flexDirection:"column",gap:4 }}>
              <div style={{ fontSize:11,color:C.muted,textTransform:"uppercase",letterSpacing:"0.07em" }}>{label}</div>
              <div style={{ fontSize:13.5,fontWeight:500,color:C.text }}>{val}</div>
            </div>
          ))}
        </div>
      </SCard>
    </>
  );
}

/* ── Paramedic: Settings tab ── */
function PaSettingsTab() {
  const [form,setForm] = useState({ current:"",newPw:"",confirm:"" });
  const [msg, setMsg]  = useState(null); // { type:"success"|"error", text }
  const [saving,setSaving] = useState(false);

  async function handleSave() {
    if(!form.current||!form.newPw||!form.confirm){ setMsg({type:"error",text:"All fields are required."}); return; }
    if(form.newPw!==form.confirm)                 { setMsg({type:"error",text:"Passwords do not match."}); return; }
    if(form.newPw.length<8)                       { setMsg({type:"error",text:"Password must be at least 8 characters."}); return; }

    setSaving(true);
    const res = await http.put("/api/auth/password", { currentPassword: form.current, newPassword: form.newPw });
    setSaving(false);

    if (res?.error) { setMsg({type:"error",text:res.error}); return; }
    setMsg({type:"success",text:"Password updated successfully!"}); setForm({current:"",newPw:"",confirm:""});
  }

  const inp = { width:"100%",background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:8,padding:"10px 14px",color:C.text,fontSize:13,outline:"none",boxSizing:"border-box" };
  const lbl = { fontSize:11.5,fontWeight:500,color:C.sub,display:"block",marginBottom:6 };

  return (
    <SCard title="🔒 Change Password" sub="Update your account password" g={G.indigo} style={{ maxWidth:480 }}>
      {msg && (
        <div style={{ background:msg.type==="success"?`${C.green}12`:`${C.red}12`,border:`1px solid ${msg.type==="success"?C.green:C.red}`,borderRadius:8,padding:"10px 14px",fontSize:12.5,color:msg.type==="success"?C.green:C.red,marginBottom:14 }}>
          {msg.type==="success"?"✅":"❌"} {msg.text}
        </div>
      )}
      <div style={{ marginBottom:14 }}><label style={lbl}>Current Password</label><input type="password" placeholder="••••••••" value={form.current} onChange={e=>setForm(f=>({...f,current:e.target.value}))} style={inp} /></div>
      <div style={{ marginBottom:14 }}><label style={lbl}>New Password</label><input type="password" placeholder="••••••••" value={form.newPw} onChange={e=>setForm(f=>({...f,newPw:e.target.value}))} style={inp} /></div>
      <div style={{ marginBottom:20 }}><label style={lbl}>Confirm New Password</label><input type="password" placeholder="••••••••" value={form.confirm} onChange={e=>setForm(f=>({...f,confirm:e.target.value}))} style={inp} /></div>
      <button onClick={handleSave} disabled={saving} style={{ padding:"11px 28px",borderRadius:8,background:C.indigo,color:"#fff",fontWeight:700,fontSize:14,border:"none",cursor:"pointer" }}>{saving ? "Saving..." : "Save Changes"}</button>
    </SCard>
  );
}

/* ── Paramedic shell ── */
const PA_TABS = [
  { id:"dashboard", label:"Dashboard"       },
  { id:"schedule",  label:"Monthly Schedule"},
  { id:"leave",     label:"Leave Management" },
  { id:"profile",   label:"Profile"         },
  { id:"settings",  label:"Settings"        },
];

function ParamedicShell({ user, onLogout }) {
  const [tab,setTab] = useState("dashboard");
  const [showSignOut,setShowSignOut] = useState(false);
  const [staffRec,setStaffRec] = useState(null); // Staff record from the DB (phone, etc.)
  const staffLeaveRef = useRef(null);
  // Set right before switching to the "leave" tab from the Next Shift
  // Briefing's "Report Unable To Attend" action; StaffLeaveTab only mounts
  // once tab==="leave", so its ref isn't available until after that switch —
  // this flag lets the effect below open its Apply Leave form the moment it does.
  const [pendingUnavailableIntent, setPendingUnavailableIntent] = useState(false);

  useEffect(() => {
    if (!user?.staffId) return;
    http.get(`/api/staff/${user.staffId}`).then(res => { if (res && !res.error) setStaffRec(res); });
  }, [user?.staffId]);

  useEffect(() => {
    if (tab === "leave" && pendingUnavailableIntent && staffLeaveRef.current) {
      staffLeaveRef.current.openApplyForm("Emergency Leave");
      setPendingUnavailableIntent(false);
    }
  }, [tab, pendingUnavailableIntent]);

  function reportUnableToAttend() {
    setPendingUnavailableIntent(true);
    setTab("leave");
  }

  // Real identity comes from the logged-in account + their Staff record;
  // station/emergency contact aren't stored in the DB yet, so keep defaults.
  const staff = {
    name:  user?.name  || staffRec?.name || "Staff Member",
    role:  user?.role  || staffRec?.role || "Staff",
    email: user?.email || "—",
    employeeId: user?.staffId || "—",
    phone: staffRec?.phone ? String(staffRec.phone) : "",
    station: "Bedok Station",
    emergencyContact: "—",
  };

  function renderContent() {
    if(tab==="dashboard") return <PaDashboardTab staff={staff} onReportUnavailable={reportUnableToAttend} onNavigateTab={setTab} />;
    if(tab==="schedule")  return <PaScheduleTab />;
    if(tab==="profile")   return <PaProfileTab staff={staff} />;
    if(tab==="settings")  return <PaSettingsTab />;
    if(tab==="leave")     return <StaffLeaveTab staff={staff} ref={staffLeaveRef} />;
  }

  const titles = { dashboard:"My Dashboard",schedule:"Monthly Schedule",leave:"Leave Management",profile:"My Profile",settings:"Settings" };
  const subs   = { dashboard:"Your shifts, stats, and upcoming schedule",schedule:"View your monthly roster and shift details",leave:"Apply for leave, track approval status, and manage your time off.",profile:"Your employment details and contact information",settings:"Manage your account and password" };

  return (
    <div style={{ display:"flex",height:"100vh",background:C.bg,fontFamily:"'Inter','Segoe UI',sans-serif",color:C.text,overflow:"hidden" }} onClick={()=>setShowSignOut(false)}>
      <div style={{ width:220,background:C.sidebar,display:"flex",flexDirection:"column",flexShrink:0 }}>
        <div style={{ padding:"18px 16px 14px",borderBottom:"1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ width:38,height:38,borderRadius:"50%",background:"rgba(255,255,255,0.15)",marginBottom:8,display:"flex",alignItems:"center",justifyContent:"center" }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
          </div>
          <div style={{ fontSize:13,fontWeight:700,color:"#ffffff",lineHeight:1.2 }}>{staff.name}</div>
          <div style={{ fontSize:10.5,color:"rgba(255,255,255,0.4)",marginTop:2 }}>{staff.role} · {staff.station}</div>
        </div>
        <nav style={{ flex:1,padding:"10px 8px" }}>
          {PA_TABS.map(t=>(
            <div key={t.id} onClick={()=>setTab(t.id)} style={{ display:"flex",alignItems:"center",padding:"9px 12px",borderRadius:8,cursor:"pointer",marginBottom:2,background:tab===t.id?"rgba(255,255,255,0.12)":"transparent",color:tab===t.id?"#ffffff":"rgba(255,255,255,0.5)",fontWeight:tab===t.id?700:400,fontSize:13,border:tab===t.id?"1px solid rgba(255,255,255,0.15)":"1px solid transparent" }}>
              {t.label}
            </div>
          ))}
        </nav>
        <div style={{ padding:"12px 14px",borderTop:"1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize:10.5,color:"rgba(255,255,255,0.25)",textAlign:"center" }}>v1.0 · EFAR Staff Portal</div>
        </div>
      </div>
      <div style={{ flex:1,display:"flex",flexDirection:"column",overflow:"hidden" }}>
        <div style={{ background:"#ffffff",borderBottom:`1px solid ${C.border}`,padding:"0 28px",height:56,display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0,boxShadow:shadow }}>
          <div style={{ fontSize:11,color:C.muted }}><div style={{ fontSize:10 }}>Today</div><div style={{ fontWeight:600,color:C.sub }}>Mon, Jun 30</div></div>
          <div style={{ position:"relative" }} onClick={e=>{ e.stopPropagation(); setShowSignOut(v=>!v); }}>
            <div style={{ display:"flex",alignItems:"center",gap:8,cursor:"pointer",padding:"4px 6px",borderRadius:8 }}>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:12,fontWeight:600,color:C.text }}>{staff.name}</div>
                <div style={{ fontSize:10,color:C.muted }}>{staff.role}</div>
              </div>
              <div style={{ width:34,height:34,borderRadius:"50%",background:C.indigo,display:"flex",alignItems:"center",justifyContent:"center" }}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
              </div>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke={C.muted} strokeWidth="1.5" strokeLinecap="round" style={{ transition:"transform 0.15s",transform:showSignOut?"rotate(180deg)":"rotate(0deg)" }}><path d="M2 4l4 4 4-4"/></svg>
            </div>
            {showSignOut && (
              <div style={{ position:"absolute",top:"calc(100% + 6px)",right:0,background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:10,boxShadow:"0 8px 24px rgba(0,0,0,0.12)",minWidth:160,zIndex:100,overflow:"hidden" }}>
                <div style={{ padding:"10px 14px 6px",borderBottom:`1px solid ${C.border}` }}>
                  <div style={{ fontSize:11,fontWeight:600,color:C.text }}>{staff.name}</div>
                  <div style={{ fontSize:10,color:C.muted }}>{staff.role}</div>
                </div>
                <div style={{ padding:"6px" }}>
                  <button onClick={onLogout} style={{ width:"100%",padding:"8px 10px",borderRadius:7,border:"none",background:"transparent",color:"#e53e3e",fontSize:12,fontWeight:500,cursor:"pointer",display:"flex",alignItems:"center",gap:7,textAlign:"left" }}>
                    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M6 2H3a1 1 0 00-1 1v10a1 1 0 001 1h3"/><path d="M11 11l3-3-3-3"/><path d="M14 8H6"/></svg>
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        <div style={{ flex:1,overflowY:"auto",padding:"28px 32px",background:C.bg }}>
          <div style={{ fontSize:24,fontWeight:800,color:C.text,marginBottom:4 }}>{titles[tab]}</div>
          <div style={{ fontSize:12.5,color:C.muted,marginBottom:24 }}>{subs[tab]}</div>
          {renderContent()}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════
   APP ROOT
   ═══════════════════════════════ */
/* ── Global toast notifications — immediate feedback for key actions ── */
function ToastHost() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    function onToast(e) {
      const toast = e.detail;
      setToasts(t => [...t, toast]);
      // Toasts with an action (e.g. "Undo") stay up longer — 3.5s isn't
      // enough time to read the message AND decide to click something.
      setTimeout(() => setToasts(t => t.filter(x => x.id !== toast.id)), toast.action ? 5500 : 3500);
    }
    window.addEventListener("app:toast", onToast);
    return () => window.removeEventListener("app:toast", onToast);
  }, []);

  function dismiss(id) {
    setToasts(t => t.filter(x => x.id !== id));
  }

  if (toasts.length === 0) return null;

  const colors = { success: C.green, error: C.red, info: C.blue };
  const icons  = { success: "✅", error: "❌", info: "ℹ️" };

  return (
    <div style={{ position:"fixed",top:20,right:20,zIndex:1000,display:"flex",flexDirection:"column",gap:8 }}>
      {toasts.map(t=>(
        <div key={t.id} style={{ padding:"12px 18px",borderRadius:10,fontSize:13,fontWeight:600,color:"#fff",background:colors[t.type]||C.green,boxShadow:"0 8px 24px rgba(0,0,0,0.18)",maxWidth:340,display:"flex",alignItems:"center",gap:14,justifyContent:"space-between" }}>
          <span>{icons[t.type]||"✅"} {t.message}</span>
          {t.action && (
            <button
              onClick={() => { dismiss(t.id); t.action.onClick(); }}
              style={{ background:"rgba(255,255,255,0.2)",border:"1px solid rgba(255,255,255,0.4)",borderRadius:6,color:"#fff",fontSize:12,fontWeight:700,padding:"4px 10px",cursor:"pointer",flexShrink:0,whiteSpace:"nowrap" }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [view,setView]=useState("checking"); // checking | login | dashboard
  const [user,setUser]=useState(null);

  // Restore a session from a previously-stored token, verifying it against
  // the backend rather than trusting the client-side copy — an
  // expired/tampered token bounces back to the login screen.
  useEffect(() => {
    if (!http.getToken()) { setView("login"); return; }
    http.get("/api/auth/me").then(res => {
      if (res?.user) {
        const u = res.user;
        setUser({ id:u.sub, email:u.email, name:u.name, portal:u.portal, role:u.role, staffId:u.staffId });
        setView("dashboard");
      } else {
        http.clearToken();
        setView("login");
      }
    });
  }, []);

  // Any API call that 401s (expired/invalid token) drops straight back to login.
  useEffect(() => {
    function onUnauthorized() { http.clearToken(); setUser(null); setView("login"); }
    window.addEventListener("auth:unauthorized", onUnauthorized);
    return () => window.removeEventListener("auth:unauthorized", onUnauthorized);
  }, []);

  function logout() {
    http.clearToken();
    setUser(null);
    setView("login");
  }

  if (view==="checking") return <ToastHost />;

  return (
    <>
      {view==="dashboard" && user ? (
        user.portal==="staff" ? <ParamedicShell user={user} onLogout={logout} /> : <DashboardShell user={user} onLogout={logout} />
      ) : (
        <LoginPage onLogin={(u)=>{ setUser(u); setView("dashboard"); }} />
      )}
      <ToastHost />
    </>
  );
}
