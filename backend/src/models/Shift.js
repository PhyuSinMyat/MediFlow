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

// Double-booking checks and weekly-release "does this shift already exist"
// checks both query by staffId + date together.
shiftSchema.index({ staffId: 1, date: 1 });
// The reminder scan filters by status + reminderSent every 5 minutes.
shiftSchema.index({ status: 1, reminderSent: 1 });

export default mongoose.model("Shift", shiftSchema);
