import { useState, useEffect, useRef, forwardRef, useImperativeHandle } from "react";
import http from "../http.js";
import { showToast } from "../toast.js";
import { C, G, SCard, Badge } from "../App.jsx";

// Staff self-service leave portal. Leave types are now admin-configurable
// (GET /api/leave-types, backed by backend/src/models/LeaveType.js) instead
// of a hardcoded 4-item list — see the `leaveTypes`/`requestTypes` state and
// derivation inside the component below. Every other API call here hits the
// exact same endpoints/fields the backend already supports (POST/GET
// /api/leave, GET /api/rota/my); nothing here alters backend logic, models,
// or the WhatsApp/approval flow. See the notes below for the deliberate
// frontend-only workarounds.
//
// Anything that reads `C`/`G` must be built INSIDE the component (not at
// module scope) because of the circular import with App.jsx: App.jsx's
// `import StaffLeaveTab from "./StaffLeave/StaffLeaveTab.jsx"` evaluates
// before App.jsx reaches its own `export const C = {...}`, so a module-scope
// reference to `C.red` here would hit the temporal dead zone and crash to a
// blank page. Reading C only inside a function body (called well after both
// modules finish loading) sidesteps that — KNOWN_TYPE_META below is safe at
// module scope precisely because it never references C/G, only plain hex
// strings and the Icon components (which don't depend on C/G either).

// Placeholder fallback ONLY — used for the brief moment before
// GET /api/leave-types resolves. The real entitlement per type is now the
// live, admin-configurable `maxDays` field on LeaveType; see
// capInfo()/annualCap/medicalCap further down, which read the real value
// once loaded and only fall back to these constants while loading.
const ANNUAL_LEAVE_ENTITLEMENT_DAYS = 14;
const MEDICAL_LEAVE_ENTITLEMENT_DAYS = 14;

// Mirrors backend/utils/leaveFieldRules.js's AMBULANCE_ID_REGEX — duplicated
// here only for instant client-side validation feedback; the server is still
// the authority and re-validates on submit.
const AMBULANCE_ID_REGEX = /^AMB-\d{2}$/i;

const MONTH_NUM = { jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12 };
const MONTH_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function isoStr(y, m, d) { return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; }

// Mirrors backend/utils/rotaLeaveDates.js's parseLeaveDates (kept in sync by
// hand). Used only to DISPLAY existing requests (date range, duration, KPI
// totals) — never sent back to the API, so a slight drift from the backend's
// copy can never corrupt a submission.
function parseLeaveDatesClient(text) {
  if (!text) return [];
  const out = new Set();
  const s = String(text).toLowerCase().replace(/[–—]/g, "-").replace(/\s+to\s+/g, "-");

  const isoRange = s.match(/(20\d{2})-(\d{1,2})-(\d{1,2})\s*-\s*(20\d{2})-(\d{1,2})-(\d{1,2})/);
  if (isoRange) {
    const start = new Date(+isoRange[1], +isoRange[2] - 1, +isoRange[3]);
    const end   = new Date(+isoRange[4], +isoRange[5] - 1, +isoRange[6]);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) out.add(isoStr(d.getFullYear(), d.getMonth() + 1, d.getDate()));
    return [...out].sort();
  }
  for (const m of s.matchAll(/(20\d{2})-(\d{1,2})-(\d{1,2})/g)) out.add(isoStr(+m[1], +m[2], +m[3]));
  if (out.size) return [...out].sort();

  const range = s.match(/(\d{1,2})\s*-\s*(\d{1,2})\s*([a-z]{3,})\w*\s+(20\d{2})/);
  if (range) {
    const month = MONTH_NUM[range[3].slice(0, 3)];
    if (month) {
      const from = Math.min(+range[1], +range[2]), to = Math.max(+range[1], +range[2]);
      for (let d = from; d <= to; d++) out.add(isoStr(+range[4], month, d));
      return [...out].sort();
    }
  }
  const list = s.match(/((?:\d{1,2}\s*,?\s*)+)\s*([a-z]{3,})\w*\s+(20\d{2})/);
  if (list) {
    const month = MONTH_NUM[list[2].slice(0, 3)];
    if (month) {
      for (const dm of list[1].matchAll(/\d{1,2}/g)) out.add(isoStr(+list[3], month, +dm[0]));
      return [...out].sort();
    }
  }
  return [];
}

