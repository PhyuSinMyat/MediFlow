import { Router } from "express";
import * as shiftController from "../controllers/shiftController.js";
import { requireRole } from "../middleware/authorize.js";

const router = Router();

router.get("/", shiftController.list);
router.put("/:id",    requireRole("director"), shiftController.update);
router.delete("/:id", requireRole("director"), shiftController.remove);

export default router;
