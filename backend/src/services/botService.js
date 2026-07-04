import Staff from "../models/Staff.js";
import Shift from "../models/Shift.js";
import LeaveRequest from "../models/LeaveRequest.js";
import EmergencyBroadcast from "../models/EmergencyBroadcast.js";
import Session from "../models/Session.js";
import SessionHistory from "../models/SessionHistory.js";
import { sendText, sendTemplate, notifyDirector } from "./whatsappService.js";
import { emitUpdate } from "./realtimeService.js";
import { detectConflicts } from "./scheduleService.js";

// ── Bot step definitions ──────────────────────────────────────────────────────

export const STEPS = [
  {
    field: "fullName",
    ask: "👤 *What is your full name?*\n\nPlease reply with your full name as per employment records.\n_Example: Sarah Lim_",
    validate(v) {
      if (!v || v.trim().length < 2) return "Name must be at least 2 characters.";
      if (!/[a-zA-Z]/.test(v))       return "Name must contain letters.";
      return null;
    },
    clean: (v) => v.trim(),
  },
  {
    field: "role",
    ask: "🏥 *What is your role?*\n\nPlease reply with one of:\n\n• *Driver*\n• *Paramedic*\n• *EMT*",
    validate(v) {
      if (!["driver", "paramedic", "emt"].includes(v.trim().toLowerCase()))
        return "Please reply with *Driver*, *Paramedic*, or *EMT*.";
      return null;
    },
    clean: (v) => ({ driver: "Driver", paramedic: "Paramedic", emt: "EMT" }[v.trim().toLowerCase()]),
  },
  {
    field: "leaveDates",
    ask: "📅 *What date(s) are you taking leave?*\n\n_Example: 10 Jul 2026_ or _10–12 Jul 2026_",
    validate(v) {
      if (!v || v.trim().length < 5) return "Please enter a valid date or date range.";
      if (!/\d/.test(v))             return "Date must include numbers.";

      const years = v.match(/\b(20\d{2})\b/g)?.map(Number) ?? [];
      if (years.length === 0)       return "Please include the year, e.g. 10 Jul 2026.";
      if (years.some((y) => y > 2026))
        return `❌ Leave can only be applied for dates in *2026*. "${v.trim()}" falls in a future year — please enter a 2026 date.`;
      if (years.some((y) => y < 2026))
        return `❌ Leave can only be applied for dates in *2026*. Please enter a 2026 date.`;
      return null;
    },
    clean: (v) => v.trim(),
  },
  {
    field: "ambulance",
    ask: "🚑 *What is your Ambulance ID?*\n\n_Example: AMB-01_",
    validate(v) {
      if (!v || v.trim().length < 2) return "Please enter a valid ambulance ID.";
      return null;
    },
    clean: (v) => v.trim().toUpperCase(),
  },
  {
    field: "leaveType",
    ask: "📋 *What type of leave are you applying for?*\n\nPlease reply with:\n\n• *Medical Leave* (or MC)\n• *Annual Leave* (or AL)\n• *Emergency Leave*\n• *Unpaid Leave*",
    validate(v) {
      const valid = ["medical leave", "mc", "annual leave", "al", "emergency leave", "emergency", "unpaid leave", "unpaid"];
      if (!valid.includes(v.trim().toLowerCase()))
        return "Please choose: *Medical Leave*, *Annual Leave*, *Emergency Leave*, or *Unpaid Leave*.";
      return null;
    },
    clean(v) {
      const map = {
        "medical leave": "Medical Leave", "mc": "Medical Leave",
        "annual leave":  "Annual Leave",  "al": "Annual Leave",
        "emergency leave": "Emergency Leave", "emergency": "Emergency Leave",
        "unpaid leave":  "Unpaid Leave",  "unpaid": "Unpaid Leave",
      };
      return map[v.trim().toLowerCase()];
    },
  },
  {
    field: "mcDocument",
    ask: "📎 *Please upload your Medical Certificate (MC).*\n\n⚠️ *MC is required for Medical Leave.*\n\nSend a photo or PDF of your MC.\n_For other leave types, type *skip* to proceed._",
    validate(v, data, hasMedia) {
      if (data.leaveType === "Medical Leave" && !hasMedia && v.trim().toLowerCase() !== "skip")
        return "MC is required for Medical Leave. Please upload a photo or PDF.";
      return null;
    },
    clean: (v, hasMedia) => (hasMedia ? "[Document uploaded]" : "N/A"),
  },
];

