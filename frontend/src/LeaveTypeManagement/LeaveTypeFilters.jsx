import { TextField, InputAdornment } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import { C } from "../theme.js";

const FILTERS = [
  { id: "all",      label: "All" },
  { id: "released", label: "Released" },
  { id: "draft",    label: "Draft" },
  { id: "disabled", label: "Disabled" },
];

export default function LeaveTypeFilters({ search, onSearchChange, filter, onFilterChange }) {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
      <TextField
        size="small" placeholder="Search leave types..." value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        sx={{ minWidth: 240, background: C.card }}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 18, color: C.muted }} /></InputAdornment> } }}
      />
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              onClick={() => onFilterChange(f.id)}
              style={{
                padding: "6px 14px", borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: "pointer",
                border: `1px solid ${active ? C.indigo : C.border}`,
                background: active ? `${C.indigo}12` : C.card,
                color: active ? C.indigo : C.sub,
              }}
            >
              {f.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
