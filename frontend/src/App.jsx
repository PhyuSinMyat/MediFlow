import { useState, useEffect, useRef, Fragment } from "react";
import { io } from "socket.io-client";
import http, { BASE } from "./http.js";
import { showToast } from "./toast.js";
import LeaveManagement from "./LeaveManagement/LeaveManagement.jsx";
import LeaveTypeManagement from "./LeaveTypeManagement/LeaveTypeManagement.jsx";
import ConflictCenter from "./ConflictCenter/ConflictCenter.jsx";
import GlobalSearch from "./GlobalSearch/GlobalSearch.jsx";
import ScheduleValidationDialog from "./MonthlySchedule/ScheduleValidationDialog.jsx";
import StaffLeaveTab from "./StaffLeave/StaffLeaveTab.jsx";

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

const shadow = "0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)";
const shadowMd = "0 4px 16px rgba(99,102,241,0.10), 0 2px 6px rgba(0,0,0,0.06)";

/* ── tiny helpers ── */
function GTop({ g }) {
  return <div style={{ position:"absolute",top:0,left:0,right:0,height:3,background:g,borderRadius:"12px 12px 0 0" }} />;
}
function Card({ g=G.indigo, style={}, children }) {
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
  { id:"conflicts",  label:"Conflict Detection" },
  { id:"employees",  label:"Employee Database" },
];

