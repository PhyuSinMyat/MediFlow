import { Router } from "express";
import * as conflictController from "../controllers/conflictController.js";
import { requireRole } from "../middleware/authorize.js";
import { validateBody } from "../middleware/validate.js";

const router = Router();

// Conflict Detection is a Director-only concern — no equivalent view exists
// in the Paramedic/Driver portal, so every route here (including reads) is
// restricted, unlike staff/leave/shifts/emergency which are read-shared.
router.use(requireRole("director"));

const conflictFields = {
  type:      { required: true, type: "string", minLength: 2 },
  staff:     { required: true, type: "string", minLength: 2 },
  ambulance: { required: false, type: "string" },
  shift1:    { required: true, type: "string" },
  shift2:    { required: true, type: "string" },
  date:      { required: true, type: "string" },
  severity:  { required: true, enum: ["High", "Medium", "Low"] },
};

router.get("/", conflictController.list);
router.get("/kpis", conflictController.kpis);
router.get("/history", conflictController.history);
router.get("/recurring-risks", conflictController.recurringRisks);
router.get("/staff-availability", conflictController.staffAvailability);
router.post("/scan", conflictController.scan);
router.post("/recommendations/summary", conflictController.recommendationsSummary);
router.post("/", validateBody(conflictFields), conflictController.create);
router.get("/:id/actions", conflictController.actions);
router.get("/:id/recommendations", conflictController.recommendations);
router.get("/:id/precedents", conflictController.precedents);
router.post("/:id/resolve", validateBody({
  action:  { required: true, type: "string" },
  staffId: { required: false, type: "string" },
}), conflictController.resolve);
router.put("/:id", validateBody({
  type:     { required: false, type: "string", minLength: 2 },
  staff:    { required: false, type: "string", minLength: 2 },
  shift1:   { required: false, type: "string" },
  shift2:   { required: false, type: "string" },
  date:     { required: false, type: "string" },
  severity: { required: false, enum: ["High", "Medium", "Low"] },
  status:   { required: false, enum: ["open", "resolved"] },
}), conflictController.update);
router.delete("/:id", conflictController.remove);

export default router;
