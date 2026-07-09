import DecisionLog from "../models/DecisionLog.js";
import Staff from "../models/Staff.js";

// Thin, one-call-site-per-decision writer — same shape as
// conflictResolutionService.logHistory, but cross-module. Callers pass only
// the fields that are real for that decision; everything else defaults to
// "" / null on the model rather than being guessed here.
export async function logDecision(fields) {
  await DecisionLog.create({ id: `DL-${Date.now()}-${Math.round(Math.random() * 1e6)}`, ...fields });
}

// Looks up a staff member's role (Driver/Paramedic) by name — same
// convention as conflictController.enrichConflicts, reused here so every
// decision log entry can carry a real staffType for the History panel's
// filter rather than leaving it null whenever the caller doesn't already
// have it in scope.
export async function staffTypeByName(name) {
  if (!name) return null;
  const person = await Staff.findOne({ name }).lean();
  return person?.role || null;
}

// Low/Medium/High tiering from a real coverage-percentage drop — never an
// invented confidence number, just three honest buckets over the same
// coveragePctBefore/After leaveImpactService already computes.
export function impactFromCoverageDrop(coverageDropPct) {
  if (coverageDropPct === null || coverageDropPct === undefined) return null;
  if (coverageDropPct >= 20) return "High";
  if (coverageDropPct >= 5) return "Medium";
  return "Low";
}
