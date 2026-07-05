// services/rotaService.js
// Auto-rota generation logic (ported unchanged from Schedule-main's
// rosterService.js), plus a persistence layer that saves the result into
// this app's MongoDB and maps the 9 generic slots (D1-D9) onto real staff
// from the Staff collection, filtered by role ("Driver", "Paramedic", ...).

import Staff from "../models/Staff.js";
import Roster from "../models/Roster.js";
import { getISOWeek, getDayName, getWorkingGroup, getGroupMembers } from "../../utils/rotaUtils.js";
import { allocatePublicHolidays, allocateStandbyPublicHolidays } from "./rotaHolidayService.js";
import { emitUpdate } from "./realtimeService.js";

// ── Pure generation logic (same rules as the assignment spec) ─────────────

// Create empty roster row
function createRosterRow(date, day, woy) {
  const row = { date, day, WOY: woy };
  for (let i = 1; i <= 9; i++) row["D" + i] = "";
  return row;
}

// Set all slots to working status
function setWeekdayWorking(row) {
  for (let i = 1; i <= 9; i++) row["D" + i] = "W";
}

// Allocate weekend work and adjust Friday/Monday off days
function allocateWeekends(roster, year, month) {
  const daysInMonth = new Date(year, month, 0).getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day);
    const dayNum = date.getDay();

    // Normal case: Saturday (Sunday falls in the same month right after)
    if (dayNum === 6) {
      const isoWeek = getISOWeek(date);
      const workingGroup = getWorkingGroup(isoWeek);
      const members = getGroupMembers(workingGroup);

      const saturdayIndex = day - 1;
      const sundayIndex = day;
      const fridayIndex = day - 2;
      const mondayIndex = day + 1;

      if (saturdayIndex >= 0 && saturdayIndex < roster.length) {
        members.forEach((n) => { roster[saturdayIndex]["D" + n] = "W"; });
      }
      if (sundayIndex < roster.length) {
        members.forEach((n) => { roster[sundayIndex]["D" + n] = "W"; });
      }
      if (fridayIndex >= 0 && fridayIndex < roster.length) {
        members.forEach((n) => { roster[fridayIndex]["D" + n] = ""; });
      }
      if (mondayIndex < roster.length) {
        members.forEach((n) => { roster[mondayIndex]["D" + n] = ""; });
      }
    }

    // EDGE CASE 1: Sunday is the FIRST day of the month
    if (dayNum === 0 && day === 1) {
      const isoWeek = getISOWeek(date);
      const workingGroup = getWorkingGroup(isoWeek);
      const members = getGroupMembers(workingGroup);

      members.forEach((n) => { roster[0]["D" + n] = "W"; });
      if (1 < roster.length) {
        members.forEach((n) => { roster[1]["D" + n] = ""; });
      }
    }

    // EDGE CASE 2: Saturday is the LAST day of the month
    if (dayNum === 6 && day === daysInMonth) {
      const isoWeek = getISOWeek(date);
      const workingGroup = getWorkingGroup(isoWeek);
      const members = getGroupMembers(workingGroup);

      const fridayIndex = day - 2;
      if (fridayIndex >= 0) {
        members.forEach((n) => { roster[fridayIndex]["D" + n] = ""; });
      }
    }
  }
}

// Generate complete roster for a month (pure, no DB)
export function generateRoster(year, month) {
  const roster = [];
  const daysInMonth = new Date(year, month, 0).getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day);
    const dateStr =
      year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");

    const row = createRosterRow(dateStr, getDayName(date), getISOWeek(date));

    const dayNum = date.getDay();
    if (dayNum >= 1 && dayNum <= 5) setWeekdayWorking(row);

    roster.push(row);
  }

  allocateWeekends(roster, year, month);
  allocatePublicHolidays(roster, year, month);
  allocateStandbyPublicHolidays(roster, year, month);

  return roster;
}

