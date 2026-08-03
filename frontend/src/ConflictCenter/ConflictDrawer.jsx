import { useState, useEffect } from "react";
import { Box, Drawer, IconButton, Stack, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ConflictSummary from "./ConflictSummary.jsx";
import RootCauseAnalysis from "./RootCauseAnalysis.jsx";
import ResolutionPrecedent from "./ResolutionPrecedent.jsx";
import OperationalImpact from "./OperationalImpact.jsx";
import SmartRecommendations from "./SmartRecommendations.jsx";
import ResolutionSimulator from "./ResolutionSimulator.jsx";
import ConflictTimeline from "./ConflictTimeline.jsx";
import QuickActions from "./QuickActions.jsx";
import { useConflictRecommendations } from "./useConflictRecommendations.js";
import { useConflictActions } from "./useConflictActions.js";
import { defaultAssignAction } from "./conflictUiUtils.js";

export default function ConflictDrawer({ conflict, allConflicts, onClose, onChanged }) {
  const open = Boolean(conflict);
  const [selectedStaffId, setSelectedStaffId] = useState(null);
  // Which of an Overtime Breach's several worked days (conflict.meta.
  // workedDays) to reassign — only meaningful for that type; every other
  // conflict ignores it. Defaults to the same latestDate the backend
  // already falls back to when nothing's been explicitly picked.
  const [selectedDate, setSelectedDate] = useState(null);
  const [dismissedIds, setDismissedIds] = useState([]);
  const { candidates: allCandidates, loading: candidatesLoading } = useConflictRecommendations(conflict?.id);
  const candidates = allCandidates.filter((c) => !dismissedIds.includes(c.staffId));
  const { resolve, reopen, busyId } = useConflictActions(() => { onChanged?.(); });

  useEffect(() => {
    setSelectedStaffId(null);
    setDismissedIds([]);
    setSelectedDate(conflict?.meta?.latestDate || null);
  }, [conflict?.id]);

  async function handleResolve(id, action, staffId) {
    const res = await resolve(id, action, staffId, selectedDate);
    if (res) onClose();
  }
  async function handleAssign(staffId) {
    setSelectedStaffId(staffId);
    const res = await resolve(conflict.id, defaultAssignAction(conflict), staffId, selectedDate);
    if (res) onClose();
  }
  async function handleReopen(id) {
    await reopen(id);
  }
  function handleDismiss(staffId) {
    setDismissedIds((prev) => [...prev, staffId]);
    if (selectedStaffId === staffId) setSelectedStaffId(null);
  }

  return (
    <Drawer
      anchor="right" open={open} onClose={onClose}
      slotProps={{ backdrop: { sx: { backgroundColor: "rgba(0,0,0,0.4)" } }, paper: { sx: { width: { xs: "100%", sm: 500 } } } }}
    >
      <Box sx={{ p: 3, height: "100%", overflowY: "auto", bgcolor: "background.default" }}>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }} mb={2}>
          <Typography fontWeight={700} fontSize={16}>Conflict Details</Typography>
          <IconButton size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
        </Stack>

        {conflict && (
          <Stack spacing={2}>
            <ConflictSummary conflict={conflict} />
            <RootCauseAnalysis conflict={conflict} />
            <ResolutionPrecedent conflict={conflict} />
            <OperationalImpact conflict={conflict} />
            <SmartRecommendations
              conflict={conflict} candidates={candidates} allConflicts={allConflicts} loading={candidatesLoading}
              selectedStaffId={selectedStaffId} onSelect={setSelectedStaffId}
              selectedDate={selectedDate} onSelectDate={setSelectedDate}
              onApply={handleAssign} onDismiss={handleDismiss} busy={busyId === conflict.id}
            />
            <ResolutionSimulator conflict={conflict} allConflicts={allConflicts} selectedStaffId={selectedStaffId} />
            <ConflictTimeline conflict={conflict} />
            <QuickActions
              conflict={conflict} selectedStaffId={selectedStaffId} busyId={busyId}
              onResolve={handleResolve} onReopen={handleReopen}
            />
          </Stack>
        )}
      </Box>
    </Drawer>
  );
}
