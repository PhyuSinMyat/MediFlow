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
  // Quantifiable operational outcome of this resolution — real numbers
  // (rosterValidationService's readiness score, a scoped open-conflict
  // count), never invented, so Resolution Precedent can show what past
  // resolutions of this same (staff, type) pair actually achieved rather
  // than just what button was clicked. Null wherever not computable
  // (e.g. a Shift-collection-based mutation the roster readiness score
  // doesn't cover), same "honest null" convention as leaveImpactService.
  readinessBefore:         { type: Number, default: null },
  readinessAfter:          { type: Number, default: null },
  relatedConflictsBefore:  { type: Number, default: null },
  relatedConflictsAfter:   { type: Number, default: null },
});

export default mongoose.model("ConflictHistory", conflictHistorySchema);
