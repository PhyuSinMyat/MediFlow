import Staff from "../models/Staff.js";
import { triggerConflictRescan } from "../services/scheduleService.js";
import { refreshRosterSlotMaps } from "../services/rotaService.js";

// Any change to who exists (or what role they hold) invalidates the slotMap
// snapshot stored on every already-generated draft rota — that snapshot is
// what maps D1..D9 onto real people, and it used to go stale silently until
// somebody regenerated the month or ran a migration by hand. Published months
// are deliberately left alone (see refreshRosterSlotMaps).
async function resyncSchedules() {
  try {
    await refreshRosterSlotMaps();
  } catch (err) {
    console.error("Staff change: failed to refresh roster slot maps —", err.message);
  }
  triggerConflictRescan();
}

export async function list(req, res) {
  res.json(await Staff.find().lean());
}

export async function getOne(req, res) {
  const person = await Staff.findOne({ id: req.params.id }).lean();
  if (!person) return res.status(404).json({ error: "Staff not found" });
  res.json(person);
}

export async function create(req, res) {
  const { name, phone, role, pattern, employmentType, emergencyContact } = req.body || {};
  const record = {
    id: `S-${Date.now()}`, name, phone: phone.replace(/\D/g, ""), role,
    emergencyContact: emergencyContact || "",
    // Part-timers have no recurring pattern — their eligible days come from
    // approved Availability submissions instead (see emergencyService.js).
    pattern: employmentType === "part-time" ? null : (pattern || null),
    employmentType: employmentType === "part-time" ? "part-time" : "full-time",
  };
  await Staff.create(record);
  res.json(record);
  resyncSchedules(); // a new hire can fill a slot that was sitting empty
}

export async function update(req, res) {
  const { name, phone, role, employmentType, emergencyContact } = req.body || {};
  const update = { name, phone: phone.replace(/\D/g, ""), role };
  if (employmentType === "part-time" || employmentType === "full-time") update.employmentType = employmentType;
  // Only overwritten when the caller actually sent the field, so a partial
  // update from a form that doesn't include it doesn't wipe it.
  if (emergencyContact !== undefined) update.emergencyContact = emergencyContact;
  const person = await Staff.findOneAndUpdate(
    { id: req.params.id },
    update,
    { new: true }
  );
  if (!person) return res.status(404).json({ error: "Staff not found" });
  res.json(person);
  // A rename has to reach the slotMap snapshot (which stores the name), and a
  // role change affects who's eligible to crew which slot and to cover.
  resyncSchedules();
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
  // Draft months re-map their slots around the departure; published months
  // keep the now-dangling name and surface it as a Missing Staff conflict for
  // the Director to resolve deliberately.
  resyncSchedules();
}
