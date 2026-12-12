import * as service from "../services/notifications.service.js";
import catchAsync from "../utils/catchAsync.js";
import { sendSuccess } from "../utils/responseHelper.js";

const listMine = catchAsync(async (req, res) => sendSuccess(res, 200, "Retrieved successfully", await service.listMine(req.user)));
const markRead = catchAsync(async (req, res) => sendSuccess(res, 200, "Marked as read", await service.markRead(req.params.id, req.user)));
const markAllRead = catchAsync(async (req, res) => sendSuccess(res, 200, "Marked all as read", await service.markAllRead(req.user)));

export { listMine, markRead, markAllRead };