// Calculate working and off days summary (pure, no DB)
export function calculateSummary(roster) {
  const summary = {};
  for (let i = 1; i <= 9; i++) {
    summary["D" + i] = { workingDays: 0, offDays: 0 };
  }

  roster.forEach((row) => {
    for (let i = 1; i <= 9; i++) {
      if (row["D" + i] === "W") summary["D" + i].workingDays++;
      else summary["D" + i].offDays++;
    }
  });

  return summary;
}

// ── Persistence + staff mapping (new — this is the FSA integration) ───────

import LeaveRequest from "../models/LeaveRequest.js";
import Conflict from "../models/Conflict.js";
import Shift from "../models/Shift.js";
import { parseLeaveDates } from "../../utils/rotaLeaveDates.js";

// Shift pattern shown to staff: groups alternate Morning/Night by ISO week
// (matches the design: week 1 morning 08:00-20:00, week 2 night 20:00-08:00...).
export function shiftForDate(dateStr) {
  const isoWeek = getISOWeek(new Date(dateStr));
  return isoWeek % 2 === 1
    ? { type: "Morning", start: "08:00", end: "20:00" }
    : { type: "Night", start: "20:00", end: "08:00" };
}

// Slot n (D1..D9) crews ambulance AMB-0n. Driver D3 + Paramedic D3 are the
// paired crew of AMB-03 — that's how the "paired driver/paramedic" lookup works.
export function ambulanceForSlot(slotNum) {
  return `AMB-0${slotNum}`;
}

// Map slots D1..D9 onto real staff of the given role, in stable id order.
// If there are fewer than 9 staff with that role, the remaining slots stay
// unmapped and keep their generic D-label in the UI/CSV.
async function buildSlotMap(role) {
  const staff = await Staff.find({ role }).sort({ id: 1 }).lean();
  const slotMap = {};
  staff.slice(0, 9).forEach((person, idx) => {
    slotMap["D" + (idx + 1)] = { staffId: person.id, name: person.name, phone: person.phone };
  });
  return slotMap;
}

// Build { "YYYY-MM-DD" -> Set(staffId) } of APPROVED leave inside this month,
// matching leave requests to staff records by normalized phone number.
export async function buildLeaveIndex(year, month) {
  const approved = await LeaveRequest.find({ status: "approved" }).lean();
  const staff = await Staff.find().lean();
  const byPhone = {};
  staff.forEach((p) => { byPhone[String(p.phone).replace(/\D/g, "")] = p.id; });

  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  const index = {};
  for (const req of approved) {
    const staffId = byPhone[String(req.phone).replace(/\D/g, "")];
    if (!staffId) continue;
    for (const date of parseLeaveDates(req.leaveDates)) {
      if (!date.startsWith(prefix)) continue;
      (index[date] ||= new Set()).add(staffId);
    }
  }
  return index;
}

// Staff already tangled up in an open Conflict shouldn't be pulled in as
// someone else's cover — build { "YYYY-MM-DD" -> Set(staffName) } for a
// month so callers can skip anyone with an open conflict logged that day.
export async function buildOpenConflictBlocklist(year, month) {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  const open = await Conflict.find({ status: "open" }).lean();
  const byDate = {};
  for (const c of open) {
    if (!c.date?.startsWith(prefix)) continue;
    (byDate[c.date] ??= new Set()).add(c.staff);
  }
  return byDate;
}

// Find a same-role cover for a leave gap: prefers the standby seat (D9),
// then falls back to any other slot-holder who is genuinely free that day
// (not already working/on leave/on PH) and has no open conflict logged for
// them on that date.
export function findCoverForLeave(row, slotMap, leaveSlotKey, blockedNames) {
  const leaveSlotNum = Number(leaveSlotKey.slice(1));
  const order = [9, ...Array.from({ length: 8 }, (_, i) => i + 1)];
  for (const n of order) {
    if (n === leaveSlotNum) continue;
    const key = "D" + n;
    const candidate = slotMap[key];
    if (!candidate) continue;
    if (row[key] !== "") continue; // must be genuinely free that day
    if (blockedNames?.has(candidate.name)) continue; // must have no open conflict
    return { slot: key, staffId: candidate.staffId, name: candidate.name };
  }
  return null;
}

