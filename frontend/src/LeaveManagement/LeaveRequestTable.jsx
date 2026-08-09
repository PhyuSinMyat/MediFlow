import { useEffect, useState } from "react";
import { SCard, Badge, TH, TD, G } from "./legacyUi.jsx";
import { C, shadow } from "../theme.js";
import { downloadCsv } from "./leaveUiUtils.js";

// Same page-size options as the Decision History drawer's MUI
// TablePagination (DecisionHistoryDrawer.jsx) — kept identical for a
// consistent feel across the app, even though this one is plain client-side
// paging (hand-rolled, not MUI) over the already-fetched, already-filtered
// row set rather than a server-paginated fetch.
const PAGE_SIZE_OPTIONS = [5, 10, 25, 50, 100];
const DEFAULT_PAGE_SIZE = 10;

// Display-only mirror of leaveController.js's PENDING_ATTENTION_HOURS — the
// backend already computes needsAttention/pendingAgeHours; this is just the
// number shown in the tooltip, not a second source of truth.
const PENDING_ATTENTION_HOURS = 48;

const CSV_COLUMNS = [
  { label: "Ref ID", value: (r) => r.id },
  { label: "Name", value: (r) => r.fullName },
  { label: "Role", value: (r) => r.role },
  { label: "Ambulance", value: (r) => r.ambulance },
  { label: "Leave Type", value: (r) => r.leaveType },
  { label: "Date(s)", value: (r) => r.leaveDates },
  { label: "Submitted", value: (r) => new Date(r.submittedAt).toLocaleString() },
  { label: "Status", value: (r) => r.status },
  { label: "Archived", value: (r) => (r.archived ? "Yes" : "No") },
  { label: "Reason", value: (r) => r.reason || "" },
];

