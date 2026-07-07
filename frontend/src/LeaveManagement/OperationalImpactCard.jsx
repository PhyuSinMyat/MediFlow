import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import { C } from "../theme.js";

// Operational Impact Analysis — current coverage vs. coverage after
// approval, both computed server-side from the real Roster (see
// leaveImpactService.js). "After" is read from an actual manual assignment
// (row.subs), never a simulated guess — so it correctly sits at 0% until a
// Director has actually assigned a replacement, not the moment leave is
// approved. That's deliberate, not a bug: this card is a status readout,
// not a feasibility forecast (see RiskAssessment for that).
export default function OperationalImpactCard({ impact }) {
  const c = impact.coverage;
  if (!c) return null;

  const afterColor = pctColor(c.coveragePctAfter);
  const needsAssignment = c.daysUnderstaffedAfter > 0;

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={1.5}>Operational Impact Analysis</Typography>

        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }} mb={2}>
          <Metric label="Coverage Now" value={`${c.coveragePctBefore}%`} size="sm" />
          <ArrowForwardIcon sx={{ color: "text.disabled", fontSize: 18 }} />
          <Box sx={{ flex: 1, p: 1.25, borderRadius: 2, bgcolor: `${afterColor}0d`, border: "1px solid", borderColor: `${afterColor}33` }}>
            <Metric label="Coverage After Approval" value={`${c.coveragePctAfter}%`} color={afterColor} size="lg" />
          </Box>
        </Stack>

        <Stack direction="row" spacing={0} useFlexGap sx={{ flexWrap: "wrap", borderTop: "1px solid", borderColor: "divider", pt: 1.25 }}>
          <Stat label="Affected working day(s)" value={c.totalAffectedWorkingDays} />
          <Stat label="Needs replacement assigned" value={c.daysUnderstaffedAfter} valueColor={c.daysUnderstaffedAfter > 0 ? C.orange : undefined} />
          <Stat label="Coverage drop" value={`${c.coverageDropPct} pt`} />
        </Stack>

        {needsAssignment && (
          <Stack
            direction="row" spacing={1} sx={{ alignItems: "center", mt: 1.5, p: 1, borderRadius: 2, bgcolor: `${C.orange}0d` }}
          >
            <GroupAddIcon sx={{ fontSize: 16, color: C.orange }} />
            <Typography variant="caption" sx={{ color: C.orange, fontWeight: 600 }}>
              {c.daysUnderstaffedAfter} day{c.daysUnderstaffedAfter === 1 ? "" : "s"} still need{c.daysUnderstaffedAfter === 1 ? "s" : ""} a replacement assigned — see Smart Replacement Suggestions below.
            </Typography>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

function pctColor(pct) {
  if (pct >= 100) return C.green;
  if (pct >= 50) return C.orange;
  return C.red;
}

function Metric({ label, value, color, size }) {
  return (
    <Box sx={{ textAlign: size === "lg" ? "left" : "center" }}>
      <Typography variant={size === "lg" ? "h4" : "h6"} fontWeight={800} sx={{ color: color || "text.secondary", lineHeight: 1.1 }}>
        {value}
      </Typography>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
    </Box>
  );
}

function Stat({ label, value, valueColor }) {
  return (
    <Box sx={{ minWidth: 110, mb: 0.5 }}>
      <Typography fontWeight={700} fontSize={16} sx={{ color: valueColor }}>{value}</Typography>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
    </Box>
  );
}
