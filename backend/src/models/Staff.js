import mongoose from "mongoose";

// `pattern` is a recurring weekly shift template: { mon: {start,end,ambulance}|null, tue: ..., ... }
// or null if the staff member has no recurring pattern set yet. Shape is intentionally
// loose (Mixed) since individual days can be null and the object has no fixed sub-schema.
const staffSchema = new mongoose.Schema({
  id:      { type: String, required: true, unique: true },
  name:    { type: String, required: true },
  phone:   { type: String, required: true, index: true }, // looked up on every inbound WhatsApp message
  role:    { type: String, required: true },
  // Who to call for this crew member in an emergency. Shown on the staff
  // portal's profile page; it used to be hardcoded to "—" in the frontend
  // because there was nowhere to store it. Optional — an empty string still
  // renders as "—" rather than inventing a value.
  emergencyContact: { type: String, default: "" },
  pattern: { type: mongoose.Schema.Types.Mixed, default: null },
  // Part-timers have no recurring `pattern` — they only work days the
  // Director has approved via their submitted Availability (see
  // models/Availability.js), so emergency broadcasts must check that
  // instead of assuming they're always eligible like full-timers.
  employmentType: { type: String, enum: ["full-time", "part-time"], default: "full-time", index: true },
});

export default mongoose.model("Staff", staffSchema);
