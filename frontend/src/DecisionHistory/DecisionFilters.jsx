import { MenuItem, Select, Stack, TextField } from "@mui/material";
import { DECISION_TYPE_LABELS } from "./decisionUiUtils.js";

// The 5 filters the prompt asked for: Decision Type, Date (range), Employee,
// Staff Type, Status. Status options are the real `status` strings each
// backend hook writes (Approved/Rejected/Covered/Resolved/Published/
// Generated/Assigned) — not a second, invented status vocabulary.
const STATUS_OPTIONS = ["Approved", "Rejected", "Covered", "Resolved", "Published", "Generated", "Assigned"];

export default function DecisionFilters({ filters, onChange }) {
  function set(key, value) {
    onChange({ ...filters, [key]: value });
  }

  return (
    <Stack spacing={1.25} mb={2}>
      <Select size="small" fullWidth value={filters.type} onChange={(e) => set("type", e.target.value)}>
        <MenuItem value="all">All decision types</MenuItem>
        {Object.entries(DECISION_TYPE_LABELS).map(([key, label]) => (
          <MenuItem key={key} value={key}>{label}</MenuItem>
        ))}
      </Select>

      <Stack direction="row" spacing={1}>
        <TextField
          size="small" fullWidth label="From" type="date" value={filters.dateFrom}
          onChange={(e) => set("dateFrom", e.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          size="small" fullWidth label="To" type="date" value={filters.dateTo}
          onChange={(e) => set("dateTo", e.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      </Stack>

      <TextField
        size="small" fullWidth label="Employee" placeholder="Search by name…"
        value={filters.employee} onChange={(e) => set("employee", e.target.value)}
      />

      <Stack direction="row" spacing={1}>
        <Select size="small" fullWidth value={filters.staffType} onChange={(e) => set("staffType", e.target.value)}>
          <MenuItem value="all">Any staff type</MenuItem>
          <MenuItem value="Driver">Driver</MenuItem>
          <MenuItem value="Paramedic">Paramedic</MenuItem>
          <MenuItem value="EMT">EMT</MenuItem>
        </Select>
        <Select size="small" fullWidth value={filters.status} onChange={(e) => set("status", e.target.value)}>
          <MenuItem value="all">Any status</MenuItem>
          {STATUS_OPTIONS.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
        </Select>
      </Stack>
    </Stack>
  );
}
