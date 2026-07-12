// Enterprise resolution workflows for the 5 existing Conflict Detection
// types. This is the one place that knows how to actually MUTATE the
// schedule for a given (type, action) pair — conflictController stays a
// thin HTTP layer, and rotaConflictService/scheduleService stay focused on
// detection. Every mutating action here also writes a ConflictHistory row.
//
// Action taxonomy (matches the buttons the UI shows per type):
//   Double Booking      — auto_resolve, assign_replacement, swap_staff, ignore, view_details
//   Overtime Breach      — auto_balance, assign_replacement, edit_shift, override, ignore
//   Rest Period Breach   — auto_resolve, swap_staff, assign_replacement, override
//   Understaffed Crew    — assign_candidate, broadcast_shift, manual_assignment
//   Skill Mismatch       — replace, swap_staff, manual_assign
//
// Several buttons across types collapse to the same underlying mutation
// (assign_replacement / swap_staff / replace / manual_assign / assign_candidate
// / manual_assignment are all fundamentally "put this staff member into this
// shift/slot") — the ORIGINAL button label is still what gets recorded as
// resolutionAction/actionTaken, so the audit history reflects what the
// Director actually clicked, even though the mechanics are shared.
import Conflict from "../models/Conflict.js";
import ConflictHistory from "../models/ConflictHistory.js";
import Shift from "../models/Shift.js";
import Roster from "../models/Roster.js";
import Staff from "../models/Staff.js";
import {
  calculateFullSummary, buildLeaveIndex, buildOpenConflictBlocklist, findCoverForLeave, ambulanceForSlot,
  reassignRosterSlotDay,
} from "./rotaService.js";
import { rankCandidates } from "./recommendationService.js";
import { createEmergencyBroadcast } from "./emergencyService.js";
import { emitUpdate } from "./realtimeService.js";
import { logDecision, staffTypeByName } from "./decisionLogService.js";

// Maps a resolution button to the Enterprise Decision History category it
// represents — swap_staff is a genuine Manual Shift Swap, the direct-pick
// actions are a Replacement Assigned, everything else (auto-resolve,
// auto-balance, override, ignore, manual status edit) is a plain Conflict
// Resolved. Matches the taxonomy comment at the top of this file.
function decisionTypeForAction(action) {
  if (action === "swap_staff") return "manual_shift_swap";
  if (["assign_replacement", "assign_candidate", "replace", "manual_assignment", "manual_assign"].includes(action)) {
    return "replacement_assigned";
  }
  return "conflict_resolved";
}

export const ACTIONS_BY_TYPE = {
  "Double Booking":     ["auto_resolve", "assign_replacement", "swap_staff", "ignore", "view_details"],
  "Overtime Breach":    ["auto_balance", "assign_replacement", "edit_shift", "override", "ignore"],
  "Rest Period Breach": ["auto_resolve", "swap_staff", "assign_replacement", "override"],
  "Understaffed Crew":  ["assign_candidate", "broadcast_shift", "manual_assignment"],
  "Skill Mismatch":     ["replace", "swap_staff", "manual_assign"],
};

async function logHistory(conflict, action, { originalAssignment = "", newAssignment = "", resolvedBy = "" }) {
  await ConflictHistory.create({
    conflictId: conflict.id, type: conflict.type, staff: conflict.staff,
    detectedAt: conflict.detectedAt, resolvedAt: new Date(), resolvedBy,
    originalAssignment, newAssignment, actionTaken: action,
  });
}

// Writes both the conflict-scoped ConflictHistory row (above) and a
// cross-module DecisionLog row (Enterprise Decision History) for the same
// event — every resolveConflict exit point below calls this instead of
// logHistory directly, so the two audit trails can never drift apart.
async function logResolution(conflict, action, { originalAssignment = "", newAssignment = "", resolvedBy = "", staffTypeOverride = null }) {
  await logHistory(conflict, action, { originalAssignment, newAssignment, resolvedBy });
  try {
    await logDecision({
      decisionType: decisionTypeForAction(action),
      decidedBy: resolvedBy,
      decidedByRole: "Operations Director",
      affectedEmployee: conflict.staff,
      staffType: staffTypeOverride || await staffTypeByName(conflict.staff),
      affectedAmbulance: conflict.ambulance || "",
      reason: `${conflict.type} — ${action.replace(/_/g, " ")}`,
      operationalImpact: conflict.severity,
      status: "Resolved",
      before: { assignment: originalAssignment || conflict.staff },
      after: { assignment: newAssignment },
      sourceType: "Conflict",
      sourceId: conflict.id,
    });
  } catch (err) {
    console.error("❌ decision log error (conflict resolve):", err.message);
  }
}

