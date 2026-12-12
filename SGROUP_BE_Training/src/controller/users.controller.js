import * as userService from "../services/users.service.js";
import catchAsync from "../utils/catchAsync.js";
import { sendSuccess } from "../utils/responseHelper.js";
import { issueTokens } from "../services/auth.service.js";
import { setRefreshCookie } from "./auth.controller.js";

const getAllUsers = catchAsync(async (req, res) => {
  const users = await userService.getAllUsers(req.query, req.user);
  return sendSuccess(res, 200, "Users retrieved successfully", users);
});

const getUserById = catchAsync(async (req, res) => {
  const userId = req.params.id;
  const user = await userService.getUserById(userId, req.user);
  return sendSuccess(res, 200, "User retrieved successfully", user);
});

const updateUser = catchAsync(async (req, res) => {
  const userId = req.params.id;
  const updateUserRequest = req.body;
  const user = await userService.updateUser(userId, updateUserRequest, req.user);
  return sendSuccess(res, 200, "User updated successfully", user);
});

const deleteUser = catchAsync(async (req, res) => {
  const userId = req.params.id;
  await userService.deleteUser(userId, req.user);
  return res.status(204).end();
});

const getDirectory = catchAsync(async (req, res) => {
  return sendSuccess(res, 200, "Directory retrieved successfully", await userService.getDirectory(req.user));
});

const getMyProfile = catchAsync(async (req, res) => {
  const profile = await userService.getMyProfile(req.user);
  return sendSuccess(res, 200, "Profile retrieved successfully", profile);
});

const updateAvatar = catchAsync(async (req, res) => {
  const result = await userService.updateAvatar(req.user, req.file);
  return sendSuccess(res, 200, "Avatar updated successfully", result);
});

const changePassword = catchAsync(async (req, res) => {
  const updated = await userService.changePassword(req.user, req.body);
  // Các phiên khác đã bị thu hồi; phiên đang dùng nhận token mới để không bị đăng xuất
  const tokens = issueTokens(updated);
  setRefreshCookie(res, tokens.refreshToken);
  return sendSuccess(res, 200, "Password changed successfully", { accessToken: tokens.accessToken });
});

const resetUserPassword = catchAsync(async (req, res) => {
  const result = await userService.resetUserPassword(req.params.id, req.user);
  return sendSuccess(res, 200, "Temporary password created", result);
});

const createUser = catchAsync(async (req, res) => {
  const result = await userService.createUser(req.body, req.user);
  return sendSuccess(res, 201, "Account created", result);
});

const verifyUserEmail = catchAsync(async (req, res) => {
  const result = await userService.verifyUserEmail(req.params.id, req.user);
  return sendSuccess(res, 200, "Email verified", result);
});

export { createUser, getDirectory, verifyUserEmail, changePassword, resetUserPassword, getAllUsers, getUserById, updateUser, deleteUser, getMyProfile, updateAvatar };
