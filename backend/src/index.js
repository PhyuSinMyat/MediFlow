import express from "express";
import cors    from "cors";
import dotenv  from "dotenv";
import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { connectDB } from "./db.js";
import Staff from "./models/Staff.js";
import Shift from "./models/Shift.js";
import LeaveRequest from "./models/LeaveRequest.js";
import EmergencyBroadcast from "./models/EmergencyBroadcast.js";
import Session from "./models/Session.js";
import SessionHistory from "./models/SessionHistory.js";
import Meta from "./models/Meta.js";
import User from "./models/User.js";
import bcrypt from "bcryptjs";
import { signToken, requireAuth } from "./middleware/auth.js";

dotenv.config();

const app  = express();
const PORT = process.env.PORT || 3001;

// Comma-separated list so both a local dev origin and a deployed frontend
// domain can be allowed at once, e.g. "http://localhost:5173,https://efar.vercel.app".
const ALLOWED_ORIGINS = (process.env.CLIENT_URL || "http://localhost:5173").split(",").map((s) => s.trim());

app.use(cors({ origin: ALLOWED_ORIGINS }));
app.use(express.json());

// ── Live push (Socket.IO) ─────────────────────────────────────────────────────
// Single global broadcast, no rooms/auth — this is a one-Director-dashboard demo.
// Events carry no business payload; the client just refetches GET /api/emergency
// on receipt, so the socket layer never duplicates business logic.
const httpServer = createServer(app);
const io = new SocketIOServer(httpServer, { cors: { origin: ALLOWED_ORIGINS } });
function emitUpdate(event, payload = {}) {
  io.emit(event, payload);
}

app.get("/", (req, res) => {
  res.send(
    "EFAR backend is running.\n\n" +
    "This is an API server — there's no page to view here directly.\n" +
    "Try /healthz for a status check, or open the frontend instead.\n"
  );
});

// ── Credentials ───────────────────────────────────────────────────────────────
const VERIFY_TOKEN   = process.env.VERIFY_TOKEN    || "EFAR_WEBHOOK_2025";
const API_TOKEN      = process.env.ACCESS_TOKEN    || "";
const PHONE_ID       = process.env.PHONE_NUMBER_ID || "";
const WA_URL         = `https://graph.facebook.com/v22.0/${PHONE_ID}/messages`;
const DIRECTOR_PHONE = process.env.DIRECTOR_PHONE  || "";

// Default weekly shift template, used only to seed a handful of staff into a
// brand-new (empty) database. Existing data lives in MongoDB, not here.
const DEFAULT_PATTERN = {
  mon: { start: "08:00", end: "20:00", ambulance: "AMB-01" },
  tue: null,
  wed: { start: "08:00", end: "20:00", ambulance: "AMB-01" },
  thu: null,
  fri: { start: "08:00", end: "20:00", ambulance: "AMB-02" },
  sat: null,
  sun: null,
};

