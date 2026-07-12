import { useEffect, useState } from "react";
import { Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, TextField } from "@mui/material";

const EMPTY = { name: "", description: "", maxDays: "", requiresDocument: false, releaseStatus: "Draft", enabledStatus: "Enabled" };

// Add/edit form — same open/onClose/onSave(form)=>Promise<boolean> shape as
// the rest of this app's dialogs (e.g. ConflictCenter/LogConflictDialog.jsx).
// New types default to Draft + Enabled, matching Scenario 1 in the spec
// (admin configures it privately before releasing it to staff).
export default function LeaveTypeFormDialog({ open, initial, onClose, onSave }) {
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (!open) return;
    setForm(initial ? {
      name: initial.name,
      description: initial.description || "",
      maxDays: initial.maxDays ?? "",
      requiresDocument: initial.requiresDocument,
      releaseStatus: initial.releaseStatus,
      enabledStatus: initial.enabledStatus,
    } : EMPTY);
  }, [open, initial]);

  async function submit() {
    const body = {
      name: form.name.trim(),
      description: form.description.trim(),
      maxDays: form.maxDays === "" ? null : Number(form.maxDays),
      requiresDocument: form.requiresDocument,
      releaseStatus: form.releaseStatus,
      enabledStatus: form.enabledStatus,
    };
    const ok = await onSave(body);
    if (ok) onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{initial ? "Edit Leave Type" : "Add Leave Type"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} mt={0.5}>
          <TextField label="Leave Type Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} size="small" fullWidth placeholder="e.g. Training Leave" />
          <TextField label="Description (optional)" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} size="small" fullWidth multiline rows={2} placeholder="e.g. Professional development leave" />
          <TextField
            label="Maximum Days" type="number" value={form.maxDays}
            onChange={(e) => setForm((f) => ({ ...f, maxDays: e.target.value }))}
            size="small" fullWidth placeholder="Leave blank for unlimited"
          />
          <FormControlLabel
            control={<Checkbox checked={form.requiresDocument} onChange={(e) => setForm((f) => ({ ...f, requiresDocument: e.target.checked }))} />}
            label="Requires a supporting document (e.g. MC upload)"
          />
          <TextField label="Release Status" select value={form.releaseStatus} onChange={(e) => setForm((f) => ({ ...f, releaseStatus: e.target.value }))} size="small" fullWidth>
            <MenuItem value="Draft">Draft (admin only)</MenuItem>
            <MenuItem value="Released">Released (visible to staff)</MenuItem>
          </TextField>
          <TextField label="Availability" select value={form.enabledStatus} onChange={(e) => setForm((f) => ({ ...f, enabledStatus: e.target.value }))} size="small" fullWidth>
            <MenuItem value="Enabled">Enabled</MenuItem>
            <MenuItem value="Disabled">Disabled</MenuItem>
          </TextField>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={!form.name.trim()}>
          {initial ? "Save Changes" : "Create"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
