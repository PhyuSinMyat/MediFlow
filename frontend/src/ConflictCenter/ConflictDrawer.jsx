import { useState, useEffect } from "react";
import { Box, Drawer, IconButton, Stack, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ConflictSummary from "./ConflictSummary.jsx";
import RootCauseAnalysis from "./RootCauseAnalysis.jsx";
import OperationalImpact from "./OperationalImpact.jsx";
import SmartRecommendations from "./SmartRecommendations.jsx";
import DecisionExplanationPanel from "./DecisionExplanationPanel.jsx";
import ReplacementCandidates from "./ReplacementCandidates.jsx";
import ResolutionSimulator from "./ResolutionSimulator.jsx";
import ConflictTimeline from "./ConflictTimeline.jsx";
import QuickActions from "./QuickActions.jsx";
import { useConflictRecommendations } from "./useConflictRecommendations.js";
import { useConflictActions } from "./useConflictActions.js";

export default function ConflictDrawer({ conflict, allConflicts, onClose, onChanged }) {
  const open = Boolean(conflict);
  const [selectedStaffId, setSelectedStaffId] = useState(null);
  const { candidates, loading: candidatesLoading } = useConflictRecommendations(conflict?.id);
  const { resolve, reopen, busyId } = useConflictActions(() => { onChanged?.(); });

  useEffect(() => { setSelectedStaffId(null); }, [conflict?.id]);

  async function handleResolve(id, action, staffId) {
    const res = await resolve(id, action, staffId);
    if (res) onClose();
  }
  async function handleAssign(staffId) {
    setSelectedStaffId(staffId);
    const res = await resolve(conflict.id, defaultAssignAction(conflict), staffId);
    if (res) onClose();
  }
  async function handleReopen(id) {
    await reopen(id);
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
            <OperationalImpact conflict={conflict} />
            <SmartRecommendations
              conflict={conflict} candidates={candidates} loading={candidatesLoading}
              selectedStaffId={selectedStaffId} onSelect={setSelectedStaffId}
            />
            {candidates.length > 0 && (
              <DecisionExplanationPanel
                conflict={conflict} candidates={candidates} allConflicts={allConflicts} selectedStaffId={selectedStaffId}
              />
            )}
            <ReplacementCandidates
              candidates={candidates} loading={candidatesLoading}
              selectedStaffId={selectedStaffId} onSelect={setSelectedStaffId}
              onAssign={handleAssign} busy={busyId === conflict.id}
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

// Which action the "Assign" button on a Replacement Candidate card should
// use — the one staffId-accepting action each type's resolver supports for
// a direct pick (see conflictResolutionService.ACTIONS_BY_TYPE); Quick
// Actions above offers the rest (swap_staff, etc.) explicitly.
function defaultAssignAction(conflict) {
  switch (conflict.type) {
    case "Understaffed Crew": return "assign_candidate";
    case "Skill Mismatch": return "replace";
    default: return "assign_replacement";
  }
}
