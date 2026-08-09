import { Router } from "express";
import * as staffController from "../controllers/staffController.js";
import { requireRole } from "../middleware/authorize.js";
import { validateBody } from "../middleware/validate.js";

const router = Router();

const staffFields = {
  name:  { required: true, type: "string", minLength: 2 },
  phone: { required: true, type: "string", minLength: 8 },
  role:  { required: true, enum: ["Paramedic", "Driver", "EMT"] },
  employmentType: { required: false, enum: ["full-time", "part-time"] },
  // Optional profile detail shown on the staff portal. Blank is a valid
  // answer (the UI renders "—"), so it is never required.
  emergencyContact: { required: false, type: "string" },
};

// Shape validation only — this just checks the request looks right.
// Whether THIS particular transition is actually legal from the record's
// current status lives in staffController.updateStatus, same split as
// staffFields above (shape here, business rules in the controller).
const statusFields = {
  status: { required: true, enum: ["onboarding", "active", "offboarding", "terminated"] },
  reason: { required: false, type: "string" },
  endDate: { required: false, type: "string" },
};

// Both portals read the staff directory (the Director manages it; staff
// portals use it for e.g. showing a partner's name). Only the Director
// manages it.
router.get("/",    staffController.list);
router.get("/:id", staffController.getOne);
router.post("/",    requireRole("director"), validateBody(staffFields), staffController.create);
router.put("/:id",  requireRole("director"), validateBody(staffFields), staffController.update);
router.put("/:id/pattern", requireRole("director"), staffController.updatePattern);
router.put("/:id/status", requireRole("director"), validateBody(statusFields), staffController.updateStatus);
router.delete("/:id", requireRole("director"), staffController.remove);

export default router;
