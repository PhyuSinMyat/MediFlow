import Availability from "../models/Availability.js";
import { sendText, notifyDirector } from "../services/whatsappService.js";
import { emitUpdate } from "../services/realtimeService.js";
import { logDecision } from "../services/decisionLogService.js";

function decidedByFrom(req) {
  return req.user?.name || req.user?.email || req.user?.sub || "";
}

// ?includeDecided=true opts into seeing already-approved/rejected history —
// same "default to the working list" pattern leaveController.list uses.
export async function list(req, res) {
  const filter = req.query?.includeDecided === "true" ? {} : { status: "pending" };
  const records = await Availability.find(filter).sort({ submittedAt: -1 }).lean();
  res.json(records);
}

export async function listPending(req, res) {
  const records = await Availability.find({ status: "pending" }).sort({ submittedAt: -1 }).lean();
  res.json(records);
}

export async function approve(req, res) {
  const record = await Availability.findOne({ id: req.params.id });
  if (!record) return res.status(404).json({ error: "Not found" });
  if (record.status !== "pending") return res.status(400).json({ error: `Already ${record.status}` });

  record.status     = "approved";
  record.decidedAt   = new Date();
  record.decidedBy   = decidedByFrom(req);
  await record.save();
  emitUpdate("availability:updated");

  const dateList = record.dates.join(", ");
  await sendText(record.phone,
    `✅ *Availability Approved*\n\n` +
    `Your availability for *${dateList}* has been approved by the Operations Director.\n\n` +
    `You may now be contacted for emergency shift coverage on ${record.dates.length > 1 ? "these dates" : "this date"}.`
  );

  await logDecision({
    decisionType: "availability_approved",
    decidedBy: record.decidedBy,
    decidedByRole: "Operations Director",
    affectedEmployee: record.fullName,
    staffType: record.role,
    reason: `Availability for ${dateList}`,
    operationalImpact: "Low",
    status: "Approved",
    sourceType: "Availability",
    sourceId: record.id,
  }).catch((err) => console.error("❌ decision log error (availability approve):", err.message));

  res.json({ message: "Approved. Staff notified.", record });
}

export async function reject(req, res) {
  const record = await Availability.findOne({ id: req.params.id });
  if (!record) return res.status(404).json({ error: "Not found" });
  if (record.status !== "pending") return res.status(400).json({ error: `Already ${record.status}` });

  const reason = req.body?.reason || "No reason provided.";
  record.status     = "rejected";
  record.decidedAt  = new Date();
  record.decidedBy  = decidedByFrom(req);
  record.reason     = reason;
  await record.save();
  emitUpdate("availability:updated");

  const dateList = record.dates.join(", ");
  await sendText(record.phone,
    `❌ *Availability Update*\n\n` +
    `Your submitted availability for *${dateList}* was *rejected*.\n\n` +
    `*Reason:* ${reason}\n\n` +
    `Type *availability* to submit again.`
  );

  await logDecision({
    decisionType: "availability_rejected",
    decidedBy: record.decidedBy,
    decidedByRole: "Operations Director",
    affectedEmployee: record.fullName,
    staffType: record.role,
    reason,
    status: "Rejected",
    sourceType: "Availability",
    sourceId: record.id,
  }).catch((err) => console.error("❌ decision log error (availability reject):", err.message));

  res.json({ message: "Rejected. Staff notified.", record });
}

// Called from the public (no-login, link-based) availability page once a
// part-timer submits their date range — separate from approve/reject since
// this is creation, not a decision.
export async function submitAvailability({ staff, dates }) {
  const record = {
    id:          `AV-${Date.now()}`,
    staffId:     staff.id,
    phone:       staff.phone,
    fullName:    staff.name,
    role:        staff.role,
    dates,
    status:      "pending",
    submittedAt: new Date(),
  };
  await Availability.create(record);
  emitUpdate("availability:updated");

  await notifyDirector(
    `📅 *New Part-Time Availability Submitted*\n\n` +
    `• *Name:* ${staff.name}\n` +
    `• *Role:* ${staff.role}\n` +
    `• *Date(s):* ${dates.join(", ")}\n` +
    `• *Reference:* ${record.id}\n\n` +
    `Review it in the Availability dashboard.`
  );

  return record;
}