async function nameOf(staffId) {
  const s = await Staff.findOne({ id: staffId }).lean();
  return s?.name || staffId;
}

// ── Double Booking ──────────────────────────────────────────────────────
async function resolveDoubleBooking(conflict, action, staffId) {
  const meta = conflict.meta;

  // Variant: two overlapping real Shift records for the same staff member.
  if (meta.removeShiftId) {
    if (action === "auto_resolve") {
      await Shift.findOneAndUpdate({ id: meta.removeShiftId }, { status: "cancelled" });
      const candidates = await rankCandidates({
        role: meta.role, date: meta.removeDate, start: meta.removeStart, end: meta.removeEnd,
        excludeStaffIds: [meta.staffId],
      });
      const top = candidates[0];
      if (top) {
        await Shift.create({
          id: `SH-${Date.now()}`, staffId: top.staffId, date: meta.removeDate,
          start: meta.removeStart, end: meta.removeEnd, ambulance: meta.removeAmbulance,
          status: "scheduled", released: true,
        });
        emitUpdate("schedule:updated");
        return { scheduleFixed: true, originalAssignment: `${conflict.staff} — ${meta.removeAmbulance} ${meta.removeDate}`, newAssignment: `Kept earliest shift; ${top.name} covers the removed one (${top.score}% match)` };
      }
      emitUpdate("schedule:updated");
      return { scheduleFixed: true, originalAssignment: `${conflict.staff} — ${meta.removeAmbulance} ${meta.removeDate}`, newAssignment: "Duplicate shift cancelled — no qualified replacement was free" };
    }
    if (action === "assign_replacement" || action === "swap_staff") {
      if (!staffId) throw new Error("Pick a staff member for this action.");
      await Shift.findOneAndUpdate({ id: meta.removeShiftId }, { staffId });
      const name = await nameOf(staffId);
      emitUpdate("schedule:updated");
      return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: name };
    }
    throw new Error(`"${action}" isn't supported for this Double Booking.`);
  }

  // Variant: roster leave-clash (single slot marked Working despite approved leave).
  if (meta.slot && !meta.keepSlot) {
    const doc = await Roster.findOne({ year: meta.year, month: meta.month, role: meta.role });
    const row = doc?.roster.find((r) => r.date === meta.date);
    if (!row) throw new Error("That schedule row no longer exists.");

    if (action === "auto_resolve") {
      row[meta.slot] = "L";
      const blockedNamesByDate = await buildOpenConflictBlocklist(meta.year, meta.month);
      const leaveIndex = await buildLeaveIndex(meta.year, meta.month);
      const cover = findCoverForLeave(row, doc.slotMap, meta.slot, blockedNamesByDate[meta.date], leaveIndex[meta.date]);
      if (cover) row.subs = { ...(row.subs || {}), [meta.slot]: { staffId: cover.staffId, name: cover.name } };
      doc.markModified("roster");
      doc.summary = calculateFullSummary(doc.roster);
      doc.markModified("summary");
      await doc.save();
      emitUpdate("schedule:updated");
      return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: cover ? `${cover.name} covers instead` : "Given back to leave — no cover found" };
    }
    if (action === "assign_replacement" || action === "swap_staff") {
      if (!staffId) throw new Error("Pick a staff member for this action.");
      row[meta.slot] = "L";
      const person = await Staff.findOne({ id: staffId }).lean();
      if (!person) throw new Error("Staff member not found.");
      row.subs = { ...(row.subs || {}), [meta.slot]: { staffId: person.id, name: person.name } };
      doc.markModified("roster");
      doc.summary = calculateFullSummary(doc.roster);
      doc.markModified("summary");
      await doc.save();
      emitUpdate("schedule:updated");
      return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: person.name };
    }
    throw new Error(`"${action}" isn't supported for this Double Booking.`);
  }

  // Variant: cross-ambulance duplicate — same staff in 2+ slots the same day.
  if (meta.keepSlot) {
    const doc = await Roster.findOne({ year: meta.year, month: meta.month, role: meta.role });
    const row = doc?.roster.find((r) => r.date === meta.date);
    if (!row) throw new Error("That schedule row no longer exists.");
    const target = meta.removeSlots[0];
    if (!target) throw new Error("Nothing left to remove for this conflict.");

    const wasSub = Boolean(row.subs?.[target]);
    if (wasSub) delete row.subs[target];
    else if (row[target] === "W") row[target] = "";

    let newAssignment = `Removed from ${ambulanceForSlot(Number(target.slice(1)))}`;
    if (action === "assign_replacement" || action === "swap_staff") {
      if (!staffId) throw new Error("Pick a staff member for this action.");
      const person = await Staff.findOne({ id: staffId }).lean();
      if (!person) throw new Error("Staff member not found.");
      row.subs = { ...(row.subs || {}), [target]: { staffId: person.id, name: person.name } };
      newAssignment = `${person.name} now covers ${ambulanceForSlot(Number(target.slice(1)))}`;
    } else if (action === "auto_resolve") {
      const candidates = await rankCandidates({ role: meta.role, date: meta.date, excludeStaffIds: [meta.staffId] });
      const top = candidates[0];
      if (top) {
        row.subs = { ...(row.subs || {}), [target]: { staffId: top.staffId, name: top.name } };
        newAssignment = `${top.name} now covers ${ambulanceForSlot(Number(target.slice(1)))} (${top.score}% match)`;
      }
    }

    doc.markModified("roster");
    doc.summary = calculateFullSummary(doc.roster);
    doc.markModified("summary");
    await doc.save();
    emitUpdate("schedule:updated");
    return { scheduleFixed: true, originalAssignment: `${conflict.staff} in ${conflict.ambulance}`, newAssignment };
  }

  throw new Error("This Double Booking has no actionable schedule data.");
}

