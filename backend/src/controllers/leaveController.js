import LeaveRequest from "../models/LeaveRequest.js";
import Staff from "../models/Staff.js";
import Conflict from "../models/Conflict.js";
import { sendText, sendTemplate } from "../services/whatsappService.js";
import { archiveSession } from "../services/botService.js";
import { parseLeaveDates } from "../../utils/rotaLeaveDates.js";
import { syncApprovedLeaveIntoRoster } from "../services/rotaService.js";
import { detectRosterConflicts } from "../services/rotaConflictService.js";
import { emitUpdate } from "../services/realtimeService.js";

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

export async function approve(req, res) {
  const record = await LeaveRequest.findOne({ id: req.params.id });
  if (!record)                     return res.status(404).json({ error: "Not found" });
  if (record.status !== "pending") return res.status(400).json({ error: `Already ${record.status}` });

  record.status     = "approved";
  record.approvedAt = new Date();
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

  res.json({ message: "Approved. Staff notified.", record });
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

  res.json({ message: "Rejected. Staff notified.", record });
}

export async function remove(req, res) {
  const result = await LeaveRequest.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Not found" });
  res.json({ message: "Leave request deleted." });
}
