import { Router } from "express";
import * as controller from "../controller/users.controller.js";
import { updateUserRules, validate } from "../middleware/validate.js";
import { authenticate, authorizePermissions } from "../middleware/auth.middleware.js";
import { upload, requireFile } from "../middleware/upload.middleware.js";
import { createAuthLimiter } from "../middleware/rateLimit.middleware.js";

const router = Router();
router.use(authenticate);
router.get("/me", controller.getMyProfile);
router.get("/directory", controller.getDirectory);
// Giới hạn số lần thử để chống dò mật khẩu hiện tại
router.put("/me/password", createAuthLimiter({ limit: 10 }), controller.changePassword);
router.get("/", authorizePermissions("users:read"), controller.getAllUsers);
router.post("/", authorizePermissions("users:write"), controller.createUser);
router.post("/avatar", authorizePermissions("uploads:write"), upload.single("file"), requireFile, controller.updateAvatar);
router.get("/:id", controller.getUserById);
router.put("/:id", validate(updateUserRules), controller.updateUser);
router.delete("/:id", authorizePermissions("users:write"), controller.deleteUser);
router.post("/:id/reset-password", authorizePermissions("users:write"), controller.resetUserPassword);
router.post("/:id/verify-email", authorizePermissions("users:write"), controller.verifyUserEmail);
export default router;
