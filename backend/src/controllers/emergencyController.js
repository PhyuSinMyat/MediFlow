import EmergencyBroadcast from "../models/EmergencyBroadcast.js";
import { emitUpdate } from "../services/realtimeService.js";
import { createEmergencyBroadcast } from "../services/emergencyService.js";

export async function list(req, res) {
  res.json(await EmergencyBroadcast.find().lean());
}

export async function remove(req, res) {
  const result = await EmergencyBroadcast.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Not found" });
  emitUpdate("emergency:updated");
  res.json({ message: "Broadcast deleted." });
}

export async function broadcast(req, res) {
  const { date, start, end, ambulance, role, staffId } = req.body || {};
  try {
    const result = await createEmergencyBroadcast({ date, start, end, ambulance, role, staffId });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}
