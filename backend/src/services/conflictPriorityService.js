// Smart Prioritisation for the Conflict Intelligence Center — a single
// deterministic sort so the Director always sees the most operationally
// urgent conflict first, without having to eyeball severity and type
// separately across a whole table.
//
// The data model only has 3 real severities (High/Medium/Low, set by
// rotaConflictService.js/scheduleService.js at detection time) — there is
// no separate "ambulance cannot operate at all" record, since a fully
// unstaffed ambulance is deliberately not flagged as a conflict (it just
// means that ambulance isn't running today; see rotaConflictService.js's
// `if (dWorking === pWorking) continue`). So "priority" here is a genuine
// remapping of severity + conflict TYPE onto operational urgency, not an
// invented field: severity is always the primary key (it already reflects
// real detection-time signals like restHours<4 or hours over the weekly
// cap), and type is a secondary tiebreaker within the same severity,
// reflecting which hazard class most directly threatens ambulance coverage
// right now vs. a compliance/administrative issue that doesn't.
const TYPE_PRIORITY = {
  "Missing Staff": 0,      // an ambulance slot has NOBODY in it — the sharpest coverage gap
  "Understaffed Crew": 1,  // an ambulance is short a role RIGHT NOW
  "Double Booking": 2,     // a direct scheduling contradiction (leave-clash or duplicate crew)
  "Overtime Breach": 3,    // fatigue/compliance risk, ambulance still runs
  "Skill Mismatch": 4,     // administrative correction, no immediate coverage gap
};

const SEVERITY_RANK = { High: 0, Medium: 1, Low: 2 };

function typeRank(type) {
  return TYPE_PRIORITY[type] ?? 99; // manually-logged/custom types sort last within their severity
}

// Lower is more urgent. Exposed so the frontend can show the same rank it
// sorted by, rather than re-deriving it from severity/type client-side.
export function priorityRank(conflict) {
  return (SEVERITY_RANK[conflict.severity] ?? 3) * 10 + typeRank(conflict.type);
}

export function sortByPriority(conflicts) {
  return [...conflicts].sort((a, b) => {
    const rankDiff = priorityRank(a) - priorityRank(b);
    if (rankDiff !== 0) return rankDiff;
    return new Date(b.detectedAt) - new Date(a.detectedAt); // most recently detected first, within the same rank
  });
}