const LABELS = {
  fullName: "Name", role: "Role", leaveDates: "Date(s)",
  ambulance: "Ambulance", leaveType: "Leave Type", mcDocument: "Document",
};

// Moves a phone's in-progress session into permanent history instead of
// discarding it — the active session still has to be deleted so the phone can
// start a new conversation, but the record of what happened is never lost.
export async function archiveSession(phone, reason) {
  const session = await Session.findOne({ phone });
  if (!session) return;
  await SessionHistory.create({ phone, step: session.step, data: session.data, endedAt: new Date(), reason });
  await Session.deleteOne({ phone });
}

export async function handleEmergencyAccept(phone) {
  try {
    const person    = await Staff.findOne({ phone });
    const broadcast = person && await EmergencyBroadcast.findOne({ status: "open", candidates: person.id });

    if (!broadcast) {
      await sendText(phone, "There's no open emergency shift for you to accept right now.");
      return;
    }

    broadcast.status    = "filled";
    broadcast.claimedBy = person.id;
    broadcast.filledAt  = new Date();

    const winnerResponse = broadcast.responses?.find((r) => r.staffId === person.id);
    if (winnerResponse) {
      winnerResponse.status      = "accepted";
      winnerResponse.respondedAt = new Date();
    }
    broadcast.markModified("responses");
    await broadcast.save();

    await Shift.create({
      id: `SH-${Date.now()}`, staffId: person.id,
      date: broadcast.date, start: broadcast.start, end: broadcast.end, ambulance: broadcast.ambulance,
      status: "scheduled", released: true, reminderSent: false,
    });

    // Slotting an emergency shift next to the crew member's existing roster
    // can breach their rest period even though the eligibility filter already
    // ruled out same-day double-booking — rescan right away.
    detectConflicts().catch((err) => console.error("❌ conflict scan error:", err.message));

    await sendText(phone,
      `✅ *You're confirmed!*\n\n📅 ${broadcast.date}\n⏰ ${broadcast.start}–${broadcast.end}\n🚑 ${broadcast.ambulance}\n\nThank you for stepping up! 🙏`
    );

    for (const candId of broadcast.candidates) {
      if (candId === person.id) continue;
      const cand = await Staff.findOne({ id: candId });
      if (cand) await sendText(cand.phone, `ℹ️ The urgent shift on ${broadcast.date} (${broadcast.start}–${broadcast.end}) has been filled by another team member. Thanks for responding!`);
    }

    await notifyDirector(
      `✅ *Emergency shift filled*\n\n📅 ${broadcast.date} · ${broadcast.start}–${broadcast.end}\n🚑 ${broadcast.ambulance}\n👤 Covered by: ${person.name}\n\nRoster updated successfully.`
    );
  } finally {
    emitUpdate("emergency:updated");
  }
}

export async function handleEmergencyDecline(phone) {
  try {
    const person    = await Staff.findOne({ phone });
    const broadcast = person && await EmergencyBroadcast.findOne({ status: "open", candidates: person.id });

    if (!broadcast) {
      await sendText(phone, "There's no open emergency shift for you to respond to right now.");
      return;
    }

    const response = broadcast.responses?.find((r) => r.staffId === person.id);
    if (response) {
      response.status      = "declined";
      response.respondedAt = new Date();
    }
    broadcast.markModified("responses");
    await broadcast.save();

    await sendText(phone, "Thanks for letting us know — you've been marked as unavailable for this shift.");
  } finally {
    emitUpdate("emergency:updated");
  }
}

