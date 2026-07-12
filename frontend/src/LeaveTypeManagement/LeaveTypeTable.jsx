import { useState } from "react";
import { Button, IconButton, Menu, MenuItem, ListItemIcon, ListItemText } from "@mui/material";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import EditIcon from "@mui/icons-material/Edit";
import AddIcon from "@mui/icons-material/Add";
import PublishIcon from "@mui/icons-material/Publish";
import UnpublishedIcon from "@mui/icons-material/Unpublished";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import BlockIcon from "@mui/icons-material/Block";
import InboxIcon from "@mui/icons-material/Inbox";
import DescriptionIcon from "@mui/icons-material/Description";
import { SCard, TH, TD, G } from "../LeaveManagement/legacyUi.jsx";
import LeaveTypeConfirmDialog from "./LeaveTypeConfirmDialog.jsx";
import { C } from "../theme.js";

// Deterministic name -> color/initials, same hash-into-a-fixed-palette
// approach as StaffLeave/StaffLeaveTab.jsx's fallbackColorFor/
// abbreviateTypeName (duplicated locally rather than imported — same
// reasoning as legacyUi.jsx's other duplicated primitives) — gives every
// leave type a stable, recognizable identity mark without an admin-
// configured color field.
const IDENTITY_COLORS = ["#6366f1", "#0d9488", "#ea580c", "#8b5cf6", "#2563eb", "#dc2626"];
function identityColorFor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return IDENTITY_COLORS[hash % IDENTITY_COLORS.length];
}
function initialsFor(name) {
  const letters = String(name).split(/\s+/).filter(Boolean).map((w) => w[0]).join("").toUpperCase();
  return letters.slice(0, 2) || "LT";
}

// Status pill with a leading colour dot (Linear/Stripe-style), rather than
// the plain tinted-background Badge used elsewhere — Staff Visibility/
// Status are the two fields this screen most wants scannable at a glance.
// Exported so the Create/Edit page's preview panels use the identical
// pill style.
export function StatusPill({ label, color }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px 3px 8px", borderRadius: 20, fontSize: 11, fontWeight: 700, color, background: `${color}14`, border: `1px solid ${color}35` }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: color, flexShrink: 0 }} />
      {label}
    </span>
  );
}

// Kebab menu — bidirectional Release/Unrelease and Enable/Disable (each
// slot flips label+action depending on current state, same PUT request
// under the hood as the full Edit form), so reverting a status never
// requires opening Edit just to flip one field back. No Delete item —
// Disable is the only retirement action exposed here (see
// LeaveTypeManagement.jsx's header comment for why). Each status action
// goes through onRequestConfirm rather than firing immediately — the
// shared LeaveTypeConfirmDialog (rendered once by the parent table) shows
// a tailored consequence message before the actual handler runs.
function RowActions({ type, busy, onEdit, onRequestConfirm }) {
  const [anchorEl, setAnchorEl] = useState(null);
  const open = Boolean(anchorEl);
  const close = () => setAnchorEl(null);
  const isDraft = type.releaseStatus === "Draft";
  const isEnabled = type.enabledStatus === "Enabled";

  return (
    <>
      <IconButton size="small" disabled={busy} onClick={(e) => setAnchorEl(e.currentTarget)}>
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu anchorEl={anchorEl} open={open} onClose={close} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        <MenuItem onClick={() => { close(); onEdit(type); }}>
          <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Edit Leave Type</ListItemText>
        </MenuItem>
        {isDraft ? (
          <MenuItem onClick={() => { close(); onRequestConfirm("release", type); }}>
            <ListItemIcon><PublishIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Release</ListItemText>
          </MenuItem>
        ) : (
          <MenuItem onClick={() => { close(); onRequestConfirm("unrelease", type); }}>
            <ListItemIcon><UnpublishedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Unrelease</ListItemText>
          </MenuItem>
        )}
        {isEnabled ? (
          <MenuItem onClick={() => { close(); onRequestConfirm("disable", type); }}>
            <ListItemIcon><BlockIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Disable</ListItemText>
          </MenuItem>
        ) : (
          <MenuItem onClick={() => { close(); onRequestConfirm("enable", type); }}>
            <ListItemIcon><CheckCircleIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Enable</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </>
  );
}

function EmptyState({ icon, title, text, onAdd }) {
  return (
    <div style={{ textAlign: "center", padding: "40px 0", color: C.muted }}>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 10, color: C.border }}>{icon}</div>
      {title && <div style={{ fontSize: 13.5, fontWeight: 700, color: C.text, marginBottom: 4 }}>{title}</div>}
      <div style={{ fontSize: 13, marginBottom: onAdd ? 16 : 0 }}>{text}</div>
      {onAdd && (
        <Button variant="contained" startIcon={<AddIcon />} onClick={onAdd} sx={{ background: C.indigo, "&:hover": { background: C.indigoDk } }}>
          Add Leave Type
        </Button>
      )}
    </div>
  );
}

