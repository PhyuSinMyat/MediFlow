import { SCard, Badge, TH, TD, G } from "./legacyUi.jsx";
import { C, shadow } from "../theme.js";

// The existing Leave Requests table + search bar, moved out of App.jsx's
// LeaveTab unchanged (kept hand-rolled, not MUI, to minimize risk to a
// working table) — the only addition is a row click that opens the new
// Leave Decision Support drawer. The inline Approve/Reject/Delete buttons
// keep their exact original behavior (they still call the same
// approve/reject/delete handlers the app already had).
export default function LeaveRequestTable({ requests, loading, search, onSearchChange, onRefresh, onApprove, onReject, onDelete, onSelect, onConfirmCoverage }) {
  const statusColor = { pending: C.yellow, approved: C.green, rejected: C.red };
  const verificationLabel = { verified: "Verified", flagged: "Flagged", unverified: "Unverified" };
  const verificationColor = { verified: C.green, flagged: C.red, unverified: C.yellow };
  const coverageLabel = { not_applicable: "—", pending: "Being arranged", arranged: "Covered" };
  const coverageColor = { not_applicable: C.muted, pending: C.orange, arranged: C.green };

  const filtered = requests.filter((r) =>
    [r.id, r.fullName, r.role, r.ambulance, r.leaveType, r.leaveDates, r.status].some((v) => (v || "").toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <SCard title="📋 Leave Requests" sub="All submitted leave applications — click a row to open Decision Support" g={G.teal}>
      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        <input
          type="text" placeholder="Search by Ref ID, name, role, ambulance, leave type, dates or status..."
          value={search} onChange={(e) => onSearchChange(e.target.value)}
          style={{ flex: 1, background: "#ffffff", border: `1px solid ${C.border}`, borderRadius: 8, padding: "9px 14px", color: C.text, fontSize: 13, outline: "none", boxSizing: "border-box" }}
        />
        <button onClick={onRefresh} style={{ padding: "9px 16px", borderRadius: 8, background: C.cardDeep, border: `1px solid ${C.border}`, color: C.sub, fontSize: 13, cursor: "pointer", whiteSpace: "nowrap" }}>↻ Refresh</button>
      </div>

      {loading ? (
        <div style={{ textAlign: "center", padding: "32px 0", color: C.muted, fontSize: 13 }}>Loading...</div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "32px 0", color: C.muted, fontSize: 13 }}>{search ? "No matching requests found." : "No leave requests yet."}</div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr>{["Ref ID", "Name", "Role", "Ambulance", "Leave Type", "Date(s)", "Document", "Submitted", "Status", "Coverage", "Actions"].map((h) => <th key={h} style={TH}>{h}</th>)}</tr></thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} onClick={() => onSelect(r.id)} style={{ cursor: "pointer" }}>
                <td style={{ ...TD, fontWeight: 700, color: C.muted, fontSize: 11 }}>{r.id}</td>
                <td style={{ ...TD, fontWeight: 600, color: C.text }}>{r.fullName}</td>
                <td style={TD}>{r.role}</td>
                <td style={TD}>{r.ambulance}</td>
                <td style={TD}>{r.leaveType}</td>
                <td style={TD}>{r.leaveDates}</td>
                <td style={{ ...TD, fontSize: 11, color: C.muted }}>
                  {r.mcDocument?.startsWith("http") ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                      <a href={r.mcDocument} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: C.teal, fontWeight: 600, fontSize: 11, textDecoration: "none" }}>View Document ↗</a>
                      {r.mcVerification?.status && r.mcVerification.status !== "not-applicable" && (
                        <span title={r.mcVerification.reason || ""}>
                          <Badge label={verificationLabel[r.mcVerification.status] || r.mcVerification.status} color={verificationColor[r.mcVerification.status] || C.muted} />
                        </span>
                      )}
                    </div>
                  ) : r.mcDocument}
                </td>
                <td style={{ ...TD, fontSize: 11, color: C.muted }}>{new Date(r.submittedAt).toLocaleString()}</td>
                <td style={TD}><Badge label={r.status} color={statusColor[r.status] || C.muted} /></td>
                <td style={TD}>{r.status === "approved" && <Badge label={coverageLabel[r.coverageStatus] || "—"} color={coverageColor[r.coverageStatus] || C.muted} />}</td>
                <td style={TD}>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} onClick={(e) => e.stopPropagation()}>
                    {r.status === "pending" && (
                      <>
                        <button onClick={() => onApprove(r.id)} style={{ padding: "5px 12px", borderRadius: 6, background: C.green + "18", border: `1px solid ${C.green}`, color: C.green, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>Approve</button>
                        <button onClick={() => onReject(r.id)} style={{ padding: "5px 12px", borderRadius: 6, background: C.red + "18", border: `1px solid ${C.red}`, color: C.red, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>Reject</button>
                      </>
                    )}
                    {r.status === "approved" && r.coverageStatus === "pending" && (
                      <button onClick={() => onConfirmCoverage(r.id)} style={{ padding: "5px 12px", borderRadius: 6, background: C.teal + "18", border: `1px solid ${C.teal}`, color: C.teal, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>Mark Coverage Arranged</button>
                    )}
                    <button onClick={() => onDelete(r.id)} style={{ padding: "5px 12px", borderRadius: 6, background: C.cardDeep, border: `1px solid ${C.border}`, color: C.muted, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </SCard>
  );
}