const SEED_STAFF = [
  { id: "S-001", name: "Kumar Raj",   phone: "6591234501", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-002", name: "Nur Aisyah",  phone: "6591234502", role: "Paramedic", pattern: DEFAULT_PATTERN },
  { id: "S-003", name: "Sarah Lim",   phone: "6591234503", role: "EMT",       pattern: DEFAULT_PATTERN },
  { id: "S-004", name: "Marcus Ho",   phone: "6591234504", role: "Driver",    pattern: DEFAULT_PATTERN },
];

// ── WhatsApp send helpers ─────────────────────────────────────────────────────

async function sendText(to, body) {
  console.log(`\n📤 SENDING TO ${to}:\n${body}\n`);
  if (!API_TOKEN || !PHONE_ID) {
    console.error("❌ Missing ACCESS_TOKEN or PHONE_NUMBER_ID in .env — message NOT sent");
    return;
  }
  try {
    const res  = await fetch(WA_URL, {
      method:  "POST",
      headers: { "Authorization": `Bearer ${API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type:    "individual",
        to,
        type: "text",
        text: { body },
      }),
    });
    const data = await res.json();
    if (!res.ok) console.error("❌ WA API error:", JSON.stringify(data.error));
    else         console.log("✅ Sent:", data.messages?.[0]?.id);
  } catch (err) {
    console.error("❌ sendText error:", err.message);
  }
}

async function notifyDirector(body) {
  if (!DIRECTOR_PHONE) {
    console.log(`ℹ️  DIRECTOR_PHONE not set — director alert skipped:\n${body}`);
    return;
  }
  await sendText(DIRECTOR_PHONE, body);
}

async function sendTemplate(to, templateName, params) {
  if (!API_TOKEN || !PHONE_ID) return;
  try {
    const res  = await fetch(WA_URL, {
      method:  "POST",
      headers: { "Authorization": `Bearer ${API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name:       templateName,
          language:   { code: "en" },
          components: [{ type: "body", parameters: params.map((p) => ({ type: "text", text: String(p) })) }],
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) console.error("❌ Template error:", JSON.stringify(data.error));
    else         console.log("✅ Template sent:", templateName);
  } catch (err) {
    console.error("❌ sendTemplate error:", err.message);
  }
}

// ── Bot step definitions ──────────────────────────────────────────────────────

const STEPS = [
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
async function archiveSession(phone, reason) {
  const session = await Session.findOne({ phone });
  if (!session) return;
  await SessionHistory.create({ phone, step: session.step, data: session.data, endedAt: new Date(), reason });
  await Session.deleteOne({ phone });
}

// ── Conversation handler ──────────────────────────────────────────────────────

async function handleEmergencyAccept(phone) {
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

async function handleEmergencyDecline(phone) {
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

async function handleMessage(phone, text, hasMedia) {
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
}

// ── WEBHOOK GET — Meta verification ──────────────────────────────────────────

app.get("/webhook", (req, res) => {
  const mode      = req.query["hub.mode"];
  const token     = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  console.log(`🔐 Webhook verify | mode=${mode} | token=${token}`);

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("✅ Webhook verified!");
    return res.status(200).send(challenge);
  }

  console.log(`❌ Verification failed — expected "${VERIFY_TOKEN}"`);
  return res.sendStatus(403);
});

// ── WEBHOOK POST — receive messages ──────────────────────────────────────────

app.post("/webhook", async (req, res) => {
  // Always 200 immediately so Meta doesn't retry
  res.sendStatus(200);

  console.log("\n" + "=".repeat(60));
  console.log("📨 INCOMING WEBHOOK:");
  console.log(JSON.stringify(req.body, null, 2));
  console.log("=".repeat(60));

  try {
    const body = req.body;

    if (body.object !== "whatsapp_business_account") {
      console.log("⚠️  Not a whatsapp_business_account event — skipping. Got:", body.object);
      return;
    }

    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const value    = change.value || {};
        const messages = value.messages || [];
        const statuses = value.statuses || [];

        console.log(`📊 field="${change.field}" | messages=${messages.length} | statuses=${statuses.length}`);

        for (const msg of messages) {
          const phone    = msg.from;
          const type     = msg.type;
          let   text     = "";
          let   hasMedia = false;

          if (type === "text") {
            text = msg.text?.body || "";
          } else if (type === "image" || type === "document") {
            hasMedia = true;
            text     = "[media]";
          } else {
            text = `[${type}]`;
          }

          console.log(`📩 FROM: ${phone} | TYPE: ${type} | TEXT: "${text}"`);
          await handleMessage(phone, text, hasMedia);
        }

        for (const s of statuses) {
          console.log(`📊 Status: ${s.recipient_id} → ${s.status}`);
        }
      }
    }
  } catch (err) {
    console.error("❌ Webhook error:", err.message, "\n", err.stack);
  }
});

// ── Auth ──────────────────────────────────────────────────────────────────────
// Login is the only public /api route — everything else registered after the
// requireAuth middleware below needs a valid "Authorization: Bearer <token>".

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "email and password are required" });

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user) return res.status(401).json({ error: "Invalid email or password" });

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return res.status(401).json({ error: "Invalid email or password" });

  const token = signToken(user);
  res.json({
    token,
    user: { id: user.id, email: user.email, name: user.name, portal: user.portal, role: user.role, staffId: user.staffId },
  });
});

// Everything below this line under /api or /debug requires a valid token.
app.use("/api", requireAuth);
app.use("/debug", requireAuth);

app.get("/api/auth/me", (req, res) => res.json({ user: req.user }));

app.put("/api/auth/password", async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) return res.status(400).json({ error: "currentPassword and newPassword are required" });
  if (newPassword.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters." });

  const user = await User.findById(req.user.sub);
  if (!user) return res.status(404).json({ error: "User not found" });

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) return res.status(401).json({ error: "Incorrect current password." });

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ message: "Password updated successfully." });
});

