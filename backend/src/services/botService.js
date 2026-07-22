import Staff from "../models/Staff.js";
import Shift from "../models/Shift.js";
import LeaveRequest from "../models/LeaveRequest.js";
import EmergencyBroadcast from "../models/EmergencyBroadcast.js";
import Session from "../models/Session.js";
import SessionHistory from "../models/SessionHistory.js";
import Roster from "../models/Roster.js";
import { sendText, sendTemplate, notifyDirector } from "./whatsappService.js";
import { submitAvailability } from "../controllers/availabilityController.js";
import { emitUpdate } from "./realtimeService.js";
import { triggerConflictRescan, getUpcomingWeekDates, buildAvailabilityPrompt, WEEKDAY_LABELS } from "./scheduleService.js";
import { calculateFullSummary } from "./rotaService.js";
import { storeLeaveDocument } from "./mediaService.js";
import { verifyMedicalCertificate } from "./mcVerificationService.js";
import { parseLeaveDates } from "../../utils/rotaLeaveDates.js";
import { AMBULANCE_ID_REGEX } from "../../utils/leaveFieldRules.js";
import { logDecision } from "./decisionLogService.js";
import { checkLeaveTypeLimit, checkNoOverlappingRequest, getActiveLeaveTypes } from "./leaveBalanceService.js";

// Well-known short aliases for the leave types staff type most often — kept
// as a convenience on top of (not instead of) the live LeaveType catalog
// below, so "MC"/"AL" still work but a brand-new admin-created type (with no
// alias of its own) is still selectable by typing its exact name.
const LEAVE_TYPE_ALIASES = {
  mc: "Medical Leave", al: "Annual Leave",
  emergency: "Emergency Leave", unpaid: "Unpaid Leave",
};

// Resolves whatever the staff member typed against the LIVE, admin-
// configurable leave type catalog (same released+enabled+not-deleted set
// the web portal uses) instead of a hardcoded whitelist — a type renamed,
// added, or disabled in the Leave Type Management screen is reflected here
// immediately, with no separate bot-side list to keep in sync.
async function resolveLeaveType(input) {
  const raw = input.trim().toLowerCase();
  const aliased = LEAVE_TYPE_ALIASES[raw];
  const activeTypes = await getActiveLeaveTypes();
  const match = activeTypes.find((t) => t.name.toLowerCase() === (aliased || raw).toLowerCase());
  return match ? match.name : null;
}

// Most steps' `ask` is a plain string; some are a function instead — the
// leaveType step's reads the live leave-type catalog (no `data` needed), the
// availability step's builds the prompt from *this session's* week dates
// (`data` needed) — this resolves either, passing `data` through regardless
// of whether a given step's function actually uses it.
async function stepAsk(stepConf, data) {
  return typeof stepConf.ask === "function" ? await stepConf.ask(data) : stepConf.ask;
}

async function leaveTypePrompt() {
  const activeTypes = await getActiveLeaveTypes();
  const lines = activeTypes.map((t) => {
    const alias = Object.entries(LEAVE_TYPE_ALIASES).find(([, name]) => name === t.name)?.[0];
    return `• *${t.name}*${alias ? ` (or ${alias.toUpperCase()})` : ""}`;
  });
  return `📋 *What type of leave are you applying for?*\n\nPlease reply with:\n\n${lines.join("\n")}`;
}

// Same normalization used everywhere else phone numbers get matched
// (leaveController.js, rotaService.js) — WhatsApp's `from` is digits-only,
// but Staff.phone isn't guaranteed to be stored the same way.
function normPhone(p) {
  return String(p).replace(/\D/g, "");
}

async function findStaffByPhone(phone) {
  const target = normPhone(phone);
  const all = await Staff.find().lean();
  return all.find((s) => normPhone(s.phone) === target) || null;
}

// ── Bot step definitions ──────────────────────────────────────────────────────
// Name and role are never asked here — the applicant is already identified
// by their WhatsApp number (see findStaffByPhone, called when "leave" starts
// a session), so data.fullName/data.role are pre-filled from their real
// Staff record before the first of these steps ever runs.

