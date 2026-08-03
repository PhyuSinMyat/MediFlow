// services/rotaService.js
// Auto-rota generation logic (ported unchanged from Schedule-main's
// rosterService.js), plus a persistence layer that saves the result into
// this app's MongoDB and maps the 9 generic slots (D1-D9) onto real staff
// from the Staff collection, filtered by role ("Driver", "Paramedic", ...).

import Staff from "../models/Staff.js";
import Roster from "../models/Roster.js";
import { getISOWeek, getDayName, getWorkingGroup, getGroupMembers } from "../../utils/rotaUtils.js";
import { allocatePublicHolidays, allocateStandbyPublicHolidays, getHolidaysForMonth } from "./rotaHolidayService.js";
import { emitUpdate } from "./realtimeService.js";
import { DEFAULT_REST_OFFSETS, getApplicableOffsets } from "./restPolicyService.js";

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

// Set one slot to a value for the whole weekend group, guarding array bounds
// (a rest day can legitimately fall in the previous/next month, in which case
// it's simply skipped for THIS month's grid).
function setGroupSlot(roster, index, members, value) {
  if (index < 0 || index >= roster.length) return;
  members.forEach((n) => { roster[index]["D" + n] = value; });
}

// Allocate weekend work and the crew's rest days in return. Each weekend a
// group works Sat + Sun; `restOffsets` (days relative to that Saturday — see
// restPolicyService.js) become their days OFF that surrounding week. The
// default [-1, +2] reproduces the original "Friday before + Monday after".
// Offsets that land outside this month are safely skipped; the adjacent
// month's own generation covers a weekend that straddles the boundary (its
// first-Sunday branch below).
function allocateWeekends(roster, year, month, restOffsets = DEFAULT_REST_OFFSETS) {
  const daysInMonth = new Date(year, month, 0).getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day);
    const dayNum = date.getDay();

    // Anchor on each Saturday: work Sat (+its Sunday), then apply the crew's
    // configured rest offsets relative to that Saturday's index.
    if (dayNum === 6) {
      const members = getGroupMembers(getWorkingGroup(getISOWeek(date)));
      const saturdayIndex = day - 1;
      setGroupSlot(roster, saturdayIndex, members, "W");     // Saturday
      setGroupSlot(roster, saturdayIndex + 1, members, "W"); // Sunday (if in range)
      for (const off of restOffsets) setGroupSlot(roster, saturdayIndex + off, members, "");
    }

    // Edge case: the month opens on a Sunday, so its Saturday sat in the
    // previous month. Work that Sunday and apply the crew's rest offsets
    // measured from the (previous-month) Saturday at index -1.
    if (dayNum === 0 && day === 1) {
      const members = getGroupMembers(getWorkingGroup(getISOWeek(date)));
      setGroupSlot(roster, 0, members, "W"); // Sunday
      for (const off of restOffsets) setGroupSlot(roster, -1 + off, members, "");
    }
  }
}

