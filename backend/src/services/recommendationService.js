// Smart Recommendation Engine for Conflict Detection's resolution workflows
// (Assign Replacement / Swap Staff / Assign Candidate / Replace / Manual
// Assign). Ranks candidate staff for filling a shift using a weighted blend
// of availability, role match, weekly hours (lower favored — spreads load),
// and rest since their last shift. "Previous emergency assignments" is read
// from the existing EmergencyBroadcast collection rather than a new field,
// since that's already this app's system of record for who's stepped up
// before.
import Staff, { ACTIVE_STAFF_FILTER } from "../models/Staff.js";
import Shift from "../models/Shift.js";
import Roster from "../models/Roster.js";
import LeaveRequest from "../models/LeaveRequest.js";
import EmergencyBroadcast from "../models/EmergencyBroadcast.js";
import { parseLeaveDates } from "../../utils/rotaLeaveDates.js";
import { ambulanceForSlot } from "./rotaService.js";
import { passesAvailabilityGate } from "./emergencyService.js";
import Availability from "../models/Availability.js";

// This app's real rosters routinely run staff 40-50h/week (4-5 shifts of
// 10h) without that alone being an Overtime Breach (a separate 44h
// compliance threshold, checked elsewhere) — normalizing this score term
// against 44h would clamp almost every real candidate to the same zero,
// making the "spread load" signal meaningless. This ceiling exists purely
// to keep that one term differentiating real candidates from each other.
const SCORING_HOURS_CEILING = 70;
const ROSTER_SHIFT_HOURS = 10; // matches rotaService.js's fixed 10h roster shift

