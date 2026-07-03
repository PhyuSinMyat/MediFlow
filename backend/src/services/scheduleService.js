import Staff from "../models/Staff.js";
import Shift from "../models/Shift.js";
import Meta from "../models/Meta.js";
import { sendText } from "./whatsappService.js";

// No manual "assign shift" form and no "release" button — each staff member's
// recurring weekly pattern (set once in the Employee Database) is projected onto
// the upcoming week's real dates and sent automatically, every week.

const WEEKDAYS       = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const WEEKDAY_LABELS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

export function getUpcomingWeekDates(fromDate = new Date()) {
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

export async function runWeeklyScheduleRelease() {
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

// Basic double-booking guard — used by the SOS broadcast eligibility filter.
export async function isAlreadyScheduled(staffId, date) {
  return Boolean(await Shift.findOne({ staffId, date, status: "scheduled" }));
}

// Shifts store date as "YYYY-MM-DD" and start as "HH:MM" so they parse directly.
const REMINDER_WINDOW_MS = 2 * 60 * 60 * 1000; // remind 2 hours before shift start

export async function scanShiftReminders() {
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

const WEEKLY_RELEASE_CHECK_MS = 60 * 60 * 1000; // check hourly
const REMINDER_SCAN_MS        = 5 * 60 * 1000;  // scan every 5 minutes

export function startBackgroundJobs() {
  setInterval(() => {
    const now = new Date();
    if (now.getDay() === 0 && now.getHours() >= 18) { // Sunday evening
      runWeeklyScheduleRelease().catch((err) => console.error("❌ weekly release error:", err.message));
    }
  }, WEEKLY_RELEASE_CHECK_MS);

  setInterval(() => {
    scanShiftReminders().catch((err) => console.error("❌ reminder scan error:", err.message));
  }, REMINDER_SCAN_MS);
}
