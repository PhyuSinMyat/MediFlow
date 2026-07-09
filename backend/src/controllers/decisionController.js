import DecisionLog from "../models/DecisionLog.js";

// GET /api/decisions?type=&dateFrom=&dateTo=&employee=&staffType=&status=
// Enterprise Decision History — a single cross-module audit feed. No
// separate detail endpoint: every row already carries its own before/after,
// same "no separate detail fetch" convention as conflictController.list.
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

  const decisions = await DecisionLog.find(filter).sort({ timestamp: -1 }).lean();
  res.json(decisions);
}
