import { useEffect, useState } from "react";
import { Alert, Autocomplete, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from "@mui/material";
import http from "../http.js";

const EMPTY = { type: "", staff: "", ambulance: "", shift1: "", shift2: "", date: "", severity: "Medium" };

// Manual conflict logging — preserved from the existing (App.jsx)
// Conflict Detection tab so nothing is removed, just moved into the new
// Intelligence Center's UI. The staff field is backed by
// GET /api/conflicts/staff-availability (recommendationService.
// getStaffAvailability), which reads the REAL Monthly Schedule + approved
// leave for the chosen date — never a hardcoded list — so the Director
// picks from who's actually rostered/free/on-leave that day, not a blind
// text field. freeSolo is kept so a non-staff "unit" (e.g. a vehicle) can
// still be typed, since this field is Staff *or* Unit. Once a real match is
// picked, the schedule's own account of that person (rostered on which
// ambulance, on leave, free, or not tracked) is shown back as an Alert —
// so the Director sees the real schedule state before logging anything,
// not just as a dropdown hint — and Ambulance auto-fills from it if known.
export default function LogConflictDialog({ open, onClose, onCreate }) {
  const [form, setForm] = useState(EMPTY);
  const [staffOptions, setStaffOptions] = useState([]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    if (!open || !form.date) { setStaffOptions([]); return; }
    http.get(`/api/conflicts/staff-availability?date=${form.date}`).then((data) => {
      setStaffOptions(Array.isArray(data) ? data : []);
    }).catch(() => setStaffOptions([]));
  }, [open, form.date]);

  // Exact-name match against the real Monthly Schedule data fetched above —
  // surfaced so the Director sees what the schedule actually says about this
  // person on this date before logging anything, not just as a dropdown hint.
  const selected = staffOptions.find((o) => o.name === form.staff) || null;

  // Selecting a real staff option (not free-typed text) auto-fills Ambulance
  // from their real rostered assignment, when there is one and the field is
  // still blank — one less thing to hand-type from the same schedule data.
  function handleStaffSelect(_e, value) {
    const name = typeof value === "string" ? value : value?.name || "";
    setForm((f) => {
      if (typeof value === "string" || !value) return { ...f, staff: name };
      const match = value.detail?.match(/^Rostered on (AMB-\d+)$/);
      return { ...f, staff: name, ambulance: !f.ambulance && match ? match[1] : f.ambulance };
    });
  }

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
          <TextField label="Date" type="date" value={form.date} onChange={set("date")} size="small" fullWidth slotProps={{ inputLabel: { shrink: true } }} />
          <Autocomplete
            freeSolo
            options={staffOptions}
            getOptionLabel={(o) => (typeof o === "string" ? o : o.name)}
            inputValue={form.staff}
            onInputChange={(e, value) => setForm((f) => ({ ...f, staff: value }))}
            onChange={handleStaffSelect}
            renderOption={(props, o) => (
              <li {...props} key={o.staffId}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between", width: "100%" }}>
                  <span>{o.name} ({o.role})</span>
                  <Chip
                    size="small" label={o.available === null ? "Not rostered" : o.detail}
                    color={o.available === true ? "success" : o.available === false ? "default" : "default"}
                    variant="outlined"
                  />
                </Stack>
              </li>
            )}
            renderInput={(params) => (
              <TextField
                {...params} label="Staff / Unit" size="small" fullWidth
                helperText={form.date ? "Options reflect the real Monthly Schedule for this date" : "Pick a date to see real availability"}
              />
            )}
          />
          {selected && (
            <Alert severity={selected.available === false ? "warning" : "info"} sx={{ py: 0, "& .MuiAlert-message": { fontSize: 12.5 } }}>
              Per the Monthly Schedule: <strong>{selected.name}</strong> — {selected.detail}
            </Alert>
          )}
          <TextField label="Ambulance" value={form.ambulance} onChange={set("ambulance")} size="small" fullWidth placeholder="AMB-04 (optional)" />
          <TextField label="Shift 1 detail" value={form.shift1} onChange={set("shift1")} size="small" fullWidth />
          <TextField label="Shift 2 detail" value={form.shift2} onChange={set("shift2")} size="small" fullWidth />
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
