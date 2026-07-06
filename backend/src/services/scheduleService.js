import Staff from "../models/Staff.js";
import Shift from "../models/Shift.js";
import Meta from "../models/Meta.js";
import Conflict from "../models/Conflict.js";
import ConflictHistory from "../models/ConflictHistory.js";
import { sendText, notifyDirector } from "./whatsappService.js";
import { emitUpdate } from "./realtimeService.js";
import { detectRosterConflicts } from "./rotaConflictService.js";
import { rankCandidates } from "./recommendationService.js";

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

  await detectConflicts().catch((err) => console.error("❌ conflict scan error:", err.message));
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

// ── Auto conflict detection ─────────────────────────────────────────────────
// Scans every staff member's scheduled shifts for three real hazard classes:
//   • Double Booking     — two shifts overlap on the same window
//   • Rest Period Breach — under MIN_REST_HOURS between consecutive shifts
//   • Overtime Breach    — over MAX_WEEKLY_HOURS scheduled in a Mon–Sun week
// All three are genuine fatigue/safety risks for ambulance crews, not just
// scheduling noise. Detected issues are upserted into the existing Conflict
// collection under a deterministic id built from the shift/staff/week ids, so
// re-running the scan is idempotent — it never duplicates an open conflict
// and never re-opens one the Director already resolved.
const MIN_REST_HOURS    = 8;
const MAX_WEEKLY_HOURS  = 44; // Singapore Employment Act standard work week

