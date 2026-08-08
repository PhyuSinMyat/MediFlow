import LeaveRequest from "../models/LeaveRequest.js";
import LeaveType from "../models/LeaveType.js";
import Staff, { ACTIVE_STAFF_FILTER } from "../models/Staff.js";
import Conflict from "../models/Conflict.js";
import { sendText, sendTemplate, notifyDirector } from "../services/whatsappService.js";
import { archiveSession } from "../services/botService.js";
import { parseLeaveDates } from "../../utils/rotaLeaveDates.js";
import { AMBULANCE_ID_REGEX } from "../../utils/leaveFieldRules.js";
import { syncApprovedLeaveIntoRoster } from "../services/rotaService.js";
import { detectRosterConflicts } from "../services/rotaConflictService.js";
import { emitUpdate } from "../services/realtimeService.js";
import { uploadToCloudinary } from "../services/mediaService.js";
import { verifyMedicalCertificate } from "../services/mcVerificationService.js";
import { computeLeaveImpact } from "../services/leaveImpactService.js";
import { logDecision, impactFromCoverageDrop } from "../services/decisionLogService.js";
import { computeLowBalanceAlerts, checkLeaveTypeLimit, checkNoOverlappingRequest, checkHasShiftOnDates } from "../services/leaveBalanceService.js";

// The instant leave is approved, push it into any Monthly Schedule that's
// already been generated for the covered dates — staff shouldn't have to
// wait for the Director to regenerate the month to see it. Also auto-resolves
// any "Double Booking" conflict this exact leave/slot had triggered, and
// re-scans in case the newly-freed slot creates an Understaffed Crew gap.
async function syncScheduleForApprovedLeave(record) {
  const staffList = await Staff.find(ACTIVE_STAFF_FILTER).lean();
  const norm = (p) => String(p).replace(/\D/g, "");
  const person = staffList.find((s) => norm(s.phone) === norm(record.phone));
  if (!person) return;

  const dates = parseLeaveDates(record.leaveDates);
  if (!dates.length) return;

  const touched = await syncApprovedLeaveIntoRoster({ staffId: person.id, role: person.role, dates });
  if (!touched.length) return;

  for (const { year, month, slot } of touched) {
    for (const date of dates) {
      await Conflict.findOneAndUpdate(
        { id: `AUTO-LC-${year}-${month}-${slot}-${date}-${person.role}`, status: "open" },
        { status: "resolved", resolvedAt: new Date() }
      );
    }
  }
  emitUpdate("conflicts:updated");

  const months = [...new Set(touched.map((t) => `${t.year}-${t.month}`))];
  for (const key of months) {
    const [year, month] = key.split("-").map(Number);
    await detectRosterConflicts(year, month).catch(() => {});
  }
}

// A pending request sitting unattended past this long is flagged the same
// way an aging Conflict is flagged past its SLA (conflictSlaService.js) —
// same "act on this soon" signal, applied to approval turnaround instead of
// conflict resolution.
const PENDING_ATTENTION_HOURS = 48;

// Minimum days' notice required for a planned Annual Leave request — see
// the exemption rationale in create() below.
const MIN_ANNUAL_LEAVE_NOTICE_DAYS = 3;

// Additive fields only — `pendingAgeHours`/`needsAttention` are null/false
// for anything not still pending, since there's no ongoing clock once a
// decision's been made.
function withPendingAge(record) {
  if (record.status !== "pending") return { ...record, pendingAgeHours: null, needsAttention: false };
  const ageHours = (Date.now() - new Date(record.submittedAt).getTime()) / (1000 * 60 * 60);
  return {
    ...record,
    pendingAgeHours: Math.round(ageHours * 10) / 10,
    needsAttention: ageHours > PENDING_ATTENTION_HOURS,
  };
}

// ?includeArchived=true opts into seeing archived (soft-deleted) records —
// they're read-only history, not part of the normal working list.
// `parsedDates` is additive — the Leave Calendar view needs each request's
// free-text leaveDates resolved into real "YYYY-MM-DD" days to place it on
// a month grid, and parseLeaveDates already exists for exactly this — no
// reason to duplicate that parsing logic in the frontend.
export async function list(req, res) {
  const filter = req.query?.includeArchived === "true" ? {} : { archived: { $ne: true } };
  // Newest submission first — matches the Director's Leave Requests table,
  // where the most recent request is what needs attention soonest.
  const records = await LeaveRequest.find(filter).sort({ submittedAt: -1 }).lean();
  res.json(records.map((r) => withPendingAge({ ...r, parsedDates: parseLeaveDates(r.leaveDates) })));
}

export async function listPending(req, res) {
  const records = await LeaveRequest.find({ status: "pending" }).lean();
  res.json(records.map(withPendingAge));
}

