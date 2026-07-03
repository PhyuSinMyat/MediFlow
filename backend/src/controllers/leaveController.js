import LeaveRequest from "../models/LeaveRequest.js";
import { sendText, sendTemplate } from "../services/whatsappService.js";
import { archiveSession } from "../services/botService.js";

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