// ── Dashboard API ─────────────────────────────────────────────────────────────

app.get("/api/leave", async (req, res) => {
  res.json(await LeaveRequest.find().lean());
});

app.get("/api/leave/pending", async (req, res) => {
  res.json(await LeaveRequest.find({ status: "pending" }).lean());
});

app.post("/api/leave/approve/:id", async (req, res) => {
  const record = await LeaveRequest.findOne({ id: req.params.id });
  if (!record)                     return res.status(404).json({ error: "Not found" });
  if (record.status !== "pending") return res.status(400).json({ error: `Already ${record.status}` });

  record.status     = "approved";
  record.approvedAt = new Date();
  await record.save();

  try {
    await sendTemplate(record.phone, "leave_approved", [
      record.fullName, record.leaveDates, record.ambulance, record.leaveType,
    ]);
  } catch (_) { /* ignore */ }

  await sendText(record.phone,
    `🎉 *Great news, ${record.fullName}!*\n\n` +
    `Your *${record.leaveType}* for *${record.leaveDates}* has been *approved* ✅\n\n` +
    `We hope you have a restful recovery. Get well soon! 🙏\n\n` +
    `_Please ensure your shift is covered before your leave._\n\n` +
    `Reference ID: *${record.id}*`
  );

  res.json({ message: "Approved. Staff notified.", record });
});

app.post("/api/leave/reject/:id", async (req, res) => {
  const record = await LeaveRequest.findOne({ id: req.params.id });
  if (!record)                     return res.status(404).json({ error: "Not found" });
  if (record.status !== "pending") return res.status(400).json({ error: `Already ${record.status}` });

  const reason      = req.body?.reason || "No reason provided.";
  record.status     = "rejected";
  record.rejectedAt = new Date();
  record.reason     = reason;
  await record.save();

  await archiveSession(record.phone, "rejected");

  await sendText(record.phone,
    `❌ *Leave Request Update — ${record.fullName}*\n\n` +
    `Your *${record.leaveType}* for *${record.leaveDates}* has been *rejected*.\n\n` +
    `*Reason:* ${reason}\n\n` +
    `Please contact your Operations Director for clarification.\n` +
    `Type *leave* to submit a new request.\n\n` +
    `Reference ID: *${record.id}*`
  );

  res.json({ message: "Rejected. Staff notified.", record });
});

app.delete("/api/leave/:id", async (req, res) => {
  const result = await LeaveRequest.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Not found" });
  res.json({ message: "Leave request deleted." });
});

// ── Staff Directory ────────────────────────────────────────────────────────────

app.get("/api/staff", async (req, res) => res.json(await Staff.find().lean()));

app.get("/api/staff/:id", async (req, res) => {
  const person = await Staff.findOne({ id: req.params.id }).lean();
  if (!person) return res.status(404).json({ error: "Staff not found" });
  res.json(person);
});

app.post("/api/staff", async (req, res) => {
  const { name, phone, role, pattern } = req.body || {};
  if (!name || !phone || !role) return res.status(400).json({ error: "name, phone, and role are required" });

  const record = { id: `S-${Date.now()}`, name, phone: phone.replace(/\D/g, ""), role, pattern: pattern || null };
  await Staff.create(record);
  res.json(record);
});

app.put("/api/staff/:id", async (req, res) => {
  const { name, phone, role } = req.body || {};
  if (!name || !phone || !role) return res.status(400).json({ error: "name, phone, and role are required" });

  const person = await Staff.findOneAndUpdate(
    { id: req.params.id },
    { name, phone: phone.replace(/\D/g, ""), role },
    { new: true }
  );
  if (!person) return res.status(404).json({ error: "Staff not found" });
  res.json(person);
});

app.put("/api/staff/:id/pattern", async (req, res) => {
  const pattern = req.body?.pattern;
  if (!pattern || typeof pattern !== "object") return res.status(400).json({ error: "pattern object is required" });

  const person = await Staff.findOneAndUpdate({ id: req.params.id }, { pattern }, { new: true });
  if (!person) return res.status(404).json({ error: "Staff not found" });
  res.json(person);
});

app.delete("/api/staff/:id", async (req, res) => {
  const result = await Staff.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Staff not found" });
  res.json({ message: "Staff member deleted." });
});

