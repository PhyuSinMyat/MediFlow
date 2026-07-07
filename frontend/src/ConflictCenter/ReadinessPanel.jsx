import { Box, Card, CardContent, CircularProgress, LinearProgress, Skeleton, Stack, Typography } from "@mui/material";
import { C } from "../theme.js";

// Operational Readiness Panel — entirely reused data from
// GET /api/dashboard/summary (healthScore, ambulanceUtilisationPct,
// ambulanceCoverage, workforceAvailability), the same numbers the Director
// Dashboard tab already shows. No conflict-specific readiness math is
// recomputed here — this panel is a different visualization of the same
// real aggregate, not a second, competing calculation of it.
export default function ReadinessPanel({ dashboard, loading }) {
  if (loading && !dashboard) {
    return <Skeleton variant="rounded" height={220} sx={{ mb: 2.5 }} />;
  }
  if (!dashboard) return null;

  const coverage = dashboard.ambulanceCoverage || [];
  const fullyStaffed = coverage.filter((a) => a.status === "covered").length;
  const needsAttention = coverage.filter((a) => ["at-risk", "missing-driver", "missing-medic"].includes(a.status)).length;
  const deployable = coverage.filter((a) => !a.standby).length;

  return (
    <Card variant="outlined" sx={{ mb: 2.5 }}>
      <CardContent>
        <Typography fontWeight={700} fontSize={14} mb={2}>Operational Readiness Panel</Typography>
        <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
          <Gauge value={dashboard.healthScore} label="Readiness Score" sublabel={dashboard.healthBand} color={readinessColor(dashboard.healthScore)} />
          <Gauge value={dashboard.ambulanceUtilisationPct} label="Fleet Coverage" sublabel={`${dashboard.activeAmbulances}/${dashboard.ambulanceFleetSize} deployed`} color={C.indigo} />

          <Stack spacing={1} sx={{ minWidth: 200 }}>
            <Stack direction="row" sx={{ justifyContent: "space-between" }}>
              <Typography variant="body2" color="text.secondary">Fully Staffed Ambulances</Typography>
              <Typography fontWeight={700}>{fullyStaffed}/{deployable}</Typography>
            </Stack>
            <Stack direction="row" sx={{ justifyContent: "space-between" }}>
              <Typography variant="body2" color="text.secondary">Requiring Attention</Typography>
              <Typography fontWeight={700} sx={{ color: needsAttention ? C.orange : "inherit" }}>{needsAttention}</Typography>
            </Stack>
          </Stack>

          <Box sx={{ flex: "1 1 260px", minWidth: 220 }}>
            <Typography variant="body2" color="text.secondary" mb={0.75}>Current Workforce Availability</Typography>
            <Stack spacing={0.75}>
              {(dashboard.workforceAvailability || []).map((b) => (
                <Box key={b.key}>
                  <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                    <Typography variant="caption">{b.label}</Typography>
                    <Typography variant="caption" fontWeight={700}>{b.staff.length}</Typography>
                  </Stack>
                  <LinearProgress
                    variant="determinate"
                    value={dashboard.totalStaff ? (100 * b.staff.length) / dashboard.totalStaff : 0}
                    sx={{ height: 5 }}
                  />
                </Box>
              ))}
            </Stack>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

function readinessColor(score) {
  if (score >= 80) return C.green;
  if (score >= 60) return C.teal;
  if (score >= 40) return C.orange;
  return C.red;
}

function Gauge({ value, label, sublabel, color }) {
  return (
    <Box sx={{ position: "relative", display: "inline-flex", flexDirection: "column", alignItems: "center" }}>
      <Box sx={{ position: "relative", display: "inline-flex" }}>
        <CircularProgress variant="determinate" value={100} size={84} thickness={4} sx={{ color: `${color}22`, position: "absolute" }} />
        <CircularProgress variant="determinate" value={Math.max(0, Math.min(100, value ?? 0))} size={84} thickness={4} sx={{ color }} />
        <Box sx={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Typography fontWeight={800} fontSize={18} sx={{ color }}>{value ?? "—"}%</Typography>
        </Box>
      </Box>
      <Typography variant="caption" fontWeight={700} mt={1}>{label}</Typography>
      {sublabel && <Typography variant="caption" color="text.secondary">{sublabel}</Typography>}
    </Box>
  );
}
