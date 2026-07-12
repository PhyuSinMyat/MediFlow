import LeaveRequest from "../models/LeaveRequest.js";
import LeaveType from "../models/LeaveType.js";
import Staff from "../models/Staff.js";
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

// The instant leave is approved, push it into any Monthly Schedule that's
// already been generated for the covered dates — staff shouldn't have to
// wait for the Director to regenerate the month to see it. Also auto-resolves
// any "Double Booking" conflict this exact leave/slot had triggered, and
// re-scans in case the newly-freed slot creates an Understaffed Crew gap.
async function syncScheduleForApprovedLeave(record) {
  const staffList = await Staff.find().lean();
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

export async function list(req, res) {
  res.json(await LeaveRequest.find().lean());
}

export async function listPending(req, res) {
  res.json(await LeaveRequest.find({ status: "pending" }).lean());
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
  if (parseLeaveDates(leaveDates).length === 0)
    return res.status(400).json({ error: "We couldn't understand that date format. Try e.g. 10 Jul 2026 or 10–12 Jul 2026." });
  if (leaveTypeRecord.requiresDocument && !mcDocumentBase64)
    return res.status(400).json({ error: `A supporting document upload is required for ${leaveType}.` });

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

  res.json({ message: "Leave request submitted.", record });
}

export async function approve(req, res) {
  const record = await LeaveRequest.findOne({ id: req.params.id });
  if (!record)                     return res.status(404).json({ error: "Not found" });
  if (record.status !== "pending") return res.status(400).json({ error: `Already ${record.status}` });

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
    `_Please ensure your shift is covered before your leave._\n\n` +
    `Reference ID: *${record.id}*`
  );

  await syncScheduleForApprovedLeave(record).catch((err) =>
    console.error("❌ leave→schedule sync error:", err.message)
  );
  emitUpdate("leave:updated");

  try {
    const impact = await computeLeaveImpact(record.toObject());
    const coverage = impact?.coverage;
    await logDecision({
      decisionType: "leave_approved",
      decidedBy: req.user?.name || req.user?.email || req.user?.sub || "",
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

  res.json({ message: "Approved. Staff notified.", record });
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

export async function reject(req, res) {
  const record = await LeaveRequest.findOne({ id: req.params.id });
  if (!record)                     return res.status(404).json({ error: "Not found" });
  if (record.status !== "pending") return res.status(400).json({ error: `Already ${record.status}` });

  const reason      = req.body?.reason || "No reason provided.";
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
  emitUpdate("leave:updated");

  try {
    await logDecision({
      decisionType: "leave_rejected",
      decidedBy: req.user?.name || req.user?.email || req.user?.sub || "",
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

  res.json({ message: "Rejected. Staff notified.", record });
}

export async function remove(req, res) {
  const result = await LeaveRequest.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Not found" });
  emitUpdate("leave:updated");
  res.json({ message: "Leave request deleted." });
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