function toMs(date, time) {
  const ms = new Date(`${date}T${time}`).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function shiftHours(s) {
  const start = toMs(s.date, s.start);
  const end   = toMs(s.date, s.end);
  if (start === null || end === null) return 0;
  const hours = (end - start) / (1000 * 60 * 60);
  return hours >= 0 ? hours : hours + 24; // shift crosses midnight
}

// Monday-anchored week key so every shift in a Mon–Sun span groups together.
// Formats from local date parts, not toISOString() — that converts to UTC
// and would silently roll the date back a day in any positive UTC-offset
// timezone (e.g. Singapore, UTC+8), same class of bug as getUpcomingWeekDates
// avoids above by working entirely in local time.
function mondayOf(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.getDay(); // 0=Sun..6=Sat
  d.setDate(d.getDate() + ((day === 0 ? -6 : 1) - day));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

// "Today" from local date parts, not toISOString() — same UTC-rollback risk as mondayOf().
function todayLocalStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

async function upsertConflict(record) {
  const exists = await Conflict.findOne({ id: record.id });
  if (exists) return false;

  await Conflict.create({ ...record, status: "open" });
  emitUpdate("conflicts:updated");
  if (record.severity === "High") {
    await notifyDirector(
      `⚠️ *Auto-detected conflict: ${record.type}*\n\n👤 ${record.staff}\n${record.shift1}\nvs\n${record.shift2}`
    ).catch(() => {});
  }
  return true;
}

// Rest Period Breach is auto-fixed the instant it's detected — no Director
// click required — by reassigning the second (fatigue-risk) shift to the
// top-ranked free, same-role candidate (same ranking the manual "Auto
// Resolve" action uses). If nobody's free, the conflict is simply left open
// for the Director to handle manually — this never blocks or fails the scan.
async function autoResolveRestBreach(record) {
  const meta = record.meta;
  try {
    const candidates = await rankCandidates({
      role: meta.role, date: meta.secondDate, start: meta.secondStart, end: meta.secondEnd,
      excludeStaffIds: [meta.staffId],
    });
    const top = candidates[0];
    if (!top) return;

    await Shift.findOneAndUpdate({ id: meta.secondShiftId }, { staffId: top.staffId });
    await Conflict.findOneAndUpdate(
      { id: record.id },
      { status: "resolved", resolvedAt: new Date(), resolvedBy: "system (auto)", resolutionAction: "auto_resolve" }
    );
    await ConflictHistory.create({
      conflictId: record.id, type: record.type, staff: record.staff,
      detectedAt: new Date(), resolvedAt: new Date(), resolvedBy: "system (auto)",
      originalAssignment: record.staff, newAssignment: `${top.name} takes it instead (auto, ${top.score}% match)`,
      actionTaken: "auto_resolve",
    });
    emitUpdate("schedule:updated");
    emitUpdate("conflicts:updated");
  } catch (err) {
    console.error("❌ auto rest-breach resolve error:", err.message);
  }
}

export async function detectConflicts() {
  const shifts = await Shift.find({ status: "scheduled" }).lean();
  const staff  = await Staff.find().lean();
  const nameOf = Object.fromEntries(staff.map((s) => [s.id, s.name]));
  const roleOf = Object.fromEntries(staff.map((s) => [s.id, s.role]));

  const byStaff = {};
  for (const s of shifts) (byStaff[s.staffId] ??= []).push(s);

  let created = 0;
  for (const [staffId, list] of Object.entries(byStaff)) {
    list.sort((a, b) => toMs(a.date, a.start) - toMs(b.date, b.start));
    const staffName = nameOf[staffId] || staffId;
    const staffRole = roleOf[staffId];

    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i], b = list[i + 1];
      const aEnd   = toMs(a.date, a.end);
      const bStart = toMs(b.date, b.start);
      if (aEnd === null || bStart === null) continue;

      const detail1 = `${a.date} ${a.start}–${a.end} · ${a.ambulance}`;
      const detail2 = `${b.date} ${b.start}–${b.end} · ${b.ambulance}`;

      if (bStart < aEnd) {
        if (await upsertConflict({
          id: `AUTO-DB-${a.id}-${b.id}`, type: "Double Booking", staff: staffName,
          ambulance: b.ambulance, shift1: detail1, shift2: detail2, date: b.date, severity: "High",
          meta: {
            staffId, role: staffRole,
            keepShiftId: a.id, removeShiftId: b.id,
            removeDate: b.date, removeStart: b.start, removeEnd: b.end, removeAmbulance: b.ambulance,
          },
        })) created++;
        continue;
      }

      const restHours = (bStart - aEnd) / (1000 * 60 * 60);
      if (restHours < MIN_REST_HOURS) {
        const restRecord = {
          id: `AUTO-RB-${a.id}-${b.id}`, type: "Rest Period Breach", staff: staffName,
          ambulance: b.ambulance, shift1: detail1, shift2: detail2, date: b.date,
          severity: restHours < 4 ? "High" : "Medium",
          meta: {
            staffId, role: staffRole,
            secondShiftId: b.id, secondDate: b.date, secondStart: b.start, secondEnd: b.end, secondAmbulance: b.ambulance,
          },
        };
        const isNew = await upsertConflict(restRecord);
        if (isNew) {
          created++;
          await autoResolveRestBreach(restRecord);
        }
      }
    }

    const byWeek = {};
    for (const s of list) (byWeek[mondayOf(s.date)] ??= []).push(s);

    for (const [weekStart, weekShifts] of Object.entries(byWeek)) {
      const totalHours = weekShifts.reduce((sum, s) => sum + shiftHours(s), 0);
      if (totalHours <= MAX_WEEKLY_HOURS) continue;

      const over = totalHours - MAX_WEEKLY_HOURS;
      const latest = weekShifts.slice().sort((a, b) => toMs(b.date, b.start) - toMs(a.date, a.start))[0];
      if (await upsertConflict({
        id: `AUTO-OT-${staffId}-${weekStart}`, type: "Overtime Breach", staff: staffName,
        ambulance: latest?.ambulance || "",
        shift1: `${totalHours.toFixed(1)}h scheduled across ${weekShifts.length} shift(s) for the week of ${weekStart}`,
        shift2: `${over.toFixed(1)}h over the ${MAX_WEEKLY_HOURS}h weekly limit`,
        // Dated to the shift that actually gets reassigned on resolve
        // (latest?.date), not weekStart — otherwise the conflict shows up
        // on a day nothing about it ever touches, which reads as "I
        // resolved this but nothing changed" when you check that date.
        date: latest?.date || weekStart, severity: over > 10 ? "High" : "Medium",
        meta: {
          staffId, role: staffRole, weekStart, totalHours, over,
          shiftIds: weekShifts.map((s) => s.id),
          latestShiftId: latest?.id || null, latestDate: latest?.date, latestAmbulance: latest?.ambulance,
        },
      })) created++;
    }
  }

  // Pattern-based Overtime Breach — a staff member's recurring weekly pattern
  // (set in Employee Database) can breach MAX_WEEKLY_HOURS well before it's
  // ever projected into real Shift records by Sunday night's release job.
  // Checked against the *current* week so a fixed pattern stops re-flagging
  // the following week, same as the Shift-based check above.
  const thisWeekMonday = mondayOf(todayLocalStr());
  let patternsScanned = 0;
  for (const s of staff) {
    if (!s.pattern) continue;
    patternsScanned++;

    let totalHours = 0, workingDays = 0;
    for (const day of WEEKDAYS) {
      const shift = s.pattern[day];
      if (!shift?.start || !shift?.end) continue;
      totalHours += shiftHours({ date: "2000-01-01", start: shift.start, end: shift.end });
      workingDays++;
    }
    if (totalHours <= MAX_WEEKLY_HOURS) continue;

    // Don't double-flag someone the Shift-based check above already caught
    // for this same week — that's real evidence and takes priority.
    const shiftBasedId = `AUTO-OT-${s.id}-${thisWeekMonday}`;
    if (await Conflict.findOne({ id: shiftBasedId })) continue;

    const over = totalHours - MAX_WEEKLY_HOURS;
    if (await upsertConflict({
      id: `AUTO-OTP-${s.id}-${thisWeekMonday}`, type: "Overtime Breach", staff: s.name,
      shift1: `${totalHours.toFixed(1)}h/week in recurring pattern across ${workingDays} day(s)`,
      shift2: `${over.toFixed(1)}h over the ${MAX_WEEKLY_HOURS}h weekly limit`,
      date: thisWeekMonday, severity: over > 10 ? "High" : "Medium",
      meta: { staffId: s.id, role: s.role, weekStart: thisWeekMonday, totalHours, over, patternBased: true },
    })) created++;
  }

  return { scanned: shifts.length + patternsScanned, newConflicts: created };
}

