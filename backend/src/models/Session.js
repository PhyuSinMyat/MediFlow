import mongoose from "mongoose";

// The CURRENT in-progress WhatsApp bot conversation for a phone number.
// Only one active session per phone — completed/expired/rejected sessions
// move to SessionHistory instead of being deleted (see archiveSession()).
const sessionSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true },
  step:  { type: Number, required: true },
  data:  { type: mongoose.Schema.Types.Mixed, default: {} },
  // Which step array/completion logic this session runs — "leave" (STEPS)
  // or "availability" (AVAILABILITY_STEPS), see botService.js. Defaults to
  // "leave" since that's the only flow that existed before this field did.
  flow:  { type: String, enum: ["leave", "availability"], default: "leave" },
});

export default mongoose.model("Session", sessionSchema);
