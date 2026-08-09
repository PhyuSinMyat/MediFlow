import Conflict from "../models/Conflict.js";
import ConflictHistory from "../models/ConflictHistory.js";
import Staff from "../models/Staff.js";
import { detectConflicts, triggerConflictRescan } from "../services/scheduleService.js";
import { detectRosterConflicts } from "../services/rotaConflictService.js";
import { resolveConflict, ACTIONS_BY_TYPE } from "../services/conflictResolutionService.js";
import { rankCandidates, getStaffAvailability } from "../services/recommendationService.js";
import { priorityRank } from "../services/conflictPriorityService.js";
import { rootCause, operationalImpact } from "../services/conflictInsightService.js";
import { logDecision, staffTypeByName } from "../services/decisionLogService.js";
import { computeRecurringRisks, findResolutionPrecedents } from "../services/conflictRiskService.js";
import { computeSla } from "../services/conflictSlaService.js";

// Which meta field holds this conflict's staff-member ROLE (Driver/
// Paramedic/EMT) — varies by type since each hazard class's meta shape is
// different (see rotaConflictService.js/scheduleService.js). A type with no
// entry here falls back to a Staff lookup by name instead (see below).
const STAFF_TYPE_META_FIELD = {
  "Double Booking": "role",
  "Understaffed Crew": "presentRole",
  "Overtime Breach": "role",
};

// Adds `staffType` (Driver/Paramedic/EMT), `priorityRank` (Smart
// Prioritisation, lower = more urgent), `insight` (root cause + operational
// impact), and `sla` (aging/breach status, conflictSlaService.js) to each
// conflict for the Conflict Intelligence Center's table/drawer — additive
// fields only, so this stays a backward-compatible enrichment of the
// existing list response rather than a new endpoint. The drawer needs no
// separate detail fetch: the row object already loaded by the table carries
// everything it shows, same convention the existing (App.jsx) Conflict
// Detection tab's View Details drawer uses.
async function enrichConflicts(conflicts) {
  // Deliberately NOT ACTIVE_STAFF_FILTER: this labels every conflict passed
  // in, including old resolved ones, and a resolved conflict involving a
  // since-terminated employee should still show their real role rather than
  // silently going blank just because they've since left.
  const staffList = await Staff.find().lean();
  const roleByName = Object.fromEntries(staffList.map((s) => [s.name, s.role]));

  return conflicts.map((c) => {
    const metaField = STAFF_TYPE_META_FIELD[c.type];
    const staffType = (metaField && c.meta?.[metaField]) || roleByName[c.staff] || null;
    return {
      ...c,
      staffType,
      priorityRank: priorityRank(c),
      insight: { rootCause: rootCause(c), operationalImpact: operationalImpact(c) },
      sla: computeSla(c),
    };
  });
}

export async function list(req, res) {
  const conflicts = await Conflict.find().lean();
  res.json(await enrichConflicts(conflicts));
}

