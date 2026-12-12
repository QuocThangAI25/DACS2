import * as service from "../services/gradebook.service.js";
import catchAsync from "../utils/catchAsync.js";
import { sendSuccess } from "../utils/responseHelper.js";

const getGradebook = catchAsync(async (req, res) => sendSuccess(res, 200, "Retrieved successfully", await service.getGradebook(req.params.id, req.user)));

const exportGradebook = catchAsync(async (req, res) => {
  const { buffer, filename } = await service.exportGradebook(req.params.id, req.user);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  return res.status(200).send(buffer);
});

export { getGradebook, exportGradebook };
