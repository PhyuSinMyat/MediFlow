import DecisionLog from "../models/DecisionLog.js";

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

// GET /api/decisions?type=&dateFrom=&dateTo=&employee=&staffType=&status=&page=&pageSize=
// Enterprise Decision History — a single cross-module audit feed. No
// separate detail endpoint: every row already carries its own before/after,
// same "no separate detail fetch" convention as conflictController.list.
//
// Paginated (unlike the Leave/Conflict lists, which stay full-fetch +
// client-paginated at their current scale) — this log is append-only and
// cross-module, so it's the one list in the app with no natural bound.
export async function list(req, res) {
  const { type, dateFrom, dateTo, employee, staffType, status } = req.query || {};
  const filter = {};

  if (type) filter.decisionType = type;
  if (staffType) filter.staffType = staffType;
  if (status) filter.status = status;
  if (employee) filter.affectedEmployee = new RegExp(employee.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (dateFrom || dateTo) {
    filter.timestamp = {};
    if (dateFrom) filter.timestamp.$gte = new Date(dateFrom);
    if (dateTo) filter.timestamp.$lte = new Date(`${dateTo}T23:59:59.999`);
  }

  const page = Math.max(1, Number(req.query?.page) || 1);
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(req.query?.pageSize) || DEFAULT_PAGE_SIZE));

  const [data, total] = await Promise.all([
    DecisionLog.find(filter).sort({ timestamp: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    DecisionLog.countDocuments(filter),
  ]);

  res.json({ data, total, page, pageSize });
}
