import { useEffect, useMemo, useState } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { Autocomplete, Box, Button, CircularProgress, Stack, TextField, Typography } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import PersonIcon from "@mui/icons-material/Person";
import EventNoteIcon from "@mui/icons-material/EventNote";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import { muiTheme } from "../theme.js";
import http from "../http.js";
import { showToast } from "../toast.js";

const KIND_META = {
  employee: { label: "Employees", icon: PersonIcon },
  leave: { label: "Leave Requests", icon: EventNoteIcon },
  conflict: { label: "Conflicts", icon: WarningAmberIcon },
  ambulance: { label: "Ambulances", icon: LocalShippingIcon },
  schedule: { label: "Schedules", icon: CalendarMonthIcon },
};

function resultLabel(r) {
  switch (r.kind) {
    case "employee": return `${r.name} — ${r.role}`;
    case "leave": return `${r.fullName} — ${r.leaveType} (${r.status})`;
    case "conflict": return `${r.type} — ${r.staff}`;
    case "ambulance": return r.label;
    case "schedule": return r.label;
    default: return r.id;
  }
}

// Enterprise Global Workforce Search — one topbar search bar across every
// module GET /api/search covers. Its own ThemeProvider (this is a hand-
// rolled-App.jsx component, not already nested inside a MUI island) —
// same convention LeaveManagement.jsx/ConflictCenter.jsx use at their own
// top level. Quick actions are limited to what's actually safe as a single
// click (View — navigate, Approve Leave — a real one-click endpoint) or a
// deep-linked drawer open (Resolve — jumps to Conflict Center with that
// conflict's drawer already open, since resolving needs a candidate pick).
export default function GlobalSearch({ onNavigate, onOpenConflict }) {
  const [inputValue, setInputValue] = useState("");
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = inputValue.trim();
    if (q.length < 2) { setResults(null); return; }
    setLoading(true);
    const handle = setTimeout(() => {
      http.get(`/api/search?q=${encodeURIComponent(q)}`).then((res) => {
        setResults(res?.error ? null : res);
        setLoading(false);
      }).catch(() => setLoading(false));
    }, 250);
    return () => clearTimeout(handle);
  }, [inputValue]);

  const options = useMemo(() => {
    if (!results) return [];
    return [
      ...results.employees, ...results.leaveRequests, ...results.conflicts,
      ...results.ambulances, ...results.schedules,
    ];
  }, [results]);

  async function approveLeave(id, e) {
    e.stopPropagation();
    const res = await http.post(`/api/leave/approve/${id}`);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Leave request approved.", "success");
  }

  function view(option, e) {
    e?.stopPropagation();
    if (option.kind === "employee") onNavigate("employees");
    else if (option.kind === "leave") onNavigate("leave");
    else if (option.kind === "conflict") onOpenConflict(option.id);
    else if (option.kind === "ambulance") onNavigate("dashboard");
    else if (option.kind === "schedule") onNavigate("monthly");
  }

  return (
    <ThemeProvider theme={muiTheme}>
      <Autocomplete
        freeSolo
        sx={{ width: 360 }}
        options={options}
        loading={loading}
        filterOptions={(x) => x}
        groupBy={(o) => KIND_META[o.kind]?.label || o.kind}
        getOptionLabel={(o) => (typeof o === "string" ? o : resultLabel(o))}
        isOptionEqualToValue={(a, b) => a.kind === b.kind && a.id === b.id}
        inputValue={inputValue}
        onInputChange={(e, v) => setInputValue(v)}
        noOptionsText={inputValue.trim().length < 2 ? "Type to search…" : "No matching employees or operational records found."}
        renderInput={(params) => (
          <TextField
            {...params} size="small" placeholder="Search employees, ambulances, schedules…"
            slotProps={{
              ...params.slotProps,
              input: {
                ...params.slotProps?.input,
                startAdornment: (
                  <>
                    <SearchIcon fontSize="small" sx={{ color: "text.disabled", mr: 0.5 }} />
                    {params.slotProps?.input?.startAdornment}
                  </>
                ),
                endAdornment: (
                  <>
                    {loading ? <CircularProgress size={14} /> : null}
                    {params.slotProps?.input?.endAdornment}
                  </>
                ),
              },
            }}
          />
        )}
        renderOption={(props, option) => {
          const meta = KIND_META[option.kind];
          const Icon = meta?.icon;
          return (
            <Box component="li" {...props} key={`${option.kind}-${option.id}`} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
                {Icon && <Icon fontSize="small" sx={{ color: "text.disabled", flexShrink: 0 }} />}
                <Typography fontSize={13} noWrap>{resultLabel(option)}</Typography>
              </Stack>
              <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
                {option.kind === "leave" && option.status === "pending" && (
                  <Button size="small" variant="outlined" onClick={(e) => approveLeave(option.id, e)}>Approve Leave</Button>
                )}
                {option.kind === "conflict" && (
                  <Button size="small" variant="outlined" onClick={(e) => view(option, e)}>Resolve Conflict</Button>
                )}
                <Button size="small" onClick={(e) => view(option, e)}>View</Button>
              </Stack>
            </Box>
          );
        }}
      />
    </ThemeProvider>
  );
}