// GET /api/conflicts/kpis — executive summary tiles for the Conflict
// Intelligence Center. Every number is a real aggregate over Conflict/
// ConflictHistory; "Operational Readiness Score" deliberately isn't here —
// the frontend reuses GET /api/dashboard/summary's already-computed
// healthScore/ambulanceCoverage rather than this endpoint re-deriving the
// same composite score a second way.
function todayLocalStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function addDaysStr(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function kpis(req, res) {
  const today = todayLocalStr();
  const weekAhead = addDaysStr(today, 6);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [openConflicts, recentHistory] = await Promise.all([
    Conflict.find({ status: "open" }).lean(),
    ConflictHistory.find({ resolvedAt: { $gte: thirtyDaysAgo } }).lean(),
  ]);

  const activeConflicts = openConflicts.length;
  const criticalConflicts = openConflicts.filter((c) => c.severity === "High").length;

  const resolvedToday = recentHistory.filter((h) => {
    const d = new Date(h.resolvedAt);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` === today;
  }).length;

  // Null (not 0) with no data in the window — 0 minutes would misleadingly
  // read as "resolved instantly" rather than "nothing to measure yet".
  const resolutionMinutes = recentHistory.map((h) => (new Date(h.resolvedAt) - new Date(h.detectedAt)) / 60000);
  const avgResolutionMinutes = resolutionMinutes.length
    ? Math.round(resolutionMinutes.reduce((a, b) => a + b, 0) / resolutionMinutes.length)
    : null;

  // Distinct (ambulance, date) pairs among open conflicts landing in the
  // next 7 days that are either High severity or an active staffing gap —
  // real upcoming risk, not a forecast/guess.
  const upcomingKeys = new Set(
    openConflicts
      .filter((c) => c.date >= today && c.date <= weekAhead && (c.severity === "High" || c.type === "Understaffed Crew"))
      .map((c) => `${c.ambulance || c.staff}-${c.date}`)
  );

  // Open conflicts past their severity-scaled SLA threshold (see
  // conflictSlaService.js) — an "aging incidents" signal on top of the
  // existing severity/upcoming-risk tiles.
  const slaBreaches = openConflicts.filter((c) => computeSla(c).breached).length;

  res.json({
    activeConflicts,
    criticalConflicts,
    resolvedToday,
    avgResolutionMinutes,
    upcomingHighRiskShifts: upcomingKeys.size,
    slaBreaches,
    windowDays: 30, // scope of avgResolutionMinutes, so the UI can label it honestly
  });
}

// GET /api/conflicts/recurring-risks — staff/conflict-type combinations
// that have recurred 3+ times in the last 30 days, so the Director sees a
// chronic pattern (e.g. the same person hitting Overtime Breach every
// week) instead of only ever reacting to isolated incidents.
export async function recurringRisks(req, res) {
  res.json(await computeRecurringRisks());
}

// Scans both hazard sources: recurring weekly Shift assignments, and the
// Monthly Schedule (Roster) for the given/current month — e.g. the button in
// the Director's Monthly Schedule tab passes the year/month it's showing.
export async function scan(req, res) {
  const now = new Date();
  const year  = Number(req.body?.year)  || now.getFullYear();
  const month = Number(req.body?.month) || now.getMonth() + 1;

  const [shiftResult, rosterResult] = await Promise.all([
    detectConflicts(),
    detectRosterConflicts(year, month),
  ]);

  const scanned = shiftResult.scanned + rosterResult.scanned;
  const newConflicts = shiftResult.newConflicts + rosterResult.newConflicts;
  const cleared = rosterResult.cleared || 0;
  // "No NEW conflicts" only ever meant nothing was created THIS scan — it said
  // nothing about conflicts that were already open from an earlier scan, which
  // read as a false "all clear" (e.g. Publish Validation still blocking with
  // issues right after a "no new conflicts" toast). Always state the real
  // current total instead of leaving it silently implied.
  const openTotal = await Conflict.countDocuments({ status: "open" });

  const parts = [];
  if (newConflicts > 0) parts.push(`${newConflicts} new conflict(s) found (${shiftResult.newConflicts} from shifts, ${rosterResult.newConflicts} from the ${month}/${year} monthly schedule)`);
  if (cleared > 0) parts.push(`${cleared} stale conflict(s) auto-cleared — the schedule changed since they were detected`);
  parts.push(openTotal > 0 ? `${openTotal} conflict(s) still open` : "no conflicts currently open");

  res.json({
    message: `Scan complete — ${parts.join("; ")} (${scanned} record(s) scanned).`,
    scanned, newConflicts, cleared, openTotal,
  });
}

export async function create(req, res) {
  const { type, staff, ambulance, shift1, shift2, date, severity } = req.body;
  const record = { id: `C-${Date.now()}`, type, staff, ambulance: ambulance || "", shift1, shift2, date, severity, status: "open" };
  await Conflict.create(record);
  res.json(record);
}

// GET /api/conflicts/staff-availability?date= — every staff member's real
// availability on that date, read from the Monthly Schedule + approved
// leave (recommendationService.getStaffAvailability). Backs the "Log a
// Conflict Manually" dialog's staff picker so it reflects the real
// schedule instead of a free-text field with no connection to it.
export async function staffAvailability(req, res) {
  const { date } = req.query || {};
  if (!date) return res.status(400).json({ error: "date is required" });
  res.json(await getStaffAvailability(date));
}

// PUT /api/conflicts/:id — plain field/status editor (manual edits, reopen).
// Does NOT touch the schedule — use POST /:id/resolve for that.
export async function update(req, res) {
  const { type, staff, shift1, shift2, date, severity, status } = req.body || {};
  const patch = {};
  if (type)     patch.type     = type;
  if (staff)    patch.staff    = staff;
  if (shift1)   patch.shift1   = shift1;
  if (shift2)   patch.shift2   = shift2;
  if (date)     patch.date     = date;
  if (severity) patch.severity = severity;
  if (status) {
    patch.status     = status;
    patch.resolvedAt = status === "resolved" ? new Date() : null;
    if (status === "open") { patch.resolutionAction = null; patch.resolvedBy = null; }
    if (status === "resolved") { patch.resolutionAction = "manual_edit"; patch.resolvedBy = req.user?.email || req.user?.sub || ""; }
  }

  const before = await Conflict.findOne({ id: req.params.id }).lean();
  if (!before) return res.status(404).json({ error: "Conflict not found" });

  const conflict = await Conflict.findOneAndUpdate({ id: req.params.id }, patch, { new: true }).lean();

  // Plain status-only resolves (no schedule mutation) still belong in the
  // audit trail — POST /:id/resolve logs its own, richer entry separately.
  if (status === "resolved" && before.status !== "resolved") {
    await ConflictHistory.create({
      conflictId: conflict.id, type: conflict.type, staff: conflict.staff,
      detectedAt: conflict.detectedAt, resolvedAt: conflict.resolvedAt, resolvedBy: conflict.resolvedBy,
      originalAssignment: conflict.staff, newAssignment: "(marked resolved manually — no schedule change)",
      actionTaken: "manual_edit",
    });
    try {
      await logDecision({
        decisionType: "conflict_resolved",
        decidedBy: conflict.resolvedBy || "",
        decidedByRole: "Operations Director",
        affectedEmployee: conflict.staff,
        staffType: await staffTypeByName(conflict.staff),
        affectedAmbulance: conflict.ambulance || "",
        reason: `${conflict.type} — manual edit`,
        operationalImpact: conflict.severity,
        status: "Resolved",
        before: { assignment: conflict.staff },
        after: { assignment: "(marked resolved manually — no schedule change)" },
        sourceType: "Conflict",
        sourceId: conflict.id,
      });
    } catch (err) {
      console.error("❌ decision log error (conflict manual edit):", err.message);
    }
  }

  res.json({ ...conflict, scheduleFixed: false });
}

// GET /api/conflicts/:id/actions — which resolution buttons this conflict's
// type supports, so the frontend doesn't hardcode the mapping twice.
export async function actions(req, res) {
  const conflict = await Conflict.findOne({ id: req.params.id }).lean();
  if (!conflict) return res.status(404).json({ error: "Conflict not found" });
  res.json({ actions: ACTIONS_BY_TYPE[conflict.type] || [] });
}

// GET /api/conflicts/:id/precedents — Resolution Precedent: how the same
// (staff, type) pair was resolved the last few times, from ConflictHistory.
export async function precedents(req, res) {
  const conflict = await Conflict.findOne({ id: req.params.id }).lean();
  if (!conflict) return res.status(404).json({ error: "Conflict not found" });
  res.json(await findResolutionPrecedents({ staff: conflict.staff, type: conflict.type }, conflict.id));
}

// Shared with recommendationsSummary below — derives rankCandidates' params
// from a conflict's meta the same way for both the single-conflict drawer
// fetch and the batch CSV summary, so they can never disagree on which
// candidates a given conflict recommends.
function candidateParamsFor(conflict) {
  const meta = conflict.meta || {};
  // latestRole (Overtime Breach's roster-based variant) must win over role:
  // meta.role there is the staff member's OWN registered role (roleOf[staffId]),
  // while meta.latestRole is the role of the roster document the shift being
  // reassigned actually came from — they diverge whenever someone covered a
  // one-off shift outside their own role (see resolveOvertimeBreach's
  // rosterBased branch, which uses meta.latestRole for the same reason).
  const role = meta.latestRole || meta.role || meta.missingRole;
  if (!role) return null;
  return {
    role,
    date: meta.removeDate || meta.secondDate || meta.latestDate || meta.date || meta.weekStart || conflict.date,
    start: meta.removeStart || meta.secondStart,
    end: meta.removeEnd || meta.secondEnd,
    excludeStaffIds: meta.staffId ? [meta.staffId] : [],
  };
}

// GET /api/conflicts/:id/recommendations — Smart Recommendation Engine:
// top candidates to fill whatever shift/slot this conflict is about.
// includeUnavailable: true — display only — so that when nobody is
// currently free, the Director sees the best near-miss candidates (and why
// each is blocked) instead of an empty list; resolveConflict's own
// auto-assign paths call rankCandidates directly without this flag, so they
// still only ever pick a genuinely available person.
export async function recommendations(req, res) {
  const conflict = await Conflict.findOne({ id: req.params.id }).lean();
  if (!conflict) return res.status(404).json({ error: "Conflict not found" });

  const params = candidateParamsFor(conflict);
  if (!params) return res.json([]);

  const candidates = await rankCandidates({ ...params, includeUnavailable: true });
  res.json(candidates);
}

// POST /api/conflicts/recommendations/summary  { ids: [...] }
// Batch top-1 Smart Recommendation per conflict, keyed by conflict id —
// powers the conflict table's CSV export "Recommendation" column, so
// exporting doesn't require opening every conflict's drawer individually
// first. Conflicts with no actionable role in meta (manually logged, or a
// type the recommendation engine doesn't apply to) map to null, never a
// guessed candidate.
export async function recommendationsSummary(req, res) {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || !ids.length) return res.json({});

  const conflicts = await Conflict.find({ id: { $in: ids } }).lean();
  const entries = await Promise.all(conflicts.map(async (c) => {
    const params = candidateParamsFor(c);
    if (!params) return [c.id, null];
    const [top] = await rankCandidates({ ...params, limit: 1 });
    return [c.id, top ? { name: top.name, score: top.score } : null];
  }));
  res.json(Object.fromEntries(entries));
}

// Renders resolveConflict's real, computed outcome (readiness/coverage
// scores, related-conflict count — see conflictResolutionService.
// computeOutcome) as a short suffix for the resolution toast, so the
// Director sees the quantifiable business value of the action they just
// took, not just a description of what changed. Skips any component whose
// delta is 0 (nothing happened on that dimension) rather than padding the
// message with a non-event.
function outcomeSuffix(outcome) {
  if (!outcome) return "";
  const parts = [];
  if (outcome.readiness && outcome.readiness.delta !== 0) {
    parts.push(`Readiness ${outcome.readiness.before}%→${outcome.readiness.after}%`);
  }
  if (outcome.coverage && outcome.coverage.delta !== 0) {
    parts.push(`Coverage ${outcome.coverage.before}%→${outcome.coverage.after}%`);
  }
  if (outcome.relatedConflicts && outcome.relatedConflicts.delta !== 0) {
    const n = Math.abs(outcome.relatedConflicts.delta);
    parts.push(`${n} fewer related open conflict${n === 1 ? "" : "s"}`);
  }
  return parts.length ? ` — ${parts.join(", ")}.` : "";
}

// POST /api/conflicts/:id/resolve  { action, staffId? }
// The enterprise resolution workflow entry point — runs the real schedule
// mutation for the given action (see conflictResolutionService.js), logs it
// to ConflictHistory, and marks the conflict resolved.
export async function resolve(req, res) {
  const { action, staffId, date } = req.body || {};
  if (!action) return res.status(400).json({ error: "action is required" });

  const conflict = await Conflict.findOne({ id: req.params.id }).lean();
  if (!conflict) return res.status(404).json({ error: "Conflict not found" });

  const allowed = ACTIONS_BY_TYPE[conflict.type] || [];
  if (!allowed.includes(action)) {
    return res.status(400).json({ error: `"${action}" isn't a valid action for ${conflict.type}. Valid: ${allowed.join(", ")}` });
  }

  try {
    const resolvedBy = req.user?.email || req.user?.sub || "";
    const result = await resolveConflict(conflict, action, { staffId, resolvedBy, date });

    let updated = conflict;
    if (!result.skipHistory) {
      updated = await Conflict.findOneAndUpdate(
        { id: conflict.id },
        { status: "resolved", resolvedAt: new Date(), resolvedBy, resolutionAction: action },
        { new: true }
      ).lean();
    }

    // Most resolvers (resolveDoubleBooking, resolveUnderstaffedCrew, etc.)
    // describe what happened via newAssignment, not message — only the
    // ignore/override/no-meta early-returns in resolveConflict set message
    // directly. Fall back so the toast always shows the real outcome
    // ("Broadcast sent to 3 eligible staff.") instead of a generic default.
    const message = `${result.message || result.newAssignment}${outcomeSuffix(result.outcome)}`;
    res.json({ ...updated, scheduleFixed: Boolean(result.scheduleFixed), message, outcome: result.outcome || null });
    const now = new Date();
    triggerConflictRescan(now.getFullYear(), now.getMonth() + 1);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

// GET /api/conflicts/history — permanent audit trail, independent of the
// live Conflict documents (which keep changing as new ones get detected).
// Backfills any resolved Conflict that has no matching ConflictHistory row
// (resolved before this logging existed, or via some other path) with a
// synthesized entry, so this always reflects EVERY resolved conflict, not
// just ones resolved through the tracked actions.
export async function history(req, res) {
  const [logged, resolvedConflicts] = await Promise.all([
    ConflictHistory.find().lean(),
    Conflict.find({ status: "resolved" }).lean(),
  ]);

  const loggedIds = new Set(logged.map((h) => h.conflictId));
  const backfilled = resolvedConflicts
    .filter((c) => !loggedIds.has(c.id))
    .map((c) => ({
      _id: `backfill-${c.id}`, conflictId: c.id, type: c.type, staff: c.staff,
      detectedAt: c.detectedAt, resolvedAt: c.resolvedAt || c.detectedAt, resolvedBy: c.resolvedBy || "",
      originalAssignment: c.staff, newAssignment: "(resolved — no detailed log recorded)",
      actionTaken: c.resolutionAction || "unknown",
    }));

  const all = [...logged, ...backfilled].sort((a, b) => new Date(b.resolvedAt) - new Date(a.resolvedAt));
  res.json(all);
}

export async function remove(req, res) {
  const result = await Conflict.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Conflict not found" });
  res.json({ message: "Conflict deleted." });
}
