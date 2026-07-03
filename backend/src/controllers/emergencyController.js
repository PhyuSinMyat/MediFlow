import Staff from "../models/Staff.js";
import EmergencyBroadcast from "../models/EmergencyBroadcast.js";
import { sendText, notifyDirector } from "../services/whatsappService.js";
import { emitUpdate } from "../services/realtimeService.js";
import { isAlreadyScheduled } from "../services/scheduleService.js";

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
  const { date, start, end, ambulance, role } = req.body || {};

  const allStaff = await Staff.find().lean();
  const eligible = [];
  for (const s of allStaff) {
    if (role && s.role.toLowerCase() !== role.toLowerCase()) continue;
    if (await isAlreadyScheduled(s.id, date))                continue;
    eligible.push(s);
  }
  if (eligible.length === 0) return res.status(400).json({ error: "No eligible staff found — everyone matching that role is already scheduled that day." });

  const now = new Date();
  const broadcastDoc = {
    id: `EM-${Date.now()}`, date, start, end, ambulance, role: role || "Any",
    candidates: eligible.map((s) => s.id),
    responses: eligible.map((s) => ({ staffId: s.id, status: "sent", sentAt: now, respondedAt: null })),
    status: "open", claimedBy: null, createdAt: now,
  };
  await EmergencyBroadcast.create(broadcastDoc);
  emitUpdate("emergency:updated");

  for (const person of eligible) {
    await sendText(person.phone,
      `🚨 *URGENT — Shift Coverage Needed*\n\n📅 ${date}\n⏰ ${start}–${end}\n🚑 ${ambulance}\n\nReply *ACCEPT* within 10 minutes if you can cover this shift, or *DECLINE* if you can't. First to reply ACCEPT gets assigned.`
    );
  }

  const CLAIM_WINDOW_MS = 10 * 60 * 1000;
  setTimeout(async () => {
    const current = await EmergencyBroadcast.findOne({ id: broadcastDoc.id });
    if (current && current.status === "open") {
      current.status = "expired";
      await current.save();
      emitUpdate("emergency:updated");
      await notifyDirector(
        `⚠️ *No eligible replacement found*\n\n📅 ${current.date} · ${current.start}–${current.end}\n🚑 ${current.ambulance}\n\nPlease assign manually.`
      );
    }
  }, CLAIM_WINDOW_MS);

  res.json({ message: `Broadcast sent to ${eligible.length} eligible staff.`, broadcast: broadcastDoc });
}
