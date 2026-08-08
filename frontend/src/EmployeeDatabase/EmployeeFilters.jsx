import { IconButton, InputAdornment, TextField } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import ClearIcon from "@mui/icons-material/Clear";
import { C } from "../theme.js";

// Counts are computed against the full (post "Show Archived" toggle, but
// pre-search) staff list, so each chip always answers "how many are in this
// state overall" — same convention as LeaveTypeFilters.jsx.
function statusCounts(staffList) {
  return {
    all: staffList.length,
    onboarding: staffList.filter((s) => s.status === "onboarding").length,
    active: staffList.filter((s) => s.status === "active").length,
    offboarding: staffList.filter((s) => s.status === "offboarding").length,
    terminated: staffList.filter((s) => s.status === "terminated").length,
  };
}

export default function EmployeeFilters({ staffList, search, onSearchChange, statusFilter, onStatusFilterChange, showArchived, onShowArchivedChange }) {
  const counts = statusCounts(staffList);
  const filters = [
    { id: "all", label: "All" },
    { id: "onboarding", label: "Onboarding" },
    { id: "active", label: "Active" },
    { id: "offboarding", label: "Offboarding" },
    { id: "terminated", label: "Terminated" },
  ];

  return (
    <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
      <style>{`
        .ed-filter-chip { transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.1s ease; }
        .ed-filter-chip:hover { transform: translateY(-1px); }
      `}</style>
      <TextField
        size="small" placeholder="Search by name, phone, role, or id..." value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        sx={{ minWidth: 260, background: C.card }}
        slotProps={{
          input: {
            startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 18, color: C.muted }} /></InputAdornment>,
            endAdornment: search ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={() => onSearchChange("")}>
                  <ClearIcon sx={{ fontSize: 16, color: C.muted }} />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          },
        }}
      />
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {filters.map((f) => {
          const active = statusFilter === f.id;
          return (
            <button
              key={f.id}
              className="ed-filter-chip"
              onClick={() => onStatusFilterChange(f.id)}
              style={{
                padding: "6px 12px", borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: "pointer",
                display: "flex", alignItems: "center", gap: 6,
                border: `1px solid ${active ? C.indigo : C.border}`,
                background: active ? `${C.indigo}12` : C.card,
                color: active ? C.indigo : C.sub,
              }}
            >
              {f.label}
              <span style={{
                fontSize: 10.5, fontWeight: 700, minWidth: 16, padding: "0 4px", borderRadius: 10, textAlign: "center",
                background: active ? C.indigo : C.cardDeep, color: active ? "#fff" : C.muted,
              }}>
                {counts[f.id]}
              </span>
            </button>
          );
        })}
      </div>
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: C.sub, cursor: "pointer", marginLeft: "auto" }}>
        <input type="checkbox" checked={showArchived} onChange={(e) => onShowArchivedChange(e.target.checked)} />
        Show Archived
      </label>
    </div>
  );
}
