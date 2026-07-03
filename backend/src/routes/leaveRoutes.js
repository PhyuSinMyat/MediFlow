import { Router } from "express";
import * as leaveController from "../controllers/leaveController.js";
import { requireRole } from "../middleware/authorize.js";

const router = Router();

// Both portals read leave requests (staff see their own in "My Recent
// Applications"; the Director sees everyone's). Only the Director decides.
router.get("/", leaveController.list);
router.get("/pending", leaveController.listPending);
router.post("/approve/:id", requireRole("director"), leaveController.approve);
router.post("/reject/:id",  requireRole("director"), leaveController.reject);
router.delete("/:id",       requireRole("director"), leaveController.remove);

export default router;
