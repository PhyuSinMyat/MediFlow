// services/rotaService.js
// Auto-rota generation logic (ported unchanged from Schedule-main's
// rosterService.js), plus a persistence layer that saves the result into
// this app's MongoDB and maps the 9 generic slots (D1-D9) onto real staff
// from the Staff collection, filtered by role ("Driver", "Paramedic", ...).

import Staff from "../models/Staff.js";
import Roster from "../models/Roster.js";
import { getISOWeek, getDayName, getWorkingGroup, getGroupMembers } from "../../utils/rotaUtils.js";
import { allocatePublicHolidays, allocateStandbyPublicHolidays } from "./rotaHolidayService.js";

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
async function buildLeaveIndex(year, month) {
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

// Overlay approved leave onto a generated roster:
//  - anyone on approved leave is marked "L" that day and CANNOT hold a shift;
//  - if the lost shift was a weekend working day, the standby slot (D9)
//    covers it, provided D9 is mapped and not on leave that day too.
function applyApprovedLeave(roster, slotMap, leaveIndex) {
  for (const row of roster) {
    const onLeave = leaveIndex[row.date];
    if (!onLeave) continue;

    const isWeekend = row.day === "Sat" || row.day === "Sun";

    for (let slot = 1; slot <= 9; slot++) {
      const person = slotMap["D" + slot];
      if (!person || !onLeave.has(person.staffId)) continue;

      const hadShift = row["D" + slot] === "W";
      row["D" + slot] = "L"; // leave always wins — never assign a shift on leave

      // Weekend coverage: hand the shift to standby D9 if possible
      if (hadShift && isWeekend && slot !== 9) {
        const standby = slotMap["D9"];
        const standbyOnLeave = standby && onLeave.has(standby.staffId);
        if (standby && !standbyOnLeave && row["D9"] !== "L") {
          row["D9"] = "W";
        }
      }
    }
  }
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
  applyApprovedLeave(roster, slotMap, leaveIndex);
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
    return { ...base, status: "rest" };
  });

  return {
    year, month, role: person.role, slot: mySlot,
    ambulance: ambulanceForSlot(slotNum), partner, days,
    publishedAt: rota.publishedAt,
  };
}
