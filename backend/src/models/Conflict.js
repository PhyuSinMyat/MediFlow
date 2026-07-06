import mongoose from "mongoose";

// A logged scheduling conflict — e.g. a double-booking or a rest-period
// breach — surfaced on the Director's Conflict Detection tab. Supports full
// manual CRUD, plus auto-detection from real shift/roster data (see
// scheduleService.detectConflicts and rotaConflictService.detectRosterConflicts).
const conflictSchema = new mongoose.Schema({
  id:         { type: String, required: true, unique: true },
  type:       { type: String, required: true },
  staff:      { type: String, required: true }, // a staff name or a unit label, e.g. "AMB-04 crew"
  ambulance:  { type: String, default: "" }, // structured "AMB-0N" for the dashboard's Ambulance column, where the conflict has one
  shift1:     { type: String, required: true },
  shift2:     { type: String, required: true },
  date:       { type: String, required: true }, // "YYYY-MM-DD"
  severity:   { type: String, required: true, enum: ["High", "Medium", "Low"] },
  status:     { type: String, default: "open", enum: ["open", "resolved"], index: true },
  // Which resolution-workflow button was used, e.g. "auto_resolve",
  // "assign_replacement", "swap_staff", "ignore", "override", "auto_balance",
  // "assign_candidate", "broadcast_shift", "manual_assignment", "replace".
  // Null until acted on.
  resolutionAction: { type: String, default: null },
  resolvedBy: { type: String, default: null }, // director email/id who acted on it
  detectedAt: { type: Date, default: Date.now },
  resolvedAt: { type: Date, default: null },
  // Structured pointer back into the Roster cell or Shift record(s) this
  // conflict came from — lets resolving an auto-detected conflict apply the
  // matching fix instead of just flipping status. Null for manually-logged
  // conflicts.
  meta:       { type: mongoose.Schema.Types.Mixed, default: null },
});

export default mongoose.model("Conflict", conflictSchema);
