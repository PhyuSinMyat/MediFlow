import { Box, Card, CardContent, Chip, LinearProgress, Stack, Typography } from "@mui/material";
import { severityColor } from "./conflictUiUtils.js";

// Operational Impact Analysis — reuses conflictInsightService.operationalImpact
// verbatim (affected ambulances/roles, risk = the real severity field, and a
// coverage % that ONLY appears for Understaffed Crew, the one hazard class
// where "coverage" genuinely means something: one of the two required roles
// is missing). Every other type shows a category-appropriate service-impact
// sentence instead of a forced, meaningless percentage.
export default function OperationalImpact({ conflict }) {
  const impact = conflict.insight?.operationalImpact;
  if (!impact) return null;
  const riskColor = severityColor(impact.riskLevel);

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={1.5}>Operational Impact Analysis</Typography>

        {impact.coveragePct !== null ? (
          <Box mb={1.75}>
            <Stack direction="row" sx={{ justifyContent: "space-between" }} mb={0.5}>
              <Typography variant="caption" color="text.secondary">Coverage before conflict</Typography>
              <Typography variant="caption" fontWeight={700}>100%</Typography>
            </Stack>
            <LinearProgress variant="determinate" value={100} sx={{ mb: 1, height: 6 }} />
            <Stack direction="row" sx={{ justifyContent: "space-between" }} mb={0.5}>
              <Typography variant="caption" color="text.secondary">Coverage now (with conflict open)</Typography>
              <Typography variant="caption" fontWeight={700} sx={{ color: riskColor }}>{impact.coveragePct}%</Typography>
            </Stack>
            <LinearProgress variant="determinate" value={impact.coveragePct} sx={{ height: 6, "& .MuiLinearProgress-bar": { bgcolor: riskColor } }} />
          </Box>
        ) : null}

        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mb: 1.5 }}>
          {impact.affectedAmbulances.map((a) => <Chip key={a} size="small" label={a} variant="outlined" />)}
          {impact.affectedRoles.map((r) => <Chip key={r} size="small" label={r} variant="outlined" color="primary" />)}
        </Stack>

        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }} mb={1}>
          <Typography variant="caption" color="text.secondary">Predicted Operational Risk</Typography>
          <Chip size="small" label={impact.riskLevel} sx={{ bgcolor: `${riskColor}22`, color: riskColor, fontWeight: 700 }} />
        </Stack>

        <Typography variant="body2" fontSize={12.5} color="text.secondary">{impact.serviceImpactText}</Typography>
      </CardContent>
    </Card>
  );
}