const WEEKLY_RELEASE_CHECK_MS = 60 * 60 * 1000; // check hourly
const REMINDER_SCAN_MS        = 5 * 60 * 1000;  // scan every 5 minutes
const CONFLICT_SCAN_MS        = 15 * 60 * 1000; // scan every 15 minutes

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

  setInterval(() => triggerConflictRescan(), CONFLICT_SCAN_MS);
  triggerConflictRescan();
}

// Fire-and-forget re-scan (both the Shift-based and Roster-based detectors)
// for the given month, or the current month if none given. Called on its own
// 15-minute timer, but ALSO called directly after any schedule-changing
// action (editing a cell, reassigning a slot, approving leave, a pattern
// change, etc.) so new conflicts surface within seconds instead of waiting
// for the next timer tick or a manual "Run Auto-Detection Now" click.
// Deliberately not awaited by callers — conflicts:updated fires over the
// socket once detection finishes, which is what actually refreshes the UI.
export function triggerConflictRescan(year, month) {
  const now = new Date();
  detectConflicts().catch((err) => console.error("❌ conflict scan error:", err.message));
  detectRosterConflicts(year ?? now.getFullYear(), month ?? now.getMonth() + 1)
    .catch((err) => console.error("❌ roster conflict scan error:", err.message));
}