// Admin table for the leave-type catalog. Staff Visibility is the
// combined Released + Enabled outcome (what actually happens for staff),
// not the raw releaseStatus — a type can be Released but Disabled, which
// still reads as "Hidden" here since staff can't select it either way.
// Status shows enabledStatus on its own, since a Director managing the
// catalog still needs to see that field independently of visibility.
export default function LeaveTypeTable({ types, loading, busyId, hasAnyTypes, onEdit, onAdd, onRelease, onUnrelease, onEnable, onDisable }) {
  const [confirmRequest, setConfirmRequest] = useState(null); // { kind, type } | null

  const HANDLERS = { release: onRelease, unrelease: onUnrelease, enable: onEnable, disable: onDisable };

  function requestConfirm(kind, type) {
    setConfirmRequest({ kind, type });
  }
  function handleConfirm() {
    const { kind, type } = confirmRequest;
    setConfirmRequest(null);
    HANDLERS[kind](type);
  }

  return (
    <SCard title="Leave Types" sub="Every non-deleted leave type, including drafts and disabled types" g={G.indigo}>
      <style>{`
        .lt-row { transition: background 0.15s ease; }
        .lt-row:hover { background: ${C.cardDeep}; }
        .lt-tbody { animation: lt-rows-in 0.25s ease; }
        @keyframes lt-rows-in { from { opacity: 0; } to { opacity: 1; } }
      `}</style>
      {loading ? (
        <EmptyState icon={<InboxIcon sx={{ fontSize: 34 }} />} text="Loading leave types..." />
      ) : types.length === 0 ? (
        !hasAnyTypes ? (
          <EmptyState
            icon={<InboxIcon sx={{ fontSize: 34 }} />}
            title="No leave types configured yet."
            text="Create your first leave category to allow staff applications."
            onAdd={onAdd}
          />
        ) : (
          <EmptyState icon={<InboxIcon sx={{ fontSize: 34 }} />} text="No leave types match your search — try a different term or filter." />
        )
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr>{["Leave Type", "Allowance", "Requirement", "Staff Visibility", "Status", "Actions"].map((h) => <th key={h} style={TH}>{h}</th>)}</tr></thead>
          <tbody className="lt-tbody" key={types.map((t) => t.id).join(",")}>
            {types.map((t) => {
              const color = identityColorFor(t.name);
              const visible = t.releaseStatus === "Released" && t.enabledStatus === "Enabled";
              return (
                <tr key={t.id} className="lt-row" style={t.enabledStatus === "Disabled" ? { opacity: 0.6 } : undefined}>
                  <td style={{ ...TD, fontWeight: 700, color: C.text }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ width: 28, height: 28, borderRadius: 8, background: `${color}18`, color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10.5, fontWeight: 800, flexShrink: 0 }}>
                        {initialsFor(t.name)}
                      </span>
                      <div>
                        {t.name}
                        {t.description && <div style={{ fontSize: 11, color: C.muted, fontWeight: 400, marginTop: 2 }}>{t.description}</div>}
                      </div>
                    </div>
                  </td>
                  <td style={TD}>{t.maxDays == null ? "Unlimited" : `${t.maxDays} days/year`}</td>
                  <td style={TD}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {t.requiresDocument && <DescriptionIcon sx={{ fontSize: 14, color: C.muted }} />}
                      {t.requiresDocument ? "Required" : "Not required"}
                    </div>
                  </td>
                  <td style={TD}><StatusPill label={visible ? "Visible" : "Hidden"} color={visible ? C.green : C.orange} /></td>
                  <td style={TD}><StatusPill label={t.enabledStatus === "Enabled" ? "Active" : "Disabled"} color={t.enabledStatus === "Enabled" ? C.green : C.muted} /></td>
                  <td style={TD}>
                    <RowActions type={t} busy={busyId === t.id} onEdit={onEdit} onRequestConfirm={requestConfirm} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <LeaveTypeConfirmDialog
        request={confirmRequest}
        onCancel={() => setConfirmRequest(null)}
        onConfirm={handleConfirm}
      />
    </SCard>
  );
}
