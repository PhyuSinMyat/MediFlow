import { useMemo, useState } from "react";
import {
  Box, Chip, IconButton, InputAdornment, Menu, MenuItem, Checkbox, ListItemText, Paper, Stack,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TableSortLabel,
  TextField, Tooltip, Typography, ToggleButton, ToggleButtonGroup,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import ViewColumnIcon from "@mui/icons-material/ViewColumn";
import VisibilityIcon from "@mui/icons-material/Visibility";
import DeleteOutlineIcon from "@mui/icons-material/Delete";
import FileDownloadIcon from "@mui/icons-material/FileDownload";
import http from "../http.js";
import { showToast } from "../toast.js";
import { severityColor, statusColor, relativeTime, downloadCsv } from "./conflictUiUtils.js";

const CSV_COLUMNS = [
  { label: "Conflict ID", value: (c) => c.id },
  { label: "Severity", value: (c) => c.severity },
  { label: "Type", value: (c) => c.type },
  { label: "Staff", value: (c) => c.staff },
  { label: "Staff Type", value: (c) => c.staffType || "" },
  { label: "Ambulance", value: (c) => c.ambulance || "" },
  { label: "Date", value: (c) => c.date },
  { label: "Detected", value: (c) => new Date(c.detectedAt).toLocaleString() },
  { label: "Status", value: (c) => c.status },
  { label: "SLA Breached", value: (c) => (c.sla?.breached ? "Yes" : "No") },
  { label: "Resolution", value: (c) => c.resolutionAction || "" },
  // Populated just before export (see exportCsv below) from POST
  // /api/conflicts/recommendations/summary — the same Smart Recommendation
  // Engine top pick the drawer shows, so the CSV reflects real ranked
  // candidates rather than leaving Directors to open every conflict
  // individually to see who'd be recommended.
  { label: "Top Recommendation", value: (c) => (c.topRecommendation ? `${c.topRecommendation.name} (${c.topRecommendation.score}% match)` : "") },
];

const COLUMNS = [
  { key: "id", label: "Conflict ID", sortable: true },
  { key: "severity", label: "Severity", sortable: true },
  { key: "type", label: "Conflict Type", sortable: true },
  { key: "staff", label: "Employee", sortable: true },
  { key: "staffType", label: "Staff Type", sortable: true },
  { key: "ambulance", label: "Assigned Ambulance", sortable: true },
  { key: "shift", label: "Affected Shift", sortable: false },
  { key: "detectedAt", label: "Detected", sortable: true },
  { key: "impact", label: "Operational Impact", sortable: false },
  { key: "status", label: "Status", sortable: true },
  { key: "actions", label: "Actions", sortable: false },
];
const DEFAULT_VISIBLE = Object.fromEntries(COLUMNS.map((c) => [c.key, true]));

function cellValue(c, key) {
  switch (key) {
    case "id": return c.id;
    case "severity": return c.severity;
    case "type": return c.type;
    case "staff": return c.staff;
    case "staffType": return c.staffType || "";
    case "ambulance": return c.ambulance || "";
    case "detectedAt": return new Date(c.detectedAt).getTime();
    case "status": return c.status;
    default: return "";
  }
}

// Professional, filterable/sortable conflict grid, built on plain MUI Table
// primitives rather than @mui/x-data-grid — this project deliberately keeps
// its MUI footprint to material+icons+emotion (see LeaveManagement's
// dependency choices). Every row matching the current filters renders in one
// scrollable, sticky-header table (no pagination) — a Director scanning for
// a specific staff member or ambulance shouldn't have to click through pages
// to find it, whether there are 10 conflicts open or 100.
export default function ConflictTable({ conflicts, onView, onDelete }) {
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("open");
  const [sortBy, setSortBy] = useState("priorityRank");
  const [sortDir, setSortDir] = useState("asc");
  const [visible, setVisible] = useState(DEFAULT_VISIBLE);
  const [colMenuAnchor, setColMenuAnchor] = useState(null);
  const [exporting, setExporting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conflicts.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (severityFilter !== "all" && c.severity !== severityFilter) return false;
      if (!q) return true;
      return [c.id, c.type, c.staff, c.ambulance, c.staffType].some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [conflicts, search, severityFilter, statusFilter]);

  const sorted = useMemo(() => {
    const rows = [...filtered];
    rows.sort((a, b) => {
      const av = sortBy === "priorityRank" ? a.priorityRank : cellValue(a, sortBy);
      const bv = sortBy === "priorityRank" ? b.priorityRank : cellValue(b, sortBy);
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortDir === "asc" ? cmp : -cmp;
    });
    return rows;
  }, [filtered, sortBy, sortDir]);

  function toggleSort(key) {
    if (sortBy === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortBy(key); setSortDir("asc"); }
  }

  // Fetches each exported conflict's top Smart Recommendation in one batch
  // request (see conflictController.recommendationsSummary) before building
  // the CSV, so the export carries real ranked-candidate data instead of
  // requiring the Director to open every row's drawer first.
  async function exportCsv() {
    setExporting(true);
    try {
      const summary = await http.post("/api/conflicts/recommendations/summary", { ids: sorted.map((c) => c.id) });
      if (summary?.error) { showToast(summary.error, "error"); return; }
      const rows = sorted.map((c) => ({ ...c, topRecommendation: summary?.[c.id] || null }));
      downloadCsv(`conflicts-${new Date().toISOString().slice(0, 10)}.csv`, CSV_COLUMNS, rows);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Paper variant="outlined" sx={{ borderRadius: 3 }}>
      <Stack direction="row" spacing={1.5} sx={{ p: 2, alignItems: "center", flexWrap: "wrap" }} useFlexGap>
        <TextField
          size="small" placeholder="Search conflicts…" value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: 220 }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
        />
        <ToggleButtonGroup size="small" exclusive value={statusFilter} onChange={(e, v) => v && setStatusFilter(v)}>
          <ToggleButton value="open">Open</ToggleButton>
          <ToggleButton value="resolved">Resolved</ToggleButton>
          <ToggleButton value="all">All</ToggleButton>
        </ToggleButtonGroup>
        <ToggleButtonGroup size="small" exclusive value={severityFilter} onChange={(e, v) => v && setSeverityFilter(v)}>
          <ToggleButton value="all">Any severity</ToggleButton>
          <ToggleButton value="High">High</ToggleButton>
          <ToggleButton value="Medium">Medium</ToggleButton>
          <ToggleButton value="Low">Low</ToggleButton>
        </ToggleButtonGroup>
        <Typography variant="caption" color="text.secondary">{sorted.length} conflict{sorted.length === 1 ? "" : "s"}</Typography>
        <Box sx={{ flex: 1 }} />
        <Tooltip title="Export the current filtered view as CSV, including each conflict's top Smart Recommendation">
          <span>
            <IconButton size="small" disabled={sorted.length === 0 || exporting} onClick={exportCsv}>
              <FileDownloadIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Show/hide columns">
          <IconButton size="small" onClick={(e) => setColMenuAnchor(e.currentTarget)}><ViewColumnIcon fontSize="small" /></IconButton>
        </Tooltip>
        <Menu anchorEl={colMenuAnchor} open={Boolean(colMenuAnchor)} onClose={() => setColMenuAnchor(null)}>
          {COLUMNS.filter((c) => c.key !== "actions").map((c) => (
            <MenuItem key={c.key} dense onClick={() => setVisible((v) => ({ ...v, [c.key]: !v[c.key] }))}>
              <Checkbox size="small" checked={visible[c.key]} />
              <ListItemText primary={c.label} />
            </MenuItem>
          ))}
        </Menu>
      </Stack>

      <TableContainer sx={{ maxHeight: "75vh", overflowX: "auto" }}>
        <Table stickyHeader size="small">
          <TableHead>
            <TableRow>
              {COLUMNS.filter((c) => visible[c.key]).map((c) => (
                <TableCell key={c.key}>
                  {c.sortable ? (
                    <TableSortLabel active={sortBy === c.key} direction={sortBy === c.key ? sortDir : "asc"} onClick={() => toggleSort(c.key)}>
                      {c.label}
                    </TableSortLabel>
                  ) : c.label}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {sorted.map((c) => (
              <TableRow key={c.id} hover sx={{ cursor: "pointer" }} onClick={() => onView(c)}>
                {visible.id && <TableCell><Typography variant="body2" fontFamily="monospace" fontSize={11.5}>{c.id}</Typography></TableCell>}
                {visible.severity && (
                  <TableCell>
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", flexWrap: "wrap" }} useFlexGap>
                      <Chip size="small" label={c.severity} sx={{ bgcolor: `${severityColor(c.severity)}22`, color: severityColor(c.severity), fontWeight: 700 }} />
                      {c.sla?.breached && (
                        <Tooltip title={`Open ${c.sla.ageHours}h — past the ${c.sla.thresholdHours}h SLA for ${c.severity} severity`}>
                          <Chip size="small" label="SLA Breach" color="error" variant="outlined" sx={{ fontWeight: 700 }} />
                        </Tooltip>
                      )}
                    </Stack>
                  </TableCell>
                )}
                {visible.type && <TableCell>{c.type}</TableCell>}
                {visible.staff && <TableCell>{c.staff}</TableCell>}
                {visible.staffType && <TableCell>{c.staffType || "—"}</TableCell>}
                {visible.ambulance && <TableCell>{c.ambulance || "—"}</TableCell>}
                {visible.shift && (
                  <TableCell>
                    <Tooltip title={<>{c.shift1}<br />{c.shift2}</>}>
                      <Typography variant="body2" fontSize={12} noWrap sx={{ maxWidth: 200 }}>{c.shift1}</Typography>
                    </Tooltip>
                  </TableCell>
                )}
                {visible.detectedAt && (
                  <TableCell>
                    <Tooltip title={new Date(c.detectedAt).toLocaleString()}>
                      <Typography variant="body2" fontSize={12}>{relativeTime(c.detectedAt)}</Typography>
                    </Tooltip>
                  </TableCell>
                )}
                {visible.impact && (
                  <TableCell>
                    <Tooltip title={c.insight?.operationalImpact?.serviceImpactText || ""}>
                      <Typography variant="body2" fontSize={12} noWrap sx={{ maxWidth: 240 }}>
                        {c.insight?.operationalImpact?.serviceImpactText || "—"}
                      </Typography>
                    </Tooltip>
                  </TableCell>
                )}
                {visible.status && (
                  <TableCell>
                    <Chip size="small" label={c.status} sx={{ bgcolor: `${statusColor(c.status)}22`, color: statusColor(c.status), fontWeight: 700 }} />
                  </TableCell>
                )}
                {visible.actions && (
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Tooltip title="View details">
                      <IconButton size="small" onClick={() => onView(c)}><VisibilityIcon fontSize="small" /></IconButton>
                    </Tooltip>
                    <Tooltip title="Delete this conflict record">
                      <IconButton size="small" onClick={() => { if (confirm(`Delete conflict ${c.id}?`)) onDelete(c.id); }}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {sorted.length === 0 && (
              <TableRow>
                <TableCell colSpan={COLUMNS.filter((c) => visible[c.key]).length}>
                  <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>No conflicts match the current filters.</Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}
