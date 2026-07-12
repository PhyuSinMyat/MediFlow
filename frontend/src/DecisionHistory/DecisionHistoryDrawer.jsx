import { useState } from "react";
import { Box, Drawer, IconButton, LinearProgress, Stack, TablePagination, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DecisionFilters from "./DecisionFilters.jsx";
import DecisionTimelineItem from "./DecisionTimelineItem.jsx";
import { useDecisionHistory } from "./useDecisionHistory.js";

const DEFAULT_FILTERS = { type: "all", dateFrom: "", dateTo: "", employee: "", staffType: "all", status: "all" };

// Cross-module audit drawer — opened from both ConflictCenter.jsx and
// LeaveManagement.jsx, since decisions from either module land in the same
// GET /api/decisions feed. Relies on being mounted inside one of those
// components' existing <ThemeProvider theme={muiTheme}> (React context
// still flows through MUI's Drawer portal), so it doesn't need its own.
export default function DecisionHistoryDrawer({ open, onClose }) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const { decisions, total, loading, page, pageSize, setPage, setPageSize } = useDecisionHistory(filters, open);

  return (
    <Drawer
      anchor="right" open={open} onClose={onClose}
      slotProps={{ backdrop: { sx: { backgroundColor: "rgba(0,0,0,0.4)" } }, paper: { sx: { width: { xs: "100%", sm: 500 } } } }}
    >
      <Box sx={{ p: 3, height: "100%", overflowY: "auto", bgcolor: "background.default" }}>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }} mb={2}>
          <Typography fontWeight={700} fontSize={16}>Decision History</Typography>
          <IconButton size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
        </Stack>

        <DecisionFilters filters={filters} onChange={setFilters} />

        {loading && <LinearProgress sx={{ mb: 2 }} />}
        {!loading && decisions.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center", py: 4 }}>
            No decisions match the current filters.
          </Typography>
        )}

        <Stack spacing={0}>
          {decisions.map((d, i) => (
            <DecisionTimelineItem key={d.id} decision={d} isLast={i === decisions.length - 1} />
          ))}
        </Stack>

        {total > 0 && (
          <TablePagination
            component="div" count={total} page={page} onPageChange={(e, p) => setPage(p)}
            rowsPerPage={pageSize} onRowsPerPageChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}
            rowsPerPageOptions={[10, 25, 50, 100]}
          />
        )}
      </Box>
    </Drawer>
  );
}
