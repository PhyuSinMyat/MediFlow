import mongoose from "mongoose";

const shiftSchema = new mongoose.Schema({
  id:           { type: String, required: true, unique: true },
  staffId:      { type: String, required: true },
  date:         { type: String, required: true }, // "YYYY-MM-DD"
  start:        { type: String, required: true }, // "HH:MM"
  end:          { type: String, required: true },
  ambulance:    { type: String, required: true },
  status:       { type: String, default: "scheduled" },
  released:     { type: Boolean, default: true },
  reminderSent: { type: Boolean, default: false },
});

export default mongoose.model("Shift", shiftSchema);
