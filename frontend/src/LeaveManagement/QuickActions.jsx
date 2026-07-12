import { useState } from "react";
import { Button, Card, CardContent, Stack, Tooltip, Typography } from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import HowToRegIcon from "@mui/icons-material/HowToReg";
import http from "../http.js";
import { showToast } from "../toast.js";

// Quick Actions — every button here calls an endpoint that already exists
// and already drives the real approve/reject/roster-edit side effects
// (WhatsApp notify, roster sync, conflict rescan). Nothing here duplicates
// or reimplements that logic.
export default function QuickActions({ impact, selectedStaffId, onDecided, onReject }) {
  const [busy, setBusy] = useState(false);
  const pending = impact.status === "pending";
  const coveragePending = impact.status === "approved" && impact.coverageStatus === "pending";
  // Every affected working day, not just currently-uncovered ones — a
  // Director must always be able to (re)assign a cover, including
  // overriding whoever is already assigned (e.g. a stale pick from before
  // manual assignment existed, or simply changing their mind).
  const assignableDates = (impact.shiftBreakdown || [])
    .filter((d) => d.resultingStatus !== "not-applicable")
    .map((d) => d.date);

  async function approve() {
    setBusy(true);
    const res = await http.post(`/api/leave/approve/${impact.requestId}`);
    setBusy(false);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Leave request approved.", "success");
    onDecided?.();
  }

  async function confirmCoverage() {
    setBusy(true);
    const res = await http.post(`/api/leave/${impact.requestId}/coverage`);
    setBusy(false);
    if (res?.error) { showToast(res.error, "error"); return; }
    showToast(res.message || "Coverage marked as arranged.", "success");
    onDecided?.();
  }

  async function assignReplacement() {
    if (!selectedStaffId || assignableDates.length === 0) return;
    setBusy(true);
    for (const date of assignableDates) {
      const [year, month] = date.split("-").map(Number);
      const res = await http.put("/api/rota/shift", {
        year, month, role: impact.staff.role, date, slot: impact.slot, staffId: selectedStaffId,
      });
      if (res?.error) { showToast(res.error, "error"); setBusy(false); return; }
    }
    setBusy(false);
    showToast("Replacement assigned for the affected day(s).", "success");
    onDecided?.();
  }

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography fontWeight={700} fontSize={13.5} mb={1.5}>Quick Actions</Typography>
        <Stack spacing={1}>
          {pending ? (
            <>
              <Button variant="contained" color="success" startIcon={<CheckCircleIcon />} disabled={busy} onClick={approve}>
                Approve Leave
              </Button>
              <Button variant="outlined" color="error" startIcon={<CancelIcon />} disabled={busy} onClick={onReject}>
                Reject Leave
              </Button>
            </>
          ) : coveragePending ? (
            <Button variant="contained" color="info" startIcon={<HowToRegIcon />} disabled={busy} onClick={confirmCoverage}>
              Mark Coverage Arranged
            </Button>
          ) : (
            <Typography variant="body2" color="text.secondary">
              This request has already been {impact.status}
              {impact.status === "approved" && impact.coverageStatus === "arranged" ? " — coverage arranged" : ""}.
            </Typography>
          )}

          <Tooltip
            title={
              !impact.scheduleFound ? "Generate this month's schedule first"
              : assignableDates.length === 0 ? "This leave request doesn't affect any rostered working day"
              : !selectedStaffId ? "Select a replacement from the Smart Replacement Suggestions above"
              : ""
            }
          >
            <span>
              <Button
                fullWidth variant="outlined" startIcon={<GroupAddIcon />}
                disabled={busy || !selectedStaffId || assignableDates.length === 0}
                onClick={assignReplacement}
              >
                Assign / Override Replacement
              </Button>
            </span>
          </Tooltip>
        </Stack>
      </CardContent>
    </Card>
  );
}