function toMs(date, time) {
  const ms = new Date(`${date}T${time}`).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function shiftHours(s) {
  const start = toMs(s.date, s.start);
  const end = toMs(s.date, s.end);
  if (start === null || end === null) return 0;
  const hours = (end - start) / (1000 * 60 * 60);
  return hours >= 0 ? hours : hours + 24;
}

function mondayOf(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.getDay();
  d.setDate(d.getDate() + ((day === 0 ? -6 : 1) - day));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

// Ranks staff of `role` as candidates to fill a shift on `date` (optionally
// a specific start/end window, used to check overlap and rest precisely).
// Excludes `excludeStaffIds` (e.g. the person already double-booked).
// Returns the top `limit` candidates (default 5), highest score first —
// only ever available ones, unless includeUnavailable opts into the
// near-miss fallback below (display purposes only; see its comment).
export async function rankCandidates({ role, date, start, end, excludeStaffIds = [], limit = 5, includeUnavailable = false }) {
  const exclude = new Set(excludeStaffIds);
  // Never suggest a terminated/archived employee as a replacement candidate.
  const pool = await Staff.find({ ...ACTIVE_STAFF_FILTER, role }).lean();
  const candidates = pool.filter((s) => !exclude.has(s.id));
  if (!candidates.length) return [];

  const weekStart = mondayOf(date);
  const weekEndDate = new Date(`${weekStart}T00:00:00`);
  weekEndDate.setDate(weekEndDate.getDate() + 6);
  const weekEnd = weekEndDate.toISOString().slice(0, 10);

  // The Monthly Schedule (Roster) is this app's PRIMARY scheduling system —
  // the separate Shift collection below is sparsely used (mostly weekly-
  // pattern projections). Without this, a candidate already covering
  // multiple ambulances via the roster would wrongly look "free" with 0h,
  // since Shift records alone don't reflect real roster work at all.
  const [rosterYear, rosterMonth] = date.split("-").map(Number);
  const rosterDoc = await Roster.findOne({ year: rosterYear, month: rosterMonth, role }).lean();
  const rosterRowByDate = {};
  (rosterDoc?.roster || []).forEach((r) => { rosterRowByDate[r.date] = r; });

  // Whoever ACTUALLY worked a slot on a date: the slotMap holder if their
  // cell is "W", or row.subs's cover instead/in addition — same rule
  // calculateStaffHours in rotaService.js uses. Counts every matching slot
  // (not just whether they worked at all that day), so someone genuinely
  // double-booked across two ambulances the same day is correctly credited
  // 20h, not 10h.
  function isRosteredOn(staffId, onDate) {
    const row = rosterRowByDate[onDate];
    if (!row || !rosterDoc) return false;
    for (let n = 1; n <= 9; n++) {
      const key = "D" + n;
      if (row[key] === "W" && rosterDoc.slotMap?.[key]?.staffId === staffId) return true;
      if (row.subs?.[key]?.staffId === staffId) return true;
    }
    return false;
  }
  function rosterSlotsWorked(staffId, onDate) {
    const row = rosterRowByDate[onDate];
    if (!row || !rosterDoc) return 0;
    let count = 0;
    for (let n = 1; n <= 9; n++) {
      const key = "D" + n;
      if (row[key] === "W" && rosterDoc.slotMap?.[key]?.staffId === staffId) count++;
      if (row.subs?.[key]?.staffId === staffId) count++;
    }
    return count;
  }
  function rosterHoursBetween(staffId, fromDate, toDate) {
    if (!rosterDoc) return 0;
    let hours = 0;
    for (const row of rosterDoc.roster) {
      if (row.date < fromDate || row.date > toDate) continue;
      hours += rosterSlotsWorked(staffId, row.date) * ROSTER_SHIFT_HOURS;
    }
    return hours;
  }

  const approvedLeave = await LeaveRequest.find({ status: "approved" }).lean();
  const onLeaveToday = new Set();
  for (const req of approvedLeave) {
    const person = pool.find((p) => String(p.phone).replace(/\D/g, "") === String(req.phone).replace(/\D/g, ""));
    if (person && parseLeaveDates(req.leaveDates).includes(date)) onLeaveToday.add(person.id);
  }

  const broadcasts = await EmergencyBroadcast.find().lean();
  const emergencyCount = {};
  for (const b of broadcasts) {
    for (const r of b.responses || []) {
      if (r.status === "accepted") emergencyCount[r.staffId] = (emergencyCount[r.staffId] || 0) + 1;
    }
  }

  const scored = [];
  for (const person of candidates) {
    const personShifts = await Shift.find({ staffId: person.id, status: "scheduled" }).lean();

    const onLeave = onLeaveToday.has(person.id);
    const overlapping = start && end
      ? personShifts.some((s) => s.date === date && toMs(date, s.start) < toMs(date, end) && toMs(date, start) < toMs(date, s.end))
      : personShifts.some((s) => s.date === date);
    const alreadyRostered = isRosteredOn(person.id, date);
    // Part-timers only count as available on a date the Director has
    // actually approved (same rule emergencyService's broadcast eligibility
    // uses) — without this, an idle part-timer with no approved availability
    // would score as a perfect candidate (zero conflicts, zero hours, full
    // rest) and could get permanently slotted into the Monthly Schedule for
    // a day they never agreed to work, bypassing the broadcast-accept flow
    // entirely. Full-timers are unaffected (always true).
    const partTimeApproved = await passesAvailabilityGate(person, date);
    const available = !onLeave && !overlapping && !alreadyRostered && partTimeApproved;
    // Real reason a near-miss candidate isn't pickable right now — surfaced
    // by the recommendations endpoint's includeUnavailable fallback below,
    // so a Director sees WHY someone can't be assigned instead of just a
    // "Not available" chip. Checked in the same precedence `available`
    // itself uses.
    const unavailableReason = available ? null
      : onLeave ? "On approved leave"
      : alreadyRostered ? "Already rostered on another ambulance that day"
      : overlapping ? "Already scheduled for an overlapping shift"
      : "Part-time — no approved availability for this date";

    const weekShifts = personShifts.filter((s) => s.date >= weekStart && s.date <= weekEnd);
    const weeklyHours = weekShifts.reduce((sum, s) => sum + shiftHours(s), 0) + rosterHoursBetween(person.id, weekStart, weekEnd);

    const priorEnds = personShifts
      .filter((s) => toMs(s.date, s.end) !== null && toMs(s.date, s.end) <= toMs(date, start || "00:00"))
      .map((s) => toMs(s.date, s.end));
    const lastEnd = priorEnds.length ? Math.max(...priorEnds) : null;
    const restHours = lastEnd === null ? Infinity : (toMs(date, start || "00:00") - lastEnd) / (1000 * 60 * 60);

    const emergencyHistory = emergencyCount[person.id] || 0;

    // Weighted composite, 0-100: availability and role match dominate, then
    // workload balance and rest, with a small emergency-history bonus.
    let score = 0;
    score += available ? 35 : 0;
    score += 25; // already role-filtered, but keep the weight explicit/documented
    score += Math.max(0, 25 * (1 - Math.min(weeklyHours, SCORING_HOURS_CEILING) / SCORING_HOURS_CEILING));
    score += restHours === Infinity ? 10 : Math.min(10, (restHours / 10) * 10);
    score += Math.min(5, emergencyHistory);

    scored.push({
      staffId: person.id, name: person.name, role: person.role,
      // Not used in scoring — carried through so the UI's candidate detail
      // popover can show a full employee profile without a second lookup.
      phone: person.phone, employmentType: person.employmentType || "full-time",
      score: Math.round(Math.min(100, score)),
      available, unavailableReason, weeklyHours: Math.round(weeklyHours * 10) / 10,
      restHours: restHours === Infinity ? null : Math.round(restHours * 10) / 10,
      emergencyHistory,
    });
  }

  const availableSorted = scored.filter((c) => c.available).sort((a, b) => b.score - a.score).slice(0, limit);

  // Unavailable candidates (on approved leave, already overlapping a shift,
  // or already rostered elsewhere that day) are never suggested as a
  // resolve-automatically fill-in — auto_resolve/auto_balance and every
  // other caller that acts on candidates[0] without a human double-checking
  // it must only ever receive someone who can actually take the shift.
  if (availableSorted.length || !includeUnavailable) return availableSorted;

  // Nobody is free right now. Only the recommendations DISPLAY endpoint
  // opts into this (includeUnavailable: true) — never resolveConflict's
  // auto-assign paths — so falling back to the best near-miss candidates
  // here just means a Director sees real ranked people and why each one
  // isn't currently free, instead of a dead "no candidates" empty state.
  // Picking one of these is a deliberate manual override, same as any other
  // manual staff pick this app already allows.
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

// Every staff member's real availability on a single date, read straight
// from the Monthly Schedule (Roster) + approved leave — for the "Log a
// Conflict Manually" dialog's staff picker, so it shows who's actually free
// instead of a blind free-text field with no connection to the real
// schedule. Deliberately NOT ranked/scored (that's rankCandidates' job when
// filling a specific vacant role) — this just answers "where is this person
// today, if anywhere", for every role, including ones the roster doesn't
// track at all (EMT etc.), which are reported as such rather than guessed.
export async function getStaffAvailability(date) {
  const staffList = await Staff.find(ACTIVE_STAFF_FILTER).lean();
  const [year, month] = date.split("-").map(Number);

  const [driverDoc, paramedicDoc] = await Promise.all([
    Roster.findOne({ year, month, role: "Driver" }).lean(),
    Roster.findOne({ year, month, role: "Paramedic" }).lean(),
  ]);
  const rosterByRole = { Driver: driverDoc, Paramedic: paramedicDoc };

  const approvedLeave = await LeaveRequest.find({ status: "approved" }).lean();
  const onLeaveToday = new Set();
  for (const req of approvedLeave) {
    const person = staffList.find((p) => String(p.phone).replace(/\D/g, "") === String(req.phone).replace(/\D/g, ""));
    if (person && parseLeaveDates(req.leaveDates).includes(date)) onLeaveToday.add(person.id);
  }

  // Same rule rankCandidates/emergencyService use: a part-timer only counts
  // as free on a date the Director has actually approved — otherwise they'd
  // show as "Free" here for literally any date, same misleading gap this
  // whole fix addresses.
  const approvedAvailability = await Availability.find({ status: "approved", dates: date }).lean();
  const partTimeApprovedToday = new Set(approvedAvailability.map((a) => a.staffId));

  function workingAmbulance(staffId, role) {
    const doc = rosterByRole[role];
    const row = doc?.roster.find((r) => r.date === date);
    if (!doc || !row) return null;
    for (let n = 1; n <= 9; n++) {
      const key = "D" + n;
      if (row[key] === "W" && doc.slotMap?.[key]?.staffId === staffId) return ambulanceForSlot(n);
      if (row.subs?.[key]?.staffId === staffId) return ambulanceForSlot(n);
    }
    return null;
  }

  return staffList.map((s) => {
    if (s.role !== "Driver" && s.role !== "Paramedic") {
      return { staffId: s.id, name: s.name, role: s.role, available: null, detail: "Not tracked by the Monthly Schedule" };
    }
    if (onLeaveToday.has(s.id)) {
      return { staffId: s.id, name: s.name, role: s.role, available: false, detail: "On approved leave" };
    }
    const ambulance = workingAmbulance(s.id, s.role);
    if (ambulance) {
      return { staffId: s.id, name: s.name, role: s.role, available: false, detail: `Rostered on ${ambulance}` };
    }
    if (s.employmentType === "part-time" && !partTimeApprovedToday.has(s.id)) {
      return { staffId: s.id, name: s.name, role: s.role, available: false, detail: "Part-time — no approved availability for this date" };
    }
    return { staffId: s.id, name: s.name, role: s.role, available: true, detail: "Free" };
  });
}
