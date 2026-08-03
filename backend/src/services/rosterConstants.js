// Single source of truth for the roster-based weekly hour rules — previously
// defined separately (with identical values) in rotaConflictService.js,
// rosterValidationService.js, and leaveImpactService.js. Three independent
// copies meant Conflict Detection, Publish Validation, and Leave Impact could
// silently drift out of agreement if only one ever got edited; importing
// from here instead makes that structurally impossible.
//
// Deliberately separate from scheduleService.js's MAX_WEEKLY_HOURS (44) —
// that's the Singapore Employment Act threshold for the sparser Shift
// collection; this app's real rosters routinely run staff 40-50h/week by
// design, so the same 44h figure would flag nearly every staff member every
// week if reused here.
export const ROSTER_MAX_WEEKLY_HOURS = 50;
export const ROSTER_SHIFT_HOURS = 10;
