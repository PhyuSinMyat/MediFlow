import { Router } from "express";
import * as scheduleController from "../controllers/scheduleController.js";
import { requireRole } from "../middleware/authorize.js";

const router = Router();

router.post("/run-weekly-release", requireRole("director"), scheduleController.runWeeklyRelease);

export default router;
