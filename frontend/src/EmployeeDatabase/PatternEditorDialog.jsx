import { useEffect, useState } from "react";
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from "@mui/material";
import EventNoteIcon from "@mui/icons-material/EventNote";
import { C } from "../theme.js";

const PATTERN_DAYS = [
  { key: "mon", label: "Monday" }, { key: "tue", label: "Tuesday" }, { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" }, { key: "fri", label: "Friday" }, { key: "sat", label: "Saturday" }, { key: "sun", label: "Sunday" },
];
const BLANK_PATTERN = Object.fromEntries(PATTERN_DAYS.map((d) => [d.key, null]));

export default function PatternEditorDialog({ open, person, onClose, onSubmit, saving }) {
  const [draft, setDraft] = useState(BLANK_PATTERN);

  useEffect(() => {
    if (open && person) setDraft(person.pattern || BLANK_PATTERN);
  }, [open, person]);

  function toggleDay(key, working) {
    setDraft((p) => ({ ...p, [key]: working ? { start: "08:00", end: "20:00", ambulance: "AMB-01" } : null }));
  }
  function updateDaySlot(key, field, value) {
    setDraft((p) => ({ ...p, [key]: { ...p[key], [field]: value } }));
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
          <Box sx={{ width: 32, height: 32, borderRadius: "9px", background: `${C.indigo}18`, color: C.indigo, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <EventNoteIcon sx={{ fontSize: 18 }} />
          </Box>
          <Typography sx={{ fontSize: 15.5, fontWeight: 800, color: C.text }}>Weekly Shift Pattern — {person?.name}</Typography>
        </Stack>
      </DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 12, color: C.muted, mb: 2 }}>
          This repeats every week. The system auto-sends it to {person?.name} — no manual release needed.
        </Typography>
        <Stack spacing={0.5}>
          {PATTERN_DAYS.map(({ key, label }) => {
            const slot = draft[key];
            return (
              <Box key={key} sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 1, borderBottom: `1px solid ${C.border}` }}>
                <Box component="label" sx={{ display: "flex", alignItems: "center", gap: 0.5, width: 116, fontSize: 12.5, color: C.text, cursor: "pointer", flexShrink: 0 }}>
                  <Checkbox size="small" checked={!!slot} onChange={(e) => toggleDay(key, e.target.checked)} sx={{ p: 0.5 }} />
                  {label}
                </Box>
                {slot ? (
                  <Stack direction="row" spacing={1} sx={{ flex: 1 }}>
                    <TextField type="time" size="small" value={slot.start} onChange={(e) => updateDaySlot(key, "start", e.target.value)} sx={{ flex: 1 }} />
                    <TextField type="time" size="small" value={slot.end} onChange={(e) => updateDaySlot(key, "end", e.target.value)} sx={{ flex: 1 }} />
                    <TextField size="small" placeholder="AMB-01" value={slot.ambulance} onChange={(e) => updateDaySlot(key, "ambulance", e.target.value)} sx={{ flex: 1 }} />
                  </Stack>
                ) : (
                  <Typography sx={{ flex: 1, fontSize: 12, color: C.muted }}>OFF</Typography>
                )}
              </Box>
            );
          })}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} sx={{ color: C.sub, fontWeight: 600 }}>Cancel</Button>
        <Button
          variant="contained" disabled={saving} onClick={() => onSubmit(draft)}
          sx={{ background: C.indigo, color: "#fff", fontWeight: 700, borderRadius: "8px", "&:hover": { background: C.indigoDk } }}
        >
          {saving ? "Saving..." : "Save Pattern"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
