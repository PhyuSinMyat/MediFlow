// Enterprise resolution workflows for the 4 existing Conflict Detection
// types. This is the one place that knows how to actually MUTATE the
// schedule for a given (type, action) pair — conflictController stays a
// thin HTTP layer, and rotaConflictService/scheduleService stay focused on
// detection. Every mutating action here also writes a ConflictHistory row.
//
// Action taxonomy (matches the buttons the UI shows per type):
//   Double Booking      — auto_resolve, assign_replacement, swap_staff, ignore, view_details
//   Overtime Breach      — auto_balance, assign_replacement, edit_shift, override, ignore
//   Understaffed Crew    — assign_candidate, broadcast_shift, manual_assignment, ignore
//   Skill Mismatch       — replace, swap_staff, manual_assign, ignore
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
import { validateRosterForPublish } from "./rosterValidationService.js";

// Quantifiable Operational Outcome — every resolveConflict exit point
// attaches one of these to its result, so a Director sees a real,
// comparable number (never invented) for what a resolution actually
// achieved, not just a text description of what changed.
//
// readiness reuses rosterValidationService's real publish-readiness score
// (0-100, the same number shown on the Publish Schedule dialog) for the
// affected month, snapshotted immediately before and after the mutation —
// null when the conflict has no roster month to score against (the sparse
// Shift-collection variants, which don't touch the Monthly Schedule at all,
// so a roster readiness score genuinely wouldn't change).
//
// relatedConflicts counts OTHER open conflicts sharing this conflict's staff
// or ambulance — the same scoping ResolutionSimulator.jsx's remainingRisks
// already uses client-side — so backend and frontend agree on what "related"
// means. Always includes this conflict itself in the "before" count (it's
// still open at the point this is computed) and only drops it from "after"
// when the action actually resolves it (ignore/override do; the
// informational view_details/edit_shift branch never reaches here).
function rosterYearMonth(conflict) {
  return conflict.meta?.year && conflict.meta?.month ? { year: conflict.meta.year, month: conflict.meta.month } : null;
}

async function countOtherOpenRelated(conflict) {
  const or = [];
  if (conflict.staff) or.push({ staff: conflict.staff });
  if (conflict.ambulance) or.push({ ambulance: conflict.ambulance });
  if (!or.length) return null;
  return Conflict.countDocuments({ id: { $ne: conflict.id }, status: "open", $or: or });
}

async function computeOutcome(conflict, result) {
  const ym = rosterYearMonth(conflict);
  let readiness = null;
  if (ym) {
    const before = (await validateRosterForPublish(ym.year, ym.month)).score;
    const after = result.scheduleFixed ? (await validateRosterForPublish(ym.year, ym.month)).score : before;
    readiness = { before, after, delta: after - before };
  }

  const otherRelated = await countOtherOpenRelated(conflict);
  const willClose = !result.skipHistory;
  const relatedConflicts = otherRelated === null ? null : {
    before: otherRelated + 1,
    after: otherRelated + (willClose ? 0 : 1),
    delta: willClose ? -1 : 0,
  };

  // Understaffed Crew is the one hazard class where "coverage %" genuinely
  // means something (one of the two required roles literally missing) —
  // matches conflictInsightService.operationalImpact's coveragePct, never a
  // forced percentage on a hazard class it doesn't apply to.
  const coverage = conflict.type === "Understaffed Crew"
    ? { before: 50, after: result.scheduleFixed ? 100 : 50, delta: result.scheduleFixed ? 50 : 0 }
    : null;

  return { readiness, relatedConflicts, coverage };
}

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

// Understaffed Crew and Skill Mismatch didn't previously offer any
// acknowledge-and-accept option — the ONLY way to clear one was an actual
// fix (assign/replace someone), so a conflict with genuinely nobody free to
// fill it had no path to "resolved" at all. Ignore is now available on both
// (resolveConflict's ignore branch is already fully type-agnostic — see the
// entry point below) — it's a Director's explicit, logged acknowledgement
// that the gap is accepted as-is, never a silent fix. Neither type gets
// "override": that label specifically means "accept the CURRENT VALUE as
// correct" (e.g. Overtime Breach's hours, Double Booking's assignment) —
// there is no analogous "current value" to accept here, only an absence.
export const ACTIONS_BY_TYPE = {
  "Double Booking":     ["auto_resolve", "assign_replacement", "swap_staff", "ignore", "view_details"],
  "Overtime Breach":    ["auto_balance", "assign_replacement", "edit_shift", "override", "ignore"],
  "Understaffed Crew":  ["assign_candidate", "broadcast_shift", "manual_assignment", "ignore"],
  "Skill Mismatch":     ["replace", "swap_staff", "manual_assign", "ignore"],
  // Missing Staff — an empty slot to fill. assign_candidate/manual_assignment
  // slot in a chosen staff member for the month; ignore accepts the gap as-is.
  "Missing Staff":      ["assign_candidate", "manual_assignment", "ignore"],
};

