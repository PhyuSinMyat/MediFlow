import { Router } from "express";
import * as debugController from "../controllers/debugController.js";
import { requireRole } from "../middleware/authorize.js";
import { validateBody } from "../middleware/validate.js";

const router = Router();

// All debug/test-only endpoints are Director-only — they mutate real data
// and exist purely to demo features that otherwise depend on real-world
// timing or a real inbound WhatsApp message.
router.use(requireRole("director"));

router.post("/create-shift", validateBody({
  staffId:   { required: true, type: "string" },
  date:      { required: true, type: "string" },
  start:     { required: true, type: "string" },
  end:       { required: true, type: "string" },
  ambulance: { required: true, type: "string" },
}), debugController.createShift);

router.post("/run-reminder-scan", debugController.runReminderScan);

router.post("/emergency-accept", validateBody({ phone: { required: true, type: "string" } }), debugController.emergencyAccept);
router.post("/emergency-decline", validateBody({ phone: { required: true, type: "string" } }), debugController.emergencyDecline);

export default router;
