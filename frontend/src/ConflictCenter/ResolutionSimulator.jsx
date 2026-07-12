import { Box, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import { C } from "../theme.js";
import { projected, projectedRelatedConflicts } from "./conflictUiUtils.js";

export default function ResolutionSimulator({ conflict, allConflicts, selectedStaffId }) {
  const resolved = Boolean(selectedStaffId);
  const p = projected(conflict, resolved);

  const remainingRisks = allConflicts.filter(
    (c) => c.id !== conflict.id && c.status === "open" &&
      ((c.staff && c.staff === conflict.staff) || (c.ambulance && conflict.ambulance && c.ambulance === conflict.ambulance))
  );
  const related = projectedRelatedConflicts(remainingRisks.length, resolved);

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={0.25}>Resolution Simulator</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} mb={1.5}>
          {resolved ? "Previewing the outcome if you apply the selected candidate below." : "Select a candidate above to preview the outcome before confirming."}
        </Typography>

        <Stack direction="row" spacing={2} sx={{ alignItems: "center", justifyContent: "center", mb: 2 }}>
          <Metric label={`${p.metric} — Now`} value={p.before} />
          <ArrowForwardIcon sx={{ color: "text.disabled" }} />
          <Metric label={`${p.metric} — After`} value={p.after} color={resolved ? C.green : C.muted} />
        </Stack>

        <Stack direction="row" spacing={2} sx={{ alignItems: "center", justifyContent: "center", mb: 2 }}>
          <Metric label={`${related.metric} — Now`} value={related.before} />
          <ArrowForwardIcon sx={{ color: "text.disabled" }} />
          <Metric label={`${related.metric} — After`} value={related.after} color={resolved ? C.green : C.muted} />
        </Stack>

        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", mb: 1 }}>
          <Typography variant="caption" color="text.secondary">Conflict Status</Typography>
          <Chip size="small" label={resolved ? "Would resolve" : "Open"} sx={{ bgcolor: resolved ? `${C.green}22` : `${C.blue}22`, color: resolved ? C.green : C.blue, fontWeight: 700 }} />
        </Stack>

        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.5 }}>Remaining Risks</Typography>
          {remainingRisks.length === 0 ? (
            <Typography variant="body2" fontSize={12.5} sx={{ color: C.green }}>None — no other open conflicts share this staff member or ambulance.</Typography>
          ) : (
            <Stack spacing={0.5}>
              {remainingRisks.map((r) => (
                <Typography key={r.id} variant="body2" fontSize={12} color="text.secondary">• {r.type} — {r.staff}{r.ambulance ? ` (${r.ambulance})` : ""}</Typography>
              ))}
            </Stack>
          )}
        </Box>
      </CardContent>
    </Card>
  );
}

function Metric({ label, value, color }) {
  return (
    <Box sx={{ textAlign: "center" }}>
      <Typography variant="h6" fontWeight={800} sx={{ color: color || "text.primary" }}>{value}</Typography>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
    </Box>
  );
}
