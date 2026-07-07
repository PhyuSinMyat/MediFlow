import { Card, CardContent, Divider, Stack, Typography } from "@mui/material";
import LightbulbIcon from "@mui/icons-material/LightbulbOutlined";

// The "why" — a real, type-specific explanation (see
// conflictInsightService.rootCause on the backend) plus the exact
// shift1/shift2 evidence lines composed at detection time, never a guess.
export default function RootCauseAnalysis({ conflict }) {
  const rc = conflict.insight?.rootCause;
  if (!rc) return null;

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }} mb={1.5}>
          <LightbulbIcon fontSize="small" sx={{ color: "warning.main" }} />
          <Typography fontWeight={700} fontSize={13.5}>Root Cause Analysis</Typography>
        </Stack>
        <Typography variant="body2" fontSize={13} mb={rc.evidence?.length ? 1.5 : 0}>{rc.headline}</Typography>
        {rc.evidence?.length > 0 && (
          <>
            <Divider sx={{ mb: 1 }} />
            <Stack spacing={0.5}>
              {rc.evidence.map((line, i) => (
                <Typography key={i} variant="caption" color="text.secondary">• {line}</Typography>
              ))}
            </Stack>
          </>
        )}
      </CardContent>
    </Card>
  );
}
