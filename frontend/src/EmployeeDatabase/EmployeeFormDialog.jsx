import { useEffect, useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from "@mui/material";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import EditIcon from "@mui/icons-material/Edit";
import { C } from "../theme.js";

const BLANK_ADD = { name: "", phone: "", role: "Paramedic", employmentType: "full-time" };
const BLANK_EDIT = { ...BLANK_ADD, emergencyContact: "" };

// One dialog for both Add and Edit — same field asymmetry the original
// App.jsx modals had (Add never collected Emergency Contact; Edit does,
// since it feeds the staff portal's profile page), just properly sectioned
// and labeled instead of a bare flex row of inputs.
export default function EmployeeFormDialog({ open, mode, initial, onClose, onSubmit, saving }) {
  const [form, setForm] = useState(mode === "edit" ? BLANK_EDIT : BLANK_ADD);

  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && initial) {
      setForm({
        name: initial.name, phone: initial.phone, role: initial.role,
        employmentType: initial.employmentType || "full-time",
        emergencyContact: initial.emergencyContact || "",
      });
    } else {
      setForm(BLANK_ADD);
    }
  }, [open, mode, initial]);

  const isEdit = mode === "edit";
  const valid = form.name.trim() && form.phone.trim();

  function handleSubmit(e) {
    e.preventDefault();
    if (!valid) return;
    onSubmit(form);
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <form onSubmit={handleSubmit}>
        <DialogTitle sx={{ pb: 1 }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
            <Box sx={{ width: 32, height: 32, borderRadius: "9px", background: `${C.indigo}18`, color: C.indigo, display: "flex", alignItems: "center", justifyContent: "center" }}>
              {isEdit ? <EditIcon sx={{ fontSize: 18 }} /> : <PersonAddIcon sx={{ fontSize: 18 }} />}
            </Box>
            <Typography sx={{ fontSize: 15.5, fontWeight: 800, color: C.text }}>
              {isEdit ? `Edit — ${initial?.name}` : "Add Employee"}
            </Typography>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 12, color: C.muted, mb: 2.5 }}>
            Their WhatsApp number is used for leave, schedule, and emergency shift notifications.
          </Typography>
          <Stack spacing={2}>
            <TextField
              label="Full Name" value={form.name} required autoFocus
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              size="small" fullWidth placeholder="e.g. Sarah Lim"
            />
            <TextField
              label="WhatsApp Number" value={form.phone} required
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              size="small" fullWidth placeholder="e.g. 6591234567"
            />
            <Stack direction="row" spacing={2}>
              <TextField
                select label="Role" value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                size="small" fullWidth
              >
                <MenuItem value="Paramedic">Paramedic</MenuItem>
                <MenuItem value="EMT">EMT</MenuItem>
                <MenuItem value="Driver">Driver</MenuItem>
              </TextField>
              <TextField
                select label="Employment Type" value={form.employmentType}
                onChange={(e) => setForm((f) => ({ ...f, employmentType: e.target.value }))}
                size="small" fullWidth
              >
                <MenuItem value="full-time">Full-Time</MenuItem>
                <MenuItem value="part-time">Part-Time</MenuItem>
              </TextField>
            </Stack>
            {isEdit && (
              <TextField
                label="Emergency Contact" value={form.emergencyContact}
                onChange={(e) => setForm((f) => ({ ...f, emergencyContact: e.target.value }))}
                size="small" fullWidth placeholder="e.g. Siti Rahimah (spouse) 9123 4567"
                helperText="Shown on their staff portal profile. Blank renders as “—”."
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={onClose} sx={{ color: C.sub, fontWeight: 600 }}>Cancel</Button>
          <Button
            type="submit" variant="contained" disabled={!valid || saving}
            sx={{ background: C.indigo, color: "#fff", fontWeight: 700, borderRadius: "8px", "&:hover": { background: C.indigoDk } }}
          >
            {saving ? "Saving..." : isEdit ? "Save Changes" : "Add Employee"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
