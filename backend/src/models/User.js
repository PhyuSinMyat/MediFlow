import mongoose from "mongoose";

// Login credentials, separate from Staff — the Operations Director account
// has no operational Staff record (no phone/pattern/shifts), and not every
// Staff member necessarily has portal access, so auth is modeled independently
// and optionally linked to a Staff record via staffId.
const userSchema = new mongoose.Schema({
  email:        { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  name:         { type: String, required: true },
  portal:       { type: String, required: true, enum: ["director", "staff"] }, // which shell to show after login
  role:         { type: String, default: null }, // Paramedic | Driver | EMT | null (director has no operational role)
  staffId:      { type: String, default: null }, // FK to Staff.id, when portal === "staff"
});

export default mongoose.model("User", userSchema);