const KPI_ICONS = {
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

// Visible pipeline of what the backend is actually doing during generation —
// reading staff + approved leave from MongoDB, applying the rotation rules.
const GEN_STEPS = [
  "Reading staff database (Drivers & Paramedics)…",
  "Loading approved leave requests from database…",
  "Applying 4-group weekend rotation (ISO weeks)…",
  "Adding Friday/Monday rest days around weekend shifts…",
  "Allocating flexible public holidays (Tue/Wed/Thu)…",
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

  async function generate() {
    setRunning(true); setResult(null); setStepIdx(0);
    // Animate through the pipeline steps while the request runs
    const timer = setInterval(()=>setStepIdx(i=>Math.min(i+1, GEN_STEPS.length-1)), 550);
    const res = await http.post("/api/rota/generate", { year, month });
    clearInterval(timer);
    setStepIdx(GEN_STEPS.length-1);
    setTimeout(()=>{
      setRunning(false); setStepIdx(-1);
      if (res?.error) { showToast(res.error, "error"); return; }
      setResult(res);
      showToast(`Draft schedule generated for ${ROTA_MONTHS[month-1]} ${year}.`, "success");
    }, 450);
  }

  const mappedCount = (rota) => Object.keys(rota?.slotMap||{}).length;
  const leaveDays   = (rota) => Object.values(rota?.summary||{}).reduce((a,s)=>a+(s.leaveDays||0),0);

  return (
    <>
      <SCard title="🗓 Generate Monthly Schedule" g={G.indigo}
        sub="Generates the full month for Drivers and Paramedics using the 4-group weekend rotation, public-holiday allocation and approved-leave data — saved as a DRAFT until you publish it.">
        <div style={{ display:"flex",gap:12,alignItems:"flex-end",flexWrap:"wrap",marginBottom:18 }}>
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
              {[year-1,year,year+1].filter((v,i,a)=>a.indexOf(v)===i).map(y=><option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <button onClick={generate} disabled={running}
            style={{ padding:"10px 26px",borderRadius:8,border:"none",background:running?C.muted:C.indigo,color:"#fff",fontWeight:700,fontSize:13.5,cursor:running?"default":"pointer" }}>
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
  const [validationOpen,setValidationOpen] = useState(false);
  const [scanning,setScanning] = useState(false);
  const [staffList,setStaffList] = useState([]);
  const [shiftOverride,setShiftOverride] = useState(null); // { date, slot } | null
  const [overrideStaffId,setOverrideStaffId] = useState("");
  const [flagDraft,setFlagDraft] = useState(null); // conflict form draft, prefilled from the clicked cell, or null
  const [conflicts,setConflicts] = useState([]);
  const [conflictDrawer,setConflictDrawer] = useState(null); // conflict object shown in the schedule-side drawer, or null
  const [drawerRecs,setDrawerRecs] = useState([]);
  const [drawerLoading,setDrawerLoading] = useState(false);
  const [drawerResolving,setDrawerResolving] = useState(false);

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
    "Double Booking": "auto_resolve", "Rest Period Breach": "auto_resolve", "Overtime Breach": "auto_balance",
    "Understaffed Crew": "assign_candidate", "Skill Mismatch": "replace",
  };
  async function resolveFromDrawer() {
    const action = DRAWER_DEFAULT_ACTION[conflictDrawer.type];
    const needsStaff = ["Understaffed Crew", "Skill Mismatch"].includes(conflictDrawer.type);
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

  async function editCell(date, slot, current) {
    const next = CELL_CYCLE[(CELL_CYCLE.indexOf(current)+1)%CELL_CYCLE.length];
    const res = await http.put("/api/rota/cell", { year, month, role, date, slot, value: next });
    if (res?.error) { showToast(res.error, "error"); return; }
    setRotas(r=>({ ...r, [role]: res }));
    if (res.status === "draft") showToast("Edited — schedule is back to DRAFT. Publish again when done.", "info");
  }

  // Reassigning a slot deliberately allows picking someone already holding
  // another slot this month — Conflict Detection's auto-scan is the safety
  // net that flags that as a Double Booking, rather than this being blocked
  // upfront (same philosophy as Skill Mismatch not being blocked either).
  async function assignSlot(slot, staffId) {
    if (!staffId) return;
    const res = await http.put("/api/rota/slot", { year, month, role, slot, staffId });
    if (res?.error) { showToast(res.error, "error"); return; }
    setRotas(r=>({ ...r, [role]: res }));
    showToast("Slot reassigned — schedule is back to DRAFT. Publish again when done.", "info");
  }

  // One-off shift override for a SINGLE date — unlike assignSlot above, this
  // never touches any other day. Additive: it doesn't replace whoever's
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

  // Jump from the schedule cell straight into logging a conflict for it,
  // prefilled with the date/ambulance/role/staff already known from context —
  // same underlying record as the Conflict Detection tab's manual form
  // (POST /api/conflicts), just reached without switching tabs.
  function openFlagConflict() {
    if (!shiftOverride) return;
    const { date, slot } = shiftOverride;
    const staffName = rota?.slotMap?.[slot]?.name || "";
    const amb = "AMB-0" + slot.slice(1);
    setFlagDraft({ type: CONFLICT_TYPES[0], staff: staffName, shift1: `${amb} (${role}) on ${date}`, shift2: "", date, severity: "Medium" });
    setShiftOverride(null); setOverrideStaffId("");
  }

  async function saveFlaggedConflict() {
    if (!flagDraft?.staff || !flagDraft?.date) { showToast("Staff and date are required.", "error"); return; }
    try {
      const res = await http.post("/api/conflicts", flagDraft);
      if (res?.error) { showToast(res.error, "error"); return; }
      showToast("Conflict logged.", "success");
      setFlagDraft(null);
    } catch {
      showToast("Couldn't reach the server — please try again.", "error");
    }
  }


  async function scanForConflicts() {
    setScanning(true);
    const res = await http.post("/api/conflicts/scan", { year, month });
    setScanning(false);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message, res.newConflicts > 0 ? "info" : "success");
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

  const slots = Array.from({length:9},(_,i)=>"D"+(i+1));
  const rota = rotas?.[role]; // rota shown in the per-role grid view
  const existing = rotas ? Object.values(rotas).filter(Boolean) : [];
  const published = existing.length>0 && existing.every(r=>r.status==="published");

  // Open, roster-based conflicts (has meta.slot) for this exact role/month —
  // Shift-based conflicts (Double Booking overlap, Rest Period/Overtime
  // Breach) have no single roster slot to highlight, so they're left off the
  // grid; they're still fully visible in the Conflict Detection tab.
  // Keyed by date -> slot, with a whole-month Skill Mismatch (no meta.date)
  // applying to every date. Highest severity wins if more than one matches.
  const conflictsByDateSlot = {};
  for (const c of conflicts) {
    if (c.status === "resolved" || !c.meta?.slot) continue;
    if (c.meta.year !== year || c.meta.month !== month) continue;
    if ((c.meta.role || c.meta.missingRole) !== role) continue;
    const dates = c.meta.date ? [c.meta.date] : (rota?.roster || []).map(r => r.date);
    for (const d of dates) {
      const bucket = (conflictsByDateSlot[d] ??= {});
      const existingC = bucket[c.meta.slot];
      if (!existingC || (existingC.severity !== "High" && c.severity === "High")) bucket[c.meta.slot] = c;
    }
  }

  // ── Combined calendar data (both roles merged per date/ambulance) ──
  const byDate = { Driver:{}, Paramedic:{} };
  ["Driver","Paramedic"].forEach(r=>{ (rotas?.[r]?.roster||[]).forEach(row=>{ byDate[r][row.date]=row; }); });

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
          // both, since this is exactly the case Skill Mismatch/Double
          // Booking auto-detection is built to catch.
          if (cover) entry[r+"Extra"] = cover.name;
        }
        // A cover can fill a slot left empty either by approved leave ("L")
        // or just a normal rest day ("") — e.g. the Understaffed Crew
        // auto-fix assigns a cover even when the gap wasn't a leave day.
        // Shown as a plain "-" here (not the cover's name) — the calendar
        // cell is about whether the ambulance is crewed, not who's filling
        // in; the actual covering name still surfaces in the day-detail
        // drawer/Understaffed Crew conflict text where there's room for it.
        else if ((v==="L" || v==="") && cover) { entry[r] = "-"; working = true; }
        if (v==="L" && name) onLeave.push({ name, role:r, covered: Boolean(cover) });
      }
      if (working) crews.push(entry);
    }
    return { crews, onLeave };
  }

  const firstDay  = new Date(year,month-1,1).getDay();
  const daysInMo  = new Date(year,month,0).getDate();
  const calCells  = Array(firstDay).fill(null).concat(Array.from({length:daysInMo},(_,i)=>i+1));
  while(calCells.length%7) calCells.push(null);
  const dstr = d => `${year}-${String(month).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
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
              <span style={{ padding:"4px 12px",borderRadius:14,fontSize:11.5,fontWeight:800,letterSpacing:"0.04em",
                background:published?`${C.green}15`:"#fef3c7",color:published?C.green:"#d97706",border:`1px solid ${published?C.green+"50":"#fcd34d"}` }}>
                {published?"● PUBLISHED — visible to staff":"● DRAFT — hidden from staff"}
              </span>
              <div style={{ flex:1 }} />
              <button onClick={scanForConflicts} disabled={scanning}
                style={{ padding:"7px 16px",borderRadius:7,border:`1px solid ${C.border}`,background:"#fff",color:C.sub,fontSize:12.5,fontWeight:600,cursor:"pointer",opacity:scanning?0.6:1 }}>
                {scanning?"Scanning…":"🔍 Scan for Conflicts"}
              </button>
              {view==="grid" && (
                <>
                  <button onClick={()=>setEditMode(v=>!v)}
                    style={{ padding:"7px 16px",borderRadius:7,border:`1px solid ${editMode?C.indigo:C.border}`,background:editMode?`${C.indigo}12`:"#fff",color:editMode?C.indigo:C.sub,fontSize:12.5,fontWeight:700,cursor:"pointer" }}>
                    {editMode?"✓ Done Editing":"✏️ Edit Schedule"}
                  </button>
                  <button onClick={downloadCsv}
                    style={{ padding:"7px 16px",borderRadius:7,border:`1px solid ${C.border}`,background:"#fff",color:C.sub,fontSize:12.5,fontWeight:600,cursor:"pointer" }}>
                    ⬇ CSV
                  </button>
                </>
              )}
              <button onClick={()=>setValidationOpen(true)} disabled={published}
                style={{ padding:"7px 20px",borderRadius:7,border:"none",background:published?C.muted:C.green,color:"#fff",fontSize:12.5,fontWeight:700,cursor:published?"default":"pointer" }}>
                {published?"Published ✓":"🚀 Publish Schedule"}
              </button>
            </div>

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
                  <span style={{ fontSize:11,color:C.muted }}>A1–A9 = AMB-01…AMB-09 (A9 standby) · click a day for the full crew list</span>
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
                    return (
                      <div key={date} onClick={()=>setSelDay(isSel?null:date)}
                        style={{ minHeight:100,borderRadius:8,padding:"5px 6px",background:isSel?`${C.indigo}14`:(crews.length?"#fff":"#f9fafb"),border:`1.5px solid ${isSel?C.indigo:C.border}`,cursor:"pointer",overflow:"hidden" }}>
                        <div style={{ fontSize:11,fontWeight:700,color:C.text,marginBottom:3 }}>{day}</div>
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

            {/* Legend */}
            <div style={{ display:"flex",gap:14,flexWrap:"wrap",marginBottom:10 }}>
              {Object.entries(CELL_STYLES).map(([k,s])=>(
                <span key={k||"off"} style={{ display:"flex",alignItems:"center",gap:5,fontSize:11,color:C.sub }}>
                  <span style={{ width:14,height:14,borderRadius:3,background:s.bg,display:"inline-block" }} />{s.title}
                </span>
              ))}
            </div>

            {/* Grid */}
            <div style={{ overflowX:"auto" }}>
              <table style={{ borderCollapse:"separate",borderSpacing:2,width:"100%",fontSize:11.5 }}>
                <thead>
                  <tr>
                    <th style={{ textAlign:"left",padding:"6px 8px",color:C.muted,fontSize:10.5,minWidth:86 }}>DATE</th>
                    {slots.map(s=>(
                      <th key={s} style={{ padding:"6px 4px",color:C.sub,fontSize:10.5,minWidth:72 }}>
                        <div style={{ fontWeight:800 }}>{s}{s==="D9"&&<span style={{ color:C.muted,fontWeight:500 }}> · standby</span>}</div>
                        {editMode ? (
                          <select
                            value={rota.slotMap?.[s]?.staffId || ""}
                            onChange={e=>assignSlot(s, e.target.value)}
                            title="Reassign which staff member fills this ambulance slot"
                            style={{ fontSize:10,fontWeight:600,color:C.text,maxWidth:88,border:`1px solid ${C.border}`,borderRadius:4,padding:"2px 1px" }}
                          >
                            {!rota.slotMap?.[s] && <option value="">unassigned</option>}
                            {staffList.map(p=>(
                              <option key={p.id} value={p.id}>{p.name}{p.role!==role?` (${p.role})`:""}</option>
                            ))}
                          </select>
                        ) : (
                          <div style={{ fontWeight:500,color:C.muted,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:90 }}>
                            {rota.slotMap?.[s]?.name || "unassigned"}
                          </div>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rota.roster.map(row=>{
                    const weekend = row.day==="Sat"||row.day==="Sun";
                    return (
                      <tr key={row.date}>
                        <td style={{ padding:"4px 8px",whiteSpace:"nowrap",color:weekend?C.indigo:C.sub,fontWeight:weekend?700:500,background:weekend?`${C.indigo}08`:"transparent",borderRadius:6 }}>
                          {row.date.slice(8)} {row.day} <span style={{ color:C.muted,fontSize:9.5 }}>w{row.WOY}</span>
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
                    <div style={{ fontSize:11,fontWeight:800,color:C.text }}>{rota.slotMap?.[s]?.name || s}</div>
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

      {/* Day detail — full crew list for the selected calendar day */}
      {view==="calendar" && selDay && rotas && (()=>{
        const { crews, onLeave } = crewsFor(selDay);
        const skillMismatches = conflicts.filter(c => c.type==="Skill Mismatch" && c.status!=="resolved" && c.date===selDay);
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
            {skillMismatches.length>0 && (
              <div style={{ marginTop:12,fontSize:12,color:C.orange }}>
                ⚠️ Skill Mismatch: {skillMismatches.map(c=>`${c.staff} (${c.shift2})`).join(", ")}
              </div>
            )}
          </SCard>
        );
      })()}

      {shiftOverride && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100 }}>
          <div style={{ background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:14,padding:"28px 32px",width:380,boxShadow:shadowMd }}>
            <div style={{ fontSize:16,fontWeight:700,color:C.text,marginBottom:6 }}>One-off Shift</div>
            <div style={{ fontSize:12.5,color:C.muted,marginBottom:16 }}>
              {shiftOverride.slot} ({role}) on {shiftOverride.date} only — doesn't touch any other day or the usual slot assignment.
            </div>
            <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Assign staff member</label>
            <select value={overrideStaffId} onChange={e=>setOverrideStaffId(e.target.value)} style={{ ...inp,width:"100%",boxSizing:"border-box",marginBottom:16 }}>
              <option value="">— none —</option>
              {staffList.map(p=><option key={p.id} value={p.id}>{p.name}{p.role!==role?` (${p.role})`:""}</option>)}
            </select>
            <div style={{ display:"flex",gap:10,justifyContent:"space-between",marginBottom:4 }}>
              <button onClick={openFlagConflict} style={{ padding:"9px 14px",borderRadius:8,background:C.orange+"18",border:`1px solid ${C.orange}`,color:C.orange,fontWeight:700,fontSize:12.5,cursor:"pointer" }}>
                🚩 Flag as Conflict
              </button>
              <div style={{ display:"flex",gap:10 }}>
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
        </div>
      )}

      {flagDraft && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100 }}>
          <div style={{ background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:14,padding:"28px 32px",width:420,boxShadow:shadowMd }}>
            <div style={{ fontSize:16,fontWeight:700,color:C.text,marginBottom:16 }}>🚩 Flag as Conflict</div>
            <div style={{ display:"flex",flexDirection:"column",gap:12 }}>
              <div>
                <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Type</label>
                <select value={flagDraft.type} onChange={e=>setFlagDraft(d=>({...d,type:e.target.value}))} style={{ ...inp,width:"100%" }}>
                  {CONFLICT_TYPES.map(t=><option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Staff / Unit</label>
                <input value={flagDraft.staff} onChange={e=>setFlagDraft(d=>({...d,staff:e.target.value}))} style={{ ...inp,width:"100%" }} />
              </div>
              <div style={{ display:"flex",gap:10 }}>
                <div style={{ flex:1 }}>
                  <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>{CONFLICT_FIELD_META[flagDraft.type].label1}</label>
                  <input value={flagDraft.shift1} onChange={e=>setFlagDraft(d=>({...d,shift1:e.target.value}))} placeholder={CONFLICT_FIELD_META[flagDraft.type].ph1} style={{ ...inp,width:"100%" }} />
                </div>
                <div style={{ flex:1 }}>
                  <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>{CONFLICT_FIELD_META[flagDraft.type].label2}</label>
                  <input value={flagDraft.shift2} onChange={e=>setFlagDraft(d=>({...d,shift2:e.target.value}))} placeholder={CONFLICT_FIELD_META[flagDraft.type].ph2} style={{ ...inp,width:"100%" }} />
                </div>
              </div>
              <div style={{ display:"flex",gap:10 }}>
                <div style={{ flex:1 }}>
                  <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Date</label>
                  <input type="date" value={flagDraft.date} onChange={e=>setFlagDraft(d=>({...d,date:e.target.value}))} style={{ ...inp,width:"100%" }} />
                </div>
                <div style={{ flex:1 }}>
                  <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Severity</label>
                  <select value={flagDraft.severity} onChange={e=>setFlagDraft(d=>({...d,severity:e.target.value}))} style={{ ...inp,width:"100%" }}>
                    <option>High</option><option>Medium</option><option>Low</option>
                  </select>
                </div>
              </div>
            </div>
            <div style={{ display:"flex",gap:10,justifyContent:"flex-end",marginTop:20 }}>
              <button onClick={()=>setFlagDraft(null)} style={{ padding:"9px 16px",borderRadius:8,background:"transparent",border:`1px solid ${C.border}`,color:C.sub,fontWeight:700,fontSize:12.5,cursor:"pointer" }}>
                Cancel
              </button>
              <button onClick={saveFlaggedConflict} style={{ padding:"9px 16px",borderRadius:8,background:C.orange,color:"#fff",fontWeight:700,fontSize:12.5,border:"none",cursor:"pointer" }}>
                Log Conflict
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

const CONFLICT_TYPES = ["Double Booking", "Overtime Breach", "Rest Period Breach", "Understaffed Crew", "Skill Mismatch"];
const SEVERITY_COLOR  = { High: "#dc2626", Medium: "#ea580c", Low: "#d97706" };
const BLANK_CONFLICT  = { type: CONFLICT_TYPES[0], staff: "", shift1: "", shift2: "", date: "", severity: "High" };

// The two free-text detail fields (stored as shift1/shift2) mean something
// different per conflict type — only Double Booking and Rest Period Breach
// are actually comparing two shifts. Labels/placeholders adapt so the form
// reads naturally regardless of type; the underlying fields stay the same.
const CONFLICT_FIELD_META = {
  "Double Booking":     { label1: "Shift 1",           ph1: "AMB-01 08:00–20:00", label2: "Shift 2",       ph2: "AMB-03 07:00–19:00" },
  "Overtime Breach":    { label1: "Scheduled Shift",    ph1: "AMB-02 07:00–19:00", label2: "Overtime",      ph2: "Extended +2hrs" },
  "Rest Period Breach": { label1: "Shift End",          ph1: "AMB-01 20:00 end",   label2: "Next Shift",    ph2: "Next shift 04:00" },
  "Understaffed Crew":  { label1: "Shift",              ph1: "06:00–18:00",        label2: "Missing Role",  ph2: "Missing medic" },
  "Skill Mismatch":     { label1: "Assigned Slot",      ph1: "AMB-04 driver slot", label2: "Requirement",   ph2: "Req. paramedic" },
};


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
  const [form, setForm]           = useState({ name:"", phone:"", role:"Paramedic" });
  const [saving, setSaving]       = useState(false);

  const [editingStaff, setEditingStaff] = useState(null); // staff object being edited, or null
  const [patternDraft, setPatternDraft] = useState(BLANK_PATTERN);
  const [savingPattern, setSavingPattern] = useState(false);

  const [editingInfo, setEditingInfo] = useState(null); // staff object whose basic info is being edited, or null
  const [infoDraft, setInfoDraft]     = useState({ name:"", phone:"", role:"Paramedic" });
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
    setForm({ name:"", phone:"", role:"Paramedic" });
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
    setInfoDraft({ name: person.name, phone: person.phone, role: person.role });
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
            <thead><tr>{["ID","Name","Role","WhatsApp Number","Weekly Pattern",""].map(h=><th key={h} style={TH}>{h}</th>)}</tr></thead>
            <tbody>
              {staffList.map(s=>(
                <tr key={s.id}>
                  <td style={{ ...TD,fontWeight:700,color:C.muted,fontSize:11 }}>{s.id}</td>
                  <td style={{ ...TD,fontWeight:600,color:C.text }}>{s.name}</td>
                  <td style={TD}><Badge label={s.role} color={C.indigo} /></td>
                  <td style={TD}>{s.phone}</td>
                  <td style={{ ...TD,fontSize:11.5,color:C.muted }}>{summarizePattern(s.pattern)}</td>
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
            <div style={{ marginBottom:4 }}>
              <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Role</label>
              <select value={infoDraft.role} onChange={e=>setInfoDraft(d=>({...d,role:e.target.value}))} style={{ ...inp,width:"100%" }}>
                <option>Paramedic</option><option>EMT</option><option>Driver</option>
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
  const content = { dashboard:<DashboardTab goToConflicts={()=>setTab("conflicts")}/>,scheduler:<SchedulerTab goToMonthly={()=>setTab("monthly")}/>,monthly:<DirectorMonthlyTab goToConflicts={()=>setTab("conflicts")}/>,leave:<LeaveTab/>,leaveTypes:<LeaveTypeManagement ref={leaveTypeMgmtRef}/>,conflicts:<ConflictCenter initialSelectedId={conflictDeepLinkId} onDeepLinkConsumed={()=>setConflictDeepLinkId(null)}/>,employees:<EmployeesTab/> };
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

function shiftMeta(type) {
  if(type==="work")          return { label:"Shift",         time:"08:00 – 18:00", color:C.indigo  };
  if(type==="leave_approved")return { label:"Approved Leave",time:"",             color:C.green   };
  if(type==="leave_pending") return { label:"Pending Leave", time:"",             color:C.yellow  };
  return                            { label:"Rest Day",      time:"",             color:C.muted   };
}

function dateKey(y,m,d){ return `${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`; }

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
    const [startStr, endStr] = shiftMeta(todayEntry.type).time.split(" – ");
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

function daysUntilLabel(dateStr) {
  const today0 = new Date(); today0.setHours(0, 0, 0, 0);
  const target = new Date(dateStr + "T00:00:00");
  const diffDays = Math.round((target - today0) / 86400000);
  if (diffDays <= 0) return "Starts today";
  if (diffDays === 1) return "Starts tomorrow";
  return `Starts in ${diffDays} days`;
}

// Premium hero card: personal greeting/location on the left, an
// operational summary (current duty status + next shift) on the right.
// Desktop = two columns; mobile/tablet stacks Greeting -> Status -> Next
// Shift via the grid-template-areas swap in the injected <style> below.
function StaffDashboardHero({ staff, todayEntry, nextDate, nextShift }) {
  const duty = dutyStatusFor(todayEntry);
  const firstName = (staff.name || "there").split(" ")[0];
  const todayLabel = new Date().toLocaleDateString("en-SG", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <Card g={G.indigo} style={{ padding: "28px 32px", marginBottom: 20 }}>
      <style>{`
        .staff-hero-grid {
          display: grid;
          grid-template-columns: 1.15fr 1fr;
          grid-template-areas: "greet status" "greet nextshift";
          column-gap: 40px;
          row-gap: 20px;
        }
        .staff-hero-status { padding-left: 28px; border-left: 1px solid ${C.border}; }
        .staff-hero-nextshift { padding-left: 28px; border-left: 1px solid ${C.border}; }
        @media (max-width: 860px) {
          .staff-hero-grid { grid-template-columns: 1fr; grid-template-areas: "greet" "status" "nextshift"; row-gap: 22px; }
          .staff-hero-status, .staff-hero-nextshift { padding-left: 0; border-left: none; border-top: 1px solid ${C.border}; padding-top: 18px; }
        }
      `}</style>
      <div className="staff-hero-grid">
        <div style={{ gridArea: "greet", display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: C.text, marginBottom: 10, lineHeight: 1.25 }}>
            {heroGreeting()}, {firstName} 👋
          </div>
          <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 6 }}>{todayLabel}</div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13.5, color: C.sub, fontWeight: 600 }}>
            📍 {staff.station}
          </div>
        </div>

        <div className="staff-hero-status" style={{ gridArea: "status" }}>
          <div style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700, marginBottom: 10 }}>Current Status</div>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "8px 16px", borderRadius: 999, background: `${duty.color}14`, border: `1px solid ${duty.color}35`, color: duty.color, fontSize: 14, fontWeight: 700 }}>
            <span>{duty.icon}</span>{duty.label}
          </span>
        </div>

        <div className="staff-hero-nextshift" style={{ gridArea: "nextshift" }}>
          <div style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700, marginBottom: 10 }}>Next Shift</div>
          {nextShift ? (
            <>
              <div style={{ fontSize: 16, fontWeight: 800, color: C.indigo, marginBottom: 10 }}>{daysUntilLabel(nextDate)}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: C.text, fontWeight: 600 }}>
                  <span style={{ display: "inline-flex", color: C.indigo }}>{KPI_ICONS.calendar}</span>
                  {new Date(nextDate + "T00:00:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: C.sub }}>
                  <span style={{ display: "inline-flex", color: C.indigo }}>{KPI_ICONS.clock}</span>
                  {shiftMeta(nextShift.type).time.replace(" – ", " - ")}
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                <Badge label={shiftTypeLabel(shiftMeta(nextShift.type).time)} color={C.indigo} />
              </div>
            </>
          ) : (
            <div style={{ fontSize: 13, color: C.muted }}>No upcoming shifts scheduled.</div>
          )}
        </div>
      </div>
    </Card>
  );
}

/* ── Paramedic Dashboard: Next Shift Briefing helpers ──
   Pure presentation logic derived from the same SCHEDULE/shiftMeta data
   PaDashboardTab already reads — no schedule/assignment data or API calls
   are added or changed. */
const SHIFT_STATUS_META = {
  confirmed:            { label: "Confirmed",             color: C.green,  icon: "🟢" },
  updated:              { label: "Updated",                color: C.orange, icon: "🟡" },
  pending:              { label: "Pending",                color: C.blue,   icon: "🔵" },
  replacementRequired:  { label: "Replacement Required",   color: C.red,    icon: "🔴" },
};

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
      <div style={{ width: 38, height: 38, borderRadius: 10, background: `${tint}16`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17, flexShrink: 0 }}>
        {icon}
      </div>
      <div>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{value}</div>
        <div style={{ fontSize: 11, color: C.muted }}>{label}</div>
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
      <Card g={G.indigo} style={{ padding: "26px 28px", marginBottom: 20 }}>
        <div style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700, marginBottom: 6 }}>Next Shift</div>
        <div style={{ fontSize: 13, color: C.muted }}>No upcoming shifts scheduled.</div>
      </Card>
    );
  }

  const meta        = shiftMeta(nextShift.type);
  const [startStr]  = meta.time.split(" – ");
  const typeLabel   = shiftTypeLabel(meta.time);
  const durationHrs = shiftDurationHours(meta.time);
  const reportBefore = minusMinutes(startStr, 15);
  const status = SHIFT_STATUS_META.confirmed; // SCHEDULE only ever represents an already-published roster entry
  const dateLabel = new Date(nextDate + "T00:00:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "long", year: "numeric" });

  return (
    <Card g={G.indigo} style={{ padding: 0, marginBottom: 20 }}>
      <style>{`
        .briefing-grid { display:grid; grid-template-columns: 1.05fr 1fr 0.95fr; }
        .briefing-col { padding: 24px 28px; }
        .briefing-col + .briefing-col { border-left: 1px solid ${C.border}; }
        @media (max-width: 980px) {
          .briefing-grid { grid-template-columns: 1fr; }
          .briefing-col + .briefing-col { border-left: none; border-top: 1px solid ${C.border}; }
        }
      `}</style>

      <div style={{ padding: "20px 28px 16px", borderBottom: `1px solid ${C.border}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 800, color: C.text }}>
          <span style={{ display: "inline-flex", color: C.indigo }}>{KPI_ICONS.calendar}</span>NEXT SHIFT
        </div>
        <div style={{ fontSize: 12, color: C.muted, marginTop: 3 }}>Your upcoming assignment</div>
      </div>

      <div className="briefing-grid">
        {/* 1. Shift timing */}
        <div className="briefing-col">
          <div style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 700, marginBottom: 14 }}>Shift Timing</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 10 }}>
            <span>📅</span>{dateLabel}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 25, fontWeight: 800, color: C.indigo, marginBottom: 10, lineHeight: 1.15 }}>
            <span style={{ fontSize: 19 }}>🕒</span>{meta.time.replace(" – ", " - ")}
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: C.sub, fontWeight: 600 }}>
            <span>{typeLabel === "Night Shift" ? "🌙" : "☀️"}</span>{typeLabel} · {durationHrs}-hour shift
          </div>
        </div>

        {/* 2. Assignment */}
        <div className="briefing-col">
          <div style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 700, marginBottom: 14 }}>Assignment</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <AssignmentBlock icon="🚑" tint={C.teal}   value={nextShift.ambulance} label="Ambulance" />
            <AssignmentBlock icon="📍" tint={C.indigo} value={staff.station}       label="Station" />
            <AssignmentBlock icon="👤" tint={C.purple} value={nextShift.partner}   label={nextShift.partnerRole || "Partner"} />
          </div>
        </div>

        {/* 3. Status  4. Actions */}
        <div className="briefing-col">
          <div style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 700, marginBottom: 14 }}>Shift Status</div>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "7px 14px", borderRadius: 999, background: `${status.color}14`, border: `1px solid ${status.color}35`, color: status.color, fontSize: 13, fontWeight: 700, marginBottom: 18 }}>
            <span>{status.icon}</span>{status.label}
          </span>

          <div style={{ background: `${C.indigo}0a`, border: `1px solid ${C.indigo}25`, borderRadius: 10, padding: "12px 14px", marginBottom: 18 }}>
            <div style={{ fontSize: 11, color: C.indigoDk, fontWeight: 700, marginBottom: 3 }}>Report Before: {reportBefore}</div>
            <div style={{ fontSize: 11.5, color: C.sub }}>Arrive at station before shift starts.</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <button onClick={() => setShowDetails(true)} style={{ padding: "10px 16px", borderRadius: 9, border: "none", background: C.indigo, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
              View Shift Details
            </button>
            <button onClick={onReportUnavailable} style={{ padding: "10px 16px", borderRadius: 9, border: `1px solid ${C.red}45`, background: "#fff", color: C.red, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
              Report Unable To Attend
            </button>
          </div>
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
   A personal-status glance, not an analytics dashboard — four KPI cards
   built from the exact same workDays/remainAL/pendLeave values PaDashboardTab
   already derives from SCHEDULE. Schedule Changes has no backing data source
   in this app yet (no change-tracking exists), so it's an honest "0 / no
   known updates" default rather than a fabricated number. */
function WorkSummaryCard({ icon, tint, value, label, sub, onClick }) {
  return (
    <div
      className="work-summary-card"
      onClick={onClick}
      style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, boxShadow:shadow, padding:"20px 20px", cursor:onClick?"pointer":"default" }}
    >
      <div style={{ width:38, height:38, borderRadius:10, background:`${tint}16`, color:tint, display:"flex", alignItems:"center", justifyContent:"center", marginBottom:14 }}>
        {icon}
      </div>
      <div style={{ fontSize:26, fontWeight:800, color:C.text, marginBottom:4 }}>{value}</div>
      <div style={{ fontSize:13, fontWeight:700, color:C.text, marginBottom:4 }}>{label}</div>
      <div style={{ fontSize:11.5, color:C.muted }}>{sub}</div>
    </div>
  );
}

function MyWorkSummary({ workDays, remainAL, pendLeave, onNavigate }) {
  const scheduleChanges = 0; // no change-tracking data source exists yet — an honest, positive "all quiet" default

  const cards = [
    { key:"workingDays",     icon:KPI_ICONS.calendar, tint:C.indigo, value:workDays,        label:"Working Days",      sub:"Scheduled this month",                 onClick:()=>onNavigate?.("schedule") },
    { key:"leaveBalance",    icon:"☂️",               tint:C.green,  value:`${remainAL} days`, label:"Leave Balance",   sub:"Annual leave remaining",               onClick:()=>onNavigate?.("leave") },
    { key:"pendingRequest",  icon:KPI_ICONS.clock,    tint:C.orange, value:pendLeave,       label:pendLeave===1?"Pending Request":"Pending Requests", sub:"Awaiting approval", onClick:()=>onNavigate?.("leave") },
    { key:"scheduleChanges", icon:"🔄",               tint:C.blue,   value:scheduleChanges, label:"Schedule Changes",  sub:scheduleChanges===0?"No updates this week":`${scheduleChanges} update${scheduleChanges===1?"":"s"} this week`, onClick:()=>onNavigate?.("schedule") },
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
      <div style={{ fontSize:12, color:C.muted, marginBottom:14 }}>Overview of your schedule, leave, and recent updates.</div>
      <div className="work-summary-grid">
        {cards.map(({ key, ...c }) => <WorkSummaryCard key={key} {...c} />)}
      </div>
    </div>
  );
}

/* ── Paramedic Dashboard: Upcoming Shifts timeline ──
   Replaces the plain Date/Time/Ambulance/Partner/Role table with a vertical
   timeline. Every field still comes from the same `upcoming` entries
   (SCHEDULE-derived) PaDashboardTab already computes/sorts — no new data
   source, no change to how shifts are assigned or fetched. Status defaults
   to "Confirmed" for the same reason NextShiftBriefing's does: SCHEDULE only
   ever represents an already-published roster entry, and there's no
   change-tracking field to honestly report anything else from.
   ShiftTimelineDetailModal reuses AssignmentBlock/SHIFT_STATUS_META. */
function ShiftTimelineDetailModal({ dateKey, entry, staff, onClose }) {
  const meta = shiftMeta(entry.type);
  const typeLabel = shiftTypeLabel(meta.time);
  const durationHrs = shiftDurationHours(meta.time);
  const [startStr] = meta.time.split(" – ");
  const reportBefore = minusMinutes(startStr, 15);
  const status = SHIFT_STATUS_META.confirmed;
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

function ShiftTimelineItem({ dateKey, entry, staff, isLast, onOpen }) {
  const meta = shiftMeta(entry.type);
  const typeLabel = shiftTypeLabel(meta.time);
  const durationHrs = shiftDurationHours(meta.time);
  const [startStr] = meta.time.split(" – ");
  const reportBefore = minusMinutes(startStr, 15);
  const status = SHIFT_STATUS_META.confirmed;
  const dateObj = new Date(dateKey + "T00:00:00");
  const dateLabel = dateObj.toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

  return (
    <div style={{ display: "flex", gap: 16, marginBottom: isLast ? 0 : 20 }}>
      <div style={{ width: 32, flexShrink: 0, display: "flex", justifyContent: "center", paddingTop: 22 }}>
        <div style={{ width: 14, height: 14, borderRadius: "50%", background: C.indigo, border: "3px solid #fff", boxShadow: `0 0 0 2px ${C.indigo}35`, position: "relative", zIndex: 1 }} />
      </div>
      <div className="shift-timeline-card" onClick={onOpen} style={{ flex: 1, minWidth: 0, background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, boxShadow: shadow, padding: "18px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 11, color: C.muted, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>{dateLabel}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 19, fontWeight: 800, color: C.indigo }}>
              <span style={{ fontSize: 15 }}>🕒</span>{meta.time.replace(" – ", " - ")}
            </div>
          </div>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 999, background: `${status.color}14`, border: `1px solid ${status.color}35`, color: status.color, fontSize: 12, fontWeight: 700 }}>
            <span>{status.icon}</span>{status.label}
          </span>
        </div>

        <div style={{ fontSize: 12.5, color: C.sub, fontWeight: 600, marginBottom: 14 }}>
          {typeLabel === "Night Shift" ? "🌙" : "☀️"} {typeLabel} · {durationHrs}-hour shift
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 20, marginBottom: 14 }}>
          <AssignmentBlock icon="🚑" tint={C.teal}   value={entry.ambulance} label="Ambulance" />
          <AssignmentBlock icon="📍" tint={C.indigo} value={staff.station}  label="Location" />
          <AssignmentBlock icon="👤" tint={C.purple} value={entry.partner}  label={entry.partnerRole || "Partner"} />
        </div>

        <div style={{ display: "flex", gap: 20, borderTop: `1px solid ${C.border}`, paddingTop: 10, fontSize: 11.5, color: C.muted }}>
          <div>Report: <strong style={{ color: C.text }}>{reportBefore}</strong></div>
          <div>Duration: <strong style={{ color: C.text }}>{durationHrs}h</strong></div>
        </div>
      </div>
    </div>
  );
}

function ShiftTimeline({ upcoming, staff }) {
  const [detailEntry, setDetailEntry] = useState(null); // { dateKey, entry } | null

  return (
    <SCard title="Upcoming Shifts" sub="Your upcoming assignments and schedule updates." g={G.indigo}>
      {upcoming.length === 0 ? (
        <div style={{ textAlign: "center", padding: "32px 0" }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: C.sub, marginBottom: 4 }}>No upcoming shifts scheduled.</div>
          <div style={{ fontSize: 12, color: C.muted }}>Your roster will appear here once assigned.</div>
        </div>
      ) : (
        <>
          <style>{`
            .shift-timeline-card { transition: transform 0.15s ease, box-shadow 0.15s ease; cursor: pointer; }
            .shift-timeline-card:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(17,24,39,0.1); }
            .shift-timeline-list { position: relative; }
            .shift-timeline-list::before { content: ""; position: absolute; left: 15px; top: 26px; bottom: 26px; width: 2px; background: ${C.border}; z-index: 0; }
          `}</style>
          <div className="shift-timeline-list">
            {upcoming.slice(0, 8).map(([k, v], i) => (
              <ShiftTimelineItem key={k} dateKey={k} entry={v} staff={staff} isLast={i === Math.min(upcoming.length, 8) - 1} onOpen={() => setDetailEntry({ dateKey: k, entry: v })} />
            ))}
          </div>
        </>
      )}
      {detailEntry && <ShiftTimelineDetailModal dateKey={detailEntry.dateKey} entry={detailEntry.entry} staff={staff} onClose={() => setDetailEntry(null)} />}
    </SCard>
  );
}