// ── Roster / Shifts (auto-generated weekly from staff patterns, editable) ────

app.get("/api/shifts", async (req, res) => res.json(await Shift.find().lean()));

app.put("/api/shifts/:id", async (req, res) => {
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
});

app.delete("/api/shifts/:id", async (req, res) => {
  const result = await Shift.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Shift not found" });
  res.json({ message: "Shift deleted." });
});

// ── Emergency Replacement ─────────────────────────────────────────────────────

app.get("/api/emergency", async (req, res) => res.json(await EmergencyBroadcast.find().lean()));

app.delete("/api/emergency/:id", async (req, res) => {
  const result = await EmergencyBroadcast.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Not found" });
  emitUpdate("emergency:updated");
  res.json({ message: "Broadcast deleted." });
});

// Basic double-booking guard — used by the SOS broadcast eligibility filter below.
async function isAlreadyScheduled(staffId, date) {
  return Boolean(await Shift.findOne({ staffId, date, status: "scheduled" }));
}

app.post("/api/emergency/broadcast", async (req, res) => {
  const { date, start, end, ambulance, role } = req.body || {};
  if (!date || !start || !end || !ambulance)
    return res.status(400).json({ error: "date, start, end, and ambulance are required" });

  const allStaff = await Staff.find().lean();
  const eligible = [];
  for (const s of allStaff) {
    if (role && s.role.toLowerCase() !== role.toLowerCase()) continue;
    if (await isAlreadyScheduled(s.id, date))                continue;
    eligible.push(s);
  }
  if (eligible.length === 0) return res.status(400).json({ error: "No eligible staff found — everyone matching that role is already scheduled that day." });

  const now = new Date();
  const broadcast = {
    id: `EM-${Date.now()}`, date, start, end, ambulance, role: role || "Any",
    candidates: eligible.map((s) => s.id),
    responses: eligible.map((s) => ({ staffId: s.id, status: "sent", sentAt: now, respondedAt: null })),
    status: "open", claimedBy: null, createdAt: now,
  };
  await EmergencyBroadcast.create(broadcast);
  emitUpdate("emergency:updated");

  for (const person of eligible) {
    await sendText(person.phone,
      `🚨 *URGENT — Shift Coverage Needed*\n\n📅 ${date}\n⏰ ${start}–${end}\n🚑 ${ambulance}\n\nReply *ACCEPT* within 10 minutes if you can cover this shift, or *DECLINE* if you can't. First to reply ACCEPT gets assigned.`
    );
  }

  const CLAIM_WINDOW_MS = 10 * 60 * 1000;
  setTimeout(async () => {
    const current = await EmergencyBroadcast.findOne({ id: broadcast.id });
    if (current && current.status === "open") {
      current.status = "expired";
      await current.save();
      emitUpdate("emergency:updated");
      await notifyDirector(
        `⚠️ *No eligible replacement found*\n\n📅 ${current.date} · ${current.start}–${current.end}\n🚑 ${current.ambulance}\n\nPlease assign manually.`
      );
    }
  }, CLAIM_WINDOW_MS);

  res.json({ message: `Broadcast sent to ${eligible.length} eligible staff.`, broadcast });
});

// ── Automatic weekly schedule release ─────────────────────────────────────────
// No manual "assign shift" form and no "release" button — each staff member's
// recurring weekly pattern (set once in the Employee Database) is projected onto
// the upcoming week's real dates and sent automatically, every week.

const WEEKDAYS       = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const WEEKDAY_LABELS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

function getUpcomingWeekDates(fromDate = new Date()) {
  const d = new Date(fromDate);
  const day = d.getDay(); // 0=Sun..6=Sat
  const daysUntilNextMonday = ((8 - day) % 7) || 7; // always the NEXT Monday, never today
  const nextMonday = new Date(d);
  nextMonday.setDate(d.getDate() + daysUntilNextMonday);

  return WEEKDAYS.map((weekday, i) => {
    const dt = new Date(nextMonday);
    dt.setDate(nextMonday.getDate() + i);
    return { weekday, date: dt.toISOString().slice(0, 10) };
  });
}