// Mark a single slot on leave for one row — leave always wins, never assign
// a shift on leave — then try to assign a same-role cover so the ambulance
// isn't left short-staffed. The leave-taker's own cell stays "L" (for
// leave-day tracking); the cover is recorded separately in row.subs so the
// original slot's crew — the specific ambulance affected — shows the
// substitute instead of going unstaffed. Shared by the generation-time
// overlay (applyApprovedLeave) and the retroactive sync that runs the moment
// a leave request is approved (syncApprovedLeaveIntoRoster).
function applyLeaveToRow(row, slotNum, slotMap, blockedNames) {
  const key = "D" + slotNum;
  const hadShift = row[key] === "W";
  row[key] = "L";
  if (!hadShift) return;

  const cover = findCoverForLeave(row, slotMap, key, blockedNames);
  if (cover) {
    row.subs = { ...(row.subs || {}), [key]: { staffId: cover.staffId, name: cover.name } };
  }
}

// Overlay approved leave onto a generated roster: anyone on approved leave
// is marked "L" that day and CANNOT hold a shift, and — if they had a
// shift — another same-role staff member who's free that day covers their
// ambulance (see applyLeaveToRow/findCoverForLeave).
function applyApprovedLeave(roster, slotMap, leaveIndex, blockedNamesByDate = {}) {
  for (const row of roster) {
    const onLeave = leaveIndex[row.date];
    if (!onLeave) continue;

    for (let slot = 1; slot <= 9; slot++) {
      const person = slotMap["D" + slot];
      if (!person || !onLeave.has(person.staffId)) continue;
      applyLeaveToRow(row, slot, slotMap, blockedNamesByDate[row.date]);
    }
  }
}

// Retroactively apply a just-approved leave request onto whatever Monthly
// Schedule already exists, instead of waiting for the next full regenerate.
// Runs the instant the Director approves a leave request (see
// leaveController.approve) so the schedule reflects it immediately.
export async function syncApprovedLeaveIntoRoster({ staffId, role, dates }) {
  const byMonth = {};
  for (const date of dates) {
    const [y, m] = date.split("-");
    (byMonth[`${y}-${m}`] ??= []).push(date);
  }

  const touched = [];
  for (const key of Object.keys(byMonth)) {
    const [yStr, mStr] = key.split("-");
    const year = Number(yStr), month = Number(mStr);

    const doc = await Roster.findOne({ year, month, role });
    if (!doc) continue; // no schedule generated for this month yet — nothing to sync

    const slotEntry = Object.entries(doc.slotMap || {}).find(([, v]) => v.staffId === staffId);
    if (!slotEntry) continue;
    const [slotKey, ] = slotEntry;
    const slotNum = Number(slotKey.slice(1));
    const blockedNamesByDate = await buildOpenConflictBlocklist(year, month);

    let changed = false;
    for (const date of byMonth[key]) {
      const row = doc.roster.find((r) => r.date === date);
      if (!row || row[slotKey] === "L") continue;
      applyLeaveToRow(row, slotNum, doc.slotMap, blockedNamesByDate[date]);
      changed = true;
    }
    if (!changed) continue;

    doc.markModified("roster");
    doc.summary = calculateFullSummary(doc.roster);
    doc.markModified("summary");
    await doc.save();
    touched.push({ year, month, role, slot: slotKey });
  }

  if (touched.length) emitUpdate("schedule:updated");
  return touched;
}