// The existing Leave Requests table + search bar, moved out of App.jsx's
// LeaveTab unchanged (kept hand-rolled, not MUI, to minimize risk to a
// working table) — the only addition is a row click that opens the new
// Leave Decision Support drawer. The inline Approve/Reject/Delete buttons
// keep their exact original behavior (they still call the same
// approve/reject/delete handlers the app already had).
export default function LeaveRequestTable({
  requests, loading, search, onSearchChange, showArchived, onToggleArchived, onRefresh, onApprove, onReject, onDelete, onSelect,
  selectedIds, onToggleOne, onToggleAllPending, onConfirmCoverage,
}) {
  const statusColor = { pending: C.yellow, approved: C.green, rejected: C.red };
  const verificationLabel = { verified: "Verified", flagged: "Flagged", unverified: "Unverified" };
  const verificationColor = { verified: C.green, flagged: C.red, unverified: C.yellow };
  const coverageLabel = { not_applicable: "—", pending: "Being arranged", arranged: "Covered" };
  const coverageColor = { not_applicable: C.muted, pending: C.orange, arranged: C.green };

  const filtered = requests.filter((r) =>
    [r.id, r.fullName, r.role, r.ambulance, r.leaveType, r.leaveDates, r.status].some((v) => (v || "").toLowerCase().includes(search.toLowerCase()))
  );

  // Only pending, non-archived rows are ever bulk-selectable — approved/
  // rejected/archived rows have no bulk action to apply. Deliberately scoped
  // to the full filtered set, not just the current page, so "Select all
  // pending" / the bulk approve/reject toolbar in LeaveManagement.jsx acts on
  // every matching row regardless of which page it's on.
  const selectablePendingIds = filtered.filter((r) => r.status === "pending" && !r.archived).map((r) => r.id);
  const allPendingSelected = selectablePendingIds.length > 0 && selectablePendingIds.every((id) => selectedIds?.has(id));

  // Pagination is local, client-side state over the already-fetched,
  // already-filtered row set (see PAGE_SIZE_OPTIONS above for why this
  // mirrors Decision History's page-size choices without being server-side
  // itself). `page` is deliberately not reset on every `requests` update
  // (e.g. a live socket refresh) — only on a real search-narrowing — so an
  // approve/reject elsewhere doesn't yank the Director back to page 1;
  // instead it's clamped into range on every render via `safePage`.
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  useEffect(() => { setPage(0); }, [search, showArchived]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const rangeStart = filtered.length === 0 ? 0 : safePage * pageSize + 1;
  const rangeEnd = Math.min(filtered.length, rangeStart + pageSize - 1);
  const paginated = filtered.slice(safePage * pageSize, safePage * pageSize + pageSize);

  function pagerBtnStyle(disabled) {
    return {
      width: 28, height: 28, borderRadius: 6, background: C.cardDeep, border: `1px solid ${C.border}`,
      color: disabled ? C.muted : C.text, fontSize: 14, cursor: disabled ? "default" : "pointer",
      opacity: disabled ? 0.5 : 1, display: "flex", alignItems: "center", justifyContent: "center",
    };
  }

  return (
    <SCard title="📋 Leave Requests" sub="All submitted leave applications — click a row to open Decision Support" g={G.teal}>
      <style>{`
        .lrt-btn-approve:hover { filter: brightness(1.08); box-shadow: 0 2px 6px ${C.green}55; transform: translateY(-1px); }
        .lrt-btn-approve:active { transform: translateY(0); filter: brightness(0.95); box-shadow: none; }
        .lrt-btn-coverage:hover { filter: brightness(1.08); box-shadow: 0 2px 6px ${C.teal}55; transform: translateY(-1px); }
        .lrt-btn-coverage:active { transform: translateY(0); filter: brightness(0.95); box-shadow: none; }
        .lrt-btn-reject:hover { background: ${C.red}14; text-decoration: underline; }
        .lrt-btn-delete:hover { background: ${C.red}12; color: ${C.red}; border-color: ${C.red}55; }
        /* Thin, visible scrollbar for the horizontally-scrolling table wrapper below —
           without this the only hint that there's more to the right is content
           getting cut off at the card's edge (overflow: hidden on Card in legacyUi.jsx). */
        .lrt-scroll { overflow-x: auto; }
        .lrt-scroll::-webkit-scrollbar { height: 8px; }
        .lrt-scroll::-webkit-scrollbar-thumb { background: ${C.border}; border-radius: 4px; }
      `}</style>
      <div style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <input
          type="text" placeholder="Search by Ref ID, name, role, ambulance, leave type, dates or status..."
          value={search} onChange={(e) => onSearchChange(e.target.value)}
          style={{ flex: "1 1 220px", background: "#ffffff", border: `1px solid ${C.border}`, borderRadius: 8, padding: "9px 14px", color: C.text, fontSize: 13, outline: "none", boxSizing: "border-box" }}
        />
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: C.sub, whiteSpace: "nowrap", cursor: "pointer" }}>
          <input type="checkbox" checked={showArchived} onChange={(e) => onToggleArchived(e.target.checked)} />
          Show Archived
        </label>
        <button onClick={onRefresh} style={{ padding: "9px 16px", borderRadius: 8, background: C.cardDeep, border: `1px solid ${C.border}`, color: C.sub, fontSize: 13, cursor: "pointer", whiteSpace: "nowrap" }}>↻ Refresh</button>
        <button
          onClick={() => downloadCsv(`leave-requests-${new Date().toISOString().slice(0, 10)}.csv`, CSV_COLUMNS, filtered)}
          disabled={filtered.length === 0}
          style={{ padding: "9px 16px", borderRadius: 8, background: C.cardDeep, border: `1px solid ${C.border}`, color: C.sub, fontSize: 13, cursor: filtered.length ? "pointer" : "default", whiteSpace: "nowrap", opacity: filtered.length ? 1 : 0.5 }}
        >
          ⬇ Export CSV
        </button>
      </div>

      {loading ? (
        <div style={{ textAlign: "center", padding: "32px 0", color: C.muted, fontSize: 13 }}>Loading...</div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "32px 0", color: C.muted, fontSize: 13 }}>{search ? "No matching requests found." : "No leave requests yet."}</div>
      ) : (
        <div className="lrt-scroll">
        <table style={{ width: "100%", minWidth: 1080, borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              <th style={TH}>
                <input
                  type="checkbox" checked={allPendingSelected}
                  disabled={selectablePendingIds.length === 0}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => onToggleAllPending(selectablePendingIds, !allPendingSelected)}
                  title="Select all pending requests"
                />
              </th>
              {["Ref ID", "Name", "Role", "Ambulance", "Leave Type", "Date(s)", "Document", "Submitted", "Status", "Coverage", "Actions"].map((h) => <th key={h} style={TH}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {paginated.map((r) => (
              <tr key={r.id} onClick={() => onSelect(r.id)} style={{ cursor: "pointer" }}>
                <td style={TD} onClick={(e) => e.stopPropagation()}>
                  {r.status === "pending" && !r.archived && (
                    <input type="checkbox" checked={selectedIds?.has(r.id) || false} onChange={() => onToggleOne(r.id)} />
                  )}
                </td>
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
                <td style={TD}>
                  <Badge label={r.status} color={statusColor[r.status] || C.muted} />
                  {r.archived && <span style={{ marginLeft: 6 }}><Badge label="archived" color={C.muted} /></span>}
                  {r.needsAttention && (
                    <span style={{ marginLeft: 6 }} title={`Pending for ${r.pendingAgeHours}h — over the ${PENDING_ATTENTION_HOURS}h attention threshold`}>
                      <Badge label="⏳ needs attention" color={C.red} />
                    </span>
                  )}
                </td>
                <td style={TD}>{r.status === "approved" && <Badge label={coverageLabel[r.coverageStatus] || "—"} color={coverageColor[r.coverageStatus] || C.muted} />}</td>
                <td style={TD}>
                  {r.archived ? (
                    <span style={{ fontSize: 11, color: C.muted }}>Read-only (archived)</span>
                  ) : (
                    // Deliberate hierarchy, not just a row of equally-weighted
                    // buttons: Approve / Mark Coverage Arranged are the
                    // primary, most-likely next step at each stage, so they
                    // get a solid fill. Reject is a real, equally-available
                    // action but visually secondary (ghost/text-style) so it
                    // doesn't compete with Approve for attention. Delete is
                    // destructive and rare, so it's demoted to a small
                    // icon-only ghost button rather than a labelled button
                    // the same size as the workflow actions - this also
                    // stops "Mark Coverage Arranged" from wrapping mid-word:
                    // buttons stack in a column instead of fighting for the
                    // same row's width.
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 5, minWidth: 118 }} onClick={(e) => e.stopPropagation()}>
                      {r.status === "pending" && (
                        <>
                          <button className="lrt-btn lrt-btn-approve" onClick={() => onApprove(r.id)} style={{ width: "100%", padding: "6px 12px", borderRadius: 6, background: C.green, border: `1px solid ${C.green}`, color: "#ffffff", fontSize: 11, fontWeight: 700, cursor: "pointer", transition: "transform 0.12s ease, filter 0.12s ease, box-shadow 0.12s ease" }}>✓ Approve</button>
                          <button className="lrt-btn lrt-btn-reject" onClick={() => onReject(r.id)} style={{ width: "100%", padding: "6px 12px", borderRadius: 6, background: "transparent", border: "none", color: C.red, fontSize: 11, fontWeight: 600, cursor: "pointer", textAlign: "left", transition: "background 0.12s ease" }}>Reject</button>
                        </>
                      )}
                      {r.status === "approved" && r.coverageStatus === "pending" && (
                        <button className="lrt-btn lrt-btn-coverage" onClick={() => onConfirmCoverage(r.id)} style={{ width: "100%", padding: "6px 12px", borderRadius: 6, background: C.teal, border: `1px solid ${C.teal}`, color: "#ffffff", fontSize: 11, fontWeight: 700, cursor: "pointer", transition: "transform 0.12s ease, filter 0.12s ease, box-shadow 0.12s ease" }}>Mark Coverage Arranged</button>
                      )}
                      <button
                        className="lrt-btn lrt-btn-delete"
                        onClick={() => onDelete(r.id)} title="Delete" aria-label="Delete"
                        style={{ width: 26, height: 26, borderRadius: 6, background: "transparent", border: `1px solid ${C.border}`, color: C.muted, fontSize: 12, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", marginTop: 2, transition: "background 0.12s ease, color 0.12s ease, border-color 0.12s ease" }}
                      >🗑</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 16, marginTop: 14, flexWrap: "wrap" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: C.sub }}>
            <span aria-hidden="true">▤</span> Rows per page:
            <select
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}
              style={{ background: "#ffffff", border: `1px solid ${C.border}`, borderRadius: 6, padding: "4px 8px", color: C.text, fontSize: 12.5, cursor: "pointer" }}
            >
              {PAGE_SIZE_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <span style={{ fontSize: 12.5, color: C.sub }}>{rangeStart}–{rangeEnd} of {filtered.length}</span>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={safePage === 0}
              style={pagerBtnStyle(safePage === 0)} aria-label="Previous page" title="Previous page"
            >‹</button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={safePage >= totalPages - 1}
              style={pagerBtnStyle(safePage >= totalPages - 1)} aria-label="Next page" title="Next page"
            >›</button>
          </div>
        </div>
      )}
    </SCard>
  );
}
