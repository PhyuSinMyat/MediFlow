import { useEffect, useState } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { Box, Button, Stack } from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import AddIcon from "@mui/icons-material/Add";
import HistoryIcon from "@mui/icons-material/History";
import { muiTheme } from "../theme.js";
import { useConflicts } from "./useConflicts.js";
import { useConflictActions } from "./useConflictActions.js";
import ConflictKpiRow from "./ConflictKpiRow.jsx";
import ConflictTrendChart from "./ConflictTrendChart.jsx";
import RecurringRiskPanel from "./RecurringRiskPanel.jsx";
import ReadinessPanel from "./ReadinessPanel.jsx";
import ConflictCommandCenter from "./ConflictCommandCenter.jsx";
import ConflictTable from "./ConflictTable.jsx";
import ConflictDrawer from "./ConflictDrawer.jsx";
import LogConflictDialog from "./LogConflictDialog.jsx";
import DecisionHistoryDrawer from "../DecisionHistory/DecisionHistoryDrawer.jsx";

// Conflict Intelligence Center — replaces App.jsx's old inline ConflictsTab
// body. Every number and action here is wired to existing backend logic
// (rotaConflictService/scheduleService detection, conflictResolutionService
// resolution, recommendationService ranking, dashboardController's
// ambulance-coverage/health-score aggregates) — this file and its
// ConflictCenter/ siblings are a new presentation layer on top of that, not
// a reimplementation of it.
export default function ConflictCenter({ initialSelectedId, onDeepLinkConsumed }) {
  const { conflicts, kpis, dashboard, loading, refetch } = useConflicts();
  const [selectedId, setSelectedId] = useState(null);
  const [logOpen, setLogOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const { scan, create, remove, busyId } = useConflictActions(refetch);

  // Global Workforce Search's "Resolve Conflict" quick action deep-links
  // here with a conflict id — open its drawer the same way clicking the
  // table row would, then tell the parent the deep link's been consumed so
  // navigating away and back doesn't reopen it.
  useEffect(() => {
    if (initialSelectedId) {
      setSelectedId(initialSelectedId);
      onDeepLinkConsumed?.();
    }
  }, [initialSelectedId, onDeepLinkConsumed]);

  // Looked up live from `conflicts` rather than a snapshot object, so if
  // the drawer stays open across a refetch (e.g. after Reopen) it shows the
  // current status instead of freezing on whatever it was when opened.
  const selected = selectedId ? conflicts.find((c) => c.id === selectedId) || null : null;

  return (
    <ThemeProvider theme={muiTheme}>
      <Box>
        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end", mb: 2 }}>
          <Button variant="text" startIcon={<HistoryIcon />} onClick={() => setHistoryOpen(true)}>
            Decision History
          </Button>
          <Button variant="outlined" startIcon={<RefreshIcon />} disabled={busyId === "scan"} onClick={() => scan()}>
            Run Auto-Detection
          </Button>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setLogOpen(true)}>
            Log Conflict
          </Button>
        </Stack>

        <ConflictKpiRow kpis={kpis} dashboard={dashboard} loading={loading} />
        <ConflictTrendChart conflicts={conflicts} />
        <RecurringRiskPanel />
        <ReadinessPanel dashboard={dashboard} loading={loading} />
        <ConflictCommandCenter conflicts={conflicts} kpis={kpis} dashboard={dashboard} loading={loading} onResolved={refetch} />

        <ConflictTable conflicts={conflicts} onView={(c) => setSelectedId(c.id)} onDelete={remove} />

        <ConflictDrawer
          conflict={selected} allConflicts={conflicts}
          onClose={() => setSelectedId(null)}
          onChanged={refetch}
        />

        <LogConflictDialog open={logOpen} onClose={() => setLogOpen(false)} onCreate={create} />
        <DecisionHistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} />
      </Box>
    </ThemeProvider>
  );
}