// Patch one roster cell without touching publish status — used to apply an
// automated fix (e.g. resolving a detected conflict) rather than a manual
// director edit, which should keep whatever's already published visible to
// staff instead of silently un-publishing it. Compare editRotaCell below,
// which is the manual-edit path and deliberately knocks status back to draft.
export async function patchRosterCell({ year, month, role, date, slot, value }) {
  const doc = await Roster.findOne({ year, month, role });
  if (!doc) return null;
  const row = doc.roster.find((r) => r.date === date);
  if (!row) return null;

  row[slot] = value;
  doc.markModified("roster");
  doc.summary = calculateFullSummary(doc.roster);
  doc.markModified("summary");
  await doc.save();
  emitUpdate("schedule:updated");
  return doc.toObject();
}

// Summary that also counts leave and PH days per slot.
export function calculateFullSummary(roster) {
  const summary = calculateSummary(roster);
  for (let i = 1; i <= 9; i++) { summary["D" + i].phDays = 0; summary["D" + i].leaveDays = 0; }
  roster.forEach((row) => {
    for (let i = 1; i <= 9; i++) {
      if (row["D" + i] === "PH") summary["D" + i].phDays++;
      if (row["D" + i] === "L") summary["D" + i].leaveDays++;
    }
  });
  return summary;
}

// Generate a rota for (year, month, role), apply approved leave, save it
// as a DRAFT (upsert — regenerating replaces and un-publishes), and return it.
export async function generateAndSaveRota({ year, month, role, generatedBy = "" }) {
  const roster = generateRoster(year, month);
  const slotMap = await buildSlotMap(role);
  const leaveIndex = await buildLeaveIndex(year, month);
  const blockedNamesByDate = await buildOpenConflictBlocklist(year, month);
  applyApprovedLeave(roster, slotMap, leaveIndex, blockedNamesByDate);
  const summary = calculateFullSummary(roster);

  const saved = await Roster.findOneAndUpdate(
    { year, month, role },
    {
      year, month, role, roster, summary, slotMap, generatedBy,
      generatedAt: new Date(),
      status: "draft", publishedAt: null, publishedBy: "",
    },
    { upsert: true, new: true }
  ).lean();

  return saved;
}

// Generate BOTH roles for the month in one go (drivers + paramedics share the
// exact same rotation logic; pairing is by slot number / ambulance).
export async function generateMonth({ year, month, generatedBy = "" }) {
  const driver = await generateAndSaveRota({ year, month, role: "Driver", generatedBy });
  const paramedic = await generateAndSaveRota({ year, month, role: "Paramedic", generatedBy });
  return { driver, paramedic };
}

// Fetch a previously saved rota (or null).
export async function getSavedRota({ year, month, role }) {
  return Roster.findOne({ year, month, role }).lean();
}

// Director edit: set one cell of a draft-or-published rota. Editing knocks a
// published rota back to draft so the director must re-publish after changes.
export async function editRotaCell({ year, month, role, date, slot, value }) {
  const allowed = ["W", "", "PH", "L"];
  if (!allowed.includes(value)) throw new Error(`Invalid value "${value}" — use W, PH, L or empty (off)`);

  const doc = await Roster.findOne({ year, month, role });
  if (!doc) throw new Error("No rota generated for that month");

  const row = doc.roster.find((r) => r.date === date);
  if (!row) throw new Error(`Date ${date} is not in this rota`);
  if (!/^D[1-9]$/.test(slot)) throw new Error(`Invalid slot "${slot}"`);

  row[slot] = value;
  doc.markModified("roster");
  doc.summary = calculateFullSummary(doc.roster);
  doc.markModified("summary");
  doc.status = "draft"; // edits always need re-publishing
  doc.publishedAt = null;
  await doc.save();
  return doc.toObject();
}

