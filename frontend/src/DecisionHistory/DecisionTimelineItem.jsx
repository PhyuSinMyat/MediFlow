import { useState } from "react";
import { Avatar, Box, Chip, Collapse, Stack, Typography } from "@mui/material";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import CampaignIcon from "@mui/icons-material/Campaign";
import PublishIcon from "@mui/icons-material/Publish";
import TuneIcon from "@mui/icons-material/Tune";
import { C } from "../theme.js";
import { relativeTime } from "../LeaveManagement/leaveUiUtils.js";
import { decisionTypeLabel, decisionTypeColor, impactColor } from "./decisionUiUtils.js";

const TYPE_ICON = {
  leave_approved: CheckCircleIcon,
  leave_rejected: CancelIcon,
  replacement_assigned: GroupAddIcon,
  conflict_resolved: CheckCircleIcon,
  schedule_published: PublishIcon,
  schedule_optimised: TuneIcon,
  manual_shift_swap: SwapHorizIcon,
  emergency_assignment: CampaignIcon,
};

// One hand-built activity-feed row per decision — same dot+connector
// convention as ConflictCenter/ConflictTimeline.jsx (no @mui/lab Timeline).
// Expands to the real before/after snapshot the backend recorded at the
// moment of the decision; rows with neither collapse to a plain summary
// line rather than showing an empty expandable section.
export default function DecisionTimelineItem({ decision, isLast }) {
  const [open, setOpen] = useState(false);
  const Icon = TYPE_ICON[decision.decisionType] || CheckCircleIcon;
  const color = decisionTypeColor(decision.decisionType);
  const hasDetail = Boolean(decision.before || decision.after);

  return (
    <Stack direction="row" spacing={1.5}>
      <Stack sx={{ alignItems: "center" }}>
        <Avatar sx={{ width: 28, height: 28, bgcolor: `${color}22`, color }}>
          <Icon fontSize="small" />
        </Avatar>
        {!isLast && <Box sx={{ width: 2, flex: 1, minHeight: 24, bgcolor: C.border, mt: 0.5 }} />}
      </Stack>

      <Box sx={{ pb: 2.5, flex: 1, minWidth: 0 }}>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <Typography fontWeight={700} fontSize={13}>{decisionTypeLabel(decision.decisionType)}</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap", ml: 1 }} title={new Date(decision.timestamp).toLocaleString()}>
            {relativeTime(decision.timestamp)}
          </Typography>
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
          {decision.decidedByRole === "Staff" ? "By" : decision.decidedByRole === "System" ? "System action —" : "Decided by"} {decision.decidedBy || "—"}
        </Typography>

        <Stack direction="row" spacing={0.75} useFlexGap mt={0.75} sx={{ flexWrap: "wrap" }}>
          {decision.affectedEmployee && (
            <Chip size="small" label={decision.staffType ? `${decision.affectedEmployee} (${decision.staffType})` : decision.affectedEmployee} variant="outlined" />
          )}
          {decision.affectedAmbulance && <Chip size="small" label={decision.affectedAmbulance} variant="outlined" />}
          {decision.status && (
            <Chip size="small" label={decision.status} sx={{ bgcolor: `${color}22`, color, fontWeight: 700 }} />
          )}
          {decision.operationalImpact && (
            <Chip
              size="small" label={`Impact: ${decision.operationalImpact}`}
              sx={{ bgcolor: `${impactColor(decision.operationalImpact)}22`, color: impactColor(decision.operationalImpact), fontWeight: 700 }}
            />
          )}
        </Stack>

        {decision.reason && (
          <Typography variant="body2" fontSize={12.5} sx={{ mt: 0.75 }}>{decision.reason}</Typography>
        )}

        {hasDetail && (
          <Typography
            variant="caption" sx={{ display: "block", mt: 0.5, cursor: "pointer", fontWeight: 600, color: "primary.main" }}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Hide before/after ▲" : "View before/after ▼"}
          </Typography>
        )}
        <Collapse in={open} timeout="auto" unmountOnExit>
          <Stack direction="row" spacing={2} sx={{ alignItems: "center", justifyContent: "center", mt: 1, py: 1.25, bgcolor: "background.default", borderRadius: 2 }}>
            <StateBlock label="Previous State" data={decision.before} />
            <ArrowForwardIcon sx={{ color: "text.disabled" }} />
            <StateBlock label="New State" data={decision.after} color={C.green} />
          </Stack>
        </Collapse>
      </Box>
    </Stack>
  );
}

function StateBlock({ label, data, color }) {
  const entries = data ? Object.entries(data) : [];
  return (
    <Box sx={{ textAlign: "center", minWidth: 0 }}>
      <Stack spacing={0.25}>
        {entries.length ? entries.map(([key, value]) => (
          <Typography key={key} fontWeight={800} fontSize={12.5} sx={{ color: color || "text.primary" }}>
            {String(value)}
          </Typography>
        )) : <Typography fontSize={13} color="text.disabled">—</Typography>}
      </Stack>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
    </Box>
  );
}