// ── Overtime Breach ──────────────────────────────────────────────────────
async function resolveOvertimeBreach(conflict, action, staffId) {
  const meta = conflict.meta;

  if (meta.patternBased) {
    throw new Error("This is projected from a recurring weekly pattern, not a real shift — edit the pattern in Employee Database, or use Override to accept it.");
  }

  // Roster-based (Monthly Schedule) — move the week's latest worked slot,
  // not a Shift document, via the shared roster-reassignment helper.
  if (meta.rosterBased) {
    if (action === "auto_balance") {
      const candidates = await rankCandidates({
        role: meta.latestRole, date: meta.latestDate, excludeStaffIds: [meta.staffId],
      });
      const top = candidates[0];
      if (!top) throw new Error("No qualified staff member has capacity to take this shift right now.");
      const person = await reassignRosterSlotDay({
        year: meta.year, month: meta.month, role: meta.latestRole, date: meta.latestDate, slot: meta.latestSlot,
        awayStaffId: meta.staffId, toStaffId: top.staffId,
      });
      return {
        scheduleFixed: true, originalAssignment: `${conflict.staff} — ${meta.totalHours}h/week`,
        newAssignment: `${person.name} takes the ${meta.latestDate} shift instead (${top.score}% match)`,
      };
    }
    if (action === "assign_replacement") {
      if (!staffId) throw new Error("Pick a staff member for this action.");
      const person = await reassignRosterSlotDay({
        year: meta.year, month: meta.month, role: meta.latestRole, date: meta.latestDate, slot: meta.latestSlot,
        awayStaffId: meta.staffId, toStaffId: staffId,
      });
      return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: person.name };
    }
    throw new Error(`"${action}" isn't supported for this Overtime Breach.`);
  }

  if (!meta.latestShiftId) throw new Error("No shift on record to reassign for this breach.");

  if (action === "auto_balance") {
    const shift = await Shift.findOne({ id: meta.latestShiftId }).lean();
    if (!shift) throw new Error("That shift no longer exists.");
    const candidates = await rankCandidates({
      role: meta.role, date: shift.date, start: shift.start, end: shift.end, excludeStaffIds: [meta.staffId],
    });
    const top = candidates[0];
    if (!top) throw new Error("No qualified staff member has capacity to take this shift right now.");
    await Shift.findOneAndUpdate({ id: meta.latestShiftId }, { staffId: top.staffId });
    emitUpdate("schedule:updated");
    return {
      scheduleFixed: true, originalAssignment: `${conflict.staff} — ${meta.totalHours.toFixed(1)}h/week`,
      newAssignment: `${top.name} takes the ${shift.date} shift (${top.weeklyHours}h that week, ${top.score}% match)`,
    };
  }
  if (action === "assign_replacement") {
    if (!staffId) throw new Error("Pick a staff member for this action.");
    await Shift.findOneAndUpdate({ id: meta.latestShiftId }, { staffId });
    const name = await nameOf(staffId);
    emitUpdate("schedule:updated");
    return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: name };
  }
  throw new Error(`"${action}" isn't supported for this Overtime Breach.`);
}

