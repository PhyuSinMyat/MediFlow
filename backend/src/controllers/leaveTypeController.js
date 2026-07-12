import LeaveType from "../models/LeaveType.js";

// Every query here excludes soft-deleted rows (deletedAt: null) — a deleted
// leave type is hidden from EVERYONE, including the Director's normal
// list; the document itself is never physically removed (see the model's
// header comment), so a "historical reference" lookup is still possible
// directly against the database, just not surfaced through this API.
const NOT_DELETED = { deletedAt: null };

// Staff only ever see types that are both released AND enabled; the
// Director portal manages the full non-deleted catalog, including drafts
// and disabled rows.
export async function list(req, res) {
  if (req.user?.portal === "staff") {
    return res.json(await LeaveType.find({ ...NOT_DELETED, releaseStatus: "Released", enabledStatus: "Enabled" }).lean());
  }
  res.json(await LeaveType.find(NOT_DELETED).lean());
}

export async function getOne(req, res) {
  const type = await LeaveType.findOne({ id: req.params.id, ...NOT_DELETED }).lean();
  if (!type) return res.status(404).json({ error: "Leave type not found" });
  res.json(type);
}

export async function create(req, res) {
  const { name, description, maxDays, requiresDocument, releaseStatus, enabledStatus } = req.body || {};
  const existing = await LeaveType.findOne({ name });
  if (existing) return res.status(400).json({ error: "A leave type with that name already exists." });

  const record = {
    id: `LT-${Date.now()}`,
    name,
    description: description || "",
    maxDays: maxDays ?? null, // omitted/null = unlimited leave
    requiresDocument: !!requiresDocument,
    releaseStatus,
    enabledStatus,
  };
  await LeaveType.create(record);
  res.json(record);
}

export async function update(req, res) {
  const { name, description, maxDays, requiresDocument, releaseStatus, enabledStatus } = req.body || {};
  if (name) {
    const dupe = await LeaveType.findOne({ name, id: { $ne: req.params.id } });
    if (dupe) return res.status(400).json({ error: "A leave type with that name already exists." });
  }

  // Draft -> Released (or the reverse) takes effect immediately: the very
  // next GET /api/leave-types a staff member makes reflects it, since
  // staff visibility is computed fresh on every request, never cached.
  const type = await LeaveType.findOneAndUpdate(
    { id: req.params.id, ...NOT_DELETED },
    { name, description: description || "", maxDays: maxDays ?? null, requiresDocument: !!requiresDocument, releaseStatus, enabledStatus },
    { new: true }
  );
  if (!type) return res.status(404).json({ error: "Leave type not found" });
  res.json(type);
}

// Soft delete: sets deletedAt (hides it everywhere) and — belt and
// suspenders — flips enabledStatus to "Disabled" too, so any code that
// only ever checks enabledStatus without also checking deletedAt still
// behaves correctly. The document itself is never removed: existing
// LeaveRequest records only ever stored the plain type name as a string,
// never a live reference back to this collection, so they keep displaying
// exactly as before regardless of what happens to the LeaveType row.
export async function remove(req, res) {
  const type = await LeaveType.findOneAndUpdate(
    { id: req.params.id, ...NOT_DELETED },
    { deletedAt: new Date(), enabledStatus: "Disabled" },
    { new: true }
  );
  if (!type) return res.status(404).json({ error: "Leave type not found" });
  res.json({ message: "Leave type deleted." });
}