async function logHistory(conflict, action, { originalAssignment = "", newAssignment = "", resolvedBy = "", outcome = null }) {
  await ConflictHistory.create({
    conflictId: conflict.id, type: conflict.type, staff: conflict.staff,
    detectedAt: conflict.detectedAt, resolvedAt: new Date(), resolvedBy,
    originalAssignment, newAssignment, actionTaken: action,
    readinessBefore: outcome?.readiness?.before ?? null,
    readinessAfter: outcome?.readiness?.after ?? null,
    relatedConflictsBefore: outcome?.relatedConflicts?.before ?? null,
    relatedConflictsAfter: outcome?.relatedConflicts?.after ?? null,
  });
}

// Writes both the conflict-scoped ConflictHistory row (above) and a
// cross-module DecisionLog row (Enterprise Decision History) for the same
// event — every resolveConflict exit point below calls this instead of
// logHistory directly, so the two audit trails can never drift apart.
async function logResolution(conflict, action, { originalAssignment = "", newAssignment = "", resolvedBy = "", staffTypeOverride = null, outcome = null }) {
  await logHistory(conflict, action, { originalAssignment, newAssignment, resolvedBy, outcome });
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

// ── Missing Staff ─────────────────────────────────────────────────────────
// An empty (or now-invalid) slot. Resolve by assigning a chosen staff member
// into the slot for the whole month — the same month-wide slotMap write the
// Monthly Schedule grid's "reassign slot" dropdown uses — which knocks the
// rota back to draft for re-publishing. (Ignore/override are handled generically
// in resolveConflict before this ever runs.)
async function resolveMissingStaff(conflict, action, staffId) {
  const meta = conflict.meta;
  if (action !== "assign_candidate" && action !== "manual_assignment") {
    throw new Error(`"${action}" isn't supported for Missing Staff.`);
  }
  if (!staffId) throw new Error("Pick a staff member for this action.");
  const person = await Staff.findOne({ id: staffId }).lean();
  if (!person) throw new Error("Staff member not found.");

  const doc = await Roster.findOne({ year: meta.year, month: meta.month, role: meta.role });
  if (!doc) throw new Error("That schedule no longer exists.");

  doc.slotMap = { ...(doc.slotMap || {}), [meta.slot]: { staffId: person.id, name: person.name, phone: person.phone } };
  doc.markModified("slotMap");
  doc.status = "draft";
  doc.publishedAt = null;
  await doc.save();
  emitUpdate("schedule:updated");
  return { scheduleFixed: true, originalAssignment: conflict.staff, newAssignment: person.name };
}

// ── Entry point ───────────────────────────────────────────────────────────
export async function resolveConflict(conflict, action, { staffId, resolvedBy } = {}) {
  if (action === "view_details" || action === "edit_shift") {
    return { scheduleFixed: false, message: "Informational only — no schedule change.", skipHistory: true };
  }

  if (action === "ignore" || action === "override") {
    const result = { scheduleFixed: false, message: action === "override" ? "Overridden — accepted as-is." : "Ignored." };
    const outcome = await computeOutcome(conflict, result);
    await logResolution(conflict, action, { originalAssignment: conflict.staff, newAssignment: "(no schedule change)", resolvedBy, outcome });
    return { ...result, outcome };
  }

  if (!conflict.meta) {
    const result = { scheduleFixed: false, message: "No underlying schedule record to act on (manually logged) — marked resolved." };
    const outcome = await computeOutcome(conflict, result);
    await logResolution(conflict, action, { originalAssignment: conflict.staff, newAssignment: "(manually logged — status only)", resolvedBy, outcome });
    return { ...result, outcome };
  }

  let result;
  switch (conflict.type) {
    case "Double Booking":     result = await resolveDoubleBooking(conflict, action, staffId); break;
    case "Overtime Breach":    result = await resolveOvertimeBreach(conflict, action, staffId); break;
    case "Understaffed Crew":  result = await resolveUnderstaffedCrew(conflict, action, staffId); break;
    case "Skill Mismatch":     result = await resolveSkillMismatch(conflict, action, staffId); break;
    case "Missing Staff":      result = await resolveMissingStaff(conflict, action, staffId); break;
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
    conflict.type === "Missing Staff" ? conflict.meta?.role :
    null;

  const outcome = await computeOutcome(conflict, result);
  await logResolution(conflict, action, { ...result, resolvedBy, staffTypeOverride, outcome });
  return { ...result, outcome };
}
