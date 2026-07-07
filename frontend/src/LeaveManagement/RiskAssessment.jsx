import { Alert, AlertTitle, Box, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { riskColor } from "./leaveUiUtils.js";

const RISK_LABEL = {
  Green: "Low risk", Yellow: "Medium risk", Orange: "High risk", Red: "Critical risk",
};

// Operational Risk Assessment — the risk banner + every concrete warning
// leaveImpactService.js derived from real roster data (understaffed slots,
// overtime projections, flagged MC). No warning here is invented; each maps
// to a specific date/ambulance/reason.
export default function RiskAssessment({ impact }) {
  const level = impact.risk?.level;

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }} mb={impact.warnings?.length ? 2 : 0}>
          <Box sx={{ width: 12, height: 12, borderRadius: "50%", bgcolor: riskColor(level) }} />
          <Typography fontWeight={700} fontSize={14}>
            {level ? RISK_LABEL[level] || level : "Risk not computed"}
          </Typography>
          {level && <Chip size="small" label={level} sx={{ bgcolor: `${riskColor(level)}22`, color: riskColor(level), fontWeight: 700 }} />}
        </Stack>

        {impact.warnings?.length > 0 && (
          <Stack spacing={1}>
            {impact.warnings.map((w, i) => (
              <Alert key={i} icon={<WarningAmberIcon fontSize="small" />} severity={w.severity === "High" ? "error" : "warning"} variant="outlined">
                <AlertTitle sx={{ fontSize: 12, fontWeight: 700, mb: 0 }}>{w.severity} severity</AlertTitle>
                <Typography variant="body2" fontSize={12.5}>{w.message}</Typography>
              </Alert>
            ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
