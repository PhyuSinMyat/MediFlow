import mongoose from "mongoose";

// `pattern` is a recurring weekly shift template: { mon: {start,end,ambulance}|null, tue: ..., ... }
// or null if the staff member has no recurring pattern set yet. Shape is intentionally
// loose (Mixed) since individual days can be null and the object has no fixed sub-schema.
const staffSchema = new mongoose.Schema({
  id:      { type: String, required: true, unique: true },
  name:    { type: String, required: true },
  phone:   { type: String, required: true, index: true }, // looked up on every inbound WhatsApp message
  role:    { type: String, required: true },
  // Who to call for this crew member in an emergency. Shown on the staff
  // portal's profile page; it used to be hardcoded to "—" in the frontend
  // because there was nowhere to store it. Optional — an empty string still
  // renders as "—" rather than inventing a value.
  emergencyContact: { type: String, default: "" },
  pattern: { type: mongoose.Schema.Types.Mixed, default: null },
  // Part-timers have no recurring `pattern` — they only work days the
  // Director has approved via their submitted Availability (see
  // models/Availability.js), so emergency broadcasts must check that
  // instead of assuming they're always eligible like full-timers.
  employmentType: { type: String, enum: ["full-time", "part-time"], default: "full-time", index: true },
  // Employment lifecycle — separate from `deletedAt` below on purpose, same
  // split leaveController already uses for LeaveRequest (status vs archived):
  // a terminated employee still shows in the Staff Directory (with a
  // "Terminated" badge) until someone explicitly archives the record.
  // "on_leave" is deliberately not a status here — that's what the
  // LeaveRequest feature already tracks; adding a second, competing source
  // of truth for the same fact would just create drift between the two.
  status: { type: String, enum: ["onboarding", "active", "offboarding", "terminated"], default: "active", index: true },
  hireDate: { type: Date, default: null },
  endDate: { type: Date, default: null }, // planned/actual last working day
  statusReason: { type: String, default: null }, // why offboarding/terminated (or reactivated)
  // Soft-delete — mirrors LeaveType.deletedAt. "Delete" in the UI archives
  // rather than erasing, since removing a Staff document outright orphans
  // every Shift/Availability/User row that still points at its staffId with
  // no trace of who left or why.
  deletedAt: { type: Date, default: null, index: true },
}, { timestamps: true });

// Shared "counts as real staff for operational purposes" filter — every
// service that queries Staff for scheduling, coverage, recommendations,
// broadcasts, or counts should spread this in rather than re-deriving it,
// so the definition of "real" stays in exactly one place. Excludes archived
// (soft-deleted) and terminated staff; onboarding/offboarding staff are
// deliberately still included — they're still real people the app needs to
// schedule/count/notify right up until they're actually terminated.
export const ACTIVE_STAFF_FILTER = { deletedAt: null, status: { $ne: "terminated" } };

export default mongoose.model("Staff", staffSchema);
