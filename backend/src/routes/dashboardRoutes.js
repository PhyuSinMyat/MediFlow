import { Router } from "express";
import * as dashboardController from "../controllers/dashboardController.js";
import { requireRole } from "../middleware/authorize.js";

const router = Router();

// Director-only — no equivalent overview exists in the Paramedic/Driver portal.
router.get("/summary", requireRole("director"), dashboardController.summary);

export default router;
