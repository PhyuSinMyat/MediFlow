import { useState } from "react";
import { Box, Button, Chip, Card, CardContent, Collapse, FormControl, IconButton, InputLabel, LinearProgress, MenuItem, Popover, Radio, Select, Stack, Typography } from "@mui/material";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import CloseIcon from "@mui/icons-material/Close";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { C } from "../theme.js";
import { severityColor, buildChecks, projected, projectedRelatedConflicts, estimatedResolutionTime } from "./conflictUiUtils.js";

// Deliberately named "Smart", not "AI" — same convention as
// LeaveManagement/RecommendationCard.jsx: this ranks real candidates via
// recommendationService.rankCandidates' deterministic weighted scorer
// (availability/role-match/workload-balance/rest/emergency-history), never
// a generative model, so it's never labeled as one.
export default function SmartRecommendations({
  conflict, candidates, allConflicts, loading, selectedStaffId, onSelect,
  selectedDate, onSelectDate, onApply, onDismiss, busy,
}) {
  const [open, setOpen] = useState({}); // staffId -> "why" | "preview" | null
  const [infoAnchor, setInfoAnchor] = useState(null); // { el, candidate } | null
  // Which candidate's Apply button was actually clicked — `busy` alone only
  // says "this conflict has something in flight", so every candidate's
  // button greyed out identically with no way to tell which one you'd
  // picked, same issue Quick Actions had.
  const [clickedStaffId, setClickedStaffId] = useState(null);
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
  // Overtime Breach is the only type where a single conflict spans several
  // real worked days (conflict.meta.workedDays, added alongside the
  // "Worked days this week" list in ConflictSummary) — only one of those
  // days actually needs reassigning to bring the week back under the
  // limit, so the Director picks which instead of it always being the
  // latest one.
  const workedDays = conflict.type === "Overtime Breach" ? conflict.meta?.workedDays : null;

  function toggle(staffId, panel) {
    setOpen((prev) => ({ ...prev, [staffId]: prev[staffId] === panel ? null : panel }));
  }

  async function applyCandidate(c) {
    if (busy) return; // one resolution in flight per conflict at a time
    if (!c.available) {
      const ok = confirm(`${c.name} is not currently available (${c.unavailableReason}). Assign them anyway as a manual override?`);
      if (!ok) return;
    }
    setClickedStaffId(c.staffId);
    await onApply(c.staffId);
    setClickedStaffId(null);
  }

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={0.25}>Smart Resolution Recommendations</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} mb={1.5}>
          Ranked by availability, role match, workload balance, rest, and emergency-response history — rule-weighted, not AI-generated.
        </Typography>

        {workedDays?.length > 1 && (
          <Box sx={{ mb: 2 }}>
            <FormControl size="small" fullWidth>
              <InputLabel id="ot-reassign-date-label">Reassign which day?</InputLabel>
              <Select
                labelId="ot-reassign-date-label" label="Reassign which day?"
                value={selectedDate || workedDays[workedDays.length - 1].date}
                onChange={(e) => onSelectDate(e.target.value)}
                renderValue={(value) => {
                  const d = workedDays.find((wd) => wd.date === value);
                  return d ? (
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Typography variant="body2" fontWeight={600}>{formatWorkedDay(d.date)}</Typography>
                      <Chip size="small" label={d.ambulance} variant="outlined" sx={{ height: 20, fontSize: 11 }} />
                    </Stack>
                  ) : value;
                }}
              >
                {workedDays.map((d, idx) => {
                  const isLatest = idx === workedDays.length - 1;
                  return (
                    <MenuItem key={d.date} value={d.date}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between", width: "100%" }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                          <Typography variant="body2" fontWeight={600}>{formatWorkedDay(d.date)}</Typography>
                          <Typography variant="caption" color="text.secondary">{d.role}</Typography>
                        </Stack>
                        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                          <Chip size="small" label={d.ambulance} variant="outlined" sx={{ height: 20, fontSize: 11 }} />
                          {isLatest && <Chip size="small" label="Latest" color="primary" sx={{ height: 20, fontSize: 10, fontWeight: 700 }} />}
                        </Stack>
                      </Stack>
                    </MenuItem>
                  );
                })}
              </Select>
            </FormControl>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5, ml: 0.5 }}>
              Only this day's shift moves — the rest of {conflict.staff}'s week is unaffected.
            </Typography>
          </Box>
        )}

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
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", cursor: "pointer" }} onClick={() => onSelect(c.staffId)}>
                      <Radio size="small" checked={selectedStaffId === c.staffId} sx={{ p: 0 }} />
                      <Typography fontWeight={700} fontSize={12.5}>Recommendation #{i + 1} — {c.name}</Typography>
                    </Stack>
                    <IconButton
                      aria-label={`${c.name}'s details`} sx={{ p: 0.5 }}
                      onClick={(e) => { e.stopPropagation(); setInfoAnchor({ el: e.currentTarget, candidate: c }); }}
                    >
                      <InfoOutlinedIcon sx={{ fontSize: 22, color: "text.secondary" }} />
                    </IconButton>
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
                    size="small" variant={c.available ? "contained" : "outlined"} color={c.available ? "primary" : "warning"}
                    disabled={busy && clickedStaffId === c.staffId}
                    onClick={() => applyCandidate(c)}
                    sx={busy && clickedStaffId === c.staffId ? { bgcolor: "action.disabledBackground", color: "text.disabled", borderColor: "action.disabled" } : undefined}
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

      <Popover
        open={Boolean(infoAnchor)} anchorEl={infoAnchor?.el} onClose={() => setInfoAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      >
        {infoAnchor && <EmployeeDetailCard candidate={infoAnchor.candidate} />}
      </Popover>
    </Card>
  );
}

// Full employee profile for a ranked candidate — everything rankCandidates
// already computed (weekly hours, rest, emergency-response history) plus
// the couple of plain Staff fields it wasn't otherwise exposing (phone,
// employment type), in one place instead of scattered across small chips.
function EmployeeDetailCard({ candidate: c }) {
  const rows = [
    ["Role", c.role],
    ["Employment Type", c.employmentType === "part-time" ? "Part-Time" : "Full-Time"],
    ["Phone", c.phone || "—"],
    ["Availability", c.available ? "Available" : c.unavailableReason || "Not available"],
    ["Hours This Week", `${c.weeklyHours}h`],
    ["Emergency Shifts Accepted", c.emergencyHistory ?? 0],
    ["Suitability Score", `${c.score}%`],
  ];
  return (
    <Box sx={{ p: 2, minWidth: 240 }}>
      <Typography fontWeight={700} fontSize={13.5} mb={1}>{c.name}</Typography>
      <Stack spacing={0.75}>
        {rows.map(([label, value]) => (
          <Stack key={label} direction="row" sx={{ justifyContent: "space-between" }} spacing={2}>
            <Typography variant="caption" color="text.secondary">{label}</Typography>
            <Typography variant="body2" fontSize={12.5}>{value}</Typography>
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}

function formatWorkedDay(dateStr) {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short" });
}

function Metric({ label, value, color }) {
  return (
    <Box sx={{ textAlign: "center" }}>
      <Typography variant="h6" fontWeight={800} sx={{ color: color || "text.primary" }}>{value}</Typography>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
    </Box>
  );
}
