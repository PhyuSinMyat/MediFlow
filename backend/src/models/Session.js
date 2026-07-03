import mongoose from "mongoose";

// The CURRENT in-progress WhatsApp bot conversation for a phone number.
// Only one active session per phone — completed/expired/rejected sessions
// move to SessionHistory instead of being deleted (see archiveSession()).
const sessionSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true },
  step:  { type: Number, required: true },
  data:  { type: mongoose.Schema.Types.Mixed, default: {} },
});

export default mongoose.model("Session", sessionSchema);