export async function handleMessage(phone, text, hasMedia) {
  const lower   = (text || "").trim().toLowerCase();
  const session = await Session.findOne({ phone });

  console.log(`🤖 handleMessage | phone=${phone} | text="${text}" | hasMedia=${hasMedia} | step=${session?.step ?? "none"}`);

  // ── Emergency shift claim/decline (works regardless of any active leave session) ──
  if (lower === "accept") {
    await handleEmergencyAccept(phone);
    return;
  }
  if (lower === "decline") {
    await handleEmergencyDecline(phone);
    return;
  }

  // ── No active session ──
  if (!session) {
    if (lower === "leave") {
      await Session.create({ phone, step: 0, data: {} });
      await sendText(phone,
        "👋 Hello! Welcome to *EFAR Leave Management*.\n\n" +
        "I will guide you through your application step by step. Let's begin! 😊\n\n" +
        "━━━━━━━━━━━━━━━━━━━━━"
      );
      await sendText(phone, STEPS[0].ask);
    } else {
      await sendText(phone,
        "👋 Hi! I'm the *EFAR Operations Bot*.\n\n" +
        "Type *leave* to apply for leave."
      );
    }
    return;
  }

  const { step, data } = session;
  const stepConf = STEPS[step];

  if (!stepConf) {
    await archiveSession(phone, "expired");
    await sendText(phone, "Session expired. Type *leave* to start again.");
    return;
  }

  // ── Validate reply ──
  const error = stepConf.validate ? stepConf.validate(text, data, hasMedia) : null;
  if (error) {
    await sendText(phone, `❌ ${error}\n\n${stepConf.ask}`);
    return;
  }

  // ── Store answer ──
  const cleaned = stepConf.clean ? stepConf.clean(text, hasMedia) : text.trim();
  data[stepConf.field] = cleaned;
  session.markModified("data");
  await sendText(phone, `✅ *${LABELS[stepConf.field]}:* ${cleaned}`);

  session.step += 1;
  await session.save();

  if (session.step < STEPS.length) {
    await sendText(phone, STEPS[session.step].ask);
    return;
  }

  // ── All steps done — submit ──
  await archiveSession(phone, "completed");

  const record = {
    id:          `LR-${Date.now()}`,
    phone,
    ...data,
    status:      "pending",
    submittedAt: new Date(),
  };
  await LeaveRequest.create(record);
  console.log("✅ Leave request saved:", record.id);

  // Send confirmation template (best effort)
  try {
    await sendTemplate(phone, "leave_request_confirmation", [
      data.fullName, data.role, data.leaveDates,
      data.ambulance, data.leaveType, record.id,
    ]);
  } catch (_) { /* ignore template errors */ }

  await sendText(phone,
    `📋 *Leave Request Submitted!*\n\n` +
    `• *Name:*       ${data.fullName}\n` +
    `• *Role:*       ${data.role}\n` +
    `• *Date(s):*    ${data.leaveDates}\n` +
    `• *Ambulance:*  ${data.ambulance}\n` +
    `• *Leave Type:* ${data.leaveType}\n` +
    `• *Reference:*  ${record.id}\n\n` +
    `Your application has been sent to the *Operations Director* for review.\n` +
    `You will receive a WhatsApp notification once a decision is made. 🙏`
  );

  // Director is notified last — after the applicant has their own confirmation.
  await notifyDirector(
    `📋 *New Leave Request*\n\n` +
    `• *Name:*       ${data.fullName}\n` +
    `• *Role:*       ${data.role}\n` +
    `• *Date(s):*    ${data.leaveDates}\n` +
    `• *Ambulance:*  ${data.ambulance}\n` +
    `• *Leave Type:* ${data.leaveType}\n` +
    `• *Reference:*  ${record.id}\n\n` +
    `Review it in the Leave Management dashboard.`
  );
}
