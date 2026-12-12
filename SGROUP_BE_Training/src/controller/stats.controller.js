import * as service from "../services/stats.service.js";
import catchAsync from "../utils/catchAsync.js";
import { sendSuccess } from "../utils/responseHelper.js";

const getLeaderboard = catchAsync(async (req, res) => sendSuccess(res, 200, "Retrieved successfully", await service.getLeaderboard(req.query, req.user)));
const getOverview = catchAsync(async (req, res) => sendSuccess(res, 200, "Retrieved successfully", await service.getOverview(req.query, req.user)));

export { getLeaderboard, getOverview };
