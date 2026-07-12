import { Router } from "express";
import * as leaveTypeController from "../controllers/leaveTypeController.js";
import { requireRole } from "../middleware/authorize.js";
import { validateBody } from "../middleware/validate.js";

const router = Router();

const leaveTypeFields = {
  name:             { required: true, type: "string", minLength: 2 },
  description:      { type: "string" },
  maxDays:          { type: "number" }, // omitted/null = unlimited leave
  requiresDocument: { required: true, type: "boolean" },
  releaseStatus:    { required: true, enum: ["Draft", "Released"] },
  enabledStatus:    { required: true, enum: ["Enabled", "Disabled"] },
};

// Both portals read (list is filtered to Released+Enabled rows for staff
// inside the controller); only the Director manages the catalog. DELETE is
// a soft delete (sets deletedAt) — see leaveTypeController.remove.
router.get("/",    leaveTypeController.list);
router.get("/:id", leaveTypeController.getOne);
router.post("/",    requireRole("director"), validateBody(leaveTypeFields), leaveTypeController.create);
router.put("/:id",  requireRole("director"), validateBody(leaveTypeFields), leaveTypeController.update);
router.delete("/:id", requireRole("director"), leaveTypeController.remove);

export default router;
