import { Router } from "express";
import * as controller from "../controller/stats.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();
router.use(authenticate);
router.get("/leaderboard", controller.getLeaderboard);
router.get("/overview", controller.getOverview);

export default router;
