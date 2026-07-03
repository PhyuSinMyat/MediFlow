import mongoose from "mongoose";

// Generic single-value settings store. Currently holds one key:
// "lastAutoReleaseWeekStart" — the Monday date of the last week whose
// schedule was auto-sent to staff.
const metaSchema = new mongoose.Schema({
  key:   { type: String, required: true, unique: true },
  value: { type: mongoose.Schema.Types.Mixed, default: null },
});

export default mongoose.model("Meta", metaSchema);