export const STEPS = [
  {
    field: "leaveDates",
    ask: "📅 *What date(s) are you taking leave?*\n\n_Example: 10 Jul 2026_ or _10–12 Jul 2026_",
    validate(v) {
      if (!v || v.trim().length < 5) return "Please enter a valid date or date range.";
      if (!/\d/.test(v))             return "Date must include numbers.";

      const years = v.match(/\b(20\d{2})\b/g)?.map(Number) ?? [];
      if (years.length === 0)       return "Please include the year, e.g. 10 Jul 2026.";
      if (years.some((y) => y > 2026))
        return `Leave can only be applied for dates in *2026*. "${v.trim()}" falls in a future year — please enter a 2026 date.`;
      if (years.some((y) => y < 2026))
        return `Leave can only be applied for dates in *2026*. Please enter a 2026 date.`;
      // Same parser the rota/leave-sync system uses (rotaLeaveDates.js) — if
      // it can't extract a single real date from this text, the roster sync
      // wouldn't be able to either, so reject it here instead of accepting
      // a leave request nothing downstream can act on.
      if (parseLeaveDates(v).length === 0)
        return "We couldn't understand that date format. Please try again, e.g. *10 Jul 2026* or *10–12 Jul 2026*.";
      return null;
    },
    clean: (v) => v.trim(),
  },
  {
    field: "ambulance",
    ask: "🚑 *What is your Ambulance ID?*\n\n_Example: AMB-01_",
    validate(v) {
      if (!v || v.trim().length < 2) return "Please enter a valid ambulance ID.";
      if (!AMBULANCE_ID_REGEX.test(v.trim()))
        return "Please enter the Ambulance ID in the format *AMB-01* (AMB- followed by 2 digits).";
      return null;
    },
    clean: (v) => v.trim().toUpperCase(),
  },
  {
    field: "leaveType",
    ask: leaveTypePrompt,
    async validate(v) {
      const resolved = await resolveLeaveType(v);
      if (!resolved) {
        const activeTypes = await getActiveLeaveTypes();
        return `Please choose one of: ${activeTypes.map((t) => `*${t.name}*`).join(", ")}.`;
      }
      return null;
    },
    clean: (v) => resolveLeaveType(v),
  },
  {
    field: "mcDocument",
    ask: "📎 *Please upload your Medical Certificate (MC).*\n\n⚠️ *MC is required for Medical Leave.*\n\nSend a photo or PDF of your MC.\n_For other leave types, type *skip* to proceed._",
    validate(v, data, media) {
      if (data.leaveType === "Medical Leave" && !media && v.trim() !== "skip")
        return "MC is required for Medical Leave. Please upload a photo or PDF.";
      return null;
    },
    // Real upload + AI verification happens in handleMessage (async, needs
    // network calls) — this fallback only fires when that pipeline wasn't
    // configured/reachable, or nothing was uploaded at all.
    clean: (v, media) => (media ? "[Document uploaded — storage unavailable]" : "N/A"),
  },
];

const DAY_ALIASES = {
  mon: "mon", monday: "mon",
  tue: "tue", tues: "tue", tuesday: "tue",
  wed: "wed", weds: "wed", wednesday: "wed",
  thu: "thu", thur: "thu", thurs: "thu", thursday: "thu",
  fri: "fri", friday: "fri",
  sat: "sat", saturday: "sat",
  sun: "sun", sunday: "sun",
};
const ALL_WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

// Free-text day names → weekday abbreviations, e.g. "Mon, Wed, Fri" or
// "monday and thursday" → ["mon","wed","fri"]/["mon","thu"]. "all"/"every
// day" is a shortcut for the full week — handled separately from the
// word-by-word match since neither word is itself a day name.
function parseDayNames(text) {
  const lower = String(text).toLowerCase();
  if (/\ball\b|every ?day/.test(lower)) return [...ALL_WEEKDAYS];

  const found = new Set();
  for (const token of lower.match(/[a-z]+/g) || []) {
    const day = DAY_ALIASES[token];
    if (day) found.add(day);
  }
  // Preserve week order (Mon→Sun) regardless of the order they were typed in.
  return ALL_WEEKDAYS.filter((d) => found.has(d));
}