// GET /api/leave/low-balance-alerts?year= — every staff member at/under the
// Annual Leave low-balance threshold (leaveBalanceService.js). Director-only:
// this is a cross-staff view of everyone's leave balance, same reasoning
// conflictRoutes.js/searchRoutes.js already apply to similarly broad data.
export async function lowBalanceAlerts(req, res) {
  const year = Number(req.query?.year) || new Date().getFullYear();
  res.json(await computeLowBalanceAlerts(year));
}

// POST /api/leave — the web-portal counterpart to the WhatsApp bot's leave
// flow (botService.js STEPS). Identity (name/role/phone) comes from the
// logged-in account's own Staff record, never from user input, so there's
// no "name not in schedule" check to make here — the same field-format
// rules the bot enforces (ambulance ID, real parseable dates, MC required
// for Medical Leave) are shared via utils/leaveFieldRules.js.
export async function create(req, res) {
  const staffId = req.user?.staffId;
  const person = staffId && await Staff.findOne({ id: staffId }).lean();
  if (!person) return res.status(403).json({ error: "No staff record linked to this account." });

  const { leaveDates, ambulance, leaveType, mcDocumentBase64, mcDocumentMimeType } = req.body || {};

  if (!leaveDates?.trim() || !ambulance?.trim() || !leaveType)
    return res.status(400).json({ error: "Leave dates, ambulance ID and leave type are required." });
  // Only a currently "live" leave type (Released + Enabled, not soft-
  // deleted) can be used for a NEW submission — this doesn't affect any
  // request already submitted under a type that's since been disabled/
  // un-released/deleted, since existing LeaveRequest records just store the
  // plain leaveType string, not a live reference back to LeaveType.
  const leaveTypeRecord = await LeaveType.findOne({ name: leaveType, releaseStatus: "Released", enabledStatus: "Enabled", deletedAt: null }).lean();
  if (!leaveTypeRecord)
    return res.status(400).json({ error: "Invalid or currently unavailable leave type." });
  if (!AMBULANCE_ID_REGEX.test(ambulance.trim()))
    return res.status(400).json({ error: "Please enter the Ambulance ID in the format AMB-01 (AMB- followed by 2 digits)." });
  const parsedDates = parseLeaveDates(leaveDates);
  if (parsedDates.length === 0)
    return res.status(400).json({ error: "We couldn't understand that date format. Try e.g. 10 Jul 2026 or 10–12 Jul 2026." });

  const overlapCheck = await checkNoOverlappingRequest({ phone: person.phone, parsedDates });
  if (!overlapCheck.allowed) return res.status(400).json({ error: overlapCheck.error });

  const shiftCheck = await checkHasShiftOnDates({ phone: person.phone, parsedDates });
  if (!shiftCheck.allowed) return res.status(400).json({ error: shiftCheck.error });

  if (leaveTypeRecord.requiresDocument && !mcDocumentBase64)
    return res.status(400).json({ error: `A supporting document upload is required for ${leaveType}.` });

  // Annual Leave is planned time off, so it carries a minimum-notice policy
  // like any real HR system — Medical (illness), Emergency, and Unpaid
  // leave are all inherently short-notice by nature and stay exempt.
  if (leaveType === "Annual Leave") {
    const earliest = [...parsedDates].sort()[0];
    const noticeDays = Math.floor((new Date(`${earliest}T00:00:00`) - new Date(new Date().toDateString())) / (1000 * 60 * 60 * 24));
    if (noticeDays < MIN_ANNUAL_LEAVE_NOTICE_DAYS) {
      return res.status(400).json({
        error: `Annual Leave requests need at least ${MIN_ANNUAL_LEAVE_NOTICE_DAYS} days' notice — ${earliest} is only ${Math.max(0, noticeDays)} day(s) away.`,
      });
    }
  }

  const limitCheck = await checkLeaveTypeLimit({ phone: person.phone, leaveType, parsedDates });
  if (!limitCheck.allowed) return res.status(400).json({ error: limitCheck.error });

  let mcDocument = "N/A";
  let mcVerification = { status: "not-applicable", reason: null };
  if (mcDocumentBase64) {
    try {
      const buffer = Buffer.from(mcDocumentBase64, "base64");
      mcDocument = await uploadToCloudinary(buffer, mcDocumentMimeType || "image/jpeg");
      mcVerification = await verifyMedicalCertificate(mcDocument, mcDocumentMimeType || "image/jpeg");
    } catch (err) {
      console.error("❌ Web MC upload error:", err.message);
      mcDocument = "[Document uploaded — storage unavailable]";
      mcVerification = { status: "unverified", reason: "Upload failed — needs manual review." };
    }
  }

  const record = {
    id:          `LR-${Date.now()}`,
    phone:       String(person.phone).replace(/\D/g, ""),
    fullName:    person.name,
    role:        person.role,
    leaveDates:  leaveDates.trim(),
    ambulance:   ambulance.trim().toUpperCase(),
    leaveType,
    mcDocument,
    mcVerification,
    status:      "pending",
    submittedAt: new Date(),
  };
  await LeaveRequest.create(record);
  emitUpdate("leave:updated");

  await notifyDirector(
    `📋 *New Leave Request (Web Portal)*\n\n` +
    `• *Name:*       ${record.fullName}\n` +
    `• *Role:*       ${record.role}\n` +
    `• *Date(s):*    ${record.leaveDates}\n` +
    `• *Ambulance:*  ${record.ambulance}\n` +
    `• *Leave Type:* ${record.leaveType}\n` +
    `• *Reference:*  ${record.id}\n\n` +
    `Review it in the Leave Management dashboard.`
  );

  res.json({ message: "Leave request submitted.", record, warning: limitCheck.warning || undefined });
}

