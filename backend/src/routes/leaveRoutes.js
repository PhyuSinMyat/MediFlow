import { Router } from "express";
import * as leaveController from "../controllers/leaveController.js";
import { requireRole } from "../middleware/authorize.js";

const router = Router();

// Both portals read leave requests (staff see their own in "My Recent
// Applications"; the Director sees everyone's). Only the Director decides.
router.get("/", leaveController.list);
router.get("/pending", leaveController.listPending);
router.get("/low-balance-alerts", requireRole("director"), leaveController.lowBalanceAlerts);
// Leave Decision Support enrichment (coverage impact, recommendation,
// ranked replacements) — director-only, read-only, computed on demand.
router.get("/:id/impact", requireRole("director"), leaveController.impact);
// Staff self-service: submit a leave request via the web portal (the other
// entry point is the WhatsApp bot, see botService.js). Identity is taken
// from the logged-in account, not from the request body.
router.post("/", leaveController.create);
router.post("/approve/:id", requireRole("director"), leaveController.approve);
router.post("/reject/:id",  requireRole("director"), leaveController.reject);
// Bulk actions — same per-record logic as approve/reject above, run over a
// list of ids so the Director doesn't have to click through each one.
router.post("/bulk-approve", requireRole("director"), leaveController.bulkApprove);
router.post("/bulk-reject",  requireRole("director"), leaveController.bulkReject);
// Director confirms replacement coverage has been lined up for an already-
// approved request (see coverageStatus on the LeaveRequest model).
router.post("/:id/coverage", requireRole("director"), leaveController.confirmCoverage);
router.delete("/:id",       requireRole("director"), leaveController.remove);

export default router;
