import Conflict from "../models/Conflict.js";
import ConflictHistory from "../models/ConflictHistory.js";
import { detectConflicts, triggerConflictRescan } from "../services/scheduleService.js";
import { detectRosterConflicts } from "../services/rotaConflictService.js";
import { resolveConflict, ACTIONS_BY_TYPE } from "../services/conflictResolutionService.js";
import { rankCandidates } from "../services/recommendationService.js";

export async function list(req, res) {
  res.json(await Conflict.find().lean());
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

  res.json({
    message: newConflicts > 0
      ? `Scan complete — ${newConflicts} new conflict(s) found (${shiftResult.newConflicts} from shifts, ${rosterResult.newConflicts} from the ${month}/${year} monthly schedule).`
      : `Scan complete — no new conflicts found across ${scanned} record(s).`,
    scanned, newConflicts,
  });
}

export async function create(req, res) {
  const { type, staff, ambulance, shift1, shift2, date, severity } = req.body;
  const record = { id: `C-${Date.now()}`, type, staff, ambulance: ambulance || "", shift1, shift2, date, severity, status: "open" };
  await Conflict.create(record);
  res.json(record);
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

// GET /api/conflicts/:id/recommendations — Smart Recommendation Engine:
// top candidates to fill whatever shift/slot this conflict is about.
export async function recommendations(req, res) {
  const conflict = await Conflict.findOne({ id: req.params.id }).lean();
  if (!conflict) return res.status(404).json({ error: "Conflict not found" });

  const meta = conflict.meta || {};
  const role = meta.role || meta.missingRole;
  if (!role) return res.json([]);

  const date  = meta.removeDate || meta.secondDate || meta.latestDate || meta.date || meta.weekStart || conflict.date;
  const start = meta.removeStart || meta.secondStart;
  const end   = meta.removeEnd || meta.secondEnd;
  const excludeStaffIds = meta.staffId ? [meta.staffId] : [];

  const candidates = await rankCandidates({ role, date, start, end, excludeStaffIds });
  res.json(candidates);
}

// POST /api/conflicts/:id/resolve  { action, staffId? }
// The enterprise resolution workflow entry point — runs the real schedule
// mutation for the given action (see conflictResolutionService.js), logs it
// to ConflictHistory, and marks the conflict resolved.
export async function resolve(req, res) {
  const { action, staffId } = req.body || {};
  if (!action) return res.status(400).json({ error: "action is required" });

  const conflict = await Conflict.findOne({ id: req.params.id }).lean();
  if (!conflict) return res.status(404).json({ error: "Conflict not found" });

  const allowed = ACTIONS_BY_TYPE[conflict.type] || [];
  if (!allowed.includes(action)) {
    return res.status(400).json({ error: `"${action}" isn't a valid action for ${conflict.type}. Valid: ${allowed.join(", ")}` });
  }

  try {
    const resolvedBy = req.user?.email || req.user?.sub || "";
    const result = await resolveConflict(conflict, action, { staffId, resolvedBy });

    let updated = conflict;
    if (!result.skipHistory) {
      updated = await Conflict.findOneAndUpdate(
        { id: conflict.id },
        { status: "resolved", resolvedAt: new Date(), resolvedBy, resolutionAction: action },
        { new: true }
      ).lean();
    }

    res.json({ ...updated, scheduleFixed: Boolean(result.scheduleFixed), message: result.message });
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
