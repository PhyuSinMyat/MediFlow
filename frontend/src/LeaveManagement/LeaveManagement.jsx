import { useEffect, useState } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { Button, Stack } from "@mui/material";
import HistoryIcon from "@mui/icons-material/History";
import http from "../http.js";
import { showToast } from "../toast.js";
import { socket } from "../App.jsx";
import { muiTheme, shadowMd, C } from "../theme.js";
import LeaveRequestTable from "./LeaveRequestTable.jsx";
import EmergencyReplacementSection from "./EmergencyReplacementSection.jsx";
import LeaveDecisionDrawer from "./LeaveDecisionDrawer.jsx";
import DecisionHistoryDrawer from "../DecisionHistory/DecisionHistoryDrawer.jsx";

// Replaces App.jsx's old LeaveTab body. Owns exactly the state LeaveTab used
// to own (requests/loading/search, the reject-reason modal, and the
// emergency-broadcast form) plus one new piece — which request's Decision
// Support drawer is open. No CssBaseline is used here: that would inject
// global resets outside this component's scope and visually change every
// other tab in the app.
export default function LeaveManagement() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [rejectId, setRejectId] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [staffList, setStaffList] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [emgForm, setEmgForm] = useState({ date: "", start: "", end: "", ambulance: "", role: "", staffId: "" });
  const [emgNotice, setEmgNotice] = useState(null);

  function fetchRequests() {
    setLoading(true);
    http.get("/api/leave").then((data) => { setRequests(data); setLoading(false); }).catch(() => setLoading(false));
  }
  function fetchEmergencyData() {
    http.get("/api/staff").then(setStaffList).catch(() => {});
    http.get("/api/emergency").then(setBroadcasts).catch(() => {});
  }
  useEffect(() => { fetchRequests(); fetchEmergencyData(); }, []);
  useEffect(() => {
    socket.on("emergency:updated", fetchEmergencyData);
    socket.on("leave:updated", fetchRequests);
    return () => {
      socket.off("emergency:updated", fetchEmergencyData);
      socket.off("leave:updated", fetchRequests);
    };
  }, []);

  async function approve(id) {
    const res = await http.post(`/api/leave/approve/${id}`);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Leave request approved.", "success");
    fetchRequests();
  }
  async function reject(id) {
    const res = await http.post(`/api/leave/reject/${id}`, { reason: rejectReason || "No reason provided." });
    setRejectId(null); setRejectReason("");
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Leave request rejected.", "success");
    fetchRequests();
  }
  async function confirmCoverage(id) {
    const res = await http.post(`/api/leave/${id}/coverage`);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Coverage marked as arranged.", "success");
    fetchRequests();
  }
  async function deleteRequest(id) {
    if (!confirm("Delete this leave request record permanently?")) return;
    const res = await http.del(`/api/leave/${id}`);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Leave request deleted.", "success");
    fetchRequests();
  }
  async function deleteBroadcast(id) {
    if (!confirm("Delete this emergency broadcast record permanently?")) return;
    const res = await http.del(`/api/emergency/${id}`);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Broadcast deleted.", "success");
    fetchEmergencyData();
  }
  async function broadcastEmergency(e) {
    e.preventDefault();
    const res = await http.post("/api/emergency/broadcast", emgForm);
    if (res?.error) { setEmgNotice({ type: "error", text: res.error }); showToast(res.error, "error"); return; }
    setEmgForm({ date: "", start: "", end: "", ambulance: "", role: "", staffId: "" });
    setEmgNotice({ type: "success", text: res.message });
    showToast(res.message, "success");
    fetchEmergencyData();
  }

  return (
    <ThemeProvider theme={muiTheme}>
      <Stack direction="row" sx={{ justifyContent: "flex-end", mb: 1.5 }}>
        <Button variant="text" startIcon={<HistoryIcon />} onClick={() => setHistoryOpen(true)}>
          Decision History
        </Button>
      </Stack>

      <LeaveRequestTable
        requests={requests} loading={loading} search={search} onSearchChange={setSearch}
        onRefresh={fetchRequests} onApprove={approve} onReject={setRejectId} onDelete={deleteRequest}
        onSelect={setSelectedId} onConfirmCoverage={confirmCoverage}
      />

      {rejectId && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }}>
          <div style={{ background: "#ffffff", border: `1px solid ${C.border}`, borderRadius: 14, padding: "28px 32px", width: 420, boxShadow: shadowMd }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: C.text, marginBottom: 12 }}>Reject Leave Request</div>
            <div style={{ fontSize: 12.5, color: C.muted, marginBottom: 10 }}>Provide a reason (sent to staff via WhatsApp):</div>
            <textarea rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="e.g. Insufficient staffing on that date..." style={{ width: "100%", background: "#ffffff", border: `1px solid ${C.border}`, borderRadius: 8, padding: "10px 12px", color: C.text, fontSize: 13, outline: "none", boxSizing: "border-box", resize: "vertical" }} />
            <div style={{ display: "flex", gap: 10, marginTop: 16, justifyContent: "flex-end" }}>
              <button onClick={() => { setRejectId(null); setRejectReason(""); }} style={{ padding: "9px 20px", borderRadius: 8, background: "transparent", border: `1px solid ${C.border}`, color: C.sub, fontSize: 13, cursor: "pointer" }}>Cancel</button>
              <button onClick={() => reject(rejectId)} style={{ padding: "9px 20px", borderRadius: 8, background: C.red + "18", border: `1px solid ${C.red}`, color: C.red, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Confirm Reject</button>
            </div>
          </div>
        </div>
      )}

      <EmergencyReplacementSection
        broadcasts={broadcasts} staffList={staffList} emgForm={emgForm} setEmgForm={setEmgForm}
        emgNotice={emgNotice} onBroadcast={broadcastEmergency} onDeleteBroadcast={deleteBroadcast}
      />

      <LeaveDecisionDrawer
        leaveId={selectedId}
        onClose={() => setSelectedId(null)}
        onListRefresh={fetchRequests}
        onOpenReject={(id) => { setSelectedId(null); setRejectId(id); }}
      />

      <DecisionHistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} />
    </ThemeProvider>
  );
}