function formatShort(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTH_SHORT[m - 1]}`;
}

function timeGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function daysBetweenInclusive(startIso, endIso) {
  const start = new Date(`${startIso}T00:00:00`);
  const end   = new Date(`${endIso}T00:00:00`);
  return Math.round((end - start) / 86400000) + 1;
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

const BLANK_FORM = { leaveType: null, startDate: "", endDate: "", reason: "" };

// Plain currentColor line icons (no C/G dependency, so safe at module scope)
// replacing the emoji used on the first-page landing view — reads more like
// a professional HR/workforce product than a casual chat-style UI.
const ICON_PROPS = { width:16, height:16, viewBox:"0 0 16 16", fill:"none", stroke:"currentColor", strokeWidth:"1.5", strokeLinecap:"round", strokeLinejoin:"round" };
function IconCalendar() { return <svg {...ICON_PROPS}><rect x="1.5" y="3" width="13" height="11" rx="1.5"/><path d="M1.5 6.5h13M5 1.5v3M11 1.5v3"/></svg>; }
function IconMedical()  { return <svg {...ICON_PROPS}><rect x="1.5" y="1.5" width="13" height="13" rx="3"/><path d="M8 5v6M5 8h6"/></svg>; }
function IconClock()    { return <svg {...ICON_PROPS}><circle cx="8" cy="8" r="6.5"/><path d="M8 4.5V8l3 1.5"/></svg>; }
function IconCheck()    { return <svg {...ICON_PROPS}><circle cx="8" cy="8" r="6.5"/><path d="M5.2 8.2l1.8 1.8 3.8-4"/></svg>; }
function IconDocument() { return <svg {...ICON_PROPS}><path d="M4 1.5h5l3 3v10a1 1 0 01-1 1H4a1 1 0 01-1-1v-12a1 1 0 011-1z"/><path d="M9 1.5V5h3M5.5 8h5M5.5 10.5h5"/></svg>; }
function IconChat()     { return <svg {...ICON_PROPS}><path d="M2 8a6 6 0 1 1 2.3 4.7L1.5 13.5l0.9-2.6A5.97 5.97 0 0 1 2 8z"/></svg>; }
function IconFolder()   { return <svg {...ICON_PROPS}><path d="M1.5 4a1 1 0 011-1h3l1.2 1.5H13.5a1 1 0 011 1V12a1 1 0 01-1 1h-11a1 1 0 01-1-1V4z"/></svg>; }
function IconAlert()    { return <svg {...ICON_PROPS}><path d="M8 2L14.5 13.5H1.5L8 2z"/><path d="M8 6.5v3"/><circle cx="8" cy="11.5" r="0.5" fill="currentColor"/></svg>; }
function IconNoPay()    { return <svg {...ICON_PROPS}><circle cx="8" cy="8" r="6.5"/><path d="M5.5 5.5l5 5"/></svg>; }
function IconRefresh()  { return <svg {...ICON_PROPS}><path d="M13.5 8a5.5 5.5 0 1 1-1.7-3.95M13.5 2.3v3.75h-3.75"/></svg>; }
function IconChevronDown() { return <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 4.5l3.5 3.5 3.5-3.5"/></svg>; }
function IconChevronRight() { return <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 2.5l3.5 3.5-3.5 3.5"/></svg>; }
function IconClose() { return <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 2.5l9 9M11.5 2.5l-9 9"/></svg>; }

// Known copy/icon/color overrides for the 4 originally-seeded leave types —
// the displayed NAME always comes straight from the real LeaveType.name (see
// requestTypes below); this only supplies the short description/blurb/icon/
// color, never a renamed label. Any OTHER type (created later via the Leave
// Type Management admin screen) falls back to a generic document icon and a
// deterministic color/abbreviation — see abbreviateTypeName/fallbackColorFor
// below — so a brand-new admin-created type works immediately without
// needing hand-authored copy for every field.
const KNOWN_TYPE_META = {
  "Medical Leave":   { desc:"Doctor-certified medical leave",    blurb:"For illness or injury — a medical certificate is required.", icon:IconMedical,  color:"#6366f1", abbrev:"MC" },
  "Emergency Leave": { desc:"Emergency personal matters",         blurb:"Urgent, unplanned situations that need immediate time off.", icon:IconAlert,    color:"#ea580c", abbrev:"EL" },
  "Annual Leave":    { desc:"Pre-approved time off",               blurb:"Planned time off for rest, travel, or personal matters.",    icon:IconCalendar, color:"#16a34a", abbrev:"AL" },
  "Unpaid Leave":    { desc:"Time off taken without pay",          blurb:"Additional leave beyond entitlement, taken without pay.",    icon:IconNoPay,    color:"#6b7280", abbrev:"UL" },
};

function abbreviateTypeName(name) {
  const letters = String(name).split(/\s+/).filter(Boolean).map(w => w[0]).join("").toUpperCase();
  return letters.slice(0, 2) || "LT";
}

// Deterministic fallback color for a leave type with no hand-picked color —
// a simple string hash into a small fixed palette, stable across renders
// without needing an admin-configured color field.
const FALLBACK_COLORS = ["#6366f1", "#0d9488", "#ea580c", "#8b5cf6", "#2563eb", "#dc2626"];
function fallbackColorFor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

function typeBadgeColor(name) {
  return KNOWN_TYPE_META[name]?.color || fallbackColorFor(name);
}

// Small dot-prefixed status pill — a more polished alternative to the shared
// Badge component, used only on this landing page (the modals still use the
// original Badge, out of scope for this pass).
function StatusPill({ label, color }) {
  return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:6, padding:"4px 11px 4px 9px", borderRadius:20, fontSize:11.5, fontWeight:600, color, background:`${color}12`, border:`1px solid ${color}35` }}>
      <span style={{ width:6, height:6, borderRadius:"50%", background:color, flexShrink:0 }} />
      {label}
    </span>
  );
}

// Plain tinted pill (no dot) — used for the Type/Coverage/Roster columns in
// the My Leave Requests table, matching the reference's flat badge look
// (distinct from StatusPill's dot style, used elsewhere on this page).
function TablePill({ label, color }) {
  return (
    <span style={{ display:"inline-block", padding:"4px 11px", borderRadius:14, fontSize:11, fontWeight:600, color, background:`${color}15`, border:`1px solid ${color}40` }}>
      {label}
    </span>
  );
}

// Vivid gradient palette cycled across the "Leave Balance" tiles, one per
// admin-configured leave type — a deliberate departure from this page's
// otherwise neutral white-card style, reserved for that one section since
// "how many days do I have left" is the single most glanceable fact here.
const BALANCE_GRADIENTS = [
  "linear-gradient(135deg,#2563eb,#3b82f6)",
  "linear-gradient(135deg,#16a34a,#22c55e)",
  "linear-gradient(135deg,#8b5cf6,#a855f7)",
  "linear-gradient(135deg,#0d9488,#14b8a6)",
];
function BalanceCard({ gradient, value, label }) {
  const isNumeric = typeof value === "number";
  return (
    <div style={{ position:"relative", overflow:"hidden", borderRadius:14, padding:"20px 20px", background:gradient, color:"#fff", minHeight:104 }}>
      <div style={{ position:"absolute", right:-22, bottom:-22, width:88, height:88, borderRadius:"50%", background:"rgba(255,255,255,0.14)" }} />
      <div style={{ position:"relative", fontSize:isNumeric ? 30 : 20, fontWeight:800, lineHeight:1 }}>{value}</div>
      <div style={{ position:"relative", fontSize:12.5, fontWeight:600, marginTop:8, opacity:0.95 }}>{label}</div>
    </div>
  );
}

// Pastel-tinted activity tile — the "Request Overview" summary cards.
function OverviewCard({ icon, tint, value, label, sub }) {
  return (
    <div style={{ background:`${tint}0a`, border:`1px solid ${tint}30`, borderRadius:12, padding:"16px 18px" }}>
      <div style={{ width:32, height:32, borderRadius:9, background:`${tint}18`, color:tint, display:"flex", alignItems:"center", justifyContent:"center", marginBottom:12 }}>{icon}</div>
      <div style={{ fontSize:21, fontWeight:800, color:tint, lineHeight:1.1 }}>{value}</div>
      <div style={{ fontSize:12, fontWeight:700, color:C.text, marginTop:5 }}>{label}</div>
      <div style={{ fontSize:10.5, color:C.muted, marginTop:2 }}>{sub}</div>
    </div>
  );
}

// Cosmetic "REQ-XX-####" id for display only — derived from the real
// backend id (e.g. "LR-1752210000000"), never sent back to the API. The
// real id still drives View Details / submission; Global Search and
// Decision History elsewhere in the app still show the real LR-... id, so
// this table's id won't literally match those — flagged as a known
// cosmetic-only divergence.
function displayRequestId(r) {
  const abbrev = KNOWN_TYPE_META[r.leaveType]?.abbrev || abbreviateTypeName(r.leaveType);
  const digits = String(r.id).match(/(\d+)$/)?.[1] || "0000";
  return `REQ-${abbrev}-${digits.slice(-4)}`;
}

// One row in the "My Leave Requests" table. Coverage now reads the real
// LeaveRequest.coverageStatus field (set to "pending" the instant a request
// is approved, "arranged" once a director explicitly confirms replacement
// cover — see POST /api/leave/:id/coverage). Roster stays a status-based
// approximation for now — LeaveRequest has no independent "roster synced"
// flag, but approval really does trigger syncScheduleForApprovedLeave() on
// the backend, so "Approved" -> Updated is accurate in spirit.
// NOTE: this must build the C-dependent lookup INSIDE the function body, not
// as a module-scope const — App.jsx's circular import means C is still in
// its temporal dead zone while this module's top-level code runs (see the
// long-form explanation further up this file). A function body only runs
// when called, well after both modules finish loading, so it's safe there.
function requestRowStatus(r) {
  const coverageLabel = { not_applicable: { label:"—", color:C.muted }, pending: { label:"Replacement Required", color:C.red }, arranged: { label:"Covered", color:C.green } };
  const coverage = coverageLabel[r.coverageStatus] || coverageLabel.not_applicable;
  const roster = r.status === "approved" ? { label:"Updated", color:C.green } : { label:"Not Updated Yet", color:C.muted };
  return { coverage, roster };
}

function RequestTypeCard({ type, selected, onSelect }) {
  const Icon = type.icon;
  return (
    <div onClick={onSelect} style={{ cursor:"pointer", position:"relative", border:`1.5px solid ${selected ? C.indigo : C.border}`, background:selected ? `${C.indigo}08` : "#ffffff", borderRadius:12, padding:"16px 12px", textAlign:"center" }}>
      {selected && (
        <div style={{ position:"absolute", top:8, right:8, width:18, height:18, borderRadius:"50%", background:C.indigo, color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", fontSize:10 }}>
          <IconCheck />
        </div>
      )}
      <div style={{ width:38, height:38, borderRadius:"50%", background:selected ? `${C.indigo}18` : C.cardDeep, color:selected ? C.indigo : C.muted, display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 10px" }}>
        <Icon />
      </div>
      <div style={{ fontSize:12.5, fontWeight:700, color:selected ? C.indigo : C.text, marginBottom:3 }}>{type.label}</div>
      <div style={{ fontSize:10.5, color:C.muted, lineHeight:1.4 }}>{type.desc}</div>
    </div>
  );
}

// A checklist line in the Request Summary sidebar — green check when met,
// a hollow gray dot when not.
function ChecklistItem({ done, label }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8, fontSize:12, color:done ? C.green : C.muted, fontWeight:done ? 600 : 400 }}>
      <span style={{ width:15, height:15, borderRadius:"50%", flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center", background:done ? C.green : "transparent", border:done ? "none" : `1.5px solid ${C.border}`, color:"#fff", fontSize:9 }}>
        {done && <IconCheck />}
      </span>
      {label}
    </div>
  );
}

// forwardRef + useImperativeHandle exposes openApplyForm() so the Dashboard
// tab's "Report Unable To Attend" action (Next Shift Briefing) can jump
// straight into the same Apply Leave flow already used here — same
// forwardRef/openAdd() pattern App.jsx's DashboardShell already uses for
// LeaveTypeManagement. No new endpoint: this still submits through the
// exact submitLeave()/POST /api/leave path below.
const StaffLeaveTab = forwardRef(function StaffLeaveTab({ staff }, ref) {
  // Admin-configurable leave-type catalog (GET /api/leave-types — the
  // backend filters this to released+enabled+not-disabled rows for the
  // staff portal automatically). Replaces what used to be 4 hardcoded
  // arrays in this file; fetched once on mount since both the landing
  // page's KPI cards and the Apply Leave modal need it.
  const [leaveTypes, setLeaveTypes] = useState([]);
  useEffect(() => {
    http.get("/api/leave-types").then(data => { if (Array.isArray(data)) setLeaveTypes(data); });
  }, []);

  const [myRequests, setMyRequests] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [form, setForm]             = useState(BLANK_FORM);
  const [mcFile, setMcFile]         = useState(null); // { base64, mimeType, name } or null
  const [submitting, setSubmitting] = useState(false);
  const [detailsId, setDetailsId]   = useState(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [showApplyForm, setShowApplyForm] = useState(false); // the form only appears once the user clicks "Apply Leave"
  const [showAllRequests, setShowAllRequests] = useState(false); // "Recent Leave Requests" preview vs full list
  const requestsRef = useRef(null); // scroll target for the hero's "View My Requests" button

  useImperativeHandle(ref, () => ({
    openApplyForm(presetLeaveType) {
      setShowApplyForm(true);
      if (presetLeaveType) setForm(f => ({ ...f, leaveType: presetLeaveType }));
    },
  }));

  // Ambulance is required by the backend but is no longer a form field the
  // staff member types — it's resolved automatically from their currently
  // published roster assignment, falling back to whatever ambulance their
  // most recent request used. If neither source is available (e.g. brand
  // new account, no rota published yet), a small inline field appears so
  // submission never silently fails.
  const [ambulance, setAmbulance]           = useState("");
  const [ambulanceKnown, setAmbulanceKnown] = useState(false);
  const [ambulanceChecked, setAmbulanceChecked] = useState(false);

  // Real per-day shift data (date -> { status, shift:{start,end}, ambulance,
  // partner, ... }) from the staff's own published roster, current + next
  // month — powers the "Affected Shift" panel and the "choose a different
  // shift" picker in the Apply Leave form. Only loaded once the form is
  // opened, since the landing page itself doesn't need it.
  const [rotaLookup, setRotaLookup] = useState({});
  const [rotaLoaded, setRotaLoaded] = useState(false);

  // Which of the leave period's rostered work days are actually flagged as
  // "affected" — null means "use every rostered work day in the chosen
  // range" (the default); an array means the staff member has manually
  // deselected specific shifts within that range (e.g. a colleague already
  // swapped that one). Reset back to null whenever the date range itself
  // changes, so a stale override never silently survives a new date pick.
  const [manualShiftDates, setManualShiftDates] = useState(null);
  const [shiftPickerOpen, setShiftPickerOpen] = useState(false);
  useEffect(() => { setManualShiftDates(null); }, [form.startDate, form.endDate]);

  function fetchMyRequests() {
    const myPhone = (staff.phone || "").replace(/\D/g, "");
    if (!myPhone) { setMyRequests([]); setLoading(false); return; } // staff record still loading / no phone on file
    setLoading(true);
    http.get("/api/leave")
      .then(data => setMyRequests(data.filter(r => r.phone === myPhone)))
      .finally(() => setLoading(false));
  }
  useEffect(fetchMyRequests, [staff.phone]);

  useEffect(() => {
    if (!showApplyForm || rotaLoaded) return;
    let cancelled = false;
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    Promise.all([
      http.get(`/api/rota/my?year=${now.getFullYear()}&month=${now.getMonth() + 1}`),
      http.get(`/api/rota/my?year=${nextMonth.getFullYear()}&month=${nextMonth.getMonth() + 1}`),
    ]).then(([curRes, nextRes]) => {
      if (cancelled) return;
      const lookup = {};
      let resolvedAmbulance = null;
      for (const res of [curRes, nextRes]) {
        if (res && !res.error) {
          if (!resolvedAmbulance && res.ambulance) resolvedAmbulance = res.ambulance;
          (res.days || []).forEach(d => { lookup[d.date] = d; });
        }
      }
      setRotaLookup(lookup);
      setRotaLoaded(true);
      if (resolvedAmbulance) { setAmbulance(resolvedAmbulance); setAmbulanceKnown(true); }
      setAmbulanceChecked(true);
    });
    return () => { cancelled = true; };
  }, [showApplyForm, rotaLoaded]);

  // Default the affected-shift date to the next upcoming rostered work day,
  // once the rota data has loaded and the user hasn't picked a date yet.
  useEffect(() => {
    if (!rotaLoaded || form.startDate) return;
    const nextWorkDate = Object.values(rotaLookup)
      .filter(d => d.status === "work" && d.date >= todayIso)
      .map(d => d.date).sort()[0];
    if (nextWorkDate) setForm(f => ({ ...f, startDate: nextWorkDate, endDate: nextWorkDate }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rotaLoaded]);

  useEffect(() => {
    if (ambulanceKnown || !ambulanceChecked) return;
    const withAmb = myRequests.find(r => r.ambulance);
    if (withAmb) { setAmbulance(withAmb.ambulance); setAmbulanceKnown(true); }
  }, [myRequests, ambulanceKnown, ambulanceChecked]);

  async function handleMcFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) { setMcFile(null); return; }
    try {
      const base64 = await readFileAsBase64(file);
      setMcFile({ base64, mimeType: file.type, name: file.name });
    } catch {
      showToast("Couldn't read that file — please try again.", "error");
    }
  }

  function updateStartDate(value) {
    setForm(f => ({ ...f, startDate: value, endDate: (!f.endDate || f.endDate < value) ? value : f.endDate }));
  }

  async function submitLeave(e) {
    e.preventDefault();
    if (!form.leaveType) {
      showToast("Please choose a request type.", "error");
      return;
    }
    if (!form.startDate || !form.endDate) {
      showToast("Please choose a start and end date.", "error");
      return;
    }
    if (form.endDate < form.startDate) {
      showToast("End date cannot be before start date.", "error");
      return;
    }
    if (selectedType?.requiresDoc && !mcFile) {
      showToast(`Please upload a supporting document for ${form.leaveType}.`, "error");
      return;
    }
    if (!AMBULANCE_ID_REGEX.test((ambulance || "").trim())) {
      showToast("We couldn't confirm your assigned ambulance — please enter it below (e.g. AMB-01).", "error");
      return;
    }
    setSubmitting(true);
    const leaveDates = form.startDate === form.endDate ? form.startDate : `${form.startDate} to ${form.endDate}`;
    const body = { leaveDates, ambulance: ambulance.trim(), leaveType: form.leaveType, reason: form.reason };
    if (mcFile) { body.mcDocumentBase64 = mcFile.base64; body.mcDocumentMimeType = mcFile.mimeType; }
    const res = await http.post("/api/leave", body);
    setSubmitting(false);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast("Leave request submitted successfully. Waiting for approval.", "success");
    if (res.warning) showToast(res.warning, "error");
    setForm(BLANK_FORM);
    setMcFile(null);
    setRotaLoaded(false); // re-fetch fresh rota data next time the form opens
    setShowApplyForm(false); // back to the Leave Management landing page
    fetchMyRequests();
  }

  const nowDate  = new Date();
  const thisYear = nowDate.getFullYear();
  const todayIso = isoStr(nowDate.getFullYear(), nowDate.getMonth() + 1, nowDate.getDate());

  function approvedDaysThisYear(leaveType) {
    return myRequests
      .filter(r => r.status === "approved" && (!leaveType || r.leaveType === leaveType))
      .reduce((sum, r) => sum + parseLeaveDatesClient(r.leaveDates).filter(d => d.startsWith(String(thisYear))).length, 0);
  }
  const annualUsed    = approvedDaysThisYear("Annual Leave");
  const medicalUsed   = approvedDaysThisYear("Medical Leave");
  const pendingCount  = myRequests.filter(r => r.status === "pending").length;

  // Request-type cards/policy/table badges, built from the live admin-
  // configured catalog (leaveTypes) rather than a hardcoded array — any
  // type without hand-authored copy in KNOWN_TYPE_META still works, just
  // with generic copy/icon/color. The displayed name is always the real
  // admin-configured LeaveType.name — KNOWN_TYPE_META only supplies the
  // short description/blurb/icon/color, never a renamed label.
  const requestTypes = leaveTypes.map(t => {
    const known = KNOWN_TYPE_META[t.name];
    return {
      value: t.name,
      label: t.name,
      desc: known?.desc || "Apply for this leave type.",
      blurb: known?.blurb || `Apply for ${t.name}.`,
      icon: known?.icon || IconDocument,
      requiresDoc: t.requiresDocument,
      maxDays: t.maxDays,
    };
  });

  // Annual/Medical Leave day allowances now come from the live LeaveType
  // catalog (admin-configurable) instead of a hardcoded constant. The
  // constants only serve as a placeholder while the fetch hasn't resolved
  // yet — "unlimited" (maxDays: null) is a distinct, real state that must
  // NOT fall back to the placeholder number.
  function capInfo(typeName, fallbackDays) {
    const type = requestTypes.find(t => t.value === typeName);
    if (!type) return { cap: fallbackDays, unlimited: false };
    if (type.maxDays == null) return { cap: null, unlimited: true };
    return { cap: type.maxDays, unlimited: false };
  }
  const annualCap  = capInfo("Annual Leave", ANNUAL_LEAVE_ENTITLEMENT_DAYS);
  const medicalCap = capInfo("Medical Leave", MEDICAL_LEAVE_ENTITLEMENT_DAYS);

  const onLeaveToday = myRequests.some(r => r.status === "approved" && parseLeaveDatesClient(r.leaveDates).includes(todayIso));
  const dutyBadge = onLeaveToday
    ? { label: "On Leave Today", color: C.orange }
    : { label: "Available for Roster", color: C.green };

  const statusColor = { pending: C.orange, approved: C.green, rejected: C.red };
  const statusLabel = { pending: "Under Review", approved: "Approved", rejected: "Rejected" };
  const verificationLabel = { verified:"Verified", flagged:"Flagged", unverified:"Unverified" };
  const verificationColor = { verified:C.green, flagged:C.red, unverified:C.yellow };
  const inp = { background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:8,padding:"9px 12px",color:C.text,fontSize:13,outline:"none",boxSizing:"border-box" };
  const lbl = { fontSize:11.5,color:C.sub,display:"block",marginBottom:5 };

  const duration = (form.startDate && form.endDate && form.endDate >= form.startDate)
    ? daysBetweenInclusive(form.startDate, form.endDate) : null;

  const sortedRequests = myRequests.slice().sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
  const detailsRecord  = myRequests.find(r => r.id === detailsId) || null;
  const visibleRequests = showAllRequests ? sortedRequests : sortedRequests.slice(0, 5);

  // "Leave Balance" — one gradient tile per real admin-configured leave type
  // (not the reference design's fictional "Sick"/"Personal" names), showing
  // days remaining against that type's live LeaveType.maxDays allowance.
  const balanceCards = requestTypes.map((t, i) => {
    const remaining = t.maxDays == null ? "Unlimited" : Math.max(0, t.maxDays - approvedDaysThisYear(t.value));
    return { key: t.value, gradient: BALANCE_GRADIENTS[i % BALANCE_GRADIENTS.length], value: remaining, label: `${t.value} Days` };
  });

  // "Request Overview" counts — Coverage Required reads the real
  // coverageStatus field (a genuinely distinct signal from approval status);
  // Roster Updated reuses requestRowStatus()'s own per-row roster label so it
  // stays consistent with what the table below shows per request.
  const coverageRequiredCount = myRequests.filter(r => r.coverageStatus === "pending").length;
  const approvedCount = myRequests.filter(r => r.status === "approved").length;
  const rosterUpdatedCount = myRequests.filter(r => requestRowStatus(r).roster.label === "Updated").length;

  // ── Apply Leave form: shift-aware derived values ──
  const selectedType = requestTypes.find(t => t.value === form.leaveType) || null;

  // Every real rostered "work" day between the chosen start/end dates
  // (inclusive) — a multi-day leave request affects every shift in that
  // span, not just the one on the start date.
  function datesInRange(startIso, endIso) {
    if (!startIso || !endIso || endIso < startIso) return [];
    const out = [];
    for (let d = new Date(`${startIso}T00:00:00`); d <= new Date(`${endIso}T00:00:00`); d.setDate(d.getDate() + 1)) {
      out.push(isoStr(d.getFullYear(), d.getMonth() + 1, d.getDate()));
    }
    return out;
  }
  const rangeShiftDates = datesInRange(form.startDate, form.endDate).filter(d => rotaLookup[d]?.status === "work");
  const affectedShiftDates = manualShiftDates ?? rangeShiftDates;

  function toggleShiftDate(date) {
    setManualShiftDates(prev => {
      const base = new Set(prev ?? rangeShiftDates);
      if (base.has(date)) base.delete(date); else base.add(date);
      return rangeShiftDates.filter(d => base.has(d));
    });
  }

  const coverageStatus = !form.startDate
    ? null
    : affectedShiftDates.length > 0
      ? { label: "Replacement required", color: C.orange }
      : { label: "No shift on this date", color: C.muted };

  const checklist = [
    { label: "Request type selected", done: !!form.leaveType },
    { label: "Reason provided", done: !!form.reason.trim() },
    ...(selectedType?.requiresDoc ? [{ label: "Document uploaded", done: !!mcFile }] : []),
    { label: "Valid date range", done: !!(form.startDate && form.endDate && form.endDate >= form.startDate) },
  ];
  const canSubmit = checklist.every(c => c.done);

  return (
    <>
      {/* 1. Hero banner — replaces the old plain greeting header; the greeting/duty-status/WhatsApp shortcut now live as translucent chips inside it */}
      <div style={{ background:G.blue, borderRadius:16, padding:"26px 30px", color:"#fff", position:"relative", overflow:"hidden", marginBottom:22 }}>
        <div style={{ position:"absolute", right:-30, top:-30, width:150, height:150, borderRadius:"50%", background:"rgba(255,255,255,0.08)" }} />
        <div style={{ position:"relative", display:"flex", justifyContent:"space-between", alignItems:"flex-start", flexWrap:"wrap", gap:16 }}>
          <div style={{ display:"flex", gap:14, alignItems:"flex-start" }}>
            <div style={{ width:42, height:42, borderRadius:12, background:"rgba(255,255,255,0.18)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}><IconDocument /></div>
            <div>
              <div style={{ fontSize:21, fontWeight:800 }}>Leave Management</div>
              <div style={{ fontSize:13, color:"rgba(255,255,255,0.85)", marginTop:4 }}>Submit, track, and manage your leave and MC requests in one place.</div>
            </div>
          </div>
          <div style={{ display:"flex", gap:10, flexWrap:"wrap" }}>
            <button onClick={() => { setShowAllRequests(true); requestsRef.current?.scrollIntoView({ behavior:"smooth", block:"start" }); }} style={{ padding:"10px 18px", borderRadius:10, background:"rgba(255,255,255,0.16)", border:"1px solid rgba(255,255,255,0.35)", color:"#fff", fontWeight:700, fontSize:13, cursor:"pointer" }}>
              View My Requests
            </button>
            <button onClick={() => setShowApplyForm(true)} style={{ display:"inline-flex", alignItems:"center", gap:7, padding:"10px 18px", borderRadius:10, background:"#fff", border:"none", color:C.indigo, fontWeight:700, fontSize:13, cursor:"pointer" }}>
              <span style={{ fontSize:16, lineHeight:1 }}>+</span> Submit Leave Request
            </button>
          </div>
        </div>
        <div style={{ position:"relative", display:"flex", flexWrap:"wrap", gap:10, marginTop:18 }}>
          <span style={{ background:"rgba(255,255,255,0.14)", borderRadius:20, padding:"6px 14px", fontSize:12, fontWeight:600 }}>
            {timeGreeting()}, {(staff.name || "there").split(" ")[0]} 👋
          </span>
          <span style={{ display:"inline-flex", alignItems:"center", gap:6, background:"rgba(255,255,255,0.14)", borderRadius:20, padding:"6px 14px", fontSize:12, fontWeight:600 }}>
            <span style={{ width:6, height:6, borderRadius:"50%", background: onLeaveToday ? "#fbbf24" : "#4ade80" }} />{dutyBadge.label}
          </span>
          <a href="https://wa.me/15556435278" target="_blank" rel="noreferrer" style={{ display:"inline-flex", alignItems:"center", gap:6, background:"rgba(255,255,255,0.14)", borderRadius:20, padding:"6px 14px", fontSize:12, fontWeight:600, color:"#fff", textDecoration:"none" }}>
            <IconChat /> Continue via WhatsApp
          </a>
        </div>
      </div>

      {/* 2. Leave Balance — one gradient tile per real admin-configured leave type */}
      <SCard title="Leave Balance" g={G.blue}>
        <div style={{ display:"grid", gridTemplateColumns:`repeat(${Math.max(balanceCards.length, 1)}, 1fr)`, gap:16 }}>
          {balanceCards.length === 0 ? (
            <div style={{ fontSize:12.5, color:C.muted }}>Loading leave types...</div>
          ) : balanceCards.map(b => <BalanceCard key={b.key} gradient={b.gradient} value={b.value} label={b.label} />)}
        </div>
      </SCard>

      {/* 3. Request Overview — pastel activity summary cards */}
      <SCard title="Request Overview" g={G.indigo}>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(4, 1fr)", gap:14 }}>
          <OverviewCard icon={<IconClock />} tint={C.orange} value={pendingCount} label="Pending Review" sub="Waiting for manager approval" />
          <OverviewCard icon={<IconAlert />} tint={C.red} value={coverageRequiredCount} label="Coverage Required" sub="Replacement still needed" />
          <OverviewCard icon={<IconCheck />} tint={C.green} value={approvedCount} label="Approved" sub="Requests approved" />
          <OverviewCard icon={<IconRefresh />} tint={C.indigo} value={rosterUpdatedCount} label="Roster Updated" sub="Final update completed" />
        </div>
      </SCard>

      {/* 4. Recent Leave Requests — capped preview with a "View All" expand */}
      <div ref={requestsRef}>
      <SCard title={
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", width:"100%" }}>
          <span style={{ display:"inline-flex", alignItems:"center", gap:8 }}><IconFolder /> Recent Leave Requests</span>
          {sortedRequests.length > 5 && (
            <button onClick={() => setShowAllRequests(v => !v)} style={{ display:"inline-flex", alignItems:"center", gap:4, background:"transparent", border:"none", color:C.indigo, fontWeight:700, fontSize:12, cursor:"pointer" }}>
              {showAllRequests ? "Show Recent" : "View All"} <IconChevronRight />
            </button>
          )}
        </div>
      } g={G.blue}>
        {loading ? (
          <div style={{ textAlign:"center",padding:"24px 0",color:C.muted,fontSize:13 }}>Loading...</div>
        ) : sortedRequests.length === 0 ? (
          <div style={{ textAlign:"center",padding:"24px 0",color:C.muted,fontSize:13 }}>No leave requests yet — click "Submit Leave Request" above to submit one.</div>
        ) : (
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12.5 }}>
              <thead>
                <tr style={{ background:C.cardDeep }}>
                  {["Request ID","Type","Shift / Date","Approval","Coverage","Roster",""].map(h => (
                    <th key={h} style={{ padding:"10px 14px", textAlign:"left", fontSize:10.5, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:"0.05em", borderBottom:`1px solid ${C.border}`, whiteSpace:"nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRequests.map(r => {
                  const days = parseLeaveDatesClient(r.leaveDates);
                  const dateLabel = days.length === 0 ? r.leaveDates
                    : days.length === 1 ? formatShort(days[0])
                    : `${formatShort(days[0])} - ${formatShort(days[days.length - 1])}`;
                  const typeLabel = requestTypes.find(t => t.value === r.leaveType)?.label || r.leaveType;
                  const { coverage, roster } = requestRowStatus(r);
                  return (
                    <tr key={r.id}>
                      <td style={{ padding:"12px 14px", borderBottom:`1px solid ${C.border}`, color:C.muted, fontWeight:600, fontSize:11.5, whiteSpace:"nowrap" }}>{displayRequestId(r)}</td>
                      <td style={{ padding:"12px 14px", borderBottom:`1px solid ${C.border}` }}><TablePill label={typeLabel} color={typeBadgeColor(r.leaveType)} /></td>
                      <td style={{ padding:"12px 14px", borderBottom:`1px solid ${C.border}`, color:C.text, whiteSpace:"nowrap" }}>{dateLabel}</td>
                      <td style={{ padding:"12px 14px", borderBottom:`1px solid ${C.border}` }}><TablePill label={statusLabel[r.status] || r.status} color={statusColor[r.status] || C.muted} /></td>
                      <td style={{ padding:"12px 14px", borderBottom:`1px solid ${C.border}` }}><TablePill label={coverage.label} color={coverage.color} /></td>
                      <td style={{ padding:"12px 14px", borderBottom:`1px solid ${C.border}` }}><TablePill label={roster.label} color={roster.color} /></td>
                      <td style={{ padding:"12px 14px", borderBottom:`1px solid ${C.border}`, textAlign:"right" }}>
                        <button onClick={() => setDetailsId(r.id)} style={{ display:"inline-flex", alignItems:"center", gap:4, background:"transparent", border:`1px solid ${C.border}`, borderRadius:6, padding:"6px 12px", fontSize:11, color:C.indigo, fontWeight:600, cursor:"pointer", whiteSpace:"nowrap" }}>
                          View Details <IconChevronRight />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SCard>
      </div>

      {/* 5. Leave type rules — compact accordion, replacing the old large info/checklist sections */}
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,overflow:"hidden",boxShadow:"0 1px 2px rgba(0,0,0,0.03)" }}>
        <button onClick={() => setPolicyOpen(v => !v)} style={{ width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",padding:"14px 18px",background:"transparent",border:"none",cursor:"pointer",fontSize:13,fontWeight:700,color:C.text }}>
          <span style={{ display:"inline-flex", alignItems:"center", gap:8 }}><IconDocument /> Leave Type Rules</span>
          <span style={{ color:C.muted, display:"flex", transform:policyOpen ? "rotate(180deg)" : "none", transition:"transform 0.15s" }}><IconChevronDown /></span>
        </button>
        {policyOpen && (
          <div style={{ padding:"0 18px 16px", display:"flex", flexDirection:"column", gap:10 }}>
            {requestTypes.map(t => {
              const PolicyIcon = t.icon;
              return (
                <div key={t.value} style={{ display:"flex", gap:9, fontSize:12.5, color:C.sub, alignItems:"flex-start" }}>
                  <span style={{ color:C.muted, marginTop:1, flexShrink:0 }}><PolicyIcon /></span>
                  <span><strong style={{ color:C.text }}>{t.value}:</strong> {t.blurb}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Apply Leave modal — the form only renders once triggered from the action card */}
      {showApplyForm && (
        <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.4)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:100, padding:20 }} onClick={() => setShowApplyForm(false)}>
          <div style={{ background:C.bg, borderRadius:16, width:1080, maxWidth:"96vw", maxHeight:"92vh", overflowY:"auto", boxShadow:"0 12px 32px rgba(0,0,0,0.2)" }} onClick={e => e.stopPropagation()}>

            {/* Hero header */}
            <div style={{ background:G.blue, borderRadius:"16px 16px 0 0", padding:"22px 26px", color:"#fff", position:"relative", overflow:"hidden" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:16, flexWrap:"wrap" }}>
                <div style={{ display:"flex", gap:12, alignItems:"flex-start" }}>
                  <div style={{ width:34, height:34, borderRadius:10, background:"rgba(255,255,255,0.18)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}><IconDocument /></div>
                  <div>
                    <div style={{ fontSize:17, fontWeight:700 }}>Submit Leave / MC Request</div>
                    <div style={{ fontSize:12, color:"rgba(255,255,255,0.75)", marginTop:2 }}>Report unavailability and track your request status in one place.</div>
                  </div>
                </div>
                <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                  <span style={{ background:"rgba(255,255,255,0.18)", border:"1px solid rgba(255,255,255,0.3)", borderRadius:20, padding:"5px 14px", fontSize:11.5, fontWeight:600, whiteSpace:"nowrap" }}>
                    {staff.role} · {ambulanceKnown ? ambulance : "—"}
                  </span>
                  <button onClick={() => setShowApplyForm(false)} aria-label="Close" style={{ width:28, height:28, borderRadius:"50%", background:"rgba(255,255,255,0.18)", border:"none", color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", flexShrink:0 }}>
                    <IconClose />
                  </button>
                </div>
              </div>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(3, auto)", gap:10, marginTop:16, width:"fit-content" }}>
                {[
                  ["Annual Leave", annualCap.unlimited ? "Unlimited" : `${Math.max(0, annualCap.cap - annualUsed)} day${Math.max(0, annualCap.cap - annualUsed) === 1 ? "" : "s"} left`],
                  ["Medical Leave", medicalCap.unlimited ? "Unlimited" : `${Math.max(0, medicalCap.cap - medicalUsed)} day${Math.max(0, medicalCap.cap - medicalUsed) === 1 ? "" : "s"} left`],
                  ["Pending", `${pendingCount} request${pendingCount === 1 ? "" : "s"}`],
                ].map(([label, val]) => (
                  <div key={label} style={{ background:"rgba(255,255,255,0.14)", borderRadius:9, padding:"7px 14px" }}>
                    <div style={{ fontSize:10.5, color:"rgba(255,255,255,0.75)" }}>{label}</div>
                    <div style={{ fontSize:12.5, fontWeight:700 }}>{val}</div>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={submitLeave} style={{ display:"grid", gridTemplateColumns:"1fr 300px", gap:18, padding:"20px 26px 26px" }}>
              {/* Left column — the form itself */}
              <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:"20px 22px" }}>
                <div style={{ fontSize:15, fontWeight:700, color:C.text, marginBottom:2 }}>Leave / MC Request Form</div>
                <div style={{ fontSize:12, color:C.muted, marginBottom:18 }}>Fill in the details below to submit your request.</div>

                <div style={{ fontSize:11, fontWeight:700, color:C.sub, letterSpacing:"0.04em", marginBottom:10 }}>1&nbsp;&nbsp;REQUEST TYPE</div>
                <div style={{ display:"grid", gridTemplateColumns:`repeat(${Math.max(requestTypes.length, 1)}, 1fr)`, gap:10, marginBottom:20 }}>
                  {requestTypes.length === 0 ? (
                    <div style={{ fontSize:12.5, color:C.muted, gridColumn:"1 / -1" }}>Loading leave types...</div>
                  ) : requestTypes.map(t => (
                    <RequestTypeCard key={t.value} type={t} selected={form.leaveType === t.value} onSelect={() => setForm(f => ({ ...f, leaveType: t.value }))} />
                  ))}
                </div>

                <div style={{ fontSize:11, fontWeight:700, color:C.sub, letterSpacing:"0.04em", marginBottom:10 }}>2&nbsp;&nbsp;AFFECTED SHIFT{affectedShiftDates.length > 1 ? "S" : ""}</div>
                <div style={{ background:C.cardDeep, border:`1px solid ${C.border}`, borderRadius:10, padding:"14px 16px", marginBottom:12 }}>
                  {affectedShiftDates.length > 0 ? (
                    <>
                      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
                        {affectedShiftDates.map((date, i) => {
                          const shift = rotaLookup[date];
                          return (
                            <div key={date} style={{ display:"grid", gridTemplateColumns:"repeat(4, 1fr)", gap:14, paddingBottom: i < affectedShiftDates.length - 1 ? 12 : 0, borderBottom: i < affectedShiftDates.length - 1 ? `1px solid ${C.border}` : "none" }}>
                              {[
                                [<IconCalendar />, "Date", formatShort(date)],
                                [<IconClock />, "Time", `${shift.shift.start} – ${shift.shift.end}`],
                                [<IconMedical />, "Ambulance", shift.ambulance],
                                [<IconFolder />, "Role", staff.role],
                              ].map(([icon, label, val]) => (
                                <div key={label} style={{ display:"flex", gap:8, alignItems:"flex-start" }}>
                                  <span style={{ color:C.indigo, marginTop:2 }}>{icon}</span>
                                  <div>
                                    <div style={{ fontSize:10, color:C.muted }}>{label}</div>
                                    <div style={{ fontSize:12.5, fontWeight:700, color:C.text }}>{val}</div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                      <div style={{ fontSize:11, color:C.indigo, marginTop:10 }}>
                        {affectedShiftDates.length === 1 ? "This is the shift affected by your request." : `These ${affectedShiftDates.length} shifts are affected by your request.`}
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize:12, color:C.muted }}>
                      {form.startDate ? "You're not rostered to work during this period — no shifts will be affected." : "Pick your leave dates below to see which shifts they affect."}
                    </div>
                  )}
                </div>
                {rangeShiftDates.length > 0 && (
                  <div style={{ marginBottom:20 }}>
                    <button type="button" onClick={() => setShiftPickerOpen(v => !v)} style={{ ...inp, width:"100%", display:"flex", justifyContent:"space-between", alignItems:"center", color:C.sub, cursor:"pointer", borderRadius: shiftPickerOpen ? "8px 8px 0 0" : 8 }}>
                      <span>📅 Manage affected shifts ({affectedShiftDates.length} of {rangeShiftDates.length} selected)</span>
                      <span style={{ display:"flex", transform: shiftPickerOpen ? "rotate(180deg)" : "none", transition:"transform 0.15s" }}><IconChevronDown /></span>
                    </button>
                    {shiftPickerOpen && (
                      <div style={{ border:`1px solid ${C.border}`, borderTop:"none", borderRadius:"0 0 8px 8px", padding:"6px 4px", maxHeight:200, overflowY:"auto" }}>
                        {rangeShiftDates.map(date => {
                          const shift = rotaLookup[date];
                          const checked = affectedShiftDates.includes(date);
                          return (
                            <label key={date} style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 12px", cursor:"pointer", fontSize:12.5, color:C.text }}>
                              <input type="checkbox" checked={checked} onChange={() => toggleShiftDate(date)} />
                              <span style={{ fontWeight:600, minWidth:70 }}>{formatShort(date)}</span>
                              <span style={{ color:C.muted }}>{shift.shift.start}–{shift.shift.end}</span>
                              <span style={{ color:C.muted, marginLeft:"auto" }}>{shift.ambulance}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ fontSize:11, fontWeight:700, color:C.sub, letterSpacing:"0.04em", marginBottom:10 }}>3&nbsp;&nbsp;LEAVE DATE / DURATION</div>
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:12 }}>
                  <div>
                    <label style={lbl}>Start Date</label>
                    <input type="date" value={form.startDate} onChange={e => updateStartDate(e.target.value)} style={{ ...inp, width:"100%" }} required />
                  </div>
                  <div>
                    <label style={lbl}>End Date</label>
                    <input type="date" value={form.endDate} min={form.startDate || undefined}
                      onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} style={{ ...inp, width:"100%" }} required />
                  </div>
                </div>
                {form.startDate && form.endDate && form.endDate < form.startDate && (
                  <div style={{ fontSize:12, color:C.red, marginBottom:12 }}>End date cannot be before start date.</div>
                )}
                {(form.leaveType === "Medical Leave" || form.leaveType === "Emergency Leave") && (
                  <div style={{ display:"flex", gap:8, alignItems:"flex-start", background:`${C.orange}10`, border:`1px solid ${C.orange}35`, borderRadius:8, padding:"10px 12px", marginBottom:20, fontSize:12, color:C.text }}>
                    <span style={{ color:C.orange, flexShrink:0, marginTop:1 }}><IconAlert /></span>
                    MC and urgent requests are reviewed as priority.
                  </div>
                )}

                <div style={{ fontSize:11, fontWeight:700, color:C.sub, letterSpacing:"0.04em", marginBottom:10 }}>4&nbsp;&nbsp;REASON <span style={{ color:C.red, fontWeight:400 }}>*required</span></div>
                <textarea rows={3} value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
                  placeholder="Briefly explain your reason for leave or unavailability." style={{ ...inp, width:"100%", resize:"vertical", marginBottom:20 }} />

                {selectedType?.requiresDoc && (
                  <>
                    <div style={{ fontSize:11, fontWeight:700, color:C.sub, letterSpacing:"0.04em", marginBottom:10 }}>5&nbsp;&nbsp;UPLOAD MC / SUPPORTING DOCUMENT <span style={{ color:C.red, fontWeight:400 }}>*required</span></div>
                    <label style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:8, border:`1.5px dashed ${C.border}`, borderRadius:10, padding:"28px 16px", cursor:"pointer", textAlign:"center" }}>
                      <span style={{ width:32, height:32, borderRadius:"50%", background:C.cardDeep, color:C.muted, display:"flex", alignItems:"center", justifyContent:"center" }}><IconDocument /></span>
                      <span style={{ fontSize:12.5, color:C.text }}>{mcFile ? mcFile.name : "Click to upload MC or supporting document"}</span>
                      <span style={{ fontSize:10.5, color:C.muted }}>PDF, JPG, PNG supported</span>
                      <input type="file" accept="image/*,.pdf" onChange={handleMcFileChange} style={{ display:"none" }} />
                    </label>
                    <div style={{ fontSize:10.5, color:C.red, marginTop:6 }}>Required for MC requests</div>
                  </>
                )}

                {ambulanceChecked && !ambulanceKnown && (
                  <div style={{ marginTop:20, maxWidth:220 }}>
                    <label style={lbl}>Ambulance ID <span style={{ color:C.muted, fontWeight:400 }}>(couldn't detect automatically)</span></label>
                    <input value={ambulance} onChange={e => setAmbulance(e.target.value)} placeholder="AMB-01" style={{ ...inp, width:"100%" }} />
                  </div>
                )}
              </div>

              {/* Right column — live Request Summary sidebar */}
              <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
                <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:"18px 20px" }}>
                  <div style={{ fontSize:14, fontWeight:700, color:C.text, marginBottom:14 }}>Request Summary</div>
                  <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
                    <div>
                      <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:4 }}>Request Type</div>
                      {selectedType ? <StatusPill label={selectedType.label} color={C.indigo} /> : <span style={{ fontSize:12, color:C.muted }}>Not selected yet</span>}
                    </div>
                    <div>
                      <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:4 }}>Affected Shift{affectedShiftDates.length > 1 ? "s" : ""}</div>
                      <div style={{ fontSize:12.5, color:C.text, fontWeight:600 }}>
                        {affectedShiftDates.length === 0 ? "—"
                          : affectedShiftDates.length === 1 ? `${formatShort(affectedShiftDates[0])}, ${rotaLookup[affectedShiftDates[0]].shift.start} – ${rotaLookup[affectedShiftDates[0]].shift.end}`
                          : `${affectedShiftDates.length} shifts (${formatShort(affectedShiftDates[0])} – ${formatShort(affectedShiftDates[affectedShiftDates.length - 1])})`}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:4 }}>Duration</div>
                      <div style={{ fontSize:12.5, color:C.text, fontWeight:600 }}>{duration ? `${duration} day${duration === 1 ? "" : "s"}` : "—"}</div>
                    </div>
                    <div>
                      <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:4 }}>Ambulance</div>
                      <div style={{ fontSize:12.5, color:C.text, fontWeight:600 }}>{ambulanceKnown ? ambulance : "—"}</div>
                    </div>
                    <div>
                      <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:4 }}>Role</div>
                      <StatusPill label={staff.role} color={C.muted} />
                    </div>
                    <div>
                      <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:4 }}>Coverage Status</div>
                      {coverageStatus ? <StatusPill label={coverageStatus.label} color={coverageStatus.color} /> : <span style={{ fontSize:12, color:C.muted }}>—</span>}
                    </div>
                    <div>
                      <div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:4 }}>Approval Status</div>
                      <StatusPill label="Not submitted yet" color={C.muted} />
                    </div>
                  </div>
                </div>

                <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:"18px 20px" }}>
                  <div style={{ fontSize:12, fontWeight:700, color:C.sub, marginBottom:12, letterSpacing:"0.04em" }}>REQUIRED TO SUBMIT</div>
                  <div style={{ display:"flex", flexDirection:"column", gap:9 }}>
                    {checklist.map(c => <ChecklistItem key={c.label} done={c.done} label={c.label} />)}
                  </div>
                </div>

                <div style={{ display:"flex", gap:8, background:`${C.indigo}0c`, border:`1px solid ${C.indigo}30`, borderRadius:10, padding:"12px 14px", fontSize:11.5, color:C.text, lineHeight:1.5 }}>
                  <span style={{ color:C.indigo, flexShrink:0, marginTop:1 }}><IconChat /></span>
                  Your manager will be notified after submission. Track approval from My Leave Requests.
                </div>

                {!canSubmit && <div style={{ fontSize:11, color:C.muted, textAlign:"center" }}>Complete all required fields above to submit.</div>}

                <button type="submit" disabled={submitting || !canSubmit} style={{ padding:"11px 20px", borderRadius:9, background:canSubmit ? C.indigo : C.cardDeep, color:canSubmit ? "#fff" : C.muted, fontWeight:700, fontSize:13.5, border:"none", cursor:canSubmit ? "pointer" : "not-allowed" }}>
                  {submitting ? "Submitting..." : "Submit Request"}
                </button>
                <button type="button" onClick={() => setShowApplyForm(false)} style={{ padding:"6px", background:"transparent", border:"none", color:C.muted, fontSize:12.5, cursor:"pointer" }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Details modal */}
      {detailsRecord && (
        <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.4)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:100 }} onClick={() => setDetailsId(null)}>
          <div style={{ background:"#ffffff", border:`1px solid ${C.border}`, borderRadius:14, padding:"26px 28px", width:440, maxWidth:"90vw", boxShadow:"0 8px 24px rgba(0,0,0,0.16)" }} onClick={e => e.stopPropagation()}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
              <div>
                <div style={{ fontSize:16, fontWeight:700, color:C.text }}>{detailsRecord.leaveType}</div>
                <div style={{ fontSize:11, color:C.muted, marginTop:2 }}>{detailsRecord.id}</div>
              </div>
              <Badge label={statusLabel[detailsRecord.status] || detailsRecord.status} color={statusColor[detailsRecord.status] || C.muted} />
            </div>

            <div style={{ display:"flex", flexDirection:"column", gap:12, marginBottom:16 }}>
              {[
                ["Date(s)", detailsRecord.leaveDates],
                ["Ambulance", detailsRecord.ambulance],
                ["Submitted", new Date(detailsRecord.submittedAt).toLocaleString()],
                ...(detailsRecord.status === "approved" && detailsRecord.approvedAt ? [["Approved", new Date(detailsRecord.approvedAt).toLocaleString()]] : []),
                ...(detailsRecord.status === "approved" ? [["Coverage", detailsRecord.coverageStatus === "arranged" ? "Covered — replacement arranged" : "Being arranged"]] : []),
                ...(detailsRecord.status === "rejected" && detailsRecord.rejectedAt ? [["Rejected", new Date(detailsRecord.rejectedAt).toLocaleString()]] : []),
                ...(detailsRecord.status === "rejected" && detailsRecord.reason ? [["Rejection Reason", detailsRecord.reason]] : []),
              ].map(([label, val]) => (
                <div key={label}>
                  <div style={{ fontSize:10.5, color:C.muted, textTransform:"uppercase", letterSpacing:"0.06em", marginBottom:2 }}>{label}</div>
                  <div style={{ fontSize:13, color:C.text }}>{val}</div>
                </div>
              ))}
              {detailsRecord.mcDocument?.startsWith("http") && (
                <div>
                  <div style={{ fontSize:10.5, color:C.muted, textTransform:"uppercase", letterSpacing:"0.06em", marginBottom:4 }}>Medical Certificate</div>
                  <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                    <a href={detailsRecord.mcDocument} target="_blank" rel="noreferrer" style={{ color:C.teal, fontWeight:600, fontSize:12.5, textDecoration:"none" }}>View ↗</a>
                    {detailsRecord.mcVerification?.status && detailsRecord.mcVerification.status !== "not-applicable" && (
                      <span title={detailsRecord.mcVerification.reason || ""}>
                        <Badge label={verificationLabel[detailsRecord.mcVerification.status] || detailsRecord.mcVerification.status} color={verificationColor[detailsRecord.mcVerification.status] || C.muted} />
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button onClick={() => setDetailsId(null)} style={{ width:"100%", padding:"9px 20px", borderRadius:8, background:C.cardDeep, border:`1px solid ${C.border}`, color:C.sub, fontSize:13, fontWeight:600, cursor:"pointer" }}>Close</button>
          </div>
        </div>
      )}
    </>
  );
});

export default StaffLeaveTab;
