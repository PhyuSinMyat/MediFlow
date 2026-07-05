import Conflict from "../models/Conflict.js";
import { detectConflicts } from "../services/scheduleService.js";
import { detectRosterConflicts, applyResolutionFix } from "../services/rotaConflictService.js";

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
  const { type, staff, shift1, shift2, date, severity } = req.body;
  const record = { id: `C-${Date.now()}`, type, staff, shift1, shift2, date, severity, status: "open" };
  await Conflict.create(record);
  res.json(record);
}

export async function update(req, res) {
  const { type, staff, shift1, shift2, date, severity, status } = req.body || {};
  const update = {};
  if (type)     update.type     = type;
  if (staff)    update.staff    = staff;
  if (shift1)   update.shift1   = shift1;
  if (shift2)   update.shift2   = shift2;
  if (date)     update.date     = date;
  if (severity) update.severity = severity;
  if (status) {
    update.status     = status;
    update.resolvedAt = status === "resolved" ? new Date() : null;
  }

  const conflict = await Conflict.findOneAndUpdate({ id: req.params.id }, update, { new: true }).lean();
  if (!conflict) return res.status(404).json({ error: "Conflict not found" });

  let scheduleFixed = false;
  if (status === "resolved") {
    scheduleFixed = await applyResolutionFix(conflict).catch((err) => {
      console.error("❌ conflict resolution fix error:", err.message);
      return false;
    });
  }

  res.json({ ...conflict, scheduleFixed });
}

export async function remove(req, res) {
  const result = await Conflict.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) return res.status(404).json({ error: "Conflict not found" });
  res.json({ message: "Conflict deleted." });
}
