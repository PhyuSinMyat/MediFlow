import Shift from "../models/Shift.js";

export async function list(req, res) {
  res.json(await Shift.find().lean());
}

export async function update(req, res) {
  const { date, start, end, ambulance, status } = req.body || {};
  const update = {};
  if (date)      update.date      = date;
  if (start)     update.start     = start;
  if (end)       update.end       = end;
  if (ambulance) update.ambulance = ambulance;
  if (status)    update.status    = status;

  const shift = await Shift.findOneAndUpdate({ id: req.params.id }, update, { new: true });
  if (!shift) return res.status(404).json({ error: "Shift not found" });
  res.json(shift);
}

export async function remove(req, res) {
  const result = await Shift.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Shift not found" });
  res.json({ message: "Shift deleted." });
}
