import mongoose from "mongoose";

// Permanent archive of every past bot session — never deleted.
const sessionHistorySchema = new mongoose.Schema({
  phone:   { type: String, required: true },
  step:    { type: Number, required: true },
  data:    { type: mongoose.Schema.Types.Mixed, default: {} },
  endedAt: { type: Date, required: true },
  reason:  { type: String, required: true }, // completed | expired | rejected
});

export default mongoose.model("SessionHistory", sessionHistorySchema);
