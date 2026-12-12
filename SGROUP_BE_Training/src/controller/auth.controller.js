import * as authService from "../services/auth.service.js";
import { sendSuccess } from "../utils/responseHelper.js";
import catchAsync from "../utils/catchAsync.js";
import { config } from "../config/env.config.js";
import { UnauthorizedError } from "../core/error.response.js";

// Setting and clearing must use the same cookie path and security flags.
const refreshCookieOptions = () => ({
  httpOnly: true,
  sameSite: "strict",
  // COOKIE_SECURE=false khi chạy bằng http (ví dụ Docker mở qua IP mạng LAN); mặc định bật ở production.
  secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : config.app.nodeEnv === "production",
  path: "/auth/refresh",
});

const setRefreshCookie = (res, refreshToken) => res.cookie("refreshToken", refreshToken, refreshCookieOptions());

const readRefreshCookie = (req) => {
  const cookie = req.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith("refreshToken="));
  if (!cookie) return undefined;
  try {
    return decodeURIComponent(cookie.slice("refreshToken=".length));
  } catch {
    throw new UnauthorizedError("Invalid refresh token cookie");
  }
};

const register = catchAsync(async (req, res) => {
  const registerRequest = req.body;
  const user = await authService.register(registerRequest, req.get("origin"));
  return sendSuccess(res, 201, "Registered successfully; check your email to verify the account", user);
});

const login = catchAsync(async (req, res) => {
  const loginRequest = req.body;
  const tokens = await authService.login(loginRequest);
  setRefreshCookie(res, tokens.refreshToken);
  return sendSuccess(res, 200, "Logged in successfully", { accessToken: tokens.accessToken });
});

const refresh = catchAsync(async (req, res) => {
  const refreshRequest = { ...req.body, refreshToken: readRefreshCookie(req) ?? req.body?.refreshToken };
  const tokens = await authService.refresh(refreshRequest);
  setRefreshCookie(res, tokens.refreshToken);
  return sendSuccess(res, 200, "Token refreshed successfully", { accessToken: tokens.accessToken });
});

// Stateless JWT logout clears the browser cookie, even when tokens have expired.
// The client must also discard its access token. No server-side revocation occurs.
const logout = (req, res) => {
  res.clearCookie("refreshToken", refreshCookieOptions());
  return res.status(204).end();
};

const forgotPassword = catchAsync(async (req, res) => {
  await authService.forgotPassword(req.body, req.get("origin"));
  return sendSuccess(res, 200, "If the email is registered, a reset link has been sent");
});

const checkResetToken = catchAsync(async (req, res) => {
  await authService.checkResetToken(req.query.token);
  return sendSuccess(res, 200, "Reset link is valid");
});

const resetPassword = catchAsync(async (req, res) => {
  await authService.resetPassword(req.body);
  return sendSuccess(res, 200, "Password has been reset");
});

const verifyEmail = catchAsync(async (req, res) => {
  await authService.verifyEmail(req.body);
  return sendSuccess(res, 200, "Email verified");
});

const resendVerification = catchAsync(async (req, res) => {
  await authService.resendVerification(req.body, req.get("origin"));
  return sendSuccess(res, 200, "If the account needs verification, a new email has been sent");
});

const verificationStatus = catchAsync(async (req, res) => {
  const result = await authService.verificationStatus(req.query.ticket);
  return sendSuccess(res, 200, "OK", result);
});

export { setRefreshCookie, verificationStatus, register, login, refresh, logout, forgotPassword, checkResetToken, resetPassword, verifyEmail, resendVerification };
