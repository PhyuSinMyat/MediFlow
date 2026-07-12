import { useState } from "react";
import { IconButton, Menu, MenuItem, ListItemIcon, ListItemText } from "@mui/material";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import EditIcon from "@mui/icons-material/Edit";
import PublishIcon from "@mui/icons-material/Publish";
import BlockIcon from "@mui/icons-material/Block";
import { SCard, Badge, TH, TD, G } from "../LeaveManagement/legacyUi.jsx";
import { C } from "../theme.js";

// Kebab menu replacing the old row of Edit/Disable buttons. Release only
// shows for a Draft type (mirrors the Edit form's releaseStatus toggle,
// same PUT request under the hood); Disable only shows while Enabled —
// same rules the previous button row used, just relocated into a menu.
// No Delete item — Disable is the only retirement action exposed here (see
// LeaveTypeManagement.jsx's header comment for why).
function RowActions({ type, busy, onEdit, onRelease, onDisable }) {
  const [anchorEl, setAnchorEl] = useState(null);
  const open = Boolean(anchorEl);
  const close = () => setAnchorEl(null);

  return (
    <>
      <IconButton size="small" disabled={busy} onClick={(e) => setAnchorEl(e.currentTarget)}>
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu anchorEl={anchorEl} open={open} onClose={close} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        <MenuItem onClick={() => { close(); onEdit(type); }}>
          <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Edit</ListItemText>
        </MenuItem>
        {type.releaseStatus === "Draft" && (
          <MenuItem onClick={() => { close(); onRelease(type); }}>
            <ListItemIcon><PublishIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Release</ListItemText>
          </MenuItem>
        )}
        {type.enabledStatus === "Enabled" && (
          <MenuItem onClick={() => { close(); onDisable(type); }}>
            <ListItemIcon><BlockIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Disable</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </>
  );
}

// Admin table for the leave-type catalog. Visibility (releaseStatus) and
// Status (enabledStatus) are shown as clearly-labelled colour-coded pills
// rather than raw enum values — Released/Draft, Active/Disabled — so the
// Director reads policy state at a glance instead of parsing field names.
export default function LeaveTypeTable({ types, loading, busyId, onEdit, onRelease, onDisable }) {
  return (
    <SCard title="Leave Policies" sub="Every non-deleted leave type, including drafts and disabled policies" g={G.indigo}>
      {loading ? (
        <div style={{ textAlign: "center", padding: "32px 0", color: C.muted, fontSize: 13 }}>Loading...</div>
      ) : types.length === 0 ? (
        <div style={{ textAlign: "center", padding: "32px 0", color: C.muted, fontSize: 13 }}>No leave types match your search — try a different term or filter.</div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr>{["Leave Type", "Allowance", "Requirements", "Visibility", "Status", "Actions"].map((h) => <th key={h} style={TH}>{h}</th>)}</tr></thead>
          <tbody>
            {types.map((t) => (
              <tr key={t.id} style={t.enabledStatus === "Disabled" ? { opacity: 0.6 } : undefined}>
                <td style={{ ...TD, fontWeight: 700, color: C.text }}>
                  {t.name}
                  {t.description && <div style={{ fontSize: 11, color: C.muted, fontWeight: 400, marginTop: 2 }}>{t.description}</div>}
                </td>
                <td style={TD}>{t.maxDays == null ? "Unlimited" : `${t.maxDays} days/year`}</td>
                <td style={TD}>{t.requiresDocument ? "Document required" : "No document"}</td>
                <td style={TD}><Badge label={t.releaseStatus === "Released" ? "Released" : "Draft"} color={t.releaseStatus === "Released" ? C.green : C.orange} /></td>
                <td style={TD}><Badge label={t.enabledStatus === "Enabled" ? "Active" : "Disabled"} color={t.enabledStatus === "Enabled" ? C.green : C.muted} /></td>
                <td style={TD}>
                  <RowActions type={t} busy={busyId === t.id} onEdit={onEdit} onRelease={onRelease} onDisable={onDisable} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </SCard>
  );
}
