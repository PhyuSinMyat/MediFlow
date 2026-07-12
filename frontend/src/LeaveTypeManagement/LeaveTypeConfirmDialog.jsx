import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import PublishIcon from "@mui/icons-material/Publish";
import UnpublishedIcon from "@mui/icons-material/Unpublished";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import BlockIcon from "@mui/icons-material/Block";
import { C } from "../theme.js";

// One tailored message per action — no generic "Are you sure?": each
// explains the concrete, immediate consequence for staff so the Director
// isn't guessing what a status flip actually does before confirming.
const CONFIG = {
  release: {
    title: "Release this leave type?",
    icon: <PublishIcon sx={{ fontSize: 18 }} />,
    color: C.green,
    message: (name) => <>Staff will immediately be able to select <strong>{name}</strong> when applying for leave.</>,
    confirmLabel: "Release",
  },
  unrelease: {
    title: "Revert to Draft?",
    icon: <UnpublishedIcon sx={{ fontSize: 18 }} />,
    color: C.orange,
    message: (name) => <><strong>{name}</strong> will be hidden from staff immediately. Leave requests already submitted under it are unaffected.</>,
    confirmLabel: "Revert to Draft",
  },
  enable: {
    title: "Enable this leave type?",
    icon: <CheckCircleIcon sx={{ fontSize: 18 }} />,
    color: C.green,
    message: (name) => <><strong>{name}</strong> will become available for new staff leave requests again.</>,
    confirmLabel: "Enable",
  },
  disable: {
    title: "Disable this leave type?",
    icon: <BlockIcon sx={{ fontSize: 18 }} />,
    color: C.red,
    message: (name) => <>Staff will no longer be able to select <strong>{name}</strong> for new requests. Existing requests using it are unaffected.</>,
    confirmLabel: "Disable",
  },
};

// `request` is null (closed) or { kind: "release"|"unrelease"|"enable"|"disable", type: leaveTypeRecord }.
export default function LeaveTypeConfirmDialog({ request, onCancel, onConfirm }) {
  const cfg = request ? CONFIG[request.kind] : null;

  return (
    <Dialog open={!!request} onClose={onCancel} maxWidth="xs" fullWidth>
      {cfg && (
        <>
          <DialogTitle sx={{ pb: 1 }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <Box sx={{ width: 32, height: 32, borderRadius: "9px", background: `${cfg.color}18`, color: cfg.color, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {cfg.icon}
              </Box>
              <Typography sx={{ fontSize: 15.5, fontWeight: 800, color: C.text }}>{cfg.title}</Typography>
            </Stack>
          </DialogTitle>
          <DialogContent>
            <Typography sx={{ fontSize: 13, color: C.sub, lineHeight: 1.6 }}>
              {cfg.message(request.type.name)}
            </Typography>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={onCancel} sx={{ color: C.sub, fontWeight: 600 }}>Cancel</Button>
            <Button
              variant="contained" onClick={onConfirm}
              sx={{ background: cfg.color, color: "#fff", fontWeight: 700, borderRadius: "8px", "&:hover": { background: cfg.color, filter: "brightness(0.92)" } }}
            >
              {cfg.confirmLabel}
            </Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
