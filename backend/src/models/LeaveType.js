import mongoose from "mongoose";

// Admin-configurable leave type catalog — the runtime source of truth for
// the web portal (leaveController.js). The WhatsApp bot's leave-type step
// (botService.js STEPS) is a separate, self-contained hardcoded whitelist
// with its own alias map ("mc" -> Medical Leave, etc.) that does NOT read
// from this model — flagged as a known gap, not solved here.
//
// Two INDEPENDENT statuses, never combined into one field:
//   releaseStatus — "Draft" (admin-only, still being configured) vs
//                   "Released" (published, can be shown to staff).
//   enabledStatus — "Enabled" vs "Disabled" (temporarily unavailable for
//                   NEW requests, independent of whether it's released).
// Staff visibility rule: releaseStatus === "Released" && enabledStatus ===
// "Enabled" (see leaveTypeController.list). The Director portal sees every
// non-deleted row regardless of these two statuses.
//
// deletedAt is a SEPARATE soft-delete marker, orthogonal to the two
// statuses above — a deleted type is hidden from everyone (including the
// Director's normal list) but the document is never physically removed, so
// existing LeaveRequest records (which only ever store the plain type name
// as a string, never a live reference back here) keep displaying correctly.
const leaveTypeSchema = new mongoose.Schema({
  id:               { type: String, required: true, unique: true },
  name:             { type: String, required: true, unique: true },
  description:      { type: String, default: "" },
  maxDays:          { type: Number, default: null }, // null = unlimited / not tracked
  requiresDocument: { type: Boolean, default: false }, // e.g. MC upload required for Medical Leave
  releaseStatus:    { type: String, enum: ["Draft", "Released"], default: "Draft" },
  enabledStatus:    { type: String, enum: ["Enabled", "Disabled"], default: "Enabled" },
  deletedAt:        { type: Date, default: null },
}, { timestamps: true });

export default mongoose.model("LeaveType", leaveTypeSchema);