// Single-step flow (vs. leave's multi-step one) — the part-timer just
// answers "which days", triggered either by them typing *availability*
// themselves or by the weekly auto-request (scheduleService.js's
// requestWeeklyAvailability). `ask` needs `data.weekDates` (the specific
// week this session is asking about), set when the session is created.
export const AVAILABILITY_STEPS = [
  {
    field: "days",
    ask: (data) => buildAvailabilityPrompt(data.weekDates),
    validate(v) {
      const trimmed = v.trim().toLowerCase();
      if (trimmed === "none" || trimmed === "not available") return null;
      if (!parseDayNames(v).length)
        return "Please reply with the day(s) you can work, e.g. *Mon, Wed, Fri* — or *all* for every day, or *none* if you can't work at all that week.";
      return null;
    },
    clean(v) {
      const trimmed = v.trim().toLowerCase();
      return trimmed === "none" || trimmed === "not available" ? [] : parseDayNames(v);
    },
  },
];

// Downloads the media from WhatsApp, uploads it to Cloudinary, and runs the
// AI sanity-check — never throws: any failure at any stage degrades to the
// same placeholder behavior the bot had before this pipeline existed, so a
// leave request is never blocked by a storage/AI outage.
async function processMcUpload(media) {
  try {
    const { url } = await storeLeaveDocument(media.id, media.mimeType);
    const verification = await verifyMedicalCertificate(url, media.mimeType);
    return { mcDocument: url, mcVerification: verification };
  } catch (err) {
    console.error("❌ MC upload error:", err.message);
    return {
      mcDocument: "[Document uploaded — storage unavailable]",
      mcVerification: { status: "unverified", reason: "Upload failed — needs manual review." },
    };
  }
}

