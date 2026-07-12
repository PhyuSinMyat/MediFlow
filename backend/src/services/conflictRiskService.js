// Recurring Risk Detection — surfaces staff/conflict-type combinations that
// keep recurring, rather than only ever showing one-off incidents. Reuses
// the existing Conflict collection as the source of truth: a Conflict
// document is upserted once (deterministic id, see rotaConflictService.js/
// scheduleService.js) and never deleted on resolve — only its `status`
// flips — so it already holds a full open+resolved history within any
// time window, with no need to also merge in ConflictHistory.
import Conflict from "../models/Conflict.js";
import ConflictHistory from "../models/ConflictHistory.js";

const WINDOW_DAYS = 30;
// 3+ conflicts of the same (staff, type) inside the window counts as a
// recurring risk; double that is escalated to High rather than Medium.
const RISK_THRESHOLD = 3;

// { staff, type } -> aggregated occurrence stats, one entry per pair
// currently at/over RISK_THRESHOLD within the last WINDOW_DAYS.
export async function computeRecurringRisks() {
  const windowStart = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const recent = await Conflict.find({ detectedAt: { $gte: windowStart } }).lean();

  const groups = {};
  for (const c of recent) {
    if (!c.staff || !c.type) continue;
    const key = `${c.staff}|${c.type}`;
    const g = (groups[key] ??= {
      staff: c.staff, type: c.type, ambulances: new Set(),
      count: 0, openCount: 0, lastDetectedAt: null,
    });
    g.count++;
    if (c.status === "open") g.openCount++;
    if (c.ambulance) g.ambulances.add(c.ambulance);
    if (!g.lastDetectedAt || new Date(c.detectedAt) > new Date(g.lastDetectedAt)) g.lastDetectedAt = c.detectedAt;
  }

  return Object.values(groups)
    .filter((g) => g.count >= RISK_THRESHOLD)
    .map((g) => ({
      staff: g.staff,
      type: g.type,
      ambulances: [...g.ambulances],
      occurrences: g.count,
      openOccurrences: g.openCount,
      lastDetectedAt: g.lastDetectedAt,
      riskLevel: g.count >= RISK_THRESHOLD * 2 ? "High" : "Medium",
      windowDays: WINDOW_DAYS,
    }))
    .sort((a, b) => b.occurrences - a.occurrences);
}

const PRECEDENT_LIMIT = 3;

// Resolution Precedent — how the same (staff, type) pair was handled the
// last few times it came up, so the Director isn't starting from scratch on
// a recurring pattern (the flip side of computeRecurringRisks above: that
// flags the pattern exists, this shows what was actually done about it).
// Reads ConflictHistory rather than Conflict since it needs the real
// resolution details (actionTaken/newAssignment), not just detection facts.
export async function findResolutionPrecedents({ staff, type }, excludeConflictId) {
  const history = await ConflictHistory.find({
    staff, type, conflictId: { $ne: excludeConflictId },
  }).sort({ resolvedAt: -1 }).limit(PRECEDENT_LIMIT).lean();

  return history.map((h) => ({
    conflictId: h.conflictId,
    actionTaken: h.actionTaken,
    newAssignment: h.newAssignment,
    resolvedBy: h.resolvedBy,
    resolvedAt: h.resolvedAt,
    resolutionMinutes: Math.round((new Date(h.resolvedAt) - new Date(h.detectedAt)) / 60000),
    // Real quantifiable outcome of that past resolution (see
    // conflictResolutionService.computeOutcome) — null wherever it wasn't
    // computable at the time, never backfilled/guessed.
    outcome: {
      readiness: h.readinessBefore !== null && h.readinessAfter !== null
        ? { before: h.readinessBefore, after: h.readinessAfter, delta: h.readinessAfter - h.readinessBefore }
        : null,
      relatedConflicts: h.relatedConflictsBefore !== null && h.relatedConflictsAfter !== null
        ? { before: h.relatedConflictsBefore, after: h.relatedConflictsAfter, delta: h.relatedConflictsAfter - h.relatedConflictsBefore }
        : null,
    },
  }));
}
