import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import * as authController from "../controllers/authController.js";
import healthRoutes from "./healthRoutes.js";
import webhookRoutes from "./webhookRoutes.js";
import authRoutes from "./authRoutes.js";
import leaveRoutes from "./leaveRoutes.js";
import availabilityRoutes from "./availabilityRoutes.js";
import leaveTypeRoutes from "./leaveTypeRoutes.js";
import staffRoutes from "./staffRoutes.js";
import shiftRoutes from "./shiftRoutes.js";
import emergencyRoutes from "./emergencyRoutes.js";
import scheduleRoutes from "./scheduleRoutes.js";
import debugRoutes from "./debugRoutes.js";
import sessionRoutes from "./sessionRoutes.js";
import conflictRoutes from "./conflictRoutes.js";
import rotaRoutes from "./rotaRoutes.js";
import dashboardRoutes from "./dashboardRoutes.js";
import decisionRoutes from "./decisionRoutes.js";
import searchRoutes from "./searchRoutes.js";

// Mounts every route on `app`, in an order that matters: anything public
// must be registered *before* the requireAuth boundary below, since Express
// walks its middleware/route stack in registration order regardless of path
// specificity — a route declared earlier always gets first look at a
// matching request.
export function mountRoutes(app) {
  app.get("/", (req, res) => {
    res.send(
      "EFAR backend is running.\n\n" +
      "This is an API server — there's no page to view here directly.\n" +
      "Try /healthz for a status check, or open the frontend instead.\n"
    );
  });

  // ── Public ──────────────────────────────────────────────────────────────
  app.use("/healthz", healthRoutes);
  app.use("/webhook", webhookRoutes);
  app.post("/api/auth/login", validateBody({
    email:    { required: true, type: "string" },
    password: { required: true, type: "string" },
  }), authController.login);

  // ── Everything below requires a valid "Authorization: Bearer <token>" ──
  app.use("/api", requireAuth);
  app.use("/debug", requireAuth);

  app.use("/api/auth", authRoutes);
  app.use("/api/leave", leaveRoutes);
  app.use("/api/availability", availabilityRoutes);
  app.use("/api/leave-types", leaveTypeRoutes);
  app.use("/api/staff", staffRoutes);
  app.use("/api/shifts", shiftRoutes);
  app.use("/api/emergency", emergencyRoutes);
  app.use("/api/schedule", scheduleRoutes);
  app.use("/api/debug", debugRoutes);
  app.use("/debug", sessionRoutes);
  app.use("/api/conflicts", conflictRoutes);
  app.use("/api/rota", rotaRoutes); // auto-rota — Ops Director only (role check inside)
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/decisions", decisionRoutes);
  app.use("/api/search", searchRoutes);
}
