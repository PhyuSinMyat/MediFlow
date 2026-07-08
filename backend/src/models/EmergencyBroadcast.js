import mongoose from "mongoose";

const responseSchema = new mongoose.Schema({
  staffId:     { type: String, required: true },
  status:      { type: String, default: "sent" }, // sent | accepted | declined
  sentAt:      { type: Date, default: Date.now },
  respondedAt: { type: Date, default: null },
}, { _id: false });

const emergencyBroadcastSchema = new mongoose.Schema({
  id:         { type: String, required: true, unique: true },
  date:       { type: String, required: true },
  start:      { type: String, required: true },
  end:        { type: String, required: true },
  ambulance:  { type: String, required: true },
  role:       { type: String, default: "Any" },
  candidates: { type: [String], default: [], index: true }, // "is this staffId eligible for an open broadcast" lookups
  responses:  { type: [responseSchema], default: [] },
  status:     { type: String, default: "open", index: true }, // open | filled | expired
  claimedBy:  { type: String, default: null },
  createdAt:  { type: Date, default: Date.now },
  filledAt:   { type: Date, default: null },
  // Set only when this broadcast came from the Understaffed Crew "Broadcast
  // Shift" resolution action — lets handleEmergencyAccept write the winner
  // straight into that exact Roster slot instead of just logging a Shift
  // record nobody's Monthly Schedule view actually reads.
  rosterYear:  { type: Number, default: null },
  rosterMonth: { type: Number, default: null },
  rosterRole:  { type: String, default: null },
  rosterSlot:  { type: String, default: null },
});

export default mongoose.model("EmergencyBroadcast", emergencyBroadcastSchema);
