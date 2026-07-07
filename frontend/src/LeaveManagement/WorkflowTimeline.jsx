import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import { relativeTime } from "./leaveUiUtils.js";

// Workflow Timeline — a manual vertical stepper (Stack/Box + two icons).
// @mui/lab's Timeline component was deliberately not added: it's a separate
// package outside the four approved dependencies, and a 3-step list needs
// nothing more than this.
export default function WorkflowTimeline({ impact }) {
  const steps = impact.timeline;
  if (!steps) return null;

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={1.5}>Workflow Timeline</Typography>
        <Stack spacing={1.5}>
          {steps.map((s, i) => {
            const done = !!s.at || (i === 0);
            return (
              <Stack key={s.stage} direction="row" spacing={1.25} sx={{ alignItems: "flex-start" }}>
                {done ? <CheckCircleIcon fontSize="small" color="success" /> : <RadioButtonUncheckedIcon fontSize="small" color="disabled" />}
                <Box>
                  <Typography fontWeight={700} fontSize={12.5}>{s.stage}</Typography>
                  {s.actor && <Typography variant="caption" color="text.secondary">{s.actor}</Typography>}
                  {s.at && <Typography variant="caption" color="text.disabled" sx={{ display: "block" }}>{relativeTime(s.at)}</Typography>}
                  {s.detail && <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>{s.detail}</Typography>}
                </Box>
              </Stack>
            );
          })}
        </Stack>
      </CardContent>
    </Card>
  );
}
