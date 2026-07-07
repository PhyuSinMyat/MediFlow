import { Box, Card, CardContent, LinearProgress, Stack, Tooltip, Typography } from "@mui/material";
import { riskColor } from "./leaveUiUtils.js";

// Coverage Comparison — before/after bars plus a day-by-day grid. Pure MUI
// primitives (LinearProgress + Box grid) — no charting library was added,
// since only @mui/material + @mui/icons-material + emotion were approved.
export default function CoverageComparison({ impact }) {
  const c = impact.coverage;
  if (!c) return null;

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={1.5}>Coverage Comparison</Typography>

        <Bar label={`Before — ${c.coveragePctBefore}%`} value={c.coveragePctBefore} color="primary" />
        <Bar label={`After — ${c.coveragePctAfter}%`} value={c.coveragePctAfter} color={riskColorMui(impact.risk?.level)} sx={{ mt: 1.5 }} />

        {impact.shiftBreakdown?.length > 0 && (
          <>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} mt={2} mb={0.75}>
              Per-day outcome
            </Typography>
            <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
              {impact.shiftBreakdown.map((d) => (
                <Tooltip
                  key={d.date}
                  title={`${d.date} (${d.day}) — ${cellLabel(d)}`}
                >
                  <Box
                    sx={{
                      width: 30, height: 30, borderRadius: 1.5,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 10.5, fontWeight: 700, color: "#fff",
                      bgcolor: cellColor(d),
                    }}
                  >
                    {d.date.slice(8, 10)}
                  </Box>
                </Tooltip>
              ))}
            </Stack>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function riskColorMui(level) {
  if (level === "Green") return "success";
  if (level === "Yellow") return "warning";
  if (level === "Orange") return "warning";
  if (level === "Red") return "error";
  return "primary";
}

function cellColor(d) {
  if (d.resultingStatus === "not-applicable") return "#d1d5db";
  if (d.resultingStatus === "covered") return riskColor("Green");
  if (d.resultingStatus === "understaffed-partial") return riskColor("Orange");
  return riskColor("Red");
}

function cellLabel(d) {
  if (d.resultingStatus === "not-applicable") return "not a working day for this slot";
  if (d.resultingStatus === "covered") return `covered by ${d.coverName}`;
  if (d.resultingStatus === "understaffed-partial") return `understaffed — ${d.otherRole} still on shift, no ${d.role} cover found`;
  return "understaffed — no crew on this ambulance";
}

function Bar({ label, value, color, sx }) {
  return (
    <Box sx={sx}>
      <Stack direction="row" sx={{ justifyContent: "space-between" }} mb={0.5}>
        <Typography variant="caption" color="text.secondary">{label}</Typography>
      </Stack>
      <LinearProgress variant="determinate" value={value} color={color} />
    </Box>
  );
}
