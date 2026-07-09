import { Fragment, useState } from "react";
import { SCard, Badge, TH, TD, G } from "./legacyUi.jsx";
import { C, shadowMd } from "../theme.js";

// The existing "Emergency Replacement" broadcast card, moved out of
// App.jsx's LeaveTab verbatim — out of scope for Leave Decision Support but
// lives in the same tab and must not be dropped.
export default function EmergencyReplacementSection({ broadcasts, staffList, emgForm, setEmgForm, emgNotice, onBroadcast, onDeleteBroadcast }) {
  const [expandedBroadcast, setExpandedBroadcast] = useState(null);

  const emgStatusColor = { open: C.yellow, filled: C.green, expired: C.red };
  const staffName = (id) => staffList.find((s) => s.id === id)?.name || id;
  const emgInp = { background: "#ffffff", border: `1px solid ${C.border}`, borderRadius: 8, padding: "9px 12px", color: C.text, fontSize: 13, outline: "none", boxSizing: "border-box" };

  return (
    <SCard title="🚨 Emergency Replacement" sub="Broadcast an urgent open shift — first eligible staff to reply ACCEPT gets assigned" g={G.orange}>
      {emgNotice && (
        <div style={{ background: emgNotice.type === "success" ? `${C.green}12` : `${C.red}12`, border: `1px solid ${emgNotice.type === "success" ? C.green : C.red}`, borderRadius: 8, padding: "10px 14px", fontSize: 12.5, color: emgNotice.type === "success" ? C.green : C.red, marginBottom: 16 }}>
          {emgNotice.type === "success" ? "✅" : "❌"} {emgNotice.text}
        </div>
      )}
      <form onSubmit={onBroadcast} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 20 }}>
        <div><label style={{ fontSize: 11.5, color: C.sub, display: "block", marginBottom: 5 }}>Date</label>
          <input type="date" value={emgForm.date} onChange={(e) => setEmgForm((f) => ({ ...f, date: e.target.value }))} style={emgInp} required /></div>
        <div><label style={{ fontSize: 11.5, color: C.sub, display: "block", marginBottom: 5 }}>Start</label>
          <input type="time" value={emgForm.start} onChange={(e) => setEmgForm((f) => ({ ...f, start: e.target.value }))} style={emgInp} required /></div>
        <div><label style={{ fontSize: 11.5, color: C.sub, display: "block", marginBottom: 5 }}>End</label>
          <input type="time" value={emgForm.end} onChange={(e) => setEmgForm((f) => ({ ...f, end: e.target.value }))} style={emgInp} required /></div>
        <div style={{ flex: "1 1 120px" }}><label style={{ fontSize: 11.5, color: C.sub, display: "block", marginBottom: 5 }}>Ambulance</label>
          <input value={emgForm.ambulance} onChange={(e) => setEmgForm((f) => ({ ...f, ambulance: e.target.value }))} placeholder="AMB-02" style={{ ...emgInp, width: "100%" }} required /></div>
        <div style={{ flex: "1 1 140px" }}><label style={{ fontSize: 11.5, color: C.sub, display: "block", marginBottom: 5 }}>Eligible Role</label>
          <select value={emgForm.role} onChange={(e) => setEmgForm((f) => ({ ...f, role: e.target.value }))} disabled={Boolean(emgForm.staffId)} style={{ ...emgInp, width: "100%", opacity: emgForm.staffId ? 0.5 : 1 }}>
            <option value="">Any role</option><option>Paramedic</option><option>EMT</option><option>Driver</option>
          </select>
        </div>
        <div style={{ flex: "1 1 180px" }}><label style={{ fontSize: 11.5, color: C.sub, display: "block", marginBottom: 5 }}>Target Staff (optional)</label>
          <select value={emgForm.staffId} onChange={(e) => setEmgForm((f) => ({ ...f, staffId: e.target.value }))} style={{ ...emgInp, width: "100%" }}>
            <option value="">— Broadcast to all eligible —</option>
            {staffList.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
          </select>
        </div>
        <button type="submit" style={{ padding: "10px 22px", borderRadius: 8, background: C.red, color: "#fff", fontWeight: 700, fontSize: 13, border: "none", cursor: "pointer" }}>🚨 Broadcast</button>
      </form>
      {emgForm.staffId && (
        <div style={{ fontSize: 11.5, color: C.muted, marginBottom: 20 }}>
          Only {staffName(emgForm.staffId)} will be notified — the eligible-role fan-out is skipped for a targeted broadcast.
        </div>
      )}

      {broadcasts.length === 0 ? (
        <div style={{ textAlign: "center", padding: "16px 0", color: C.muted, fontSize: 13 }}>No emergency broadcasts sent yet.</div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr>{["Date", "Time", "Ambulance", "Role", "Status", "Filled By", "Responses", ""].map((h) => <th key={h} style={TH}>{h}</th>)}</tr></thead>
          <tbody>
            {broadcasts.slice().reverse().map((b) => {
              const responses = b.responses || [];
              const accepted = responses.filter((r) => r.status === "accepted").length;
              const declined = responses.filter((r) => r.status === "declined").length;
              const pending = responses.filter((r) => r.status === "sent").length;
              const isOpen = expandedBroadcast === b.id;
              return (
                <Fragment key={b.id}>
                  <tr onClick={() => setExpandedBroadcast(isOpen ? null : b.id)} style={{ cursor: "pointer" }}>
                    <td style={TD}>{b.date}</td>
                    <td style={TD}>{b.start}–{b.end}</td>
                    <td style={TD}>{b.ambulance}</td>
                    <td style={TD}>{b.role}</td>
                    <td style={TD}><Badge label={b.status} color={emgStatusColor[b.status] || C.muted} /></td>
                    <td style={TD}>{b.claimedBy ? staffName(b.claimedBy) : "—"}</td>
                    <td style={{ ...TD, fontSize: 11.5 }}>✅ {accepted} · ❌ {declined} · ⏳ {pending} &nbsp; {isOpen ? "▲" : "▼"}</td>
                    <td style={TD}>
                      <button onClick={(e) => { e.stopPropagation(); onDeleteBroadcast(b.id); }} style={{ padding: "5px 12px", borderRadius: 6, background: C.cardDeep, border: `1px solid ${C.border}`, color: C.muted, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>Delete</button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr>
                      <td colSpan={8} style={{ ...TD, background: C.cardDeep, padding: "12px 20px" }}>
                        {responses.length === 0 ? (
                          <div style={{ fontSize: 12, color: C.muted }}>No candidates were eligible for this broadcast.</div>
                        ) : (
                          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                            <thead><tr>{["Staff", "Status", "Sent At", "Responded At"].map((h) => <th key={h} style={{ ...TH, padding: "6px 10px" }}>{h}</th>)}</tr></thead>
                            <tbody>
                              {responses.map((r) => (
                                <tr key={r.staffId}>
                                  <td style={{ ...TD, padding: "6px 10px" }}>{staffName(r.staffId)}</td>
                                  <td style={{ ...TD, padding: "6px 10px" }}><Badge label={r.status} color={{ sent: C.yellow, accepted: C.green, declined: C.red }[r.status] || C.muted} /></td>
                                  <td style={{ ...TD, padding: "6px 10px", fontSize: 11, color: C.muted }}>{new Date(r.sentAt).toLocaleTimeString()}</td>
                                  <td style={{ ...TD, padding: "6px 10px", fontSize: 11, color: C.muted }}>{r.respondedAt ? new Date(r.respondedAt).toLocaleTimeString() : "—"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
    </SCard>
  );
}
