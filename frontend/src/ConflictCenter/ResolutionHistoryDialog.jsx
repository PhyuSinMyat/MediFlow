import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle, IconButton, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import http from "../http.js";
import { relativeTime } from "./conflictUiUtils.js";

// Permanent audit trail (GET /api/conflicts/history), preserved from the
// existing Conflict Detection tab's "Resolution History" modal.
export default function ResolutionHistoryDialog({ open, onClose }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    http.get("/api/conflicts/history").then((res) => { setRows(Array.isArray(res) ? res : []); setLoading(false); });
  }, [open]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        Resolution History
        <IconButton size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ maxHeight: 480 }}>
        {loading && <Typography variant="body2" color="text.secondary">Loading…</Typography>}
        {!loading && rows.length === 0 && <Typography variant="body2" color="text.secondary">No resolved conflicts yet.</Typography>}
        {!loading && rows.length > 0 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Type</TableCell>
                <TableCell>Staff</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Change</TableCell>
                <TableCell>Resolved</TableCell>
                <TableCell>By</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r._id}>
                  <TableCell>{r.type}</TableCell>
                  <TableCell>{r.staff}</TableCell>
                  <TableCell>{r.actionTaken?.replace(/_/g, " ")}</TableCell>
                  <TableCell>
                    <Stack>
                      <Typography variant="caption" color="text.secondary">{r.originalAssignment}</Typography>
                      <Typography variant="caption">→ {r.newAssignment}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell>{relativeTime(r.resolvedAt)}</TableCell>
                  <TableCell>{r.resolvedBy || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
}
