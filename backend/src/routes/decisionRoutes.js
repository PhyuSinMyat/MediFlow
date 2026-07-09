import { Router } from "express";
import * as decisionController from "../controllers/decisionController.js";
import { requireRole } from "../middleware/authorize.js";

const router = Router();

// Enterprise Decision History is a Director-only view — same access
// boundary as Conflict Detection, since it surfaces every module's
// resolution/approval decisions, not just the caller's own.
router.use(requireRole("director"));

router.get("/", decisionController.list);

export default router;