const LABELS = {
  leaveDates: "Date(s)", ambulance: "Ambulance", leaveType: "Leave Type", mcDocument: "Document",
  days: "Day(s)",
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

// Writes the emergency broadcast's winner into the exact Roster slot the
// originating Understaffed Crew conflict flagged as missing — mirrors
// conflictResolutionService.resolveUnderstaffedCrew's assign_candidate
// branch (same row.subs shape, same summary recompute), since accepting an
// emergency broadcast is really just a delayed version of that same action.
async function applyRosterCoverage(broadcast, person) {
  const doc = await Roster.findOne({ year: broadcast.rosterYear, month: broadcast.rosterMonth, role: broadcast.rosterRole });
  const row = doc?.roster.find((r) => r.date === broadcast.date);
  if (!doc || !row) {
    console.error(`❌ emergency accept: Roster row not found (${broadcast.rosterYear}-${broadcast.rosterMonth} ${broadcast.rosterRole} ${broadcast.date}) — Shift record was still created.`);
    return;
  }
  row.subs = { ...(row.subs || {}), [broadcast.rosterSlot]: { staffId: person.id, name: person.name } };
  doc.markModified("roster");
  doc.summary = calculateFullSummary(doc.roster);
  doc.markModified("summary");
  await doc.save();
  emitUpdate("schedule:updated");
}

export async function handleEmergencyAccept(phone) {
  try {
    const person = await Staff.findOne({ phone });
    // Sorted newest-first: a staff member can be an eligible candidate on
    // more than one still-open broadcast at once (e.g. several understaffed
    // shifts broadcast in quick succession, or an older one whose in-memory
    // expiry timer was lost to a server restart before it could mark itself
    // "expired"). Without an explicit sort, MongoDB has no guaranteed order,
    // so a bare ACCEPT could silently claim the wrong shift. "ACCEPT" always
    // means "the most recent message I got", so match on that.
    const broadcast = person && await EmergencyBroadcast.findOne({ status: "open", candidates: person.id }).sort({ createdAt: -1 });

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

    // Only set when this broadcast came from an Understaffed Crew
    // "Broadcast Shift" resolution (see conflictResolutionService.js) —
    // writes the winner straight into that Roster slot so the Monthly
    // Schedule (the view Director/staff actually look at) shows them as
    // covering, not just the sparser Shift collection above.
    if (broadcast.rosterYear && broadcast.rosterMonth && broadcast.rosterRole && broadcast.rosterSlot) {
      await applyRosterCoverage(broadcast, person);
    }

    // Slotting an emergency shift next to the crew member's existing roster
    // can push them over the weekly hour limit even though the eligibility
    // filter already ruled out same-day double-booking — rescan right away
    // (both the Shift collection and, since accepting can now fill a Roster
    // slot too, the Monthly Schedule's own conflict scan).
    triggerConflictRescan();

    await sendText(phone,
      `✅ *You're confirmed!*\n\n📅 ${broadcast.date}\n⏰ ${broadcast.start}–${broadcast.end}\n🚑 ${broadcast.ambulance}\n\nThank you for stepping up! 🙏`
    );

    for (const candId of broadcast.candidates) {
      if (candId === person.id) continue;
      const cand = await Staff.findOne({ id: candId });
      if (cand) await sendText(cand.phone, `ℹ️ The urgent shift on ${broadcast.date} (${broadcast.start}–${broadcast.end}) has been filled by another team member. Thanks for responding!`);
    }

    const scheduleNote = broadcast.rosterSlot ? "Monthly Schedule updated — they now show as covering that slot." : "Logged as a scheduled shift.";
    await notifyDirector(
      `✅ *Emergency shift filled*\n\n📅 ${broadcast.date} · ${broadcast.start}–${broadcast.end}\n🚑 ${broadcast.ambulance}\n👤 Covered by: ${person.name}\n\n${scheduleNote}`
    );

    // A staff member accepting an emergency broadcast is a real, self-service
    // decision, not a Director click — recorded that way (decidedByRole
    // "Staff") rather than misattributing it to whoever's logged into the
    // portal. Coverage always goes from open→filled, so operationalImpact is
    // honestly "Low" (risk reduced), never a fabricated urgency score.
    await logDecision({
      decisionType: "emergency_assignment",
      decidedBy: person.name,
      decidedByRole: "Staff",
      affectedEmployee: person.name,
      staffType: person.role,
      affectedAmbulance: broadcast.ambulance,
      reason: `Accepted emergency shift on ${broadcast.date} (${broadcast.start}–${broadcast.end})`,
      operationalImpact: "Low",
      status: "Assigned",
      before: { status: "open" },
      after: { status: "filled", coveredBy: person.name },
      sourceType: "EmergencyBroadcast",
      sourceId: broadcast.id,
    }).catch((err) => console.error("❌ decision log error (emergency accept):", err.message));
  } finally {
    emitUpdate("emergency:updated");
  }
}

export async function handleEmergencyDecline(phone) {
  try {
    const person    = await Staff.findOne({ phone });
    const broadcast = person && await EmergencyBroadcast.findOne({ status: "open", candidates: person.id }).sort({ createdAt: -1 });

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

export async function handleMessage(phone, text, media) {
  const lower   = (text || "").trim().toLowerCase();
  const session = await Session.findOne({ phone });

  console.log(`🤖 handleMessage | phone=${phone} | text="${text}" | media=${media ? media.kind : false} | step=${session?.step ?? "none"}`);

  // ── Emergency shift claim/decline (works regardless of any active leave session) ──
  if (lower === "accept") {
    await handleEmergencyAccept(phone);
    return;
  }
  if (lower === "decline") {
    await handleEmergencyDecline(phone);
    return;
  }

  if (session) {
    const stepsArr    = session.flow === "availability" ? AVAILABILITY_STEPS : STEPS;
    const sessionNoun = session.flow === "availability" ? "availability check-in" : "leave application";

    if (lower === "leave" || lower === "availability") {
      // Typing the OTHER flow's command while one is already active — same
      // "finish or cancel first" gate regardless of which is running.
      if (lower !== session.flow) {
        await sendText(phone,
          `📌 You have an active ${sessionNoun} in progress. ` +
          "Please finish or type *cancel* to stop it first."
        );
        return;
      }
      // Typing the SAME flow's command re-shows the current question.
      const currentStep = stepsArr[session.step];
      await sendText(phone,
        `📌 You already have an active ${sessionNoun} in progress. ` +
        "Please answer the current question below, or type *cancel* to start over.\n\n" +
        (currentStep ? await stepAsk(currentStep, session.data) : "Type *cancel* to restart.")
      );
      return;
    }
    if (lower === "cancel") {
      await archiveSession(phone, "cancelled");
      await sendText(phone,
        `✅ Your current ${sessionNoun} has been cancelled. ` +
        "Type *leave* or *availability* when you're ready to start again."
      );
      return;
    }
  }

  // ── No active session ──
  if (!session) {
    if (lower === "availability") {
      const person = await findStaffByPhone(phone);
      if (!person) {
        await sendText(phone,
          "We couldn't find a staff record for this WhatsApp number.\n\n" +
          "Please contact the Operations Director to be added to the staff directory first."
        );
        return;
      }
      if (person.employmentType !== "part-time") {
        await sendText(phone, "ℹ️ Setting availability is only for part-time staff — your shifts already follow your regular schedule.");
        return;
      }
      const weekDates = getUpcomingWeekDates();
      await Session.create({ phone, step: 0, flow: "availability", data: { weekDates } });
      await sendText(phone, buildAvailabilityPrompt(weekDates));
      return;
    }
    if (lower === "leave") {
      const person = await findStaffByPhone(phone);
      if (!person) {
        await sendText(phone,
          "We couldn't find a staff record for this WhatsApp number, so we can't start a leave application.\n\n" +
          "Please contact the Operations Director to be added to the staff directory first."
        );
        return;
      }
      // Part-timers have no fixed schedule to take leave FROM — their
      // Availability submissions (which days they're working) already are
      // the mechanism for saying "not available", so a separate leave
      // request doesn't apply to them.
      if (person.employmentType === "part-time") {
        await sendText(phone, "ℹ️ Leave requests are for full-time staff. As a part-timer, just leave a day off your *availability* instead of applying for leave.");
        return;
      }
      await Session.create({ phone, step: 0, data: { fullName: person.name, role: person.role } });
      await sendText(phone,
        `👋 Hello *${person.name}*! Welcome to *EFAR Leave Management*.\n\n` +
        `We've matched you to your staff record (${person.role}), so there's no need to re-enter your name or role.\n\n` +
        "I will guide you through the rest of your application step by step. Let's begin! 😊\n\n" +
        "━━━━━━━━━━━━━━━━━━━━━"
      );
      await sendText(phone, await stepAsk(STEPS[0]));
    } else {
      const person = await findStaffByPhone(phone);
      const commandLine = person?.employmentType === "part-time"
        ? "Type *availability* to set the days you can work."
        : "Type *leave* to apply for leave.";
      await sendText(phone,
        "👋 Hi! I'm the *EFAR Operations Bot*.\n\n" + commandLine
      );
    }
    return;
  }

  const { step, data, flow } = session;
  const stepsArr = flow === "availability" ? AVAILABILITY_STEPS : STEPS;
  const stepConf = stepsArr[step];

  if (!stepConf) {
    await archiveSession(phone, "expired");
    await sendText(phone, "Session expired. Type *leave* or *availability* to start again.");
    return;
  }

  // ── Validate reply ── (may be async — e.g. fullName checks the Staff schedule)
  const error = stepConf.validate ? await stepConf.validate(text, data, media) : null;
  if (error) {
    await sendText(phone, `❌ ${error}\n\n${await stepAsk(stepConf, data)}`);
    return;
  }

  // ── Store answer ──
  let cleaned;
  if (stepConf.field === "mcDocument" && media) {
    await sendText(phone, "⏳ Uploading and checking your document...");
    const result = await processMcUpload(media);
    cleaned = result.mcDocument;
    data.mcVerification = result.mcVerification;
  } else {
    cleaned = stepConf.clean ? await stepConf.clean(text, media) : text.trim();
  }
  data[stepConf.field] = cleaned;
  session.markModified("data");

  if (stepConf.field === "mcDocument" && data.mcVerification) {
    const verdictText = { verified: "✅ looks valid", flagged: "⚠️ flagged for director review", unverified: "📥 received (unverified)" }[data.mcVerification.status];
    await sendText(phone, `✅ *${LABELS[stepConf.field]}:* ${verdictText}`);
  } else if (stepConf.field === "days") {
    const displayValue = cleaned.length ? cleaned.map((d) => WEEKDAY_LABELS[d]).join(", ") : "None";
    await sendText(phone, `✅ *${LABELS[stepConf.field]}:* ${displayValue}`);
  } else {
    await sendText(phone, `✅ *${LABELS[stepConf.field]}:* ${cleaned}`);
  }

  // ── Immediate rejection: same-day conflict is knowable from the date
  // alone (checkNoOverlappingRequest is cross-leave-type — see
  // leaveBalanceService.js), so don't make the applicant answer the
  // remaining steps (ambulance/leaveType/mcDocument) for a request that's
  // already dead — check it the moment the date is given instead of
  // waiting until all steps are done. ──
  if (stepConf.field === "leaveDates") {
    const overlapCheck = await checkNoOverlappingRequest({ phone, parsedDates: parseLeaveDates(cleaned) });
    if (!overlapCheck.allowed) {
      await archiveSession(phone, "rejected");
      await sendText(phone,
        `❌ *Leave Request Not Submitted*\n\n${overlapCheck.error}\n\n` +
        `Type *leave* to start a new application for a different date.`
      );
      return;
    }
  }

  session.step += 1;
  await session.save();

  if (session.step < stepsArr.length) {
    await sendText(phone, await stepAsk(stepsArr[session.step], data));
    return;
  }

  // ── All steps done — submit (availability has no entitlement check like
  // leave does below, so it submits immediately) ──
  if (flow === "availability") {
    await archiveSession(phone, "completed");

    const days = Array.isArray(data.days) ? data.days : [];
    if (!days.length) {
      await sendText(phone, "👍 No worries — noted that you're not available this week. Type *availability* anytime if that changes.");
      return;
    }

    const dates = (data.weekDates || []).filter((wd) => days.includes(wd.weekday)).map((wd) => wd.date);
    const person = await findStaffByPhone(phone);
    if (!person) {
      console.error(`❌ Availability completion: no Staff record found for ${phone} — record not created.`);
      return;
    }
    const record = await submitAvailability({ staff: person, dates });

    await sendText(phone,
      `📅 *Availability Submitted!*\n\n` +
      `• *Day(s):*    ${dates.join(", ")}\n` +
      `• *Reference:* ${record.id}\n\n` +
      `Sent to the *Operations Director* for approval.\n` +
      `You'll get a WhatsApp notification once it's reviewed. 🙏`
    );
    return;
  }

  // ── All steps done — check the leave-type entitlement before submitting
  // (the overlap check already ran immediately after the leaveDates step,
  // above) ──
  const parsedDates = parseLeaveDates(data.leaveDates);

  const limitCheck = await checkLeaveTypeLimit({ phone, leaveType: data.leaveType, parsedDates });
  if (!limitCheck.allowed) {
    await archiveSession(phone, "rejected");
    await sendText(phone,
      `❌ *Leave Request Not Submitted*\n\n${limitCheck.error}\n\n` +
      `Type *leave* to start a new application for a different type or a shorter date range.`
    );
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

  if (limitCheck.warning) {
    await sendText(phone, `⚠️ *Leave Balance Warning*\n\n${limitCheck.warning}`);
  }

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
