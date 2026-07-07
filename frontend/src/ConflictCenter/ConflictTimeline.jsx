import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { C } from "../theme.js";

// Only 3 real, timestamped stages exist anywhere in the data model
// (detectedAt, implicit "still open", resolvedAt/resolvedBy/resolutionAction)
// — no "AI Analysis Complete" or "Manager Approval" timestamp is ever
// recorded, so this timeline shows exactly what's real rather than the
// 6-stage version a fully-automated pipeline might have.
export default function ConflictTimeline({ conflict }) {
  const isResolved = conflict.status === "resolved";
  const stages = [
    { label: "Conflict Detected", at: conflict.detectedAt, done: true },
    { label: "Open — Awaiting Director Review", at: null, done: true, current: !isResolved },
    {
      label: isResolved ? `Resolved (${conflict.resolutionAction?.replace(/_/g, " ") || "action"})` : "Resolved",
      at: conflict.resolvedAt, done: isResolved, current: isResolved,
    },
  ];

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={1.5}>Conflict Timeline</Typography>
        <Stack spacing={0}>
          {stages.map((s, i) => (
            <Stack key={i} direction="row" spacing={1.5}>
              <Stack sx={{ alignItems: "center" }}>
                <Box sx={{
                  width: 12, height: 12, borderRadius: "50%", flexShrink: 0, mt: 0.3,
                  bgcolor: s.done ? (s.current ? C.indigo : C.green) : "transparent",
                  border: `2px solid ${s.done ? (s.current ? C.indigo : C.green) : C.border}`,
                }} />
                {i < stages.length - 1 && <Box sx={{ width: 2, flex: 1, minHeight: 24, bgcolor: stages[i + 1].done ? C.green : C.border }} />}
              </Stack>
              <Box sx={{ pb: 2.5 }}>
                <Typography variant="body2" fontWeight={s.current ? 700 : 400} sx={{ color: s.done ? "text.primary" : "text.disabled" }}>
                  {s.label}
                </Typography>
                {s.at && <Typography variant="caption" color="text.secondary">{new Date(s.at).toLocaleString()}</Typography>}
              </Box>
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
