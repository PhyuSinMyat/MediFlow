import mongoose from "mongoose";

// A part-timer's submitted "days I can work" — approval-gated the same way
// LeaveRequest is, since the Director needs a chance to review before an
// emergency broadcast is allowed to treat that day as covered. `dates` is
// always a fully-expanded array of "YYYY-MM-DD" strings (not a free-text
// range like LeaveRequest.leaveDates) since createEmergencyBroadcast needs
// to check "is this exact date in there" on every broadcast, and the
// WhatsApp Flow calendar picker already returns start/end dates directly.
const availabilitySchema = new mongoose.Schema({
  id:          { type: String, required: true, unique: true },
  staffId:     { type: String, required: true, index: true },
  phone:       { type: String, required: true, index: true },
  fullName:    { type: String, required: true },
  role:        { type: String, required: true },
  dates:       { type: [String], required: true },
  status:      { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
  submittedAt: { type: Date, default: Date.now },
  decidedAt:   { type: Date, default: null },
  decidedBy:   { type: String, default: null },
  reason:      { type: String, default: null }, // rejection reason, shown to the staff member
});

export default mongoose.model("Availability", availabilitySchema);
