// Root-cause and operational-impact text for the Conflict Intelligence
// Center's detail drawer. Pure functions over an already-loaded Conflict
// document (type/severity/meta/shift1/shift2) — no new detection logic and
// no DB access here; the actual hazard rules live in rotaConflictService.js
// and scheduleService.js, and shift1/shift2 there already carry real,
// specific detail (exact dates/ambulances/hours) that these functions reuse
// rather than re-deriving from scratch. Every sentence traces back to a
// real field on the conflict; nothing here is guessed.
import { ambulanceForSlot } from "./rotaService.js";

const ROOT_CAUSE_HEADLINE = {
  "Double Booking": (meta) => {
    if (meta?.removeShiftId) return "Two individually-scheduled shifts for this staff member overlap in time.";
    if (meta?.keepSlot) return "The same staff member has been assigned to more than one ambulance for the same day.";
    return "Approved leave was granted for this staff member, but they're still marked as rostered to work — the two records contradict each other.";
  },
  "Understaffed Crew": () =>
    "One half of this ambulance's required Driver + Paramedic pairing is off duty (leave, rest day, or unscheduled) and no substitute has been assigned to the gap yet.",
  "Missing Staff": (meta) =>
    meta?.slot
      ? "This ambulance slot is rostered to work but has nobody assigned to it — either fewer staff of this role exist than there are ambulances, or the assigned person was removed from the staff database."
      : "A rostered slot has no valid staff member assigned to it.",
  "Overtime Breach": (meta) =>
    meta?.patternBased
      ? "This staff member's recurring weekly pattern (set in Employee Database) already exceeds the weekly hour limit, before any real shifts are even scheduled."
      : "This staff member's actual scheduled hours for the week exceed the safe weekly limit.",
  "Skill Mismatch": (meta) =>
    meta?.date
      ? "A one-off shift override assigned this staff member to a slot for a role that doesn't match their staff record."
      : "This staff member is slotted into the Monthly Schedule for a role that doesn't match their actual staff record.",
};

// Business-language "why did this happen" — a headline (from the map above,
// generic per type/variant) plus the two real detail lines already composed
// at detection time (shift1/shift2), which carry the specific date/
// ambulance/hours that make the headline concrete rather than generic.
// Manually-logged conflicts (created via the Log Conflict form) never get a
// `meta` object at all — same "no underlying schedule record" case
// conflictResolutionService.resolveConflict special-cases — so they get a
// single honest fallback line instead of running the per-type headline
// functions against fields that were never populated.
export function rootCause(conflict) {
  if (!conflict.meta) {
    return { headline: "Manually logged by a Director — no automatic root-cause data available.", evidence: [conflict.shift1, conflict.shift2].filter(Boolean) };
  }
  const headline = ROOT_CAUSE_HEADLINE[conflict.type]?.(conflict.meta) ||
    "This conflict type has no automatic root-cause mapping yet.";
  return { headline, evidence: [conflict.shift1, conflict.shift2].filter(Boolean) };
}

function splitAmbulances(ambulanceField) {
  return (ambulanceField || "").split(",").map((s) => s.trim()).filter(Boolean);
}

const SERVICE_IMPACT = {
  "Double Booking": (c, meta) => {
    if (meta?.keepSlot) {
      const n = 1 + (meta.removeSlots?.length || 0);
      return `${c.staff} cannot physically crew ${n} ambulances at once — one of them will run short a role unless reassigned.`;
    }
    return `${c.ambulance || "This ambulance"}'s crew assignment is contradicted by approved leave — if left unresolved, the shift may go unstaffed or hours may be double-counted.`;
  },
  "Understaffed Crew": (c, meta) =>
    `${c.ambulance || "This ambulance"} is running with only a ${meta?.presentRole || "partial"} crew — if a call requires both roles, response may be delayed until covered.`,
  "Missing Staff": (c, meta) =>
    `${c.ambulance || "This ambulance"}'s ${meta?.role || ""} slot has no one assigned — it cannot be crewed at all until someone is placed in it.`,
  "Overtime Breach": (c, meta) =>
    meta?.over
      ? `${c.staff} is projected ${Math.round(meta.over * 10) / 10}h beyond the safe weekly limit — fatigue risk increases the chance of an error or missed callout.`
      : `${c.staff} is projected to work beyond the safe weekly limit — fatigue risk increases the chance of an error or missed callout.`,
  "Skill Mismatch": (c, meta) =>
    `${c.ambulance || "This"}${meta?.role ? ` ${meta.role}` : ""} slot is held by someone whose registered role doesn't match — a genuine emergency may reveal they aren't the right role for this duty.`,
};

// Current-state impact for the Operational Impact Analysis section. No
// "after" projection here — the drawer's Resolution Simulator computes that
// once the Director actually picks a candidate/action, since the outcome
// genuinely depends on who they choose (see ResolutionSimulator.jsx).
// coveragePct is only meaningful for Understaffed Crew (a real driver+medic
// pairing that's literally missing one seat); every other type returns null
// rather than forcing a coverage percentage onto a hazard class it doesn't
// apply to (a double-booked staff member isn't a "coverage" problem, it's an
// assignment-clarity one).
export function operationalImpact(conflict) {
  const affectedAmbulances = conflict.ambulance ? splitAmbulances(conflict.ambulance) : [];

  // Manually-logged conflicts have no meta at all, so the type-specific
  // SERVICE_IMPACT sentences below — which assert a SPECIFIC mechanism
  // (e.g. "contradicted by approved leave") — would be asserting something
  // never actually verified for a manual entry. Same fallback as rootCause.
  if (!conflict.meta) {
    return {
      affectedAmbulances, affectedRoles: [], riskLevel: conflict.severity, coveragePct: null,
      serviceImpactText: "No automatic impact analysis available for this manually-logged conflict.",
    };
  }

  const meta = conflict.meta;
  const ambulances = affectedAmbulances.length ? affectedAmbulances : meta.slot ? [ambulanceForSlot(Number(meta.slot.slice(1)))] : [];
  const affectedRoles = [...new Set([meta.role, meta.missingRole, meta.presentRole, meta.latestRole].filter(Boolean))];
  const coveragePct = conflict.type === "Understaffed Crew" ? 50 : null; // one of the two required roles is present

  return {
    affectedAmbulances: ambulances,
    affectedRoles,
    riskLevel: conflict.severity, // reuses the real severity — never a second, separately-invented risk scale
    serviceImpactText: SERVICE_IMPACT[conflict.type]?.(conflict, meta) || "No automatic impact analysis available for this conflict type.",
    coveragePct,
  };
}
