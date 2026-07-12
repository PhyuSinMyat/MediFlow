import { useState } from "react";
import { Box, Button, Chip, Card, CardContent, Collapse, IconButton, LinearProgress, Radio, Stack, Typography } from "@mui/material";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import CloseIcon from "@mui/icons-material/Close";
import { C } from "../theme.js";
import { severityColor, buildChecks, projected, projectedRelatedConflicts, estimatedResolutionTime } from "./conflictUiUtils.js";

// Deliberately named "Smart", not "AI" — same convention as
// LeaveManagement/RecommendationCard.jsx: this ranks real candidates via
// recommendationService.rankCandidates' deterministic weighted scorer
// (availability/role-match/workload-balance/rest/emergency-history), never
// a generative model, so it's never labeled as one.
export default function SmartRecommendations({
  conflict, candidates, allConflicts, loading, selectedStaffId, onSelect, onApply, onDismiss, busy,
}) {
  const [open, setOpen] = useState({}); // staffId -> "why" | "preview" | null
  const remainingRisks = (allConflicts || []).filter(
    (c) => c.id !== conflict.id && c.status === "open" &&
      ((c.staff && c.staff === conflict.staff) || (c.ambulance && conflict.ambulance && c.ambulance === conflict.ambulance))
  );
  const estTime = estimatedResolutionTime(conflict);
  // The backend only falls back to unavailable (near-miss) candidates when
  // NOBODY is free — so if every returned candidate is unavailable, that's
  // the whole list, not a mix (see recommendationService.rankCandidates'
  // includeUnavailable fallback).
  const allUnavailable = candidates.length > 0 && candidates.every((c) => !c.available);
  const canBroadcast = conflict.type === "Understaffed Crew";

  function toggle(staffId, panel) {
    setOpen((prev) => ({ ...prev, [staffId]: prev[staffId] === panel ? null : panel }));
  }

  function applyCandidate(c) {
    if (c.available) { onApply(c.staffId); return; }
    const ok = confirm(`${c.name} is not currently available (${c.unavailableReason}). Assign them anyway as a manual override?`);
    if (ok) onApply(c.staffId);
  }

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={0.25}>Smart Resolution Recommendations</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} mb={1.5}>
          Ranked by availability, role match, workload balance, rest, and emergency-response history — rule-weighted, not AI-generated.
        </Typography>

        {loading && <LinearProgress sx={{ my: 2 }} />}
        {!loading && candidates.length === 0 && (
          <Typography variant="body2" color="text.secondary">No staff members are registered for the role this conflict needs.</Typography>
        )}
        {!loading && allUnavailable && (
          <Typography variant="body2" fontSize={12.5} sx={{ color: C.yellow, mb: 1 }}>
            Nobody qualified is free right now — showing the closest matches below so you can still act as a manual override
            {canBroadcast ? ", or use Broadcast Shift in Quick Actions to reach every eligible staff member." : "."}
          </Typography>
        )}

        <Stack spacing={1}>
          {candidates.slice(0, 3).map((c, i) => {
            const checks = buildChecks(conflict, c, remainingRisks);
            const preview = projected(conflict, true);
            const relatedPreview = projectedRelatedConflicts(remainingRisks.length, true);
            const whyOpen = open[c.staffId] === "why";
            const previewOpen = open[c.staffId] === "preview";

            return (
              <Box
                key={c.staffId}
                sx={{
                  border: "1px solid", borderColor: selectedStaffId === c.staffId ? "primary.main" : "divider",
                  borderRadius: 2, p: 1.25, bgcolor: i === 0 ? "action.hover" : "transparent",
                }}
              >
                <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center", cursor: "pointer" }} onClick={() => onSelect(c.staffId)}>
                    <Radio size="small" checked={selectedStaffId === c.staffId} sx={{ p: 0 }} />
                    <Typography fontWeight={700} fontSize={12.5}>Recommendation #{i + 1} — {c.name}</Typography>
                  </Stack>
                  <Typography fontWeight={800} fontSize={12.5} color="primary.main">{c.score}% suitability</Typography>
                </Stack>

                <Stack direction="row" spacing={0.75} useFlexGap mt={0.75} sx={{ flexWrap: "wrap", alignItems: "center" }}>
                  <Chip
                    size="small" label={`Priority: ${conflict.severity}`}
                    sx={{ bgcolor: `${severityColor(conflict.severity)}22`, color: severityColor(conflict.severity), fontWeight: 700 }}
                  />
                  <Chip
                    size="small" label={c.available ? "Available" : c.unavailableReason || "Not available"}
                    sx={c.available ? undefined : { bgcolor: `${C.yellow}22`, color: C.yellow, fontWeight: 700 }}
                    color={c.available ? "success" : undefined} variant="outlined"
                  />
                  <Chip size="small" label="Role match" color="success" variant="outlined" />
                  <Chip size="small" label={`${c.weeklyHours}h this week`} variant="outlined" />
                  {c.restHours != null && <Chip size="small" label={`${c.restHours}h rest`} variant="outlined" />}
                </Stack>

                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                  Estimated resolution time: {estTime}
                </Typography>

                <Stack direction="row" spacing={1} mt={1}>
                  <Button
                    size="small" variant={c.available ? "contained" : "outlined"} color={c.available ? "primary" : "warning"} disabled={busy}
                    onClick={() => applyCandidate(c)}
                  >
                    {c.available ? "Apply Recommendation" : "Assign Anyway (Override)"}
                  </Button>
                  <Button
                    size="small" variant="outlined" endIcon={<ExpandMoreIcon sx={{ transform: previewOpen ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />}
                    onClick={() => toggle(c.staffId, "preview")}
                  >
                    Preview Changes
                  </Button>
                  <Button
                    size="small" variant="text" color="inherit" startIcon={<CloseIcon fontSize="small" />}
                    onClick={() => onDismiss(c.staffId)}
                  >
                    Dismiss
                  </Button>
                </Stack>

                <Collapse in={previewOpen} timeout="auto" unmountOnExit>
                  <Stack spacing={1} sx={{ mt: 1.5, py: 1.5, bgcolor: "background.default", borderRadius: 2 }}>
                    <Stack direction="row" spacing={2} sx={{ alignItems: "center", justifyContent: "center" }}>
                      <Metric label={`${preview.metric} — Now`} value={preview.before} />
                      <ArrowForwardIcon sx={{ color: "text.disabled" }} />
                      <Metric label={`${preview.metric} — After`} value={preview.after} color={C.green} />
                    </Stack>
                    <Stack direction="row" spacing={2} sx={{ alignItems: "center", justifyContent: "center" }}>
                      <Metric label={`${relatedPreview.metric} — Now`} value={relatedPreview.before} />
                      <ArrowForwardIcon sx={{ color: "text.disabled" }} />
                      <Metric label={`${relatedPreview.metric} — After`} value={relatedPreview.after} color={C.green} />
                    </Stack>
                  </Stack>
                </Collapse>

                <Box sx={{ mt: 1 }}>
                  <Typography
                    variant="caption" sx={{ cursor: "pointer", fontWeight: 600, color: "primary.main" }}
                    onClick={() => toggle(c.staffId, "why")}
                  >
                    {whyOpen ? "Hide explanation ▲" : "Why this recommendation? ▼"}
                  </Typography>
                  <Collapse in={whyOpen} timeout="auto" unmountOnExit>
                    <Stack spacing={0.75} mt={1}>
                      {checks.map((chk, idx) => (
                        <Stack key={idx} direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
                          {chk.pass
                            ? <CheckCircleIcon fontSize="small" sx={{ color: C.green, mt: "1px" }} />
                            : <CancelIcon fontSize="small" sx={{ color: C.red, mt: "1px" }} />}
                          <Typography variant="body2" fontSize={12} sx={{ color: chk.pass ? "text.primary" : C.red }}>
                            {chk.label}
                          </Typography>
                        </Stack>
                      ))}
                    </Stack>
                  </Collapse>
                </Box>
              </Box>
            );
          })}
        </Stack>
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