// Core approve mutation, shared by the single-request endpoint and
// bulk-approve below — every side effect (WhatsApp notify, schedule sync,
// decision log) happens exactly once per record regardless of which caller
// triggered it.
async function approveRecord(record, decidedBy) {
  record.status         = "approved";
  record.approvedAt     = new Date();
  record.coverageStatus = "pending"; // coverage is now "being arranged" until a director confirms it
  await record.save();

  try {
    await sendTemplate(record.phone, "leave_approved", [
      record.fullName, record.leaveDates, record.ambulance, record.leaveType,
    ]);
  } catch (_) { /* ignore */ }

  await sendText(record.phone,
    `🎉 *Great news, ${record.fullName}!*\n\n` +
    `Your *${record.leaveType}* for *${record.leaveDates}* has been *approved* ✅\n\n` +
    `We hope you have a restful recovery. Get well soon! 🙏\n\n` +
    `Reference ID: *${record.id}*`
  );

  await syncScheduleForApprovedLeave(record).catch((err) =>
    console.error("❌ leave→schedule sync error:", err.message)
  );

  try {
    const impact = await computeLeaveImpact(record.toObject());
    const coverage = impact?.coverage;
    await logDecision({
      decisionType: "leave_approved",
      decidedBy,
      decidedByRole: "Operations Director",
      affectedEmployee: record.fullName,
      staffType: record.role,
      affectedAmbulance: record.ambulance,
      reason: `${record.leaveType} for ${record.leaveDates}`,
      operationalImpact: impactFromCoverageDrop(coverage?.coverageDropPct),
      status: "Approved",
      before: coverage ? { coveragePct: coverage.coveragePctBefore } : null,
      after: coverage ? { coveragePct: coverage.coveragePctAfter } : null,
      sourceType: "LeaveRequest",
      sourceId: record.id,
    });
  } catch (err) {
    console.error("❌ decision log error (leave approve):", err.message);
  }
}

// POST /api/leave/:id/coverage — director confirms a replacement has
// actually been lined up for an approved request. Deliberately a manual,
// explicit action (not auto-derived from the roster sync in
// syncScheduleForApprovedLeave) — the team hasn't settled on an automatic
// trigger yet, so this stays a director-driven confirmation for now.
export async function confirmCoverage(req, res) {
  const record = await LeaveRequest.findOne({ id: req.params.id });
  if (!record) return res.status(404).json({ error: "Not found" });
  if (record.status !== "approved") return res.status(400).json({ error: "Only approved requests can have coverage confirmed." });
  if (record.coverageStatus === "arranged") return res.status(400).json({ error: "Coverage is already marked as arranged." });

  record.coverageStatus     = "arranged";
  record.coverageArrangedAt = new Date();
  await record.save();
  emitUpdate("leave:updated");

  try {
    await logDecision({
      decisionType: "leave_coverage_arranged",
      decidedBy: req.user?.name || req.user?.email || req.user?.sub || "",
      decidedByRole: "Operations Director",
      affectedEmployee: record.fullName,
      staffType: record.role,
      affectedAmbulance: record.ambulance,
      reason: `${record.leaveType} for ${record.leaveDates}`,
      status: "Covered",
      sourceType: "LeaveRequest",
      sourceId: record.id,
    });
  } catch (err) {
    console.error("❌ decision log error (leave coverage arranged):", err.message);
  }

  res.json({ message: "Coverage marked as arranged.", record });
}

