import { useState } from "react";
import { Box, CircularProgress, Drawer, IconButton, Stack, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useLeaveImpact } from "./useLeaveImpact.js";
import EmployeeSummaryCard from "./EmployeeSummaryCard.jsx";
import OperationalImpactCard from "./OperationalImpactCard.jsx";
import CoverageComparison from "./CoverageComparison.jsx";
import RiskAssessment from "./RiskAssessment.jsx";
import RecommendationCard from "./RecommendationCard.jsx";
import DecisionExplanationPanel from "./DecisionExplanationPanel.jsx";
import ReplacementSuggestions from "./ReplacementSuggestions.jsx";
import ScheduleImpact from "./ScheduleImpact.jsx";
import WorkflowTimeline from "./WorkflowTimeline.jsx";
import QuickActions from "./QuickActions.jsx";

// The Leave Decision Support drawer — the one place in the app that gets a
// slide-in transition (MUI's default Drawer behavior). Everything else in
// the app stays exactly as it was; see theme.js for why this is the only
// Material UI surface in an otherwise hand-rolled codebase.
export default function LeaveDecisionDrawer({ leaveId, onClose, onListRefresh, onOpenReject }) {
  const open = !!leaveId;
  const { data: impact, loading, error, refetch } = useLeaveImpact(leaveId, { open });
  const [selectedStaffId, setSelectedStaffId] = useState(null);

  function handleDecided() {
    refetch();
    onListRefresh?.();
  }

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        backdrop: { sx: { backgroundColor: "rgba(0,0,0,0.4)" } },
        paper: { sx: { width: { xs: "100%", sm: 480 } } },
      }}
    >
      <Box sx={{ p: 3, height: "100%", overflowY: "auto", bgcolor: "background.default" }}>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }} mb={2}>
          <Typography fontWeight={700} fontSize={16}>Leave Decision Support</Typography>
          <IconButton size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
        </Stack>

        {loading && !impact && (
          <Stack sx={{ alignItems: "center" }} py={6}><CircularProgress size={28} /></Stack>
        )}
        {error && <Typography color="error" fontSize={13}>{error}</Typography>}

        {impact && (
          <Stack spacing={2}>
            <EmployeeSummaryCard impact={impact} />
            {impact.coverage && <OperationalImpactCard impact={impact} />}
            {impact.recommendation && <RecommendationCard impact={impact} />}
            {impact.recommendation && <DecisionExplanationPanel impact={impact} />}
            {impact.coverage && <RiskAssessment impact={impact} />}
            {impact.coverage && <CoverageComparison impact={impact} />}
            {impact.replacementSuggestions && (
              <ReplacementSuggestions impact={impact} selectedStaffId={selectedStaffId} onSelect={setSelectedStaffId} />
            )}
            {impact.shiftBreakdown?.length > 0 && <ScheduleImpact impact={impact} />}
            <WorkflowTimeline impact={impact} />
            <QuickActions
              impact={impact}
              selectedStaffId={selectedStaffId}
              onDecided={handleDecided}
              onReject={() => onOpenReject?.(impact.requestId)}
            />
          </Stack>
        )}
      </Box>
    </Drawer>
  );
}
