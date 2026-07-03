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
});

export default mongoose.model("EmergencyBroadcast", emergencyBroadcastSchema);
