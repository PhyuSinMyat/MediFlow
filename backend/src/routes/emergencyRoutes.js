import { Router } from "express";
import * as emergencyController from "../controllers/emergencyController.js";
import { requireRole } from "../middleware/authorize.js";
import { validateBody } from "../middleware/validate.js";

const router = Router();

router.get("/", emergencyController.list);
router.post("/broadcast", requireRole("director"), validateBody({
  date:      { required: true, type: "string" },
  start:     { required: true, type: "string" },
  end:       { required: true, type: "string" },
  ambulance: { required: true, type: "string" },
}), emergencyController.broadcast);
router.delete("/:id", requireRole("director"), emergencyController.remove);

export default router;