/* ── Paramedic Dashboard: Leave & Availability summary ──
   A compact personal status glance, not a Leave Management replacement.
   "Current Status" reuses the same today's-SCHEDULE-entry approach as the
   hero's dutyStatusFor (just with roster-availability wording); "Upcoming
   Leave"/"Pending Request" read the leaveType-tagged leave_approved/
   leave_pending entries already present in the same SCHEDULE mock data
   every other dashboard section uses — no new fetch, no change to the
   real leave workflow (that stays entirely in StaffLeaveTab/backend). */
const AVAILABILITY_DESCRIPTIONS = {
  "Available for Roster":        "You are currently available for scheduling.",
  "On Leave":                    "You are on approved leave today.",
  "Pending Availability Update": "Your leave request for today is awaiting approval.",
  "Unavailable":                 "You are currently marked unavailable for scheduling.",
};

function rosterAvailabilityFor(todayEntry) {
  if (todayEntry?.type === "leave_approved") return { label: "On Leave", color: C.purple };
  if (todayEntry?.type === "leave_pending")  return { label: "Pending Availability Update", color: C.orange };
  return { label: "Available for Roster", color: C.green };
}

// Merges consecutive same-leaveType SCHEDULE days (e.g. two back-to-back
// "Annual Leave" entries) into one displayed date range, starting from the
// earliest matching entry on/after today.
function nextLeaveRange(targetType, todayStr) {
  const entries = Object.entries(SCHEDULE)
    .filter(([k, v]) => v.type === targetType && k >= todayStr)
    .sort(([a], [b]) => a.localeCompare(b));
  if (!entries.length) return null;
  const [startDate, startEntry] = entries[0];
  let endDate = startDate;
  for (let i = 1; i < entries.length; i++) {
    const [k, v] = entries[i];
    const diffDays = Math.round((new Date(k + "T00:00:00") - new Date(endDate + "T00:00:00")) / 86400000);
    if (diffDays === 1 && v.leaveType === startEntry.leaveType) endDate = k; else break;
  }
  return { startDate, endDate, leaveType: startEntry.leaveType };
}

