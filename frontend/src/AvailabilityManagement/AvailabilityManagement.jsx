import { useEffect, useState } from "react";
import http from "../http.js";
import { showToast } from "../toast.js";
import { socket } from "../App.jsx";
import { C } from "../theme.js";
import { SCard, Badge, TH, TD, G, shadowMd } from "../LeaveManagement/legacyUi.jsx";

// Director-facing approval queue for part-timers' submitted WhatsApp
// availability (see backend/src/services/botService.js's "availability"
// command + src/data/availabilityFlow.json). Deliberately much simpler than
// LeaveManagement — no coverage tracking, no calendar view, no bulk actions —
// this is just "approve or reject what came in", since the only downstream
// consumer is emergencyService's broadcast eligibility gate.
export default function AvailabilityManagement() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDecided, setShowDecided] = useState(false);
  const [rejectId, setRejectId] = useState(null);
  const [rejectReason, setRejectReason] = useState("");

  function fetchRecords() {
    setLoading(true);
    const qs = showDecided ? "?includeDecided=true" : "";
    http.get(`/api/availability${qs}`).then((data) => { setRecords(data); setLoading(false); }).catch(() => setLoading(false));
  }
  useEffect(() => { fetchRecords(); }, [showDecided]);
  useEffect(() => {
    socket.on("availability:updated", fetchRecords);
    return () => socket.off("availability:updated", fetchRecords);
  }, []);

  async function approve(id) {
    const res = await http.post(`/api/availability/approve/${id}`);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Availability approved.", "success");
    fetchRecords();
  }
  async function reject(id) {
    const res = await http.post(`/api/availability/reject/${id}`, { reason: rejectReason || "No reason provided." });
    setRejectId(null); setRejectReason("");
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Availability rejected.", "success");
    fetchRecords();
  }

  const statusColor = { pending: C.yellow, approved: C.green, rejected: C.red };

  return (
    <>
      <SCard
        title="📅 Part-Time Availability"
        sub="Days part-timers indicated they can work via WhatsApp — approve before they're eligible for emergency shift broadcasts on those dates"
        g={G.orange}
      >
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 14 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: C.sub, cursor: "pointer" }}>
            <input type="checkbox" checked={showDecided} onChange={(e) => setShowDecided(e.target.checked)} />
            Show approved/rejected history
          </label>
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: "32px 0", color: C.muted, fontSize: 13 }}>Loading...</div>
        ) : records.length === 0 ? (
          <div style={{ textAlign: "center", padding: "32px 0", color: C.muted, fontSize: 13 }}>
            {showDecided ? "No availability submissions yet." : "No pending availability submissions."}
          </div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr>{["Ref ID", "Name", "Role", "Date(s)", "Submitted", "Status", "Actions"].map((h) => <th key={h} style={TH}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id}>
                  <td style={{ ...TD, fontWeight: 700, color: C.muted, fontSize: 11 }}>{r.id}</td>
                  <td style={{ ...TD, fontWeight: 600, color: C.text }}>{r.fullName}</td>
                  <td style={TD}>{r.role}</td>
                  <td style={TD}>{r.dates.length > 1 ? `${r.dates[0]} to ${r.dates[r.dates.length - 1]} (${r.dates.length} days)` : r.dates[0]}</td>
                  <td style={{ ...TD, fontSize: 11, color: C.muted }}>{new Date(r.submittedAt).toLocaleString()}</td>
                  <td style={TD}>
                    <Badge label={r.status} color={statusColor[r.status] || C.muted} />
                    {r.status === "rejected" && r.reason && (
                      <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>Reason: {r.reason}</div>
                    )}
                  </td>
                  <td style={TD}>
                    {r.status === "pending" ? (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button onClick={() => approve(r.id)} style={{ padding: "5px 12px", borderRadius: 6, background: C.green + "18", border: `1px solid ${C.green}`, color: C.green, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>Approve</button>
                        <button onClick={() => setRejectId(r.id)} style={{ padding: "5px 12px", borderRadius: 6, background: C.red + "18", border: `1px solid ${C.red}`, color: C.red, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>Reject</button>
                      </div>
                    ) : (
                      <span style={{ fontSize: 11, color: C.muted }}>—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SCard>

      {rejectId && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }}>
          <div style={{ background: "#ffffff", border: `1px solid ${C.border}`, borderRadius: 14, padding: "28px 32px", width: 420, boxShadow: shadowMd }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: C.text, marginBottom: 12 }}>Reject Availability</div>
            <div style={{ fontSize: 12.5, color: C.muted, marginBottom: 10 }}>Provide a reason (sent to staff via WhatsApp):</div>
            <textarea
              rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Already fully covered on those dates..."
              style={{ width: "100%", background: "#ffffff", border: `1px solid ${C.border}`, borderRadius: 8, padding: "10px 12px", color: C.text, fontSize: 13, outline: "none", boxSizing: "border-box", resize: "vertical" }}
            />
            <div style={{ display: "flex", gap: 10, marginTop: 16, justifyContent: "flex-end" }}>
              <button onClick={() => { setRejectId(null); setRejectReason(""); }} style={{ padding: "9px 20px", borderRadius: 8, background: "transparent", border: `1px solid ${C.border}`, color: C.sub, fontSize: 13, cursor: "pointer" }}>Cancel</button>
              <button onClick={() => reject(rejectId)} style={{ padding: "9px 20px", borderRadius: 8, background: C.red + "18", border: `1px solid ${C.red}`, color: C.red, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Confirm Reject</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
