import { useEffect, useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from "@mui/material";
import LogoutIcon from "@mui/icons-material/Logout";
import PersonRemoveIcon from "@mui/icons-material/PersonRemove";
import { C } from "../theme.js";

// One tailored message per target status — no generic "Are you sure?",
// same CONFIG-map pattern as LeaveTypeConfirmDialog.jsx. Unlike that
// dialog, this one also collects a reason (required by the backend for
// both these transitions) and an optional date, so it's DialogContent
// carries real form fields rather than just a confirmation message.
const CONFIG = {
  offboarding: {
    title: "Start Offboarding",
    icon: <LogoutIcon sx={{ fontSize: 18 }} />,
    color: C.orange,
    message: (name) => <>Marks <strong>{name}</strong> as leaving soon. They stay schedulable until terminated.</>,
    dateLabel: "Planned Last Working Day (optional)",
    confirmLabel: "Start Offboarding",
  },
  terminated: {
    title: "Terminate Employment",
    icon: <PersonRemoveIcon sx={{ fontSize: 18 }} />,
    color: C.red,
    message: (name) => <>Marks <strong>{name}</strong>'s employment as ended. They'll stop being scheduled, broadcast to, or recognized by the WhatsApp bot.</>,
    dateLabel: "Last Working Day (optional — defaults to today)",
    confirmLabel: "Terminate",
  },
};

// `action` is null (closed) or { person, targetStatus: "offboarding"|"terminated" }.
export default function StatusChangeDialog({ action, onCancel, onConfirm, saving }) {
  const [reason, setReason] = useState("");
  const [endDate, setEndDate] = useState("");
  const cfg = action ? CONFIG[action.targetStatus] : null;

  useEffect(() => {
    if (action) { setReason(""); setEndDate(""); }
  }, [action]);

  function handleConfirm() {
    if (!reason.trim()) return;
    onConfirm(reason, endDate);
  }

  return (
    <Dialog open={!!action} onClose={onCancel} maxWidth="xs" fullWidth>
      {cfg && (
        <>
          <DialogTitle sx={{ pb: 1 }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <Box sx={{ width: 32, height: 32, borderRadius: "9px", background: `${cfg.color}18`, color: cfg.color, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {cfg.icon}
              </Box>
              <Typography sx={{ fontSize: 15.5, fontWeight: 800, color: C.text }}>{cfg.title} — {action.person.name}</Typography>
            </Stack>
          </DialogTitle>
          <DialogContent>
            <Typography sx={{ fontSize: 13, color: C.sub, lineHeight: 1.6, mb: 2 }}>
              {cfg.message(action.person.name)}
            </Typography>
            <Stack spacing={2}>
              <TextField
                label="Reason" required multiline rows={3} value={reason}
                onChange={(e) => setReason(e.target.value)}
                size="small" fullWidth placeholder="e.g. Resigned, end of contract, performance..."
              />
              <TextField
                label={cfg.dateLabel} type="date" value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                size="small" fullWidth slotProps={{ inputLabel: { shrink: true } }}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={onCancel} sx={{ color: C.sub, fontWeight: 600 }}>Cancel</Button>
            <Button
              variant="contained" onClick={handleConfirm} disabled={!reason.trim() || saving}
              sx={{ background: cfg.color, color: "#fff", fontWeight: 700, borderRadius: "8px", "&:hover": { background: cfg.color, filter: "brightness(0.92)" } }}
            >
              {saving ? "Saving..." : cfg.confirmLabel}
            </Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
