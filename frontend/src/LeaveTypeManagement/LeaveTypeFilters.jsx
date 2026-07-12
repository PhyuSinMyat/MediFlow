import { IconButton, InputAdornment, TextField } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import ClearIcon from "@mui/icons-material/Clear";
import { C } from "../theme.js";

// Counts are computed against the full catalog (not the currently-filtered
// or searched set) so each chip always answers "how many policies are in
// this state overall" — same convention as the KPI cards above.
function filterCounts(types) {
  return {
    all: types.length,
    released: types.filter((t) => t.releaseStatus === "Released").length,
    draft: types.filter((t) => t.releaseStatus === "Draft").length,
    disabled: types.filter((t) => t.enabledStatus === "Disabled").length,
  };
}

export default function LeaveTypeFilters({ types, search, onSearchChange, filter, onFilterChange }) {
  const counts = filterCounts(types);
  const filters = [
    { id: "all",      label: "All" },
    { id: "released", label: "Released" },
    { id: "draft",    label: "Draft" },
    { id: "disabled", label: "Disabled" },
  ];

  return (
    <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
      <style>{`
        .lt-filter-chip { transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.1s ease; }
        .lt-filter-chip:hover { transform: translateY(-1px); }
      `}</style>
      <TextField
        size="small" placeholder="Search leave types..." value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        sx={{ minWidth: 240, background: C.card }}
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
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              className="lt-filter-chip"
              onClick={() => onFilterChange(f.id)}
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
    </div>
  );
}
