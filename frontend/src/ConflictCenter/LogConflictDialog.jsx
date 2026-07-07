import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from "@mui/material";

const EMPTY = { type: "", staff: "", ambulance: "", shift1: "", shift2: "", date: "", severity: "Medium" };

// Manual conflict logging — preserved from the existing (App.jsx)
// Conflict Detection tab so nothing is removed, just moved into the new
// Intelligence Center's UI.
export default function LogConflictDialog({ open, onClose, onCreate }) {
  const [form, setForm] = useState(EMPTY);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit() {
    const res = await onCreate(form);
    if (res) { setForm(EMPTY); onClose(); }
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Log a Conflict Manually</DialogTitle>
      <DialogContent>
        <Stack spacing={2} mt={0.5}>
          <TextField label="Type" value={form.type} onChange={set("type")} size="small" fullWidth placeholder="e.g. Vehicle Breakdown" />
          <TextField label="Staff / Unit" value={form.staff} onChange={set("staff")} size="small" fullWidth />
          <TextField label="Ambulance" value={form.ambulance} onChange={set("ambulance")} size="small" fullWidth placeholder="AMB-04 (optional)" />
          <TextField label="Shift 1 detail" value={form.shift1} onChange={set("shift1")} size="small" fullWidth />
          <TextField label="Shift 2 detail" value={form.shift2} onChange={set("shift2")} size="small" fullWidth />
          <TextField label="Date" type="date" value={form.date} onChange={set("date")} size="small" fullWidth slotProps={{ inputLabel: { shrink: true } }} />
          <TextField label="Severity" select value={form.severity} onChange={set("severity")} size="small" fullWidth>
            <MenuItem value="High">High</MenuItem>
            <MenuItem value="Medium">Medium</MenuItem>
            <MenuItem value="Low">Low</MenuItem>
          </TextField>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={!form.type || !form.staff || !form.shift1 || !form.shift2 || !form.date}>
          Log Conflict
        </Button>
      </DialogActions>
    </Dialog>
  );
}