// Publish every rota generated for the month (Driver + Paramedic together).
export async function publishMonth({ year, month, publishedBy = "" }) {
  const result = await Roster.updateMany(
    { year, month },
    { status: "published", publishedAt: new Date(), publishedBy }
  );
  if (result.matchedCount === 0) throw new Error("No rota generated for that month yet");
  return { published: result.matchedCount };
}

// Staff view: their own month from the PUBLISHED rota only, enriched with
// shift times, ambulance unit, and the paired crew member from the other
// role's published rota (same slot = same ambulance).
export async function getMyMonth({ staffId, year, month }) {
  const person = await Staff.findOne({ id: staffId }).lean();
  if (!person) return { error: "Staff record not found", code: 404 };

  const rota = await Roster.findOne({ year, month, role: person.role, status: "published" }).lean();
  if (!rota) return { error: "Schedule not published yet", code: 403 };

  const mySlotEntry = Object.entries(rota.slotMap || {}).find(([, v]) => v.staffId === staffId);
  if (!mySlotEntry) return { error: "You are not assigned in this month's rota", code: 404 };
  const [mySlot] = mySlotEntry;
  const slotNum = Number(mySlot.slice(1));

  // Paired crew member: same slot in the other role's published rota
  const partnerRole = person.role === "Driver" ? "Paramedic" : "Driver";
  const partnerRota = await Roster.findOne({ year, month, role: partnerRole, status: "published" }).lean();
  const partner = partnerRota?.slotMap?.[mySlot]
    ? { name: partnerRota.slotMap[mySlot].name, role: partnerRole }
    : null;

  const days = rota.roster.map((row) => {
    const value = row[mySlot];
    const base = { date: row.date, day: row.day };
    if (value === "W") {
      return { ...base, status: "work", shift: shiftForDate(row.date), ambulance: ambulanceForSlot(slotNum), partner };
    }
    if (value === "PH") return { ...base, status: "ph" };
    if (value === "L") return { ...base, status: "leave" };

    // Not working their own slot — but are they covering someone else's
    // ambulance today (see findCoverForLeave)?
    const coverEntry = Object.entries(row.subs || {}).find(([, v]) => v.staffId === staffId);
    if (coverEntry) {
      const [coveredSlot] = coverEntry;
      const coveredSlotNum = Number(coveredSlot.slice(1));
      const coverPartner = partnerRota?.slotMap?.[coveredSlot]
        ? { name: partnerRota.slotMap[coveredSlot].name, role: partnerRole }
        : null;
      return { ...base, status: "work", shift: shiftForDate(row.date), ambulance: ambulanceForSlot(coveredSlotNum), partner: coverPartner, covering: true };
    }

    return { ...base, status: "rest" };
  });

  // Emergency shifts (accepted via the WhatsApp "ACCEPT" flow, see
  // handleEmergencyAccept in botService.js) live in a separate one-off Shift
  // collection, not the monthly Roster — overlay them onto whichever day
  // they'd otherwise show as free, so an accepted emergency callout actually
  // shows up on the schedule the staff member is looking at. A day they were
  // already rostered to work takes priority; an emergency shift never
  // silently disappears though — see openConflicts for that same-day clash.
  const monthPrefix = `${year}-${String(month).padStart(2, "0")}-`;
  const emergencyShifts = await Shift.find({ staffId, date: { $regex: `^${monthPrefix}` } }).lean();
  const emergencyByDate = {};
  emergencyShifts.forEach((s) => { emergencyByDate[s.date] = s; });

  const daysWithEmergency = days.map((d) => {
    const emg = emergencyByDate[d.date];
    if (!emg || d.status === "work") return d;
    return {
      ...d,
      status: "work",
      shift: { type: "Emergency", start: emg.start, end: emg.end },
      ambulance: emg.ambulance,
      partner: null,
      emergency: true,
    };
  });

  return {
    year, month, role: person.role, slot: mySlot,
    ambulance: ambulanceForSlot(slotNum), partner, days: daysWithEmergency,
    publishedAt: rota.publishedAt,
  };
}
