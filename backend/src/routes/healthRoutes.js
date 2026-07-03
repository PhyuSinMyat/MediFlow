import { Router } from "express";
import * as healthController from "../controllers/healthController.js";

const router = Router();

// Public — a monitoring endpoint that requires auth defeats the purpose.
router.get("/", healthController.healthz);

export default router;
