import { Router } from "express";
import * as webhookController from "../controllers/webhookController.js";

const router = Router();

// Public — Meta must be able to reach both without a JWT.
router.get("/", webhookController.verify);
router.post("/", webhookController.receive);
router.post("/flows", webhookController.flowsDataExchange);

export default router;