// Generate complete roster for a month (pure, no DB). `restOffsets` controls
// which surrounding weekdays a weekend crew gets off (default Monday); the
// month's public `holidays` (fetched upstream so this stays synchronous — see
// generateAndSaveRota) drive PH allocation.
export function generateRoster(year, month, restOffsets = DEFAULT_REST_OFFSETS, holidays = []) {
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

  allocateWeekends(roster, year, month, restOffsets);
  allocatePublicHolidays(roster, year, month, holidays);
  allocateStandbyPublicHolidays(roster, year, month, holidays);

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

// Every working day is the same fixed 10h shift — there is no shift-type
// rotation (no morning/afternoon/night split).
export function shiftForDate(dateStr) {
  return { start: "08:00", end: "18:00" };
}

// Slot n (D1..D9) crews ambulance AMB-0n. Driver D3 + Paramedic D3 are the
// paired crew of AMB-03 — that's how the "paired driver/paramedic" lookup
// works. Zero-padded via padStart (not string concat) so this stays correct
// if the fleet ever grows past 9 slots — `AMB-0${10}` would otherwise emit
// the wrong "AMB-010" instead of "AMB-10".
export function ambulanceForSlot(slotNum) {
  return `AMB-${String(slotNum).padStart(2, "0")}`;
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
// (not already working/on leave/on PH), isn't themselves on approved leave
// that day (checked against onLeaveToday, not just this row's cell — the
// row is mutated in place slot-by-slot as multiple staff's leaves get
// applied, and syncApprovedLeaveIntoRoster processes each staff member's
// approval as a separate call, so relying on the row cell alone can race:
// a candidate whose own leave hasn't been written to this row YET, or was
// approved in a separate call after this cover was already picked, would
// otherwise slip through), and has no open conflict logged for them on
// that date.
export function findCoverForLeave(row, slotMap, leaveSlotKey, blockedNames, onLeaveToday) {
  const leaveSlotNum = Number(leaveSlotKey.slice(1));
  const order = [9, ...Array.from({ length: 8 }, (_, i) => i + 1)];
  for (const n of order) {
    if (n === leaveSlotNum) continue;
    const key = "D" + n;
    const candidate = slotMap[key];
    if (!candidate) continue;
    if (row[key] !== "") continue; // must be genuinely free that day
    if (onLeaveToday?.has(candidate.staffId)) continue; // must not be on leave themselves
    if (blockedNames?.has(candidate.name)) continue; // must have no open conflict
    return { slot: key, staffId: candidate.staffId, name: candidate.name };
  }
  return null;
}

// Mark a single slot on leave for one row — leave always wins, never assign
// a shift on leave. The leave-taker's own cell becomes "L" (for leave-day
// tracking); the ambulance is left uncovered until someone actually fills
// row.subs. Shared by the generation-time overlay (applyApprovedLeave),
// which auto-picks a same-role cover so a freshly generated month doesn't
// start out short-staffed, and the retroactive sync that runs the moment a
// leave request is approved (syncApprovedLeaveIntoRoster), which does NOT
// auto-pick — the Director decides who covers via the Leave Decision
// Support drawer's Assign Replacement action (assignRotaShift), so the
// Operational Impact preview only ever shows 100% once that real assignment
// has actually happened, never as a simulated guess.
function applyLeaveToRow(row, slotNum, slotMap, blockedNames, onLeaveToday, { autoAssignCover = true } = {}) {
  const key = "D" + slotNum;
  const hadShift = row[key] === "W";
  row[key] = "L";
  if (!hadShift || !autoAssignCover) return;

  const cover = findCoverForLeave(row, slotMap, key, blockedNames, onLeaveToday);
  if (cover) {
    row.subs = { ...(row.subs || {}), [key]: { staffId: cover.staffId, name: cover.name } };
  }
}

// Overlay approved leave onto a generated roster: anyone on approved leave
// is marked "L" that day and CANNOT hold a shift, and — if they had a
// shift — another same-role staff member who's free that day covers their
// ambulance (see applyLeaveToRow/findCoverForLeave). Auto-assigns cover
// here (unlike syncApprovedLeaveIntoRoster below) since this only runs at
// schedule-generation time, before the Director has had any chance to
// review or pick a replacement — a freshly generated month should start
// fully staffed, not with pre-existing gaps.
function applyApprovedLeave(roster, slotMap, leaveIndex, blockedNamesByDate = {}) {
  for (const row of roster) {
    const onLeave = leaveIndex[row.date];
    if (!onLeave) continue;

    for (let slot = 1; slot <= 9; slot++) {
      const person = slotMap["D" + slot];
      if (!person || !onLeave.has(person.staffId)) continue;
      applyLeaveToRow(row, slot, slotMap, blockedNamesByDate[row.date], onLeave);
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
    const leaveIndex = await buildLeaveIndex(year, month);

    let changed = false;
    for (const date of byMonth[key]) {
      const row = doc.roster.find((r) => r.date === date);
      if (!row || row[slotKey] === "L") continue;
      applyLeaveToRow(row, slotNum, doc.slotMap, blockedNamesByDate[date], leaveIndex[date], { autoAssignCover: false });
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

// Moves a specific (date, slot)'s work away from `awayStaffId` to
// `toStaffId` — correctly handling both cases a fatigued/overworked staff
// member could be in: if they're the slot's nominal slotMap holder on a
// normal "W" day, this excuses them from that day (clears the cell) before
// assigning the cover; if they were only there via a one-off row.subs
// override (an additive extra shift), it simply replaces that override.
// Used by Overtime Breach's resolution path when the underlying conflict
// came from the Roster rather than a Shift document (see
// conflictResolutionService.js and rotaConflictService.js).
export async function reassignRosterSlotDay({ year, month, role, date, slot, awayStaffId, toStaffId }) {
  const doc = await Roster.findOne({ year, month, role });
  const row = doc?.roster.find((r) => r.date === date);
  if (!doc || !row) throw new Error("That schedule row no longer exists.");

  const person = await Staff.findOne({ id: toStaffId }).lean();
  if (!person) throw new Error("Staff member not found.");

  const isNominalHolder = doc.slotMap?.[slot]?.staffId === awayStaffId && row[slot] === "W";
  if (isNominalHolder) row[slot] = "";

  row.subs = { ...(row.subs || {}), [slot]: { staffId: person.id, name: person.name } };
  doc.markModified("roster");
  doc.summary = calculateFullSummary(doc.roster);
  doc.markModified("summary");
  await doc.save();
  emitUpdate("schedule:updated");
  return person;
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

// Every roster "W" day is a fixed 10h shift (see shiftForDate — 08:00-18:00
// for everyone, no shift-type rotation), so day counts convert to hours
// directly.
const ROSTER_SHIFT_HOURS = 10;

// Real per-STAFF hours for a month, across both scheduling systems this app
// uses — unlike calculateSummary/calculateFullSummary above, which count
// days per SLOT POSITION regardless of who actually worked it. Critically,
// this credits whoever really worked a slot on a given day: the slotMap
// holder on a normal "W" day, but ALSO (or instead) the row.subs cover when
// one exists — a leave-cover replaces the missing holder's credit, and a
// one-off/additive override (e.g. assignRotaShift) adds credit on top of a
// slot that was already "W" for someone else. Without this, a covering
// staff member always looks like they worked 0 hours that day, since a
// plain per-slot count only ever "sees" the nominal holder.
export async function calculateStaffHours(year, month) {
  const [driver, paramedic, staffList, shifts] = await Promise.all([
    Roster.findOne({ year, month, role: "Driver" }).lean(),
    Roster.findOne({ year, month, role: "Paramedic" }).lean(),
    Staff.find().lean(),
    Shift.find({ status: "scheduled" }).lean(),
  ]);

  const rosterByStaff = {};
  const credit = (staffId, isExtra) => {
    const entry = (rosterByStaff[staffId] ??= { days: 0, extraDays: 0 });
    if (isExtra) entry.extraDays++; else entry.days++;
  };

  for (const doc of [driver, paramedic]) {
    if (!doc) continue;
    for (const row of doc.roster) {
      for (let n = 1; n <= 9; n++) {
        const key = "D" + n;
        const holder = doc.slotMap?.[key];
        const sub = row.subs?.[key];
        if (row[key] === "W" && holder?.staffId) credit(holder.staffId, false);
        if (sub?.staffId) credit(sub.staffId, true);
      }
    }
  }

  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  const shiftByStaff = {};
  for (const s of shifts) {
    if (!s.date.startsWith(prefix)) continue;
    const start = new Date(`${s.date}T${s.start}`).getTime();
    let end = new Date(`${s.date}T${s.end}`).getTime();
    if (end < start) end += 24 * 60 * 60 * 1000; // shift crosses midnight
    const entry = (shiftByStaff[s.staffId] ??= { count: 0, hours: 0 });
    entry.count++;
    entry.hours += (end - start) / (1000 * 60 * 60);
  }

  return staffList
    .map((s) => {
      const r = rosterByStaff[s.id] || { days: 0, extraDays: 0 };
      const sh = shiftByStaff[s.id] || { count: 0, hours: 0 };
      const rosterHours = (r.days + r.extraDays) * ROSTER_SHIFT_HOURS;
      return {
        staffId: s.id, name: s.name, role: s.role,
        rosterDays: r.days, rosterExtraDays: r.extraDays, rosterHours,
        shiftCount: sh.count, shiftHours: Math.round(sh.hours * 10) / 10,
        totalHours: Math.round((rosterHours + sh.hours) * 10) / 10,
      };
    })
    .sort((a, b) => b.totalHours - a.totalHours);
}

// Generate a rota for (year, month, role), apply approved leave, save it
// as a DRAFT (upsert — regenerating replaces and un-publishes), and return it.
export async function generateAndSaveRota({ year, month, role, generatedBy = "" }) {
  const restOffsets = await getApplicableOffsets(year, month);
  const holidays = await getHolidaysForMonth(year, month);
  const roster = generateRoster(year, month, restOffsets, holidays);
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

// Discard changes: overwrite a role's schedule with a client-captured snapshot
// (the state when the Director entered edit mode), reverting every edit made
// since. The snapshot's own status is restored too, so discarding edits made
// to a published schedule brings the published version back exactly as it was.
export async function restoreRota({ year, month, role, roster, slotMap, status }) {
  const doc = await Roster.findOne({ year, month, role });
  if (!doc) throw new Error("No rota generated for that month");

  doc.roster = roster;
  doc.slotMap = slotMap || {};
  doc.markModified("roster");
  doc.markModified("slotMap");
  doc.summary = calculateFullSummary(doc.roster);
  doc.markModified("summary");
  if (status === "published") {
    doc.status = "published";
    if (!doc.publishedAt) doc.publishedAt = new Date();
  } else {
    doc.status = "draft";
    doc.publishedAt = null;
  }
  await doc.save();
  emitUpdate("schedule:updated");
  return doc.toObject();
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

// Director edit: reassign which staff member fills an ambulance slot. Same
// draft/publish semantics as editRotaCell — reassigning knocks a published
// rota back to draft. Deliberately does NOT block assigning someone who
// already holds another slot in this role/month — Conflict Detection's
// auto-scan is the safety net that catches that (a cross-slot Double
// Booking) rather than the assignment being hard-blocked upfront.
export async function assignRotaSlot({ year, month, role, slot, staffId }) {
  if (!/^D[1-9]$/.test(slot)) throw new Error(`Invalid slot "${slot}"`);

  const doc = await Roster.findOne({ year, month, role });
  if (!doc) throw new Error("No rota generated for that month");

  const person = await Staff.findOne({ id: staffId }).lean();
  if (!person) throw new Error("Staff member not found");

  doc.slotMap = { ...(doc.slotMap || {}), [slot]: { staffId: person.id, name: person.name, phone: person.phone } };
  doc.markModified("slotMap");
  doc.status = "draft"; // reassignment always needs re-publishing
  doc.publishedAt = null;
  await doc.save();
  return doc.toObject();
}

// Director edit: add a one-off shift for a SINGLE date only, without
// touching slotMap or any other day — unlike assignRotaSlot (whole month).
// Reuses row.subs, the same field the leave-cover auto-fix already writes,
// generalized here to any manual one-off assignment. Additive, not a
// replacement: the slot's normal slotMap holder is untouched, so assigning
// someone already working elsewhere that day is exactly how a deliberate
// (or accidental) same-day double-booking gets recorded and then caught by
// rotaConflictService's cross-slot Double Booking check.
export async function assignRotaShift({ year, month, role, date, slot, staffId }) {
  if (!/^D[1-9]$/.test(slot)) throw new Error(`Invalid slot "${slot}"`);

  const doc = await Roster.findOne({ year, month, role });
  if (!doc) throw new Error("No rota generated for that month");

  const row = doc.roster.find((r) => r.date === date);
  if (!row) throw new Error(`Date ${date} is not in this rota`);

  const person = await Staff.findOne({ id: staffId }).lean();
  if (!person) throw new Error("Staff member not found");

  row.subs = { ...(row.subs || {}), [slot]: { staffId: person.id, name: person.name } };
  doc.markModified("roster");
  doc.summary = calculateFullSummary(doc.roster);
  doc.markModified("summary");
  doc.status = "draft"; // reassignment always needs re-publishing
  doc.publishedAt = null;
  await doc.save();
  return doc.toObject();
}

// Clears a one-off shift override for a single date, same scope as
// assignRotaShift above.
export async function clearRotaShift({ year, month, role, date, slot }) {
  if (!/^D[1-9]$/.test(slot)) throw new Error(`Invalid slot "${slot}"`);

  const doc = await Roster.findOne({ year, month, role });
  if (!doc) throw new Error("No rota generated for that month");

  const row = doc.roster.find((r) => r.date === date);
  if (!row) throw new Error(`Date ${date} is not in this rota`);

  if (row.subs) delete row.subs[slot];
  doc.markModified("roster");
  doc.summary = calculateFullSummary(doc.roster);
  doc.markModified("summary");
  doc.status = "draft";
  doc.publishedAt = null;
  await doc.save();
  return doc.toObject();
}

// Publish every rota generated for the month (Driver + Paramedic together).
// Each doc also captures a publishedSnapshot of what it looks like right now,
// so later draft edits can be diffed against "what staff last saw".
export async function publishMonth({ year, month, publishedBy = "" }) {
  const docs = await Roster.find({ year, month });
  if (docs.length === 0) throw new Error("No rota generated for that month yet");
  const now = new Date();
  for (const doc of docs) {
    doc.status = "published";
    doc.publishedAt = now;
    doc.publishedBy = publishedBy;
    doc.publishedSnapshot = {
      roster: JSON.parse(JSON.stringify(doc.roster)),
      slotMap: JSON.parse(JSON.stringify(doc.slotMap || {})),
    };
    doc.markModified("publishedSnapshot");
    await doc.save();
  }
  return { published: docs.length };
}

// Pull a published month back to draft (Driver + Paramedic together) so staff
// can no longer see it — the reverse of publishMonth.
export async function unpublishMonth({ year, month }) {
  const result = await Roster.updateMany(
    { year, month, status: "published" },
    { status: "draft", publishedAt: null, publishedBy: "" }
  );
  if (result.matchedCount === 0) throw new Error("No published schedule to unpublish for that month");
  emitUpdate("schedule:updated");
  return { unpublished: result.matchedCount };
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
  // Part-timers (and anyone else with no permanent D-slot — they're excluded
  // from buildSlotMap's first-9-by-id fill) have no mySlotEntry — that's
  // expected, not an error: their schedule is built entirely from
  // substitute coverage (row.subs) and accepted emergency shifts below,
  // rather than a fixed slot's own "W"/"OFF" pattern.
  const mySlot   = mySlotEntry?.[0] ?? null;
  const slotNum  = mySlot ? Number(mySlot.slice(1)) : null;

  // Paired crew member: same slot in the other role's published rota
  const partnerRole = person.role === "Driver" ? "Paramedic" : "Driver";
  const partnerRota = await Roster.findOne({ year, month, role: partnerRole, status: "published" }).lean();
  const partner = mySlot && partnerRota?.slotMap?.[mySlot]
    ? { name: partnerRota.slotMap[mySlot].name, role: partnerRole }
    : null;

  const days = rota.roster.map((row) => {
    const value = mySlot ? row[mySlot] : undefined;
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
    ambulance: mySlot ? ambulanceForSlot(slotNum) : null, partner, days: daysWithEmergency,
    publishedAt: rota.publishedAt,
  };
}