// ── Rest Period Breach ──────────────────────────────────────────────────
async function resolveRestPeriodBreach(conflict, action, staffId) {
  const meta = conflict.meta;

  // Roster-based — reassign the second (fatigue-risk) shift via the shared
  // roster-reassignment helper instead of a Shift document.
  if (meta.rosterBased) {
    if (action === "auto_resolve") {
      const candidates = await rankCandidates({
        role: meta.role, date: meta.secondDate, start: meta.secondStart, end: meta.secondEnd, excludeStaffIds: [meta.staffId],
      });
      const top = candidates[0];
      if (!top) throw new Error("No rested, qualified staff member is free for that shift.");
      const person = await reassignRosterSlotDay({
        year: meta.year, month: meta.month, role: meta.role, date: meta.secondDate, slot: meta.secondSlot,
        awayStaffId: meta.staffId, toStaffId: top.staffId,
      });
      return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: `${person.name} takes it instead (${top.score}% match)` };
    }
    if (action === "assign_replacement" || action === "swap_staff") {
      if (!staffId) throw new Error("Pick a staff member for this action.");
      const person = await reassignRosterSlotDay({
        year: meta.year, month: meta.month, role: meta.role, date: meta.secondDate, slot: meta.secondSlot,
        awayStaffId: meta.staffId, toStaffId: staffId,
      });
      return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: person.name };
    }
    throw new Error(`"${action}" isn't supported for this Rest Period Breach.`);
  }

  if (!meta.secondShiftId) throw new Error("No shift on record to reassign for this breach.");

  if (action === "auto_resolve") {
    const candidates = await rankCandidates({
      role: meta.role, date: meta.secondDate, start: meta.secondStart, end: meta.secondEnd, excludeStaffIds: [meta.staffId],
    });
    const top = candidates[0];
    if (!top) throw new Error("No rested, qualified staff member is free for that shift.");
    await Shift.findOneAndUpdate({ id: meta.secondShiftId }, { staffId: top.staffId });
    emitUpdate("schedule:updated");
    return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: `${top.name} takes it instead (${top.restHours ?? "fully"}h rested, ${top.score}% match)` };
  }
  if (action === "assign_replacement" || action === "swap_staff") {
    if (!staffId) throw new Error("Pick a staff member for this action.");
    await Shift.findOneAndUpdate({ id: meta.secondShiftId }, { staffId });
    const name = await nameOf(staffId);
    emitUpdate("schedule:updated");
    return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: name };
  }
  throw new Error(`"${action}" isn't supported for this Rest Period Breach.`);
}

// ── Understaffed Crew ─────────────────────────────────────────────────────
async function resolveUnderstaffedCrew(conflict, action, staffId) {
  const meta = conflict.meta;
  const missingRole = meta.missingRole;
  const doc = await Roster.findOne({ year: meta.year, month: meta.month, role: missingRole });
  const row = doc?.roster.find((r) => r.date === meta.date);
  if (!doc || !row) throw new Error("That schedule row no longer exists.");

  if (action === "broadcast_shift") {
    const { start, end } = { start: "08:00", end: "18:00" }; // the standard shift window; director can refine on the shift itself
    const result = await createEmergencyBroadcast({
      date: meta.date, start, end, ambulance: ambulanceForSlot(Number(meta.slot.slice(1))), role: missingRole,
      // Lets handleEmergencyAccept write the winner straight into this exact
      // Roster slot once someone accepts, instead of only logging a Shift
      // record the Monthly Schedule view never reads.
      rosterYear: meta.year, rosterMonth: meta.month, rosterRole: missingRole, rosterSlot: meta.slot,
    });
    return { scheduleFixed: false, originalAssignment: `${missingRole} missing on ${conflict.ambulance}`, newAssignment: result.message };
  }

  if (action === "assign_candidate" || action === "manual_assignment") {
    if (!staffId) throw new Error("Pick a staff member for this action.");
    const person = await Staff.findOne({ id: staffId }).lean();
    if (!person) throw new Error("Staff member not found.");
    row.subs = { ...(row.subs || {}), [meta.slot]: { staffId: person.id, name: person.name } };
    doc.markModified("roster");
    doc.summary = calculateFullSummary(doc.roster);
    doc.markModified("summary");
    await doc.save();
    emitUpdate("schedule:updated");
    return { scheduleFixed: true, originalAssignment: `${missingRole} missing on ${conflict.ambulance}`, newAssignment: person.name };
  }
  throw new Error(`"${action}" isn't supported for Understaffed Crew.`);
}

