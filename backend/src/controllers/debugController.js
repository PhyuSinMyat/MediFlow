import Staff from "../models/Staff.js";
import Shift from "../models/Shift.js";
import Session from "../models/Session.js";
import SessionHistory from "../models/SessionHistory.js";
import { scanShiftReminders } from "../services/scheduleService.js";
import { handleEmergencyAccept, handleEmergencyDecline } from "../services/botService.js";

// Test-only endpoints — NOT exposed in the UI, used only to demo features
// that otherwise depend on real-world timing (a real Sunday, a real 2-hour
// window) or a real inbound WhatsApp message.

export async function createShift(req, res) {
  const { staffId, date, start, end, ambulance } = req.body || {};

  const person = await Staff.findOne({ id: staffId });
  if (!person) return res.status(404).json({ error: "Staff not found" });

  const shift = await Shift.create({ id: `SH-${Date.now()}`, staffId, date, start, end, ambulance, status: "scheduled", released: true, reminderSent: false });
  res.json(shift);
}

export async function runReminderScan(req, res) {
  res.json({ message: `Reminder scan complete.`, sent: await scanShiftReminders() });
}

export async function emergencyAccept(req, res) {
  const { phone } = req.body || {};
  await handleEmergencyAccept(phone);
  res.json({ message: "Accept processed." });
}

export async function emergencyDecline(req, res) {
  const { phone } = req.body || {};
  await handleEmergencyDecline(phone);
  res.json({ message: "Decline processed." });
}

export async function sessions(req, res) {
  const all = await Session.find().lean();
  const byPhone = {};
  for (const s of all) byPhone[s.phone] = { step: s.step, data: s.data };
  res.json(byPhone);
}

export async function sessionsHistory(req, res) {
  res.json(await SessionHistory.find().lean());
}
