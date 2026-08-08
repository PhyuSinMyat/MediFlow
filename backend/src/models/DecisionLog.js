import mongoose from "mongoose";

// One immutable audit row per operational decision, spanning every module
// (Leave, Conflict Detection, Monthly Schedule, Emergency Broadcast) — the
// cross-module counterpart to ConflictHistory.js, which only ever covered
// conflicts. Written once, at the moment a decision is made, via
// decisionLogService.logDecision — never updated afterwards.
const decisionLogSchema = new mongoose.Schema({
  id:               { type: String, required: true, unique: true },
  decisionType:     {
    type: String, required: true, index: true,
    enum: [
      "leave_approved", "leave_rejected", "leave_coverage_arranged", "replacement_assigned", "conflict_resolved",
      "schedule_published", "schedule_optimised", "manual_shift_swap", "emergency_assignment", "staff_status_changed",
    ],
  },
  decidedBy:        { type: String, default: "" }, // director email/name, staff name, or "System"
  decidedByRole:    { type: String, default: "" }, // "Operations Director" | "Staff" | "System"
  timestamp:        { type: Date, default: Date.now, index: true },
  affectedEmployee: { type: String, default: "" },
  staffType:        { type: String, default: null }, // Driver / Paramedic, when known
  affectedAmbulance:{ type: String, default: "" },
  reason:           { type: String, default: "" },
  operationalImpact:{ type: String, default: null, enum: ["Low", "Medium", "High", null] },
  status:           { type: String, default: "" }, // real outcome label, e.g. "Approved", "Resolved", "Published"
  before:           { type: mongoose.Schema.Types.Mixed, default: null },
  after:            { type: mongoose.Schema.Types.Mixed, default: null },
  sourceType:       { type: String, default: "" }, // LeaveRequest | Conflict | Roster | EmergencyBroadcast | Availability | Staff
  sourceId:         { type: String, default: "" },
});

export default mongoose.model("DecisionLog", decisionLogSchema);