// Core reject mutation, shared by the single-request endpoint and
// bulk-reject below.
async function rejectRecord(record, reason, decidedBy) {
  record.status     = "rejected";
  record.rejectedAt = new Date();
  record.reason     = reason;
  await record.save();

  await archiveSession(record.phone, "rejected");

  await sendText(record.phone,
    `❌ *Leave Request Update — ${record.fullName}*\n\n` +
    `Your *${record.leaveType}* for *${record.leaveDates}* has been *rejected*.\n\n` +
    `*Reason:* ${reason}\n\n` +
    `Please contact your Operations Director for clarification.\n` +
    `Type *leave* to submit a new request.\n\n` +
    `Reference ID: *${record.id}*`
  );

  try {
    await logDecision({
      decisionType: "leave_rejected",
      decidedBy,
      decidedByRole: "Operations Director",
      affectedEmployee: record.fullName,
      staffType: record.role,
      affectedAmbulance: record.ambulance,
      reason,
      status: "Rejected",
      sourceType: "LeaveRequest",
      sourceId: record.id,
    });
  } catch (err) {
    console.error("❌ decision log error (leave reject):", err.message);
  }
}

function decidedByFrom(req) {
  return req.user?.name || req.user?.email || req.user?.sub || "";
}

export async function approve(req, res) {
  const record = await LeaveRequest.findOne({ id: req.params.id });
  if (!record)                     return res.status(404).json({ error: "Not found" });
  if (record.status !== "pending") return res.status(400).json({ error: `Already ${record.status}` });

  await approveRecord(record, decidedByFrom(req));
  emitUpdate("leave:updated");
  res.json({ message: "Approved. Staff notified.", record });
}

export async function reject(req, res) {
  const record = await LeaveRequest.findOne({ id: req.params.id });
  if (!record)                     return res.status(404).json({ error: "Not found" });
  if (record.status !== "pending") return res.status(400).json({ error: `Already ${record.status}` });

  const reason = req.body?.reason || "No reason provided.";
  await rejectRecord(record, reason, decidedByFrom(req));
  emitUpdate("leave:updated");
  res.json({ message: "Rejected. Staff notified.", record });
}

// POST /api/leave/bulk-approve  { ids: string[] }
// Director bulk action — runs the exact same per-record approval (and every
// side effect it carries) as the single-request endpoint, sequentially, so
// one bad record can't corrupt another's roster sync. Never partially fails
// silently: every id ends up in either `approved` or `failed`.
export async function bulkApprove(req, res) {
  const ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids)] : [];
  if (!ids.length) return res.status(400).json({ error: "ids (non-empty array) is required." });

  const decidedBy = decidedByFrom(req);
  const approved = [], failed = [];

  for (const id of ids) {
    const record = await LeaveRequest.findOne({ id });
    if (!record)                      { failed.push({ id, error: "Not found" }); continue; }
    if (record.status !== "pending")  { failed.push({ id, error: `Already ${record.status}` }); continue; }
    try {
      await approveRecord(record, decidedBy);
      approved.push(id);
    } catch (err) {
      failed.push({ id, error: err.message });
    }
  }

  if (approved.length) emitUpdate("leave:updated");
  res.json({
    message: `${approved.length} approved${failed.length ? `, ${failed.length} failed` : ""}.`,
    approved, failed,
  });
}

// POST /api/leave/bulk-reject  { ids: string[], reason }
// Same shared-reason bulk pattern as bulk-approve.
export async function bulkReject(req, res) {
  const ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids)] : [];
  if (!ids.length) return res.status(400).json({ error: "ids (non-empty array) is required." });
  const reason = req.body?.reason || "No reason provided.";

  const decidedBy = decidedByFrom(req);
  const rejected = [], failed = [];

  for (const id of ids) {
    const record = await LeaveRequest.findOne({ id });
    if (!record)                      { failed.push({ id, error: "Not found" }); continue; }
    if (record.status !== "pending")  { failed.push({ id, error: `Already ${record.status}` }); continue; }
    try {
      await rejectRecord(record, reason, decidedBy);
      rejected.push(id);
    } catch (err) {
      failed.push({ id, error: err.message });
    }
  }

  if (rejected.length) emitUpdate("leave:updated");
  res.json({
    message: `${rejected.length} rejected${failed.length ? `, ${failed.length} failed` : ""}.`,
    rejected, failed,
  });
}

// Soft-delete — archives rather than erases, so a leave/medical record never
// actually disappears from the database, only from the default working list.
export async function remove(req, res) {
  const record = await LeaveRequest.findOneAndUpdate(
    { id: req.params.id },
    { archived: true, archivedAt: new Date() },
    { new: true }
  );
  if (!record) return res.status(404).json({ error: "Not found" });
  emitUpdate("leave:updated");
  res.json({ message: "Leave request archived.", record });
}

// GET /api/leave/:id/impact — Leave Decision Support enrichment: coverage
// before/after, a deterministic recommendation, ranked replacements, etc.
// Computed fresh on every call (see leaveImpactService.js) — nothing here
// is persisted or duplicates the approve/reject logic above.
export async function impact(req, res) {
  const record = await LeaveRequest.findOne({ id: req.params.id }).lean();
  if (!record) return res.status(404).json({ error: "Not found" });
  res.json(await computeLeaveImpact(record));
}
