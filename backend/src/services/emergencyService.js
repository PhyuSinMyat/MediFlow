// Business logic for emergency shift-coverage broadcasts — extracted from
// emergencyController so it can also be triggered programmatically (the
// Understaffed Crew conflict's "Broadcast Shift" resolution action reuses
// this exact function, not a copy of it).
import Staff, { ACTIVE_STAFF_FILTER } from "../models/Staff.js";
import Availability from "../models/Availability.js";
import EmergencyBroadcast from "../models/EmergencyBroadcast.js";
import { sendText, notifyDirector } from "./whatsappService.js";
import { emitUpdate } from "./realtimeService.js";
import { isAlreadyScheduled } from "./scheduleService.js";

// Part-timers have no recurring `pattern`, so unlike full-timers they're
// never automatically "on the roster" — an emergency broadcast may only
// reach one if the Director has approved their availability for this exact
// date (see models/Availability.js + the "Set Availability" WhatsApp Flow).
// Full-timers skip this check entirely, same eligibility as before this
// feature existed.
async function isEligiblePartTimer(staffId, date) {
  const match = await Availability.findOne({ staffId, status: "approved", dates: date }).lean();
  return Boolean(match);
}

// Exported so recommendationService.js's candidate ranking (used by Conflict
// Resolution's assign/replace actions, not just emergency broadcasts) can
// apply the exact same rule — otherwise a Director could pick a part-timer
// straight off the recommendation list for a date they were never actually
// approved for, sidestepping the broadcast-accept flow entirely.
export async function passesAvailabilityGate(staffMember, date) {
  if (staffMember.employmentType !== "part-time") return true;
  return isEligiblePartTimer(staffMember.id, date);
}

const CLAIM_WINDOW_MS = 10 * 60 * 1000;

async function expireBroadcast(id) {
  const current = await EmergencyBroadcast.findOne({ id });
  if (!current || current.status !== "open") return;
  current.status = "expired";
  await current.save();
  emitUpdate("emergency:updated");
  await notifyDirector(
    `⚠️ *No eligible replacement found*\n\n📅 ${current.date} · ${current.start}–${current.end}\n🚑 ${current.ambulance}\n\nPlease assign manually.`
  );
}

// Run once at server startup, alongside seedIfEmpty(). The setTimeout in
// createEmergencyBroadcast only lives in this process's memory — a restart,
// crash, or Render free-tier spin-down loses it, leaving that broadcast
// "open" forever. That's not just cosmetic clutter in the Director's
// Emergency tab: a stale open broadcast can still match a later ACCEPT
// reply (see handleEmergencyAccept's findOne), silently assigning the wrong
// shift. Sweeping these on boot means "open" always genuinely means "still
// within its claim window", regardless of what happened while the process
// was down.
export async function expireStaleOpenBroadcasts() {
  const cutoff = new Date(Date.now() - CLAIM_WINDOW_MS);
  const stale = await EmergencyBroadcast.find({ status: "open", createdAt: { $lt: cutoff } });
  for (const b of stale) await expireBroadcast(b.id);
  if (stale.length) console.log(`⏱️  Expired ${stale.length} stale emergency broadcast(s) from before the last restart.`);
}

// When `staffId` is given, the broadcast targets that one person only —
// e.g. a Director re-offering a shift to someone specific, or a targeted
// emergency assignment — instead of fanning out to every eligible staff
// member of `role`. Still enforces the same "not already scheduled that
// day" safety check a role-wide broadcast does; it only skips the ROLE
// filter, not the double-booking one.
export async function createEmergencyBroadcast({ date, start, end, ambulance, role, staffId, rosterYear, rosterMonth, rosterRole, rosterSlot }) {
  // Excludes archived/terminated staff — a departed employee can't be
  // broadcast to or targeted, whether by role-wide fanout or by staffId.
  const allStaff = await Staff.find(ACTIVE_STAFF_FILTER).lean();
  let eligible = [];

  if (staffId) {
    const target = allStaff.find((s) => s.id === staffId);
    if (!target) throw new Error("Selected staff member not found.");
    if (await isAlreadyScheduled(target.id, date)) {
      throw new Error(`${target.name} is already scheduled on ${date} — pick another date or staff member.`);
    }
    if (!(await passesAvailabilityGate(target, date))) {
      throw new Error(`${target.name} is a part-timer with no approved availability on ${date} — pick another date or staff member.`);
    }
    eligible = [target];
  } else {
    for (const s of allStaff) {
      if (role && s.role.toLowerCase() !== role.toLowerCase()) continue;
      if (await isAlreadyScheduled(s.id, date))                continue;
      if (!(await passesAvailabilityGate(s, date)))             continue;
      eligible.push(s);
    }
    if (eligible.length === 0) {
      throw new Error("No eligible staff found — everyone matching that role is already scheduled that day, or (for part-timers) hasn't been approved as available.");
    }
  }

  const now = new Date();
  const broadcastDoc = {
    id: `EM-${Date.now()}`, date, start, end, ambulance, role: role || (staffId ? eligible[0].role : "Any"),
    rosterYear: rosterYear ?? null, rosterMonth: rosterMonth ?? null, rosterRole: rosterRole ?? null, rosterSlot: rosterSlot ?? null,
    candidates: eligible.map((s) => s.id),
    responses: eligible.map((s) => ({ staffId: s.id, status: "sent", sentAt: now, respondedAt: null })),
    status: "open", claimedBy: null, createdAt: now,
  };
  await EmergencyBroadcast.create(broadcastDoc);
  emitUpdate("emergency:updated");

  const acceptCopy = staffId
    ? "Reply *ACCEPT* within 10 minutes to confirm you'll cover this shift, or *DECLINE* if you can't."
    : "Reply *ACCEPT* within 10 minutes if you can cover this shift, or *DECLINE* if you can't. First to reply ACCEPT gets assigned.";
  for (const person of eligible) {
    await sendText(person.phone,
      `🚨 *URGENT — Shift Coverage Needed*\n\n📅 ${date}\n⏰ ${start}–${end}\n🚑 ${ambulance}\n\n${acceptCopy}`
    );
  }

  setTimeout(() => {
    expireBroadcast(broadcastDoc.id).catch((err) => console.error("❌ broadcast expiry error:", err.message));
  }, CLAIM_WINDOW_MS);

  return {
    message: staffId ? `Broadcast sent to ${eligible[0].name}.` : `Broadcast sent to ${eligible.length} eligible staff.`,
    broadcast: broadcastDoc,
  };
}
