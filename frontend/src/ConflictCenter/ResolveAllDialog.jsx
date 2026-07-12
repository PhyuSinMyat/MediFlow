import { useEffect, useState } from "react";
import {
  Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, IconButton, LinearProgress, Stack, Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import FileDownloadIcon from "@mui/icons-material/FileDownload";
import http from "../http.js";
import { showToast } from "../toast.js";
import { severityColor, downloadCsv } from "./conflictUiUtils.js";

// Picks a default action per conflict using the REAL allowed-actions list
// from GET /:id/actions (never a client-side re-hardcoding of
// conflictResolutionService.ACTIONS_BY_TYPE) — preferring whichever action
// each type's resolver can execute without a Director having pre-picked a
// staff member (auto_resolve/auto_balance/replace all self-pick via
// rankCandidates or the first free same-role staff member server-side; see
// conflictResolutionService.js). Understaffed Crew has no such action — its
// two staffId-requiring actions mean a top candidate must be fetched first.
function preferredAction(conflict, allowed) {
  if (!allowed.length) return null;
  if (conflict.type === "Overtime Breach") {
    return conflict.meta?.patternBased
      ? (allowed.includes("override") ? "override" : allowed[0])
      : (allowed.includes("auto_balance") ? "auto_balance" : allowed[0]);
  }
  if (allowed.includes("auto_resolve")) return "auto_resolve";
  if (allowed.includes("replace")) return "replace";
  return allowed[0];
}

async function planFor(conflict) {
  const [{ actions }, candidates] = await Promise.all([
    http.get(`/api/conflicts/${conflict.id}/actions`),
    http.get(`/api/conflicts/${conflict.id}/recommendations`),
  ]);
  const allowed = actions || [];

  // Fetched regardless of action/type, purely so the CSV summary can show
  // what Smart Recommendations suggested next to what actually got applied
  // — auto_resolve/auto_balance/replace re-rank and self-pick their own
  // candidate fresh at resolve time (see conflictResolutionService.js), so
  // for those this is a PREDICTION for the audit trail, not necessarily the
  // literal staffId sent.
  const top = Array.isArray(candidates) && candidates.length ? candidates[0] : null;
  const suggestion = top
    ? `${top.name} (${top.score}% match${top.available ? "" : ` — ${top.unavailableReason || "not available"}`})`
    : "No candidate ranked";

  if (conflict.type === "Understaffed Crew" && allowed.includes("assign_candidate")) {
    if (top) return { action: "assign_candidate", staffId: top.staffId, label: `Assign ${top.name} (${top.score}% match)`, suggestion };
  } else {
    const action = preferredAction(conflict, allowed);
    if (action === "override") return { action, label: "Override — accept as-is (no schedule change)", suggestion };
    if (action) return { action, label: `${action.replace(/_/g, " ")} (auto-picks the best free replacement)`, suggestion };
  }

  // No real fix available (nobody free to assign, or no automated action
  // exists for this type/variant at all). Falling back to Ignore lets
  // Resolve All still clear it from the open-conflict count — but this is a
  // deliberate, logged acknowledgement of the gap ("Ignored" in
  // ConflictHistory/Decision History), never a fabricated fix, which is why
  // it's tagged isFallback so the caller can leave it unchecked by default
  // rather than silently bulk-accepting real operational risk.
  if (allowed.includes("ignore")) {
    return { action: "ignore", label: "No automated fix available — Ignore (acknowledge and accept as-is)", suggestion, isFallback: true };
  }
  return { action: null, label: "No automated resolution for this conflict — resolve manually", suggestion };
}

const RESOLVE_ALL_CSV_COLUMNS = [
  { label: "Conflict ID", value: (r) => r.id },
  { label: "Type", value: (r) => r.type },
  { label: "Staff", value: (r) => r.staff },
  { label: "Ambulance", value: (r) => r.ambulance || "" },
  { label: "Date", value: (r) => r.date },
  { label: "Severity", value: (r) => r.severity },
  { label: "Smart Suggestion", value: (r) => r.suggestion || "" },
  { label: "Actual Choice", value: (r) => r.message || "" },
  { label: "Status", value: (r) => (r.ok ? "Resolved" : "Failed") },
  { label: "Readiness Before", value: (r) => (r.outcome?.readiness ? `${r.outcome.readiness.before}%` : "") },
  { label: "Readiness After", value: (r) => (r.outcome?.readiness ? `${r.outcome.readiness.after}%` : "") },
];

export default function ResolveAllDialog({ open, onClose, conflicts, onResolved, readinessScore }) {
  const [plans, setPlans] = useState(null); // { [conflictId]: { action, staffId?, label, suggestion } }
  const [checked, setChecked] = useState({});
  const [planning, setPlanning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [progress, setProgress] = useState([]); // grows live during applying, for the readiness ticker
  const [results, setResults] = useState(null); // [{ id, type, staff, ambulance, date, severity, suggestion, ok, message, outcome }] once applied
  // Readiness Score the instant "Apply Approved" was clicked — compared
  // live against the current `readinessScore` prop (which the parent
  // refetches after every single resolution below) so this dialog can show
  // it climbing in real time, not just the background panels behind it.
  const [readinessStart, setReadinessStart] = useState(null);

  // Deliberately depends on `open` alone, NOT `conflicts` — the parent's
  // `conflicts` prop (openConflicts = conflicts.filter(...) in
  // ConflictCommandCenter) is a brand-new array reference on every render,
  // and now that onResolved refetches after each individual resolution
  // below, the parent re-renders mid-batch. Re-running this whole planning
  // pass (2 HTTP calls per remaining conflict) every time that happens would
  // fire a redundant request storm DURING applyApproved, competing with and
  // starving the very refetch that's supposed to show the Readiness Score
  // climbing live. The reviewed list is a snapshot of what was open the
  // moment the dialog was opened — it should stay frozen while open, not
  // mutate itself out from under an in-progress review or apply.
  useEffect(() => {
    if (!open) { setPlans(null); setResults(null); setProgress([]); setReadinessStart(null); return; }
    setPlanning(true);
    Promise.all(conflicts.map(async (c) => [c.id, await planFor(c)]))
      .then((entries) => {
        const map = Object.fromEntries(entries);
        setPlans(map);
        // Real fixes are pre-approved by default; the Ignore fallback for
        // conflicts with no real fix is NOT — accepting a genuine
        // operational risk (e.g. an ambulance with nobody free to crew it)
        // needs the Director to deliberately tick that box, never a bulk
        // default that silently waves it through.
        setChecked(Object.fromEntries(entries.map(([id, plan]) => [id, Boolean(plan.action) && !plan.isFallback])));
      })
      .finally(() => setPlanning(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Applies every approved conflict ONE AT A TIME (not in parallel) and, for
  // "assign_candidate" (Understaffed Crew — the one action type that needs a
  // staff member picked client-side rather than self-picked by the resolver;
  // see planFor above), re-fetches the top candidate immediately before each
  // apply rather than reusing the staffId frozen when the dialog first
  // opened. Without this, two Understaffed Crew conflicts on the same day
  // whose #1 recommendation was the same free staff member would both apply
  // that same stale pick — double-booking that person across two ambulances
  // as a direct side effect of "Resolve All", instead of actually clearing
  // both gaps. Every other action type is safe to run in whatever order
  // since its resolver re-ranks/self-picks fresh at resolve time.
  //
  // onResolved fires after EVERY individual resolution, not once at the
  // end — the Readiness Score (dashboard.healthScore, shown live on the
  // Operational Readiness Panel/Command Center behind this dialog) is a
  // fresh GET /api/dashboard/summary computation that already subtracts
  // 2 points per open conflict, so refetching it after each one lets the
  // Director watch it climb in real time as the batch runs, instead of
  // jumping once at the very end.
  async function applyApproved() {
    setApplying(true);
    setProgress([]);
    setReadinessStart(readinessScore ?? null);
    const outcomes = [];

    for (const c of conflicts) {
      if (!checked[c.id] || !plans?.[c.id]?.action) continue;
      let plan = plans[c.id];

      if (plan.action === "assign_candidate") {
        plan = await planFor(c);
        if (!plan.action) {
          outcomes.push({
            id: c.id, type: c.type, staff: c.staff, ambulance: c.ambulance, date: c.date, severity: c.severity,
            suggestion: plan.suggestion, ok: false, message: "No candidate free anymore — resolve manually.", outcome: null,
          });
          setProgress([...outcomes]);
          continue;
        }
      }

      const res = await http.post(`/api/conflicts/${c.id}/resolve`, { action: plan.action, staffId: plan.staffId });
      const entry = res?.error
        ? { id: c.id, type: c.type, staff: c.staff, ambulance: c.ambulance, date: c.date, severity: c.severity, suggestion: plan.suggestion, ok: false, message: res.error, outcome: null }
        : { id: c.id, type: c.type, staff: c.staff, ambulance: c.ambulance, date: c.date, severity: c.severity, suggestion: plan.suggestion, ok: true, message: res.message || "Resolved.", outcome: res.outcome || null };
      outcomes.push(entry);
      setProgress([...outcomes]);
      // Awaited (useConflicts.fetchAll now returns its promise) so each
      // refresh actually lands before the next resolution starts — without
      // this, firing these fire-and-forget could let an earlier request's
      // response arrive after a later one and overwrite fresher state,
      // making the Readiness Score flicker backwards or appear stuck.
      await onResolved?.();
    }

    setApplying(false);
    setResults(outcomes);
    const succeeded = outcomes.filter((o) => o.ok).length;
    const failed = outcomes.length - succeeded;
    showToast(
      succeeded === 0
        ? `No conflicts were resolved — all ${outcomes.length} attempt(s) failed.`
        : `${succeeded} conflict(s) resolved${failed ? `, ${failed} failed` : ""}.`,
      succeeded === 0 ? "error" : failed ? "warning" : "success"
    );
    if (outcomes.length) downloadCsv(`resolve-all-summary-${new Date().toISOString().slice(0, 10)}.csv`, RESOLVE_ALL_CSV_COLUMNS, outcomes);
  }

  const approvedCount = Object.values(checked).filter(Boolean).length;

  function handleClose() {
    setResults(null);
    onClose();
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {results ? "Resolve All — Summary" : "Resolve All — Review Proposed Actions"}
        <IconButton size="small" onClick={handleClose}><CloseIcon fontSize="small" /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {planning && (
          <Stack sx={{ alignItems: "center", py: 4 }} spacing={1}>
            <CircularProgress size={24} />
            <Typography variant="caption" color="text.secondary">Working out the best action for each conflict…</Typography>
          </Stack>
        )}
        {!planning && !results && conflicts.length === 0 && (
          <Alert severity="success">No open conflicts to resolve.</Alert>
        )}
        {!planning && !applying && !results && plans && conflicts.length > 0 && (
          <Stack divider={<Divider />} spacing={0}>
            {conflicts.map((c) => {
              const plan = plans[c.id];
              return (
                <Stack key={c.id} direction="row" spacing={1.5} sx={{ alignItems: "flex-start", py: 1 }}>
                  <Checkbox
                    checked={Boolean(checked[c.id])} disabled={!plan?.action}
                    onChange={(e) => setChecked((prev) => ({ ...prev, [c.id]: e.target.checked }))}
                    sx={{ mt: -0.5 }}
                  />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Typography fontWeight={700} fontSize={13}>{c.type}</Typography>
                      <Typography variant="caption" sx={{ color: severityColor(c.severity), fontWeight: 700 }}>{c.severity}</Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary" display="block">
                      {c.staff}{c.ambulance ? ` · ${c.ambulance}` : ""} · {c.date}
                    </Typography>
                    <Typography
                      variant="body2" fontSize={12.5}
                      sx={{ mt: 0.5, color: plan?.isFallback ? "warning.main" : plan?.action ? "text.primary" : "text.disabled", fontWeight: plan?.isFallback ? 700 : 400 }}
                    >
                      {plan?.isFallback ? "⚠ " : "→ "}{plan?.label}
                    </Typography>
                  </Box>
                </Stack>
              );
            })}
          </Stack>
        )}
        {applying && (
          <Stack spacing={1.5}>
            <ReadinessTicker start={readinessStart} current={readinessScore} live />
            <Box>
              <Stack direction="row" sx={{ justifyContent: "space-between", mb: 0.5 }}>
                <Typography variant="caption" color="text.secondary">Resolving…</Typography>
                <Typography variant="caption" color="text.secondary">{progress.length} of {approvedCount}</Typography>
              </Stack>
              <LinearProgress variant="determinate" value={approvedCount ? (100 * progress.length) / approvedCount : 0} />
            </Box>
            <Stack divider={<Divider />} spacing={0}>
              {progress.map((r) => (
                <Stack key={r.id} direction="row" spacing={1.5} sx={{ alignItems: "flex-start", py: 1 }}>
                  {r.ok
                    ? <CheckCircleIcon fontSize="small" sx={{ color: "success.main", mt: 0.25 }} />
                    : <CancelIcon fontSize="small" sx={{ color: "error.main", mt: 0.25 }} />}
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography fontWeight={700} fontSize={13}>{r.type} — {r.staff}</Typography>
                    <Typography variant="body2" fontSize={12.5} color={r.ok ? "text.primary" : "error.main"}>{r.message}</Typography>
                  </Box>
                </Stack>
              ))}
            </Stack>
          </Stack>
        )}
        {results && (
          <Stack spacing={1.5}>
            {(() => {
              const succeeded = results.filter((r) => r.ok).length;
              const failed = results.length - succeeded;
              const severity = succeeded === 0 ? "error" : failed ? "warning" : "success";
              return (
                <Alert severity={severity}>
                  {succeeded === 0
                    ? `No conflicts were resolved — all ${results.length} attempt(s) failed. Review the errors below.`
                    : <>{succeeded} of {results.length} conflict(s) resolved{failed ? `, ${failed} need manual attention` : ""}. The schedule has been updated automatically for every resolved conflict.</>}
                </Alert>
              );
            })()}
            <ReadinessTicker start={readinessStart} current={readinessScore} />
            <Stack divider={<Divider />} spacing={0}>
              {results.map((r) => (
                <Stack key={r.id} direction="row" spacing={1.5} sx={{ alignItems: "flex-start", py: 1 }}>
                  {r.ok
                    ? <CheckCircleIcon fontSize="small" sx={{ color: "success.main", mt: 0.25 }} />
                    : <CancelIcon fontSize="small" sx={{ color: "error.main", mt: 0.25 }} />}
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography fontWeight={700} fontSize={13}>{r.type} — {r.staff}</Typography>
                    <Typography variant="body2" fontSize={12.5} color={r.ok ? "text.primary" : "error.main"}>{r.message}</Typography>
                  </Box>
                </Stack>
              ))}
            </Stack>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {results ? (
          <>
            <Button
              startIcon={<FileDownloadIcon fontSize="small" />}
              onClick={() => downloadCsv(`resolve-all-summary-${new Date().toISOString().slice(0, 10)}.csv`, RESOLVE_ALL_CSV_COLUMNS, results)}
            >
              Download Summary (CSV)
            </Button>
            <Button variant="contained" onClick={handleClose}>Done</Button>
          </>
        ) : (
          <>
            <Button onClick={handleClose} disabled={applying}>Cancel</Button>
            <Button
              variant="contained" disabled={planning || applying || approvedCount === 0}
              onClick={applyApproved}
            >
              {applying ? "Applying…" : `Apply Approved (${approvedCount})`}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}

// Readiness Score (dashboard.healthScore) before this run started vs its
// current, live value — real numbers from GET /api/dashboard/summary, never
// simulated. `start` is null until Apply Approved is clicked (nothing to
// compare against yet); `current` may still equal `start` for the first
// instant after a resolution before the refetch lands.
function ReadinessTicker({ start, current, live }) {
  if (start === null || start === undefined || current === null || current === undefined) return null;
  const delta = current - start;
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
      <Typography variant="caption" color="text.secondary">Readiness Score:</Typography>
      <Typography fontWeight={800} fontSize={14}>{start}%</Typography>
      <Typography color="text.disabled">→</Typography>
      <Typography fontWeight={800} fontSize={14} sx={{ color: delta > 0 ? "success.main" : "text.primary" }}>{current}%</Typography>
      {delta > 0 && <Typography variant="caption" sx={{ color: "success.main", fontWeight: 700 }}>(+{delta})</Typography>}
      {live && <Typography variant="caption" color="text.secondary">— updating live</Typography>}
    </Stack>
  );
}