async function runWeeklyScheduleRelease() {
  const weekDates = getUpcomingWeekDates();
  const weekStart = weekDates[0].date;

  const meta = await Meta.findOne({ key: "lastAutoReleaseWeekStart" });
  if (meta?.value === weekStart) {
    return { message: "Already sent for this week.", weekStart, notified: 0 };
  }

  let notified = 0;
  const allStaff = await Staff.find().lean();
  for (const person of allStaff) {
    if (!person.pattern) continue;

    const lines = [];
    for (const { weekday, date } of weekDates) {
      const slot = person.pattern[weekday];
      if (!slot) { lines.push(`${WEEKDAY_LABELS[weekday]}: OFF`); continue; }

      const exists = await Shift.findOne({ staffId: person.id, date });
      if (!exists) {
        // weekday suffix keeps this unique even when Date.now() collides across
        // iterations of this loop within the same millisecond (see git history).
        await Shift.create({
          id: `SH-${Date.now()}-${person.id}-${weekday}`, staffId: person.id, date,
          start: slot.start, end: slot.end, ambulance: slot.ambulance,
          status: "scheduled", released: true, reminderSent: false,
        });
      }
      lines.push(`${WEEKDAY_LABELS[weekday]}: ${slot.start}–${slot.end} · ${slot.ambulance}`);
    }

    await sendText(person.phone, `📅 *Your schedule for next week is ready, ${person.name}!*\n\n${lines.join("\n")}\n\nSee you on shift! 🚑`);
    notified++;
  }

  await Meta.findOneAndUpdate(
    { key: "lastAutoReleaseWeekStart" },
    { key: "lastAutoReleaseWeekStart", value: weekStart },
    { upsert: true }
  );
  return { message: `Weekly schedule auto-sent to ${notified} staff.`, weekStart, notified };
}

const WEEKLY_RELEASE_CHECK_MS = 60 * 60 * 1000; // check hourly
setInterval(() => {
  const now = new Date();
  if (now.getDay() === 0 && now.getHours() >= 18) { // Sunday evening
    runWeeklyScheduleRelease().catch((err) => console.error("❌ weekly release error:", err.message));
  }
}, WEEKLY_RELEASE_CHECK_MS);

// Test-only trigger — NOT exposed in the UI. Lets us demo the automatic release
// without waiting for an actual Sunday evening. Fires the same logic as above.
app.post("/api/schedule/run-weekly-release", async (req, res) => {
  res.json(await runWeeklyScheduleRelease());
});

// ── Shift reminders (background scan) ─────────────────────────────────────────
// Shifts store date as "YYYY-MM-DD" and start as "HH:MM" so they parse directly.

const REMINDER_WINDOW_MS = 2 * 60 * 60 * 1000; // remind 2 hours before shift start
const REMINDER_SCAN_MS   = 5 * 60 * 1000;      // scan every 5 minutes

async function scanShiftReminders() {
  const now = Date.now();
  let sent = 0;
  const candidates = await Shift.find({ reminderSent: false, status: "scheduled" });
  for (const shift of candidates) {
    const startTime = new Date(`${shift.date}T${shift.start}`).getTime();
    if (Number.isNaN(startTime)) continue;

    if (startTime > now && startTime - now <= REMINDER_WINDOW_MS) {
      const person = await Staff.findOne({ id: shift.staffId });
      if (!person) continue;

      shift.reminderSent = true;
      await shift.save();
      sent++;
      await sendText(person.phone,
        `⏰ *Shift Reminder*\n\nYour shift starts soon.\n\n📅 ${shift.date}\n⏰ ${shift.start}–${shift.end}\n🚑 ${shift.ambulance}\n\nSee you there!`
      );
    }
  }
  return sent;
}

setInterval(() => {
  scanShiftReminders().catch((err) => console.error("❌ reminder scan error:", err.message));
}, REMINDER_SCAN_MS);

// Test-only endpoints — NOT exposed in the UI, used only to demo features that
// otherwise depend on real-world timing (a real Sunday, a real 2-hour window).

app.post("/api/debug/create-shift", async (req, res) => {
  const { staffId, date, start, end, ambulance } = req.body || {};
  if (!staffId || !date || !start || !end || !ambulance)
    return res.status(400).json({ error: "staffId, date, start, end, and ambulance are required" });

  const person = await Staff.findOne({ id: staffId });
  if (!person) return res.status(404).json({ error: "Staff not found" });

  const shift = await Shift.create({ id: `SH-${Date.now()}`, staffId, date, start, end, ambulance, status: "scheduled", released: true, reminderSent: false });
  res.json(shift);
});

