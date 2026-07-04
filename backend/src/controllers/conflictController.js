import Conflict from "../models/Conflict.js";
import { detectConflicts } from "../services/scheduleService.js";

export async function list(req, res) {
  res.json(await Conflict.find().lean());
}

export async function scan(req, res) {
  const result = await detectConflicts();
  res.json({
    message: result.newConflicts > 0
      ? `Scan complete — ${result.newConflicts} new conflict(s) found across ${result.scanned} scheduled shift(s).`
      : `Scan complete — no new conflicts found across ${result.scanned} scheduled shift(s).`,
    ...result,
  });
}

export async function create(req, res) {
  const { type, staff, shift1, shift2, date, severity } = req.body;
  const record = { id: `C-${Date.now()}`, type, staff, shift1, shift2, date, severity, status: "open" };
  await Conflict.create(record);
  res.json(record);
}

export async function update(req, res) {
  const { type, staff, shift1, shift2, date, severity, status } = req.body || {};
  const update = {};
  if (type)     update.type     = type;
  if (staff)    update.staff    = staff;
  if (shift1)   update.shift1   = shift1;
  if (shift2)   update.shift2   = shift2;
  if (date)     update.date     = date;
  if (severity) update.severity = severity;
  if (status) {
    update.status     = status;
    update.resolvedAt = status === "resolved" ? new Date() : null;
  }

  const conflict = await Conflict.findOneAndUpdate({ id: req.params.id }, update, { new: true });
  if (!conflict) return res.status(404).json({ error: "Conflict not found" });
  res.json(conflict);
}

export async function remove(req, res) {
  const result = await Conflict.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Conflict not found" });
  res.json({ message: "Conflict deleted." });
}
