import { useEffect, useState } from "react";
import { Button, IconButton, Menu, MenuItem, ListItemIcon, ListItemText, Divider } from "@mui/material";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import EditIcon from "@mui/icons-material/Edit";
import AddIcon from "@mui/icons-material/Add";
import EventNoteIcon from "@mui/icons-material/EventNote";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import LogoutIcon from "@mui/icons-material/Logout";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import PersonRemoveIcon from "@mui/icons-material/PersonRemove";
import ArchiveIcon from "@mui/icons-material/Archive";
import InboxIcon from "@mui/icons-material/Inbox";
import { SCard, Badge, TH, TD, G } from "../LeaveManagement/legacyUi.jsx";
import { C } from "../theme.js";

// Deterministic name -> color/initials, same hash-into-a-fixed-palette
// approach as LeaveTypeTable.jsx's identityColorFor/initialsFor (duplicated
// locally rather than imported — same reasoning as legacyUi.jsx's other
// duplicated primitives: small per-feature primitives stay local rather
// than coupling unrelated feature folders together).
const IDENTITY_COLORS = ["#6366f1", "#0d9488", "#ea580c", "#8b5cf6", "#2563eb", "#dc2626"];
function identityColorFor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return IDENTITY_COLORS[hash % IDENTITY_COLORS.length];
}
function initialsFor(name) {
  const letters = String(name).split(/\s+/).filter(Boolean).map((w) => w[0]).join("").toUpperCase();
  return letters.slice(0, 2) || "ST";
}

// Status pill with a leading colour dot — same StatusPill pattern as
// LeaveTypeTable.jsx, adapted for the 4 employment-lifecycle states.
const STATUS_META = {
  onboarding: { label: "Onboarding", color: C.blue },
  active: { label: "Active", color: C.green },
  offboarding: { label: "Offboarding", color: C.orange },
  terminated: { label: "Terminated", color: C.red },
};
function StatusPill({ status }) {
  const meta = STATUS_META[status] || { label: status, color: C.muted };
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px 3px 8px", borderRadius: 20, fontSize: 11, fontWeight: 700, color: meta.color, background: `${meta.color}14`, border: `1px solid ${meta.color}35` }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: meta.color, flexShrink: 0 }} />
      {meta.label}
    </span>
  );
}

// Kebab menu whose item set adapts to the record's current lifecycle
// status — replaces the previous row of 3-7 always-visible small buttons.
// Direct one-click transitions (Activate, Reactivate) call onDirectStatus
// immediately; moving INTO offboarding/terminated calls onRequestStatus
// instead, which opens the reason/date confirm dialog one level up.
function RowActions({ person, busy, onEdit, onSetPattern, onDirectStatus, onRequestStatus, onArchive }) {
  const [anchorEl, setAnchorEl] = useState(null);
  const open = Boolean(anchorEl);
  const close = () => setAnchorEl(null);

  return (
    <>
      <IconButton size="small" disabled={busy} onClick={(e) => setAnchorEl(e.currentTarget)}>
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu anchorEl={anchorEl} open={open} onClose={close} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        {person.status === "onboarding" && (
          <MenuItem onClick={() => { close(); onDirectStatus(person, "active"); }}>
            <ListItemIcon><CheckCircleIcon fontSize="small" sx={{ color: C.green }} /></ListItemIcon>
            <ListItemText>Activate</ListItemText>
          </MenuItem>
        )}
        {person.status === "active" && (
          <MenuItem onClick={() => { close(); onRequestStatus(person, "offboarding"); }}>
            <ListItemIcon><LogoutIcon fontSize="small" sx={{ color: C.orange }} /></ListItemIcon>
            <ListItemText>Start Offboarding</ListItemText>
          </MenuItem>
        )}
        {person.status === "offboarding" && (
          <>
            <MenuItem onClick={() => { close(); onDirectStatus(person, "active"); }}>
              <ListItemIcon><RestartAltIcon fontSize="small" sx={{ color: C.green }} /></ListItemIcon>
              <ListItemText>Reactivate</ListItemText>
            </MenuItem>
            <MenuItem onClick={() => { close(); onRequestStatus(person, "terminated"); }}>
              <ListItemIcon><PersonRemoveIcon fontSize="small" sx={{ color: C.red }} /></ListItemIcon>
              <ListItemText>Terminate</ListItemText>
            </MenuItem>
          </>
        )}
        {person.status === "terminated" && (
          <MenuItem onClick={() => { close(); onDirectStatus(person, "active"); }}>
            <ListItemIcon><RestartAltIcon fontSize="small" sx={{ color: C.green }} /></ListItemIcon>
            <ListItemText>Reactivate</ListItemText>
          </MenuItem>
        )}
        <MenuItem onClick={() => { close(); onEdit(person); }}>
          <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Edit Details</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { close(); onSetPattern(person); }}>
          <ListItemIcon><EventNoteIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Set Weekly Pattern</ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem onClick={() => { close(); onArchive(person); }}>
          <ListItemIcon><ArchiveIcon fontSize="small" sx={{ color: C.muted }} /></ListItemIcon>
          <ListItemText sx={{ color: C.muted }}>Archive</ListItemText>
        </MenuItem>
      </Menu>
    </>
  );
}

