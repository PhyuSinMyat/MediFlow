import { useEffect, useState } from "react";
import { ThemeProvider } from "@mui/material/styles";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, IconButton, LinearProgress, Stack, Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import http from "../http.js";
import { showToast } from "../toast.js";
import { muiTheme, C } from "../theme.js";

// Constraint Validation Engine — runs before Publish Schedule instead of
// publishing blindly (GET /api/rota/validate, rosterValidationService.js).
// Every check here is read-only and re-derived from the same 5 hazard
// classes rotaConflictService.detectRosterConflicts already knows about,
// plus 2 slot-completeness checks that have no Conflict-type equivalent.
export default function ScheduleValidationDialog({ open, year, month, onClose, onPublished, onGoToConflicts }) {
  const [validation, setValidation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (!open) { setValidation(null); return; }
    setLoading(true);
    http.get(`/api/rota/validate?year=${year}&month=${month}`)
      .then((data) => setValidation(data))
      .finally(() => setLoading(false));
  }, [open, year, month]);

  async function doPublish(force) {
    setPublishing(true);
    const res = await http.post("/api/rota/publish", { year, month, force });
    setPublishing(false);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Schedule published.", "success");
    onPublished?.();
    onClose();
  }

  function publishAnyway() {
    if (!confirm(
      "Publish despite failing validation checks?\n\nStaff will see a schedule with unresolved issues " +
      "(e.g. an unassigned slot, a certification mismatch, or an overtime breach). This will be logged as an override."
    )) return;
    doPublish(true);
  }

  const failing = validation?.checks?.filter((c) => !c.pass) || [];

  return (
    <ThemeProvider theme={muiTheme}>
      <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          Schedule Validation
          <IconButton size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {loading && (
            <Stack sx={{ alignItems: "center", py: 4 }} spacing={1}>
              <CircularProgress size={24} />
              <Typography variant="caption" color="text.secondary">Checking the {month}/{year} schedule against every constraint…</Typography>
            </Stack>
          )}

          {!loading && validation?.blockedReason && (
            <Alert severity="warning">{validation.blockedReason}</Alert>
          )}

          {!loading && validation && !validation.blockedReason && (
            <Stack spacing={2}>
              <Box>
                <Stack direction="row" sx={{ justifyContent: "space-between", mb: 0.5 }}>
                  <Typography variant="caption" color="text.secondary">Validation Score</Typography>
                  <Typography variant="caption" fontWeight={700} sx={{ color: validation.readyToPublish ? C.green : C.red }}>
                    {validation.score}%
                  </Typography>
                </Stack>
                <LinearProgress
                  variant="determinate" value={validation.score}
                  sx={{ height: 6, "& .MuiLinearProgress-bar": { bgcolor: validation.readyToPublish ? C.green : C.red } }}
                />
              </Box>

              <Alert severity={validation.readyToPublish ? "success" : "error"}>
                {validation.readyToPublish
                  ? "All constraints pass — ready to publish."
                  : `Publishing blocked — ${failing.length} check(s) failing.`}
              </Alert>

              <Stack divider={<Divider />} spacing={0}>
                {validation.checks.map((chk) => (
                  <Stack key={chk.key} direction="row" spacing={1.5} sx={{ alignItems: "flex-start", py: 1 }}>
                    {chk.pass
                      ? <CheckCircleIcon fontSize="small" sx={{ color: C.green, mt: "1px" }} />
                      : <CancelIcon fontSize="small" sx={{ color: C.red, mt: "1px" }} />}
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography fontWeight={700} fontSize={13}>{chk.label}</Typography>
                      {!chk.pass && (
                        <>
                          <Typography variant="body2" fontSize={12.5} color="error.main">
                            {chk.failCount} issue{chk.failCount === 1 ? "" : "s"} found
                          </Typography>
                          {chk.failures.map((f, i) => (
                            <Typography key={i} variant="caption" color="text.secondary" display="block">
                              · {f.detail}
                            </Typography>
                          ))}
                          {chk.failCount > chk.failures.length && (
                            <Typography variant="caption" color="text.secondary" display="block">
                              · +{chk.failCount - chk.failures.length} more
                            </Typography>
                          )}
                        </>
                      )}
                    </Box>
                  </Stack>
                ))}
              </Stack>

              {!validation.readyToPublish && (
                <Alert severity="info">
                  Suggested fix: resolve these in Conflict Detection, or fix the assignment directly in the schedule grid, then re-run validation.
                </Alert>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={publishing}>Cancel</Button>
          {!loading && validation && !validation.readyToPublish && !validation.blockedReason && (
            <>
              {onGoToConflicts && (
                <Button onClick={() => { onClose(); onGoToConflicts(); }} disabled={publishing}>
                  Go to Conflict Resolution
                </Button>
              )}
              <Button variant="outlined" color="error" disabled={publishing} onClick={publishAnyway}>
                {publishing ? "Publishing…" : "Publish Anyway"}
              </Button>
            </>
          )}
          {!loading && validation?.readyToPublish && (
            <Button variant="contained" disabled={publishing} onClick={() => doPublish(false)}>
              {publishing ? "Publishing…" : "Publish"}
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </ThemeProvider>
  );
}
