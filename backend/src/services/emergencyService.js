// Business logic for emergency shift-coverage broadcasts — extracted from
// emergencyController so it can also be triggered programmatically (the
// Understaffed Crew conflict's "Broadcast Shift" resolution action reuses
// this exact function, not a copy of it).
import Staff from "../models/Staff.js";
import EmergencyBroadcast from "../models/EmergencyBroadcast.js";
import { sendText, notifyDirector } from "./whatsappService.js";
import { emitUpdate } from "./realtimeService.js";
import { isAlreadyScheduled } from "./scheduleService.js";

const CLAIM_WINDOW_MS = 10 * 60 * 1000;

export async function createEmergencyBroadcast({ date, start, end, ambulance, role }) {
  const allStaff = await Staff.find().lean();
  const eligible = [];
  for (const s of allStaff) {
    if (role && s.role.toLowerCase() !== role.toLowerCase()) continue;
    if (await isAlreadyScheduled(s.id, date))                continue;
    eligible.push(s);
  }
  if (eligible.length === 0) {
    throw new Error("No eligible staff found — everyone matching that role is already scheduled that day.");
  }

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

  return { message: `Broadcast sent to ${eligible.length} eligible staff.`, broadcast: broadcastDoc };
}