// ── Skill Mismatch ────────────────────────────────────────────────────────
async function resolveSkillMismatch(conflict, action, staffId) {
  const meta = conflict.meta;
  const doc = await Roster.findOne({ year: meta.year, month: meta.month, role: meta.role });
  if (!doc) throw new Error("That schedule no longer exists.");

  const pickReplacement = async () => {
    if (staffId) {
      const person = await Staff.findOne({ id: staffId, role: meta.role }).lean();
      if (!person) throw new Error(`Pick an existing ${meta.role} for this slot.`);
      return person;
    }
    const usedIds = new Set(Object.values(doc.slotMap || {}).map((p) => p.staffId));
    const candidates = await Staff.find({ role: meta.role }).sort({ id: 1 }).lean();
    const replacement = candidates.find((s) => !usedIds.has(s.id));
    if (!replacement) throw new Error(`No free ${meta.role} available to replace this assignment.`);
    return replacement;
  };

  if (meta.date) {
    // One-off shift override — just clear the stray sub, or replace it with
    // a specific correctly-roled staff member if one was chosen.
    const row = doc.roster.find((r) => r.date === meta.date);
    if (!row) throw new Error("That schedule row no longer exists.");
    if (staffId) {
      const person = await pickReplacement();
      row.subs = { ...(row.subs || {}), [meta.slot]: { staffId: person.id, name: person.name } };
    } else if (row.subs?.[meta.slot]) {
      delete row.subs[meta.slot];
    }
    doc.markModified("roster");
    doc.summary = calculateFullSummary(doc.roster);
    doc.markModified("summary");
    await doc.save();
    emitUpdate("schedule:updated");
    return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: staffId ? await nameOf(staffId) : "One-off override removed" };
  }

  const replacement = await pickReplacement();
  doc.slotMap = { ...(doc.slotMap || {}), [meta.slot]: { staffId: replacement.id, name: replacement.name, phone: replacement.phone } };
  doc.markModified("slotMap");
  await doc.save();
  emitUpdate("schedule:updated");
  return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: replacement.name };
}

// ── Entry point ───────────────────────────────────────────────────────────
export async function resolveConflict(conflict, action, { staffId, resolvedBy } = {}) {
  if (action === "ignore" || action === "override") {
    await logResolution(conflict, action, { originalAssignment: conflict.staff, newAssignment: "(no schedule change)", resolvedBy });
    return { scheduleFixed: false, message: action === "override" ? "Overridden — accepted as-is." : "Ignored." };
  }
  if (action === "view_details" || action === "edit_shift") {
    return { scheduleFixed: false, message: "Informational only — no schedule change.", skipHistory: true };
  }

  if (!conflict.meta) {
    await logResolution(conflict, action, { originalAssignment: conflict.staff, newAssignment: "(manually logged — status only)", resolvedBy });
    return { scheduleFixed: false, message: "No underlying schedule record to act on (manually logged) — marked resolved." };
  }

  let result;
  switch (conflict.type) {
    case "Double Booking":     result = await resolveDoubleBooking(conflict, action, staffId); break;
    case "Overtime Breach":    result = await resolveOvertimeBreach(conflict, action, staffId); break;
    case "Rest Period Breach": result = await resolveRestPeriodBreach(conflict, action, staffId); break;
    case "Understaffed Crew":  result = await resolveUnderstaffedCrew(conflict, action, staffId); break;
    case "Skill Mismatch":     result = await resolveSkillMismatch(conflict, action, staffId); break;
    default: throw new Error(`Unknown conflict type "${conflict.type}".`);
  }

  // For Understaffed Crew and Skill Mismatch, the role actually being
  // filled (meta.missingRole / meta.role — the slot's required role) is not
  // necessarily conflict.staff's own registered role: Understaffed Crew's
  // conflict.staff is whoever's already present (the OTHER role from the
  // one being filled), and Skill Mismatch's conflict.staff is the mismatched
  // person (whose real role differs from the slot they're wrongly in). Every
  // other type resolves by swapping in someone of the SAME role conflict.staff
  // already had, so staffTypeByName(conflict.staff) stays correct for those.
  const staffTypeOverride =
    conflict.type === "Understaffed Crew" ? conflict.meta?.missingRole :
    conflict.type === "Skill Mismatch" ? conflict.meta?.role :
    null;

  await logResolution(conflict, action, { ...result, resolvedBy, staffTypeOverride });
  return result;
}