app.post("/api/debug/run-reminder-scan", async (req, res) => {
  res.json({ message: `Reminder scan complete.`, sent: await scanShiftReminders() });
});

app.post("/api/debug/emergency-accept", async (req, res) => {
  const { phone } = req.body || {};
  if (!phone) return res.status(400).json({ error: "phone is required" });
  await handleEmergencyAccept(phone);
  res.json({ message: "Accept processed." });
});

app.post("/api/debug/emergency-decline", async (req, res) => {
  const { phone } = req.body || {};
  if (!phone) return res.status(400).json({ error: "phone is required" });
  await handleEmergencyDecline(phone);
  res.json({ message: "Decline processed." });
});

// ── Health & debug ────────────────────────────────────────────────────────────

app.get("/healthz", async (req, res) => {
  res.json({
    ok:                true,
    verifyToken:       Boolean(VERIFY_TOKEN),
    apiToken:          Boolean(API_TOKEN),
    phoneId:           Boolean(PHONE_ID),
    directorPhone:     Boolean(DIRECTOR_PHONE),
    activeSessions:    await Session.countDocuments(),
    archivedSessions:  await SessionHistory.countDocuments(),
    totalRequests:     await LeaveRequest.countDocuments(),
    totalStaff:        await Staff.countDocuments(),
    totalShifts:       await Shift.countDocuments(),
    openEmergencies:   await EmergencyBroadcast.countDocuments({ status: "open" }),
  });
});

app.get("/debug/sessions", async (req, res) => {
  const all = await Session.find().lean();
  const byPhone = {};
  for (const s of all) byPhone[s.phone] = { step: s.step, data: s.data };
  res.json(byPhone);
});

app.get("/debug/sessions/history", async (req, res) => res.json(await SessionHistory.find().lean()));

// ── Start ─────────────────────────────────────────────────────────────────────

await connectDB();

if ((await Staff.countDocuments()) === 0) {
  await Staff.insertMany(SEED_STAFF);
  console.log(`🌱 Seeded ${SEED_STAFF.length} default staff into an empty database`);
}

// Demo login accounts — seeded once into an empty User collection. Passwords
// are for local/demo use only; rotate them before any real deployment.
if ((await User.countDocuments()) === 0) {
  await User.insertMany([
    {
      email: "director@efar.com.sg",
      passwordHash: await bcrypt.hash("director123", 10),
      name: "Operations Director",
      portal: "director",
      role: null,
      staffId: null,
    },
    {
      email: "kumar.raj@efar.com.sg",
      passwordHash: await bcrypt.hash("paramedic123", 10),
      name: "Kumar Raj",
      portal: "staff",
      role: "Paramedic",
      staffId: "S-001",
    },
  ]);
  console.log("🌱 Seeded 2 demo login accounts (director@efar.com.sg / kumar.raj@efar.com.sg)");
}

httpServer.listen(PORT, () => {
  console.log(`\n${"=".repeat(55)}`);
  console.log(`✅  EFAR Bot Server running on port ${PORT} (Socket.IO attached)`);
  console.log(`${"=".repeat(55)}`);
  console.log(`   VERIFY_TOKEN   : ${VERIFY_TOKEN ? "✓ " + VERIFY_TOKEN : "✗ MISSING"}`);
  console.log(`   ACCESS_TOKEN   : ${API_TOKEN    ? "✓ set"             : "✗ MISSING"}`);
  console.log(`   PHONE_NUMBER_ID: ${PHONE_ID     ? "✓ " + PHONE_ID     : "✗ MISSING"}`);
  console.log(`${"=".repeat(55)}`);
  console.log(`   POST /webhook        — receive WA messages`);
  console.log(`   GET  /webhook        — Meta verification`);
  console.log(`   GET  /healthz        — health check`);
  console.log(`   GET  /debug/sessions — active bot sessions`);
  console.log(`   GET  /api/leave/pending — pending approvals`);
  console.log(`   GET  /api/staff  · POST /api/staff · PUT /api/staff/:id/pattern`);
  console.log(`   GET  /api/shifts (auto-generated weekly from staff patterns)`);
  console.log(`   GET  /api/emergency · POST /api/emergency/broadcast`);
  console.log(`${"=".repeat(55)}\n`);
});
