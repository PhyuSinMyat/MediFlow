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
  submittedAt: { type: Date, default: Date.now },
  approvedAt:  { type: Date, default: null },
  rejectedAt:  { type: Date, default: null },
  reason:      { type: String, default: null },
});

export default mongoose.model("LeaveRequest", leaveRequestSchema);
