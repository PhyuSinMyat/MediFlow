import { Router } from "express";
import * as debugController from "../controllers/debugController.js";
import { requireRole } from "../middleware/authorize.js";

const router = Router();

router.use(requireRole("director"));
router.get("/sessions", debugController.sessions);
router.get("/sessions/history", debugController.sessionsHistory);

export default router;
