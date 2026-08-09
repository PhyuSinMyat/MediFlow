import Staff from "../models/Staff.js";
import { triggerConflictRescan } from "../services/scheduleService.js";
import { refreshRosterSlotMaps } from "../services/rotaService.js";
import { logDecision } from "../services/decisionLogService.js";

// Which status a record can move to next — enforced here, not just at the
// UI layer, so a direct API call can't skip straight from "onboarding" to
// "terminated" or resurrect an archived record through the back door.
// "active" appears as a target from every other state: onboarding
// completing, offboarding being called off, or a rehire after termination.
const ALLOWED_TRANSITIONS = {
  onboarding: ["active", "terminated"],
  active: ["offboarding"],
  offboarding: ["active", "terminated"],
  terminated: ["active"],
};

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
  // ?includeArchived=true opts into seeing archived (soft-deleted) records —
  // same convention as leaveController.list. A departed employee stays out
  // of the default directory once archived, but the record itself is never
  // silently gone.
  const filter = req.query?.includeArchived === "true" ? {} : { deletedAt: null };
  res.json(await Staff.find(filter).lean());
}

export async function getOne(req, res) {
  // Excludes archived records, same convention as leaveTypeController.getOne
  // (soft-deleted rows are hidden from single-record reads too, not just the
  // list) — a real gap surfaced by Bhargavi Venkatesh's own auth-and-api
  // test still expecting the pre-soft-delete 404 behavior after removal.
  const person = await Staff.findOne({ id: req.params.id, deletedAt: null }).lean();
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
    // Every new hire starts in onboarding, not active — a director explicitly
    // activates them once onboarding is actually complete (see updateStatus).
    status: "onboarding",
    hireDate: new Date(),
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

// Status changes go through here, never through the generic `update` above,
// so the transition-legality check, the required reason, and the audit log
// entry always apply no matter which caller triggers a change.
export async function updateStatus(req, res) {
  const { status, reason, endDate } = req.body || {};
  const person = await Staff.findOne({ id: req.params.id });
  if (!person) return res.status(404).json({ error: "Staff not found" });
  if (person.deletedAt) return res.status(400).json({ error: "This staff record is archived — restore it before changing status." });

  const allowed = ALLOWED_TRANSITIONS[person.status] || [];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: `Cannot move from "${person.status}" to "${status}".` });
  }
  if ((status === "offboarding" || status === "terminated") && !reason?.trim()) {
    return res.status(400).json({ error: "A reason is required for this change." });
  }

  const before = { status: person.status, endDate: person.endDate };
  person.status = status;
  person.statusReason = reason || null;
  if (status === "terminated") {
    person.endDate = endDate ? new Date(endDate) : new Date();
  } else if (status === "offboarding") {
    if (endDate) person.endDate = new Date(endDate); // planned last working day, optional
  } else {
    // Reactivating (onboarding/offboarding/terminated -> active) clears any
    // previously-set end date — there isn't one anymore.
    person.endDate = null;
  }
  await person.save();
  res.json(person);
  resyncSchedules();

  try {
    await logDecision({
      decisionType: "staff_status_changed",
      decidedBy: req.user?.name || req.user?.email || req.user?.sub || "",
      decidedByRole: "Operations Director",
      affectedEmployee: person.name,
      staffType: person.role,
      reason: reason || `Status changed to ${status}`,
      status,
      before,
      after: { status: person.status, endDate: person.endDate },
      sourceType: "Staff",
      sourceId: person.id,
    });
  } catch (err) {
    console.error("❌ decision log error (staff status change)", err.message);
  }
}

export async function remove(req, res) {
  // Soft delete — mirrors leaveController/leaveTypeController: "Delete" in
  // the UI archives rather than erasing, since removing the document
  // outright would orphan every Shift/Availability/User row still pointing
  // at this staffId with no trace of who left or why.
  const person = await Staff.findOneAndUpdate(
    { id: req.params.id, deletedAt: null },
    { deletedAt: new Date() },
    { new: true }
  );
  if (!person) return res.status(404).json({ error: "Staff not found" });
  res.json({ message: "Staff member archived." });
  // Draft months re-map their slots around the departure; published months
  // keep the now-dangling name and surface it as a Missing Staff conflict for
  // the Director to resolve deliberately.
  resyncSchedules();
}
