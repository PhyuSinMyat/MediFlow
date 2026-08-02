import { Router } from "express";
import * as rotaController from "../controllers/rotaController.js";
import { requireRole } from "../middleware/authorize.js";
import { validateBody } from "../middleware/validate.js";

const router = Router();

// ── Staff (any authenticated portal) — published schedules only ──────────
// Declared BEFORE the director gate below; requireAuth already ran on /api.
router.get("/my", rotaController.myMonth);

// ── Everything below is Operations Director only ──────────────────────────
router.use(requireRole("director"));

router.post(
  "/generate",
  // No type constraint: form inputs often send "2026" as a string, and the
  // controller parseInts both values anyway.
  validateBody({ year: { required: true }, month: { required: true } }),
  rotaController.generate
);
router.get("/", rotaController.getRota);
router.get("/hours", rotaController.hours);
router.get("/rest-policy", rotaController.getRestPolicy);
router.put("/rest-policy", rotaController.setRestPolicy);
router.get("/holidays", rotaController.holidays);
router.put("/restore", rotaController.restore);
router.put("/cell", rotaController.editCell);
router.put(
  "/slot",
  validateBody({
    year: { required: true }, month: { required: true },
    role: { required: true, type: "string" }, slot: { required: true, type: "string" },
    staffId: { required: true, type: "string" },
  }),
  rotaController.assignSlot
);
router.put(
  "/shift",
  validateBody({
    year: { required: true }, month: { required: true },
    role: { required: true, type: "string" }, date: { required: true, type: "string" },
    slot: { required: true, type: "string" }, staffId: { required: true, type: "string" },
  }),
  rotaController.assignShift
);
router.put(
  "/shift/clear",
  validateBody({
    year: { required: true }, month: { required: true },
    role: { required: true, type: "string" }, date: { required: true, type: "string" },
    slot: { required: true, type: "string" },
  }),
  rotaController.clearShift
);
router.get("/validate", rotaController.validate);
router.post("/publish", rotaController.publish);
router.post("/unpublish", rotaController.unpublish);
router.get("/csv", rotaController.downloadCsv);
router.post("/query-ai", rotaController.queryAi);

export default router;
