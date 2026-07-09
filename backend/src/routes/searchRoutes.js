import { Router } from "express";
import * as searchController from "../controllers/searchController.js";
import { requireRole } from "../middleware/authorize.js";

const router = Router();

// Director-only — same boundary as Conflict Detection, since results can
// include conflict and leave data across every staff member, not just the
// caller's own.
router.use(requireRole("director"));

router.get("/", searchController.search);

export default router;
