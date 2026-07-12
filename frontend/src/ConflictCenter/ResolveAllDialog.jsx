import { useEffect, useState } from "react";
import {
  Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, IconButton, Stack, Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import http from "../http.js";
import { showToast } from "../toast.js";
import { severityColor } from "./conflictUiUtils.js";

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
  const { actions } = await http.get(`/api/conflicts/${conflict.id}/actions`);
  const allowed = actions || [];

  if (conflict.type === "Understaffed Crew" && allowed.includes("assign_candidate")) {
    const candidates = await http.get(`/api/conflicts/${conflict.id}/recommendations`);
    const top = Array.isArray(candidates) ? candidates[0] : null;
    if (!top) return { action: null, label: "No candidate available — resolve manually" };
    return { action: "assign_candidate", staffId: top.staffId, label: `Assign ${top.name} (${top.score}% match)` };
  }

  const action = preferredAction(conflict, allowed);
  if (!action) return { action: null, label: "No automated resolution for this conflict — resolve manually" };
  if (action === "override") return { action, label: "Override — accept as-is (no schedule change)" };
  return { action, label: `${action.replace(/_/g, " ")} (auto-picks the best free replacement)` };
}

export default function ResolveAllDialog({ open, onClose, conflicts, onResolved }) {
  const [plans, setPlans] = useState(null); // { [conflictId]: { action, staffId?, label } }
  const [checked, setChecked] = useState({});
  const [planning, setPlanning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [results, setResults] = useState(null); // [{ id, type, staff, ok, message }] once applied

  useEffect(() => {
    if (!open) { setPlans(null); setResults(null); return; }
    setPlanning(true);
    Promise.all(conflicts.map(async (c) => [c.id, await planFor(c)]))
      .then((entries) => {
        const map = Object.fromEntries(entries);
        setPlans(map);
        setChecked(Object.fromEntries(entries.map(([id, plan]) => [id, Boolean(plan.action)])));
      })
      .finally(() => setPlanning(false));
  }, [open, conflicts]);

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
  async function applyApproved() {
    setApplying(true);
    const outcomes = [];

    for (const c of conflicts) {
      if (!checked[c.id] || !plans?.[c.id]?.action) continue;
      let plan = plans[c.id];

      if (plan.action === "assign_candidate") {
        plan = await planFor(c);
        if (!plan.action) {
          outcomes.push({ id: c.id, type: c.type, staff: c.staff, ok: false, message: "No candidate free anymore — resolve manually." });
          continue;
        }
      }

      const res = await http.post(`/api/conflicts/${c.id}/resolve`, { action: plan.action, staffId: plan.staffId });
      if (res?.error) outcomes.push({ id: c.id, type: c.type, staff: c.staff, ok: false, message: res.error });
      else outcomes.push({ id: c.id, type: c.type, staff: c.staff, ok: true, message: res.message || "Resolved." });
    }

    setApplying(false);
    setResults(outcomes);
    const succeeded = outcomes.filter((o) => o.ok).length;
    const failed = outcomes.length - succeeded;
    showToast(`${succeeded} conflict(s) resolved${failed ? `, ${failed} failed` : ""}.`, failed ? "error" : "success");
    onResolved?.();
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
        {!planning && !results && plans && conflicts.length > 0 && (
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
                    <Typography variant="body2" fontSize={12.5} sx={{ mt: 0.5, color: plan?.action ? "text.primary" : "text.disabled" }}>
                      → {plan?.label}
                    </Typography>
                  </Box>
                </Stack>
              );
            })}
          </Stack>
        )}
        {results && (
          <Stack spacing={1.5}>
            <Alert severity={results.every((r) => r.ok) ? "success" : "warning"}>
              {results.filter((r) => r.ok).length} of {results.length} conflict(s) resolved
              {results.some((r) => !r.ok) ? `, ${results.filter((r) => !r.ok).length} need manual attention` : ""}.
              The schedule has been updated automatically for every resolved conflict.
            </Alert>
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
          <Button variant="contained" onClick={handleClose}>Done</Button>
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
