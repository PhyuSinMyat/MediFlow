import { Router } from "express";
import * as authController from "../controllers/authController.js";
import { validateBody } from "../middleware/validate.js";

const router = Router();

// POST /api/auth/login is mounted separately in routes/index.js, before the
// requireAuth middleware boundary — every other route here runs after it.
router.get("/me", authController.me);

router.put("/password", validateBody({
  currentPassword: { required: true, type: "string" },
  newPassword:     { required: true, type: "string", minLength: 8 },
}), authController.changePassword);

export default router;
