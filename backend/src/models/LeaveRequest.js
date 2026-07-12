import mongoose from "mongoose";

const leaveRequestSchema = new mongoose.Schema({
  id:          { type: String, required: true, unique: true },
  phone:       { type: String, required: true, index: true }, // "my applications" lookups
  fullName:    { type: String, required: true },
  role:        { type: String, required: true },
  leaveDates:  { type: String, required: true },
  ambulance:   { type: String, required: true },
  leaveType:   { type: String, required: true },
  mcDocument:  { type: String, default: "N/A" },
  mcVerification: {
    status: { type: String, enum: ["verified", "flagged", "unverified", "not-applicable"], default: "not-applicable" },
    reason: { type: String, default: null },
  },
  status:      { type: String, default: "pending", index: true }, // pending | approved | rejected
  // Tracks the replacement-coverage step separately from the approval
  // decision itself: "not_applicable" until approved, then "pending" the
  // instant a request is approved ("coverage being arranged"), then
  // "arranged" once the director explicitly confirms cover is lined up
  // (POST /api/leave/:id/coverage). Kept as its own field rather than
  // folding into `status` so none of the existing pending/approved/rejected
  // gating logic elsewhere in the app needs to change.
  coverageStatus: { type: String, enum: ["not_applicable", "pending", "arranged"], default: "not_applicable" },
  submittedAt: { type: Date, default: Date.now },
  approvedAt:  { type: Date, default: null },
  rejectedAt:  { type: Date, default: null },
  coverageArrangedAt: { type: Date, default: null },
  reason:      { type: String, default: null },
  // Soft-delete — "Delete" in the UI archives rather than erasing, since
  // these are HR/medical records that need to stay in the audit trail.
  archived:    { type: Boolean, default: false, index: true },
  archivedAt:  { type: Date, default: null },
});

export default mongoose.model("LeaveRequest", leaveRequestSchema);