// Same page-size options as LeaveRequestTable.jsx's pagination — kept
// identical across the app's tables for a consistent feel, even though
// each is its own plain client-side paging over an already-fetched,
// already-filtered row set rather than a server-paginated fetch.
const PAGE_SIZE_OPTIONS = [5, 10, 25, 50, 100];
const DEFAULT_PAGE_SIZE = 10;

function EmptyState({ icon, title, text, onAdd }) {
  return (
    <div style={{ textAlign: "center", padding: "40px 0", color: C.muted }}>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 10, color: C.border }}>{icon}</div>
      {title && <div style={{ fontSize: 13.5, fontWeight: 700, color: C.text, marginBottom: 4 }}>{title}</div>}
      <div style={{ fontSize: 13, marginBottom: onAdd ? 16 : 0 }}>{text}</div>
      {onAdd && (
        <Button variant="contained" startIcon={<AddIcon />} onClick={onAdd} sx={{ background: C.indigo, "&:hover": { background: C.indigoDk } }}>
          Add Employee
        </Button>
      )}
    </div>
  );
}

export default function EmployeeTable({ staffList, loading, busyId, hasAnyStaff, filterKey, onAdd, onEdit, onSetPattern, onDirectStatus, onRequestStatus, onArchive }) {
  // Pagination is local, client-side state over the already-filtered
  // staffList this component receives (search/status-filter/show-archived
  // are all applied one level up, in EmployeeDatabase.jsx). `filterKey` is a
  // cheap string EmployeeDatabase derives from those three inputs — when it
  // changes, that's a real narrowing, so jump back to page 1; a live data
  // refresh (staffList changing size without filterKey changing) just gets
  // clamped into range instead, so an action elsewhere doesn't yank the
  // Director back to page 1 mid-review. Same split as LeaveRequestTable.jsx.
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  useEffect(() => { setPage(0); }, [filterKey]);

  const totalPages = Math.max(1, Math.ceil(staffList.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const rangeStart = staffList.length === 0 ? 0 : safePage * pageSize + 1;
  const rangeEnd = Math.min(staffList.length, rangeStart + pageSize - 1);
  const paginated = staffList.slice(safePage * pageSize, safePage * pageSize + pageSize);

  function pagerBtnStyle(disabled) {
    return {
      width: 28, height: 28, borderRadius: 6, background: C.cardDeep, border: `1px solid ${C.border}`,
      color: disabled ? C.muted : C.text, fontSize: 14, cursor: disabled ? "default" : "pointer",
      opacity: disabled ? 0.5 : 1, display: "flex", alignItems: "center", justifyContent: "center",
    };
  }

  return (
    <SCard title="Staff Directory" sub="Every active, onboarding, offboarding and terminated employee on record" g={G.blue}>
      <style>{`
        .ed-row { transition: background 0.15s ease; }
        .ed-row:hover { background: ${C.cardDeep}; }
        .ed-tbody { animation: ed-rows-in 0.25s ease; }
        @keyframes ed-rows-in { from { opacity: 0; } to { opacity: 1; } }
      `}</style>
      {loading ? (
        <EmptyState icon={<InboxIcon sx={{ fontSize: 34 }} />} text="Loading staff directory..." />
      ) : staffList.length === 0 ? (
        !hasAnyStaff ? (
          <EmptyState
            icon={<InboxIcon sx={{ fontSize: 34 }} />}
            title="No staff added yet."
            text="Add your first employee to start scheduling and leave management."
            onAdd={onAdd}
          />
        ) : (
          <EmptyState icon={<InboxIcon sx={{ fontSize: 34 }} />} text="No staff match your search or filter — try a different term or status." />
        )
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr>{["Employee", "Contact", "Role", "Type", "Status", "Schedule", "Actions"].map((h) => <th key={h} style={TH}>{h}</th>)}</tr></thead>
          <tbody className="ed-tbody" key={paginated.map((s) => s.id).join(",")}>
            {paginated.map((s) => {
              const color = identityColorFor(s.name);
              const archived = Boolean(s.deletedAt);
              return (
                <tr key={s.id} className="ed-row" style={archived ? { opacity: 0.6 } : undefined}>
                  <td style={{ ...TD, fontWeight: 700, color: C.text }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ width: 28, height: 28, borderRadius: 8, background: `${color}18`, color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10.5, fontWeight: 800, flexShrink: 0 }}>
                        {initialsFor(s.name)}
                      </span>
                      <div>
                        {s.name}
                        <div style={{ fontSize: 10.5, color: C.muted, fontWeight: 400, marginTop: 2 }}>{s.id}</div>
                      </div>
                    </div>
                  </td>
                  <td style={TD}>{s.phone}</td>
                  <td style={TD}><Badge label={s.role} color={C.indigo} /></td>
                  <td style={TD}>{s.employmentType === "part-time" ? <Badge label="Part-Time" color={C.orange} /> : <Badge label="Full-Time" color={C.teal} />}</td>
                  <td style={TD}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <StatusPill status={s.status} />
                      {archived && <Badge label="archived" color={C.muted} />}
                    </div>
                  </td>
                  <td style={{ ...TD, fontSize: 11.5, color: C.muted }}>
                    {s.employmentType === "part-time" ? "Set by availability" : summarizePattern(s.pattern)}
                  </td>
                  <td style={TD}>
                    {archived ? (
                      <span style={{ fontSize: 11, color: C.muted }}>Read-only</span>
                    ) : (
                      <RowActions
                        person={s} busy={busyId === s.id}
                        onEdit={onEdit} onSetPattern={onSetPattern}
                        onDirectStatus={onDirectStatus} onRequestStatus={onRequestStatus} onArchive={onArchive}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {!loading && staffList.length > 0 && (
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
          <span style={{ fontSize: 12.5, color: C.sub }}>{rangeStart}–{rangeEnd} of {staffList.length}</span>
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

// Same weekly-pattern summary App.jsx's original EmployeesTab used —
// duplicated locally (single call site, tiny function) rather than adding
// a shared-utils import for one three-line helper.
const PATTERN_DAY_KEYS = [
  { key: "mon", label: "Mon" }, { key: "tue", label: "Tue" }, { key: "wed", label: "Wed" },
  { key: "thu", label: "Thu" }, { key: "fri", label: "Fri" }, { key: "sat", label: "Sat" }, { key: "sun", label: "Sun" },
];
function summarizePattern(pattern) {
  if (!pattern) return "No pattern set";
  const working = PATTERN_DAY_KEYS.filter((d) => pattern[d.key]).map((d) => d.label);
  return working.length ? working.join(", ") : "All days OFF";
}
