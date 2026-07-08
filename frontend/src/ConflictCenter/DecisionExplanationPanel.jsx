import { Card, CardContent, Stack, Typography } from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import { C } from "../theme.js";

// Matches rotaConflictService.js's roster thresholds — duplicated here the
// same way ResolutionSimulator.jsx duplicates ROSTER_SHIFT_HOURS, since the
// frontend has no API for these constants directly.
const ROSTER_MAX_WEEKLY_HOURS = 50;
const ROSTER_MIN_REST_HOURS = 8;

// Every line below reads a real field already returned by
// recommendationService.rankCandidates or conflictInsightService — same
// "rule-weighted, not invented" convention as SmartRecommendations.jsx.
// Explains whichever candidate is currently selected, defaulting to the
// top-ranked one so the panel has something to say before the Director
// picks anyone.
function buildChecks(conflict, target, remainingRisks) {
  const checks = [];
  const impact = conflict.insight?.operationalImpact;

  if (impact && impact.coveragePct !== null && impact.coveragePct !== undefined) {
    const restoresFullCoverage = Boolean(target?.available);
    checks.push({
      pass: restoresFullCoverage,
      label: restoresFullCoverage
        ? `${impact.affectedAmbulances?.[0] || conflict.ambulance || "The ambulance"} would return to full crew coverage (100%)`
        : `No available candidate would restore full crew coverage yet`,
    });
  }

  if (target) {
    checks.push({
      pass: target.available,
      label: target.available ? `${target.name} is available now` : `${target.name} is not currently available`,
    });
    checks.push({
      pass: target.weeklyHours <= ROSTER_MAX_WEEKLY_HOURS,
      label: target.weeklyHours <= ROSTER_MAX_WEEKLY_HOURS
        ? `${target.name} would work ${target.weeklyHours}h this week (within the ${ROSTER_MAX_WEEKLY_HOURS}h limit)`
        : `${target.name} would exceed the ${ROSTER_MAX_WEEKLY_HOURS}h weekly limit (${target.weeklyHours}h)`,
    });
    if (target.restHours != null) {
      checks.push({
        pass: target.restHours >= ROSTER_MIN_REST_HOURS,
        label: target.restHours >= ROSTER_MIN_REST_HOURS
          ? `${target.name} would have ${target.restHours}h rest beforehand (at least ${ROSTER_MIN_REST_HOURS}h required)`
          : `${target.name} would have only ${target.restHours}h rest beforehand (under the ${ROSTER_MIN_REST_HOURS}h minimum)`,
      });
    }
  }

  checks.push({
    pass: remainingRisks.length === 0,
    label: remainingRisks.length === 0
      ? "No other open conflicts share this staff member or ambulance"
      : `${remainingRisks.length} other open conflict(s) share this staff member or ambulance`,
  });

  return checks;
}

export default function DecisionExplanationPanel({ conflict, candidates, allConflicts, selectedStaffId }) {
  const target = candidates?.find((c) => c.staffId === selectedStaffId) || candidates?.[0] || null;
  const remainingRisks = (allConflicts || []).filter(
    (c) => c.id !== conflict.id && c.status === "open" &&
      ((c.staff && c.staff === conflict.staff) || (c.ambulance && conflict.ambulance && c.ambulance === conflict.ambulance))
  );

  const checks = buildChecks(conflict, target, remainingRisks);
  if (!checks.length) return null;

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={1.25}>Why This Recommendation Was Generated</Typography>
        <Stack spacing={1}>
          {checks.map((chk, i) => (
            <Stack key={i} direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
              {chk.pass
                ? <CheckCircleIcon fontSize="small" sx={{ color: C.green, mt: "1px" }} />
                : <CancelIcon fontSize="small" sx={{ color: C.red, mt: "1px" }} />}
              <Typography variant="body2" fontSize={12.5} sx={{ color: chk.pass ? "text.primary" : C.red }}>
                {chk.label}
              </Typography>
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
