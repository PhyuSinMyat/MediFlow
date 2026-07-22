import Staff from "../models/Staff.js";
import { triggerConflictRescan } from "../services/scheduleService.js";

export async function list(req, res) {
  res.json(await Staff.find().lean());
}

export async function getOne(req, res) {
  const person = await Staff.findOne({ id: req.params.id }).lean();
  if (!person) return res.status(404).json({ error: "Staff not found" });
  res.json(person);
}

export async function create(req, res) {
  const { name, phone, role, pattern, employmentType } = req.body || {};
  const record = {
    id: `S-${Date.now()}`, name, phone: phone.replace(/\D/g, ""), role,
    // Part-timers have no recurring pattern — their eligible days come from
    // approved Availability submissions instead (see emergencyService.js).
    pattern: employmentType === "part-time" ? null : (pattern || null),
    employmentType: employmentType === "part-time" ? "part-time" : "full-time",
  };
  await Staff.create(record);
  res.json(record);
}

export async function update(req, res) {
  const { name, phone, role, employmentType } = req.body || {};
  const update = { name, phone: phone.replace(/\D/g, ""), role };
  if (employmentType === "part-time" || employmentType === "full-time") update.employmentType = employmentType;
  const person = await Staff.findOneAndUpdate(
    { id: req.params.id },
    update,
    { new: true }
  );
  if (!person) return res.status(404).json({ error: "Staff not found" });
  res.json(person);
  triggerConflictRescan(); // a role change can affect existing conflicts (e.g. who's eligible to cover a slot)
}

export async function updatePattern(req, res) {
  const pattern = req.body?.pattern;
  if (!pattern || typeof pattern !== "object") return res.status(400).json({ error: "pattern object is required" });

  const person = await Staff.findOneAndUpdate({ id: req.params.id }, { pattern }, { new: true });
  if (!person) return res.status(404).json({ error: "Staff not found" });
  res.json(person);
  triggerConflictRescan();
}

export async function remove(req, res) {
  const result = await Staff.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Staff not found" });
  res.json({ message: "Staff member deleted." });
}
