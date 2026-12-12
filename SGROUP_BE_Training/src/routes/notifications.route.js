import { Router } from "express";
import * as controller from "../controller/notifications.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();
router.use(authenticate);
router.get("/", controller.listMine);
router.post("/read-all", controller.markAllRead);
router.patch("/:id/read", controller.markRead);

export default router;
