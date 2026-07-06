import mongoose from "mongoose";

// One immutable audit row per resolved/ignored/overridden conflict — written
// once, at the moment a conflict leaves the "open" state, so the Director has
// a permanent record independent of the live Conflict document (which keeps
// changing as new conflicts are detected/resolved).
const conflictHistorySchema = new mongoose.Schema({
  conflictId:         { type: String, required: true, index: true },
  type:               { type: String, required: true },
  staff:              { type: String, required: true },
  detectedAt:         { type: Date, required: true },
  resolvedAt:         { type: Date, required: true },
  resolvedBy:         { type: String, default: "" },
  originalAssignment: { type: String, default: "" },
  newAssignment:       { type: String, default: "" },
  actionTaken:        { type: String, required: true },
});

export default mongoose.model("ConflictHistory", conflictHistorySchema);