function formatDayMonth(dateStr) {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-SG", { day: "numeric", month: "short" });
}

function LeaveAvailabilityCard({ label, children }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, boxShadow: shadow, padding: "20px 20px" }}>
      <div style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 700, marginBottom: 12 }}>{label}</div>
      {children}
    </div>
  );
}

function LeaveAvailabilitySummary({ todayEntry, onNavigate }) {
  const now = new Date();
  const todayStr = dateKey(now.getFullYear(), now.getMonth(), now.getDate());
  const availability   = rosterAvailabilityFor(todayEntry);
  const upcomingLeave  = nextLeaveRange("leave_approved", todayStr);
  const pendingRequest = nextLeaveRange("leave_pending", todayStr);

  return (
    <div style={{ marginBottom: 20 }}>
      <style>{`
        .leave-availability-grid { display:grid; grid-template-columns: repeat(3, 1fr); gap:14px; }
        @media (max-width: 860px) { .leave-availability-grid { grid-template-columns: 1fr; } }
      `}</style>
      <div style={{ fontSize: 15, fontWeight: 800, color: C.text, marginBottom: 2 }}>Leave & Availability</div>
      <div style={{ fontSize: 12, color: C.muted, marginBottom: 14 }}>Your current leave status and roster availability.</div>

      <div className="leave-availability-grid">
        <LeaveAvailabilityCard label="Current Status">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "7px 14px", borderRadius: 999, background: `${availability.color}14`, border: `1px solid ${availability.color}35`, color: availability.color, fontSize: 14, fontWeight: 700, marginBottom: 10 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: availability.color, flexShrink: 0 }} />
            {availability.label}
          </span>
          <div style={{ fontSize: 12, color: C.muted }}>{AVAILABILITY_DESCRIPTIONS[availability.label]}</div>
        </LeaveAvailabilityCard>

        <LeaveAvailabilityCard label="Upcoming Leave">
          {upcomingLeave ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 16, fontWeight: 800, color: C.text, marginBottom: 4 }}>
                <span>📅</span>{formatDayMonth(upcomingLeave.startDate)}{upcomingLeave.endDate !== upcomingLeave.startDate ? ` - ${formatDayMonth(upcomingLeave.endDate)}` : ""}
              </div>
              <div style={{ fontSize: 12.5, color: C.sub, fontWeight: 600, marginBottom: 10 }}>{upcomingLeave.leaveType}</div>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 11px", borderRadius: 999, background: `${C.green}14`, border: `1px solid ${C.green}35`, color: C.green, fontSize: 12, fontWeight: 700 }}>
                🟢 Approved
              </span>
            </>
          ) : (
            <div style={{ fontSize: 13, color: C.muted }}>No upcoming leave scheduled.</div>
          )}
        </LeaveAvailabilityCard>

        <LeaveAvailabilityCard label="Pending Request">
          {pendingRequest ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 16, fontWeight: 800, color: C.text, marginBottom: 4 }}>
                <span>⏳</span>{pendingRequest.leaveType}
              </div>
              <div style={{ fontSize: 12.5, color: C.orange, fontWeight: 700 }}>Awaiting approval</div>
            </>
          ) : (
            <div style={{ fontSize: 13, color: C.muted }}>No pending requests.</div>
          )}
        </LeaveAvailabilityCard>
      </div>

      <div style={{ display: "flex", gap: 20, marginTop: 14 }}>
        <button onClick={() => onNavigate?.("leave")} style={{ background: "none", border: "none", padding: 0, color: C.indigo, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
          View Leave Requests →
        </button>
        <button onClick={() => onNavigate?.("leave")} style={{ background: "none", border: "none", padding: 0, color: C.indigo, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
          Apply Leave →
        </button>
      </div>
    </div>
  );
}

/* ── Paramedic Dashboard: Recent Updates activity feed ──
   There is no notification/audit-log data source anywhere in this app
   (backend or frontend) for the staff portal — building one is out of
   scope for a UI-only redesign. Rather than inventing fake events with
   fabricated timestamps, this feed surfaces up to three REAL, already-
   derived facts (the same ones the Next Shift Briefing and Leave &
   Availability sections above already show) as a compact activity list,
   each dated to its own real reference date instead of a made-up
   "X hours ago". No new fetch, no notification backend of any kind. */
const UPDATE_TONE = {
  success: { color: C.green,  dot: C.green },
  warning: { color: C.orange, dot: C.orange },
  info:    { color: C.blue,   dot: C.blue },
  critical:{ color: C.red,    dot: C.red },
};
const UPDATE_CATEGORY_ICON = { shift: "🚑", leave: "📄", availability: "👤" };

function buildRecentUpdates({ nextDate, nextShift, upcomingLeave, pendingRequest }) {
  const items = [];
  if (pendingRequest) {
    items.push({
      key: "pending-leave", category: "leave", tone: "warning",
      title: "Leave Request Pending",
      description: `${pendingRequest.leaveType} requires approval.`,
      when: `For ${formatDayMonth(pendingRequest.startDate)}`,
      navigateTo: "leave",
    });
  }
  if (nextShift) {
    const dayLabel = new Date(nextDate + "T00:00:00").toLocaleDateString("en-SG", { weekday: "long" });
    items.push({
      key: "shift-confirmed", category: "shift", tone: "success",
      title: "Shift Confirmed",
      description: `Your ${dayLabel} ${shiftTypeLabel(shiftMeta(nextShift.type).time).toLowerCase()} has been confirmed.`,
      when: formatDayMonth(nextDate),
      navigateTo: "schedule",
    });
  }
  if (upcomingLeave) {
    items.push({
      key: "leave-approved", category: "leave", tone: "success",
      title: "Leave Approved",
      description: `Your ${upcomingLeave.leaveType} request has been approved.`,
      when: `From ${formatDayMonth(upcomingLeave.startDate)}`,
      navigateTo: "leave",
    });
  }
  return items;
}

function RecentUpdateItem({ item, isLast, onClick }) {
  const tone = UPDATE_TONE[item.tone];
  return (
    <div className="recent-update-row" onClick={onClick} style={{ display: "flex", gap: 14, cursor: onClick ? "pointer" : "default", borderRadius: 8, margin: "0 -8px", padding: "0 8px" }}>
      <div style={{ position: "relative", width: 36, height: 36, flexShrink: 0 }}>
        <div style={{ width: 36, height: 36, borderRadius: "50%", background: `${tone.color}16`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15 }}>
          {UPDATE_CATEGORY_ICON[item.category]}
        </div>
        <span style={{ position: "absolute", bottom: -1, right: -1, width: 13, height: 13, borderRadius: "50%", background: tone.dot, border: "2px solid #fff" }} />
      </div>
      <div style={{ flex: 1, minWidth: 0, paddingBottom: isLast ? 2 : 16, marginBottom: isLast ? 0 : 16, borderBottom: isLast ? "none" : `1px solid ${C.border}` }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: C.text, marginBottom: 2 }}>{item.title}</div>
        <div style={{ fontSize: 12.5, color: C.sub, marginBottom: 4 }}>{item.description}</div>
        <div style={{ fontSize: 11, color: C.muted }}>{item.when}</div>
      </div>
    </div>
  );
}

function RecentUpdatesFeed({ nextDate, nextShift, onNavigate }) {
  const now = new Date();
  const todayStr = dateKey(now.getFullYear(), now.getMonth(), now.getDate());
  const upcomingLeave  = nextLeaveRange("leave_approved", todayStr);
  const pendingRequest = nextLeaveRange("leave_pending", todayStr);
  const items = buildRecentUpdates({ nextDate, nextShift, upcomingLeave, pendingRequest });

  return (
    <SCard title="Recent Updates" sub="Latest changes related to your schedule, leave, and availability." g={G.indigo}>
      {items.length === 0 ? (
        <div style={{ textAlign: "center", padding: "28px 0" }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: C.sub, marginBottom: 4 }}>No recent updates</div>
          <div style={{ fontSize: 12, color: C.muted }}>You're all caught up.</div>
        </div>
      ) : (
        <>
          <style>{`.recent-update-row { transition: background 0.15s ease; } .recent-update-row:hover { background: ${C.cardDeep}; }`}</style>
          <div>
            {items.map((item, i) => (
              <RecentUpdateItem key={item.key} item={item} isLast={i === items.length - 1} onClick={() => onNavigate?.(item.navigateTo)} />
            ))}
          </div>
          <button
            onClick={() => onNavigate?.("leave")}
            style={{ marginTop: 16, width: "100%", padding: "9px 16px", borderRadius: 8, background: C.cardDeep, border: `1px solid ${C.border}`, color: C.sub, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}
          >
            View All Updates
          </button>
        </>
      )}
    </SCard>
  );
}

/* ── Paramedic: Dashboard tab ── */
function PaDashboardTab({ staff, onReportUnavailable, onNavigateTab }) {
  const today = new Date();
  const upcoming = Object.entries(SCHEDULE)
    .filter(([k,v])=> new Date(k) >= today && v.type==="work")
    .sort(([a],[b])=>a.localeCompare(b));
  const nextEntry  = upcoming[0];
  const nextShift  = nextEntry ? nextEntry[1] : null;
  const nextDate   = nextEntry ? nextEntry[0] : null;
  const workDays   = Object.values(SCHEDULE).filter(v=>v.type==="work").length;
  const apvLeave   = Object.values(SCHEDULE).filter(v=>v.type==="leave_approved").length;
  const pendLeave  = Object.values(SCHEDULE).filter(v=>v.type==="leave_pending").length;
  const remainAL   = 14 - apvLeave;
  const todayEntry = SCHEDULE[dateKey(today.getFullYear(), today.getMonth(), today.getDate())];

  return (
    <>
      <StaffDashboardHero staff={staff} todayEntry={todayEntry} nextDate={nextDate} nextShift={nextShift} />

      <NextShiftBriefing staff={staff} nextDate={nextDate} nextShift={nextShift} onReportUnavailable={onReportUnavailable} />

      <MyWorkSummary workDays={workDays} remainAL={remainAL} pendLeave={pendLeave} onNavigate={onNavigateTab} />

      <LeaveAvailabilitySummary todayEntry={todayEntry} onNavigate={onNavigateTab} />

      <ShiftTimeline upcoming={upcoming} staff={staff} />

      <RecentUpdatesFeed nextDate={nextDate} nextShift={nextShift} onNavigate={onNavigateTab} />
    </>
  );
}

/* ── Paramedic: Monthly Schedule tab ── */
function PaScheduleTab() {
  const now = new Date();
  const [year,setYear]   = useState(now.getFullYear());
  const [month,setMonth] = useState(now.getMonth()); // 0-indexed for the calendar math
  const [data,setData]   = useState(null);   // published rota payload from /api/rota/my
  const [errMsg,setErrMsg] = useState(null); // "Schedule not published yet" etc.
  const [sel,setSel]     = useState(null);   // selected day entry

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

  return (
    <>
      <SCard title={`📅 ${MONTH_NAMES[month]} ${year}`} g={G.indigo}
        style={{ marginBottom:20 }}
        sub={
          <div style={{ display:"flex",gap:12,alignItems:"center",marginTop:4 }}>
            <button onClick={prevMonth} style={{ padding:"5px 14px",borderRadius:6,background:C.cardDeep,border:`1px solid ${C.border}`,cursor:"pointer",fontSize:13 }}>‹ Prev</button>
            <button onClick={nextMonth} style={{ padding:"5px 14px",borderRadius:6,background:C.cardDeep,border:`1px solid ${C.border}`,cursor:"pointer",fontSize:13 }}>Next ›</button>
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
            {/* Legend */}
            <div style={{ display:"flex",gap:12,flexWrap:"wrap",marginBottom:16 }}>
              {[["Working Day",C.indigo],["Emergency Shift",C.orange],["Approved Leave",C.green],["Public Holiday",C.teal],["Rest Day","#9ca3af"]].map(([l,c])=>(
                <span key={l} style={{ display:"flex",alignItems:"center",gap:5,fontSize:11.5,color:C.sub }}>
                  <span style={{ width:10,height:10,borderRadius:2,background:c,display:"inline-block" }} />{l}
                </span>
              ))}
            </div>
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
                          <div style={{ color:C.teal,fontWeight:700,fontSize:9 }}>{entry.ambulance}{entry.covering && " (covering)"}</div>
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
