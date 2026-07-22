import { Router } from "express";
import * as availabilityController from "../controllers/availabilityController.js";
import { requireRole } from "../middleware/authorize.js";

const router = Router();

// Both portals can read (staff could see their own submissions in future;
// today only the Director UI consumes this). Only the Director decides.
router.get("/",        availabilityController.list);
router.get("/pending",  availabilityController.listPending);
router.post("/approve/:id", requireRole("director"), availabilityController.approve);
router.post("/reject/:id",  requireRole("director"), availabilityController.reject);

export default router;
