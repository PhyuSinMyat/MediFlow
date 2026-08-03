import { useEffect, useState } from "react";
import { Button, Card, CardContent, Stack, Tooltip, Typography } from "@mui/material";
import BoltIcon from "@mui/icons-material/Bolt";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import CampaignIcon from "@mui/icons-material/Campaign";
import BlockIcon from "@mui/icons-material/Block";
import ReplayIcon from "@mui/icons-material/Replay";
import http from "../http.js";

// Every button here maps to a REAL entry in conflictResolutionService's
// ACTIONS_BY_TYPE (fetched live from GET /:id/actions, never a client-side
// re-hardcoding of that map) — no "Regenerate Schedule" or "Escalate"
// button: regenerating is a whole-month operation scoped to the Monthly
// Schedule tab, not a single conflict, and this app has no escalation
// notification path (the Director explicitly asked for the old
// auto-WhatsApp-ping-on-High-severity behavior to be removed, so a new
// "Escalate" button that pings anyone would directly undo that).
const ACTION_META = {
  auto_resolve:      { label: "Resolve Automatically", icon: <BoltIcon fontSize="small" />, needsStaff: false },
  auto_balance:      { label: "Auto-Balance Hours", icon: <BoltIcon fontSize="small" />, needsStaff: false },
  assign_replacement:{ label: "Assign Replacement", icon: <GroupAddIcon fontSize="small" />, needsStaff: true },
  assign_candidate:  { label: "Assign Candidate", icon: <GroupAddIcon fontSize="small" />, needsStaff: true },
  manual_assignment: { label: "Manual Assignment", icon: <GroupAddIcon fontSize="small" />, needsStaff: true },
  manual_assign:     { label: "Manual Assign", icon: <GroupAddIcon fontSize="small" />, needsStaff: true },
  replace:           { label: "Replace Staff", icon: <GroupAddIcon fontSize="small" />, needsStaff: false },
  swap_staff:        { label: "Swap Employees", icon: <SwapHorizIcon fontSize="small" />, needsStaff: true },
  broadcast_shift:   { label: "Broadcast Shift", icon: <CampaignIcon fontSize="small" />, needsStaff: false },
  override:          { label: "Override — Accept As Is", icon: <BlockIcon fontSize="small" />, needsStaff: false },
  ignore:            { label: "Ignore", icon: <BlockIcon fontSize="small" />, needsStaff: false },
};

export default function QuickActions({ conflict, selectedStaffId, busyId, onResolve, onReopen }) {
  const [allowed, setAllowed] = useState([]);
  // Which action button was actually clicked — busyId alone only says "this
  // CONFLICT has something in flight", not which of its several buttons
  // triggered it, so every button greyed out identically with no way to
  // tell which one you'd pressed.
  const [clickedAction, setClickedAction] = useState(null);

  useEffect(() => {
    http.get(`/api/conflicts/${conflict.id}/actions`).then((res) => setAllowed(res?.actions || []));
  }, [conflict.id]);

  const busy = busyId === conflict.id;

  async function handleClick(action, staffId) {
    if (busy) return; // one resolution in flight per conflict at a time
    setClickedAction(action);
    await onResolve(conflict.id, action, staffId);
    setClickedAction(null);
  }

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={1.5}>Quick Actions</Typography>
        <Stack spacing={1}>
          {conflict.status === "resolved" ? (
            <Button variant="outlined" startIcon={<ReplayIcon />} disabled={busy} onClick={() => onReopen(conflict.id)}>
              Reopen Conflict
            </Button>
          ) : allowed.length === 0 ? (
            <Typography variant="body2" color="text.secondary">No automated actions for this conflict type — resolve manually via the Monthly Schedule.</Typography>
          ) : (
            allowed.filter((a) => a !== "view_details" && a !== "edit_shift").map((action) => {
              const meta = ACTION_META[action] || { label: action.replace(/_/g, " "), icon: <BoltIcon fontSize="small" />, needsStaff: false };
              const isClicked = busy && clickedAction === action;
              const disabled = isClicked || (meta.needsStaff && !selectedStaffId);
              const button = (
                <Button
                  key={action} fullWidth variant="outlined" startIcon={meta.icon} disabled={disabled}
                  onClick={() => handleClick(action, meta.needsStaff ? selectedStaffId : undefined)}
                  sx={isClicked ? { bgcolor: "action.disabledBackground", color: "text.disabled", borderColor: "action.disabled" } : undefined}
                >
                  {meta.label}
                </Button>
              );
              return meta.needsStaff && !selectedStaffId ? (
                <Tooltip key={action} title="Select a candidate from Smart Resolution Recommendations above">
                  <span>{button}</span>
                </Tooltip>
              ) : button;
            })
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
