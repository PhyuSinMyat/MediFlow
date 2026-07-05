import mongoose from "mongoose";

// A logged scheduling conflict — e.g. a double-booking or a rest-period
// breach — surfaced on the Director's Conflict Detection tab. Currently
// logged manually (full CRUD); auto-detection from real shift data is a
// natural next step but not implemented yet.
const conflictSchema = new mongoose.Schema({
  id:         { type: String, required: true, unique: true },
  type:       { type: String, required: true },
  staff:      { type: String, required: true }, // a staff name or a unit label, e.g. "AMB-04 crew"
  shift1:     { type: String, required: true },
  shift2:     { type: String, required: true },
  date:       { type: String, required: true }, // "YYYY-MM-DD"
  severity:   { type: String, required: true, enum: ["High", "Medium", "Low"] },
  status:     { type: String, default: "open", enum: ["open", "resolved"], index: true },
  detectedAt: { type: Date, default: Date.now },
  resolvedAt: { type: Date, default: null },
  // Structured pointer back into the Roster cell this conflict came from
  // (year/month/slot/date[/role]) — lets resolving an auto-detected roster
  // conflict apply the matching fix instead of just flipping status. Null
  // for manually-logged conflicts and the Shift-based auto-detections.
  meta:       { type: mongoose.Schema.Types.Mixed, default: null },
});

export default mongoose.model("Conflict", conflictSchema);
