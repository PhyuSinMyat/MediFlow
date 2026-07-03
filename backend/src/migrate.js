// One-off migration: loads backend/data.json (the old in-memory/file-persisted
// store) into MongoDB. Safe to re-run — every write is an upsert keyed on the
// same `id`/`phone` fields the app already used, so running it twice just
// overwrites each document with the same data instead of duplicating rows.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { connectDB } from "./db.js";
import Staff from "./models/Staff.js";
import Shift from "./models/Shift.js";
import LeaveRequest from "./models/LeaveRequest.js";
import EmergencyBroadcast from "./models/EmergencyBroadcast.js";
import Session from "./models/Session.js";
import SessionHistory from "./models/SessionHistory.js";
import Meta from "./models/Meta.js";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, "..", "data.json");

async function migrate() {
  if (!fs.existsSync(DATA_FILE)) {
    console.log(`No data.json found at ${DATA_FILE} — nothing to migrate.`);
    return;
  }
  const saved = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));

  await connectDB();

  let counts = {};

  if (saved.staff?.length) {
    for (const s of saved.staff) await Staff.findOneAndUpdate({ id: s.id }, s, { upsert: true });
    counts.staff = saved.staff.length;
  }

  if (saved.shifts?.length) {
    for (const s of saved.shifts) await Shift.findOneAndUpdate({ id: s.id }, s, { upsert: true });
    counts.shifts = saved.shifts.length;
  }

  if (saved.leaveRequests?.length) {
    for (const r of saved.leaveRequests) await LeaveRequest.findOneAndUpdate({ id: r.id }, r, { upsert: true });
    counts.leaveRequests = saved.leaveRequests.length;
  }

  if (saved.emergencyBroadcasts?.length) {
    for (const b of saved.emergencyBroadcasts) await EmergencyBroadcast.findOneAndUpdate({ id: b.id }, b, { upsert: true });
    counts.emergencyBroadcasts = saved.emergencyBroadcasts.length;
  }

  if (saved.sessions) {
    const entries = Object.entries(saved.sessions);
    for (const [phone, session] of entries) {
      await Session.findOneAndUpdate({ phone }, { phone, ...session }, { upsert: true });
    }
    counts.sessions = entries.length;
  }

  if (saved.sessionHistory?.length) {
    for (const h of saved.sessionHistory) {
      await SessionHistory.findOneAndUpdate({ phone: h.phone, endedAt: h.endedAt }, h, { upsert: true });
    }
    counts.sessionHistory = saved.sessionHistory.length;
  }

  if (saved.lastAutoReleaseWeekStart) {
    await Meta.findOneAndUpdate(
      { key: "lastAutoReleaseWeekStart" },
      { key: "lastAutoReleaseWeekStart", value: saved.lastAutoReleaseWeekStart },
      { upsert: true }
    );
    counts.lastAutoReleaseWeekStart = 1;
  }

  console.log("✅ Migration complete:", counts);
  process.exit(0);
}

migrate().catch((err) => {
  console.error("❌ Migration failed:", err);
  process.exit(1);
});
