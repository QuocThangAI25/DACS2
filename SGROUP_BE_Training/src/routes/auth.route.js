import { Router } from "express";
import * as controller from "../controller/auth.controller.js";
import { getMyProfile } from "../controller/users.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { loginRules, registerRules, validate } from "../middleware/validate.js";

import { createAuthLimiter } from "../middleware/rateLimit.middleware.js";

const router = Router();
router.use(createAuthLimiter());
router.post("/register", validate(registerRules), controller.register);
router.post("/login", validate(loginRules), controller.login);
router.post("/refresh", controller.refresh);
router.post("/logout", controller.logout);
// Theo đề: GET /auth/me – người đang đăng nhập (giống GET /users/me)
router.get("/me", authenticate, getMyProfile);
// Mỗi IP tối đa 5 yêu cầu gửi mail / 15 phút để chống spam hộp thư
router.post("/forgot-password", createAuthLimiter({ limit: 5 }), controller.forgotPassword);
router.get("/reset-password", controller.checkResetToken);
router.post("/reset-password", controller.resetPassword);
router.post("/verify-email", controller.verifyEmail);
router.get("/verification-status", controller.verificationStatus);
router.post("/resend-verification", createAuthLimiter({ limit: 5 }), controller.resendVerification);
export default router;
