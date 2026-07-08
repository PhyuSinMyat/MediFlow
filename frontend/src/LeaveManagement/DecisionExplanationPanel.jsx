import { Card, CardContent, Stack, Typography } from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import { C } from "../theme.js";

// Every line below reads a real, already-computed field from
// leaveImpactService.js — same "never an invented number" rule
// RecommendationCard's score breakdown follows. This panel doesn't
// replace RecommendationCard's prose reasons or RiskAssessment's warning
// list; it's the pass/fail checklist form of the same underlying data, for
// a Director (or a presentation audience) skimming "is this actually safe
// to approve" at a glance.
function buildChecks(impact) {
  const checks = [];

  if (impact.coverage) {
    const { coveragePctAfter, daysUnderstaffedAfter } = impact.coverage;
    checks.push({
      pass: daysUnderstaffedAfter === 0,
      label: impact.ambulance
        ? `Ambulance ${impact.ambulance} remains covered on every affected day (${coveragePctAfter}% coverage after approval)`
        : `Coverage remains at ${coveragePctAfter}% after approval`,
    });
  }

  const candidates = impact.replacementSuggestions?.candidates;
  if (candidates) {
    const availableNow = candidates.filter((c) => c.availableNow).length;
    checks.push({
      pass: availableNow > 0,
      label: availableNow > 0
        ? `${availableNow} qualified same-role replacement${availableNow === 1 ? "" : "s"} available`
        : "No qualified same-role replacement is currently available",
    });
  }

  if (typeof impact.overtimeSafe === "boolean") {
    checks.push({
      pass: impact.overtimeSafe,
      label: impact.overtimeSafe
        ? "No covering staff member would exceed the weekly hour limit"
        : "A covering staff member would exceed the weekly hour limit",
    });
  }

  if (impact.warnings) {
    const highSeverity = impact.warnings.filter((w) => w.severity === "High").length;
    checks.push({
      pass: highSeverity === 0,
      label: highSeverity === 0
        ? "No additional high-severity conflicts are introduced"
        : `${highSeverity} additional high-severity conflict${highSeverity === 1 ? "" : "s"} introduced`,
    });
  }

  if (impact.mcVerification) {
    checks.push({
      pass: impact.mcVerification.status !== "flagged",
      label: impact.mcVerification.status === "flagged"
        ? "Medical certificate is flagged for manual review"
        : "Medical certificate is not flagged for review",
    });
  }

  return checks;
}

export default function DecisionExplanationPanel({ impact }) {
  const checks = buildChecks(impact);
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
