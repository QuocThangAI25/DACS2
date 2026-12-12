import { BadRequestError, ConflictError, ForbiddenError, UnauthorizedError } from "../core/error.response.js";
import * as users from "../repository/users.repository.js";
import * as passwords from "../utils/passwordHelper.js";
import * as tokens from "../utils/jwtHelper.js";
import { getUserAccess } from "./authorization.service.js";
import * as resets from "../repository/password_resets.repository.js";
import { transaction } from "../utils/transaction.js";
import { sendMail } from "../utils/mailer.js";
import { createHash, randomBytes } from "node:crypto";
import { serviceAction, validateBody, textField } from "../utils/serviceHelper.js";
import { appUrlFor } from "../utils/appUrl.js";

const credentials = (input, registration = false) => {
  validateBody(input);
  const email = textField(input.email, "email", true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestError("Invalid email");
  if (typeof input.password !== "string" || !input.password.length) throw new BadRequestError("Password is required");
  if (Buffer.byteLength(input.password, "utf8") > 72 || (registration && [...input.password].length < 6)) {
    throw new BadRequestError("Password must contain at least 6 characters and at most 72 UTF-8 bytes");
  }
  return { email, password: input.password };
};

// origin = địa chỉ web người dùng đang mở (header Origin) → dùng làm link trong email
const register = serviceAction(async (input, origin) => {
  const { email, password } = credentials(input, true);
  if (!passwords.hasLetterAndDigit(password)) throw new BadRequestError("Password must contain at least one letter and one digit");
  const name = textField(input.name, "name", true);
  if (name.length < 2 || name.length > 50) throw new BadRequestError("Name must contain 2 to 50 characters");
  if (await users.findByEmail(email)) throw new ConflictError("Email already exists");
  const user = await users.create({ name, email, password_hash: await passwords.hashPassword(password), role: "MEMBER" });
  await sendVerificationEmail(user, origin);
  return { ...user, emailVerified: false, verificationTicket: tokens.generatePendingTicket(user.id) };
});

const issueTokens = (user) => {
  const payload = { id: user.id, ver: user.token_version ?? 0 };
  return { accessToken: tokens.generateToken(payload), refreshToken: tokens.generateRefreshToken(payload) };
};

const login = serviceAction(async (input) => {
  const { email, password } = credentials(input);
  const user = await users.findByEmail(email);
  if (!user || !await passwords.comparePassword(password, user.password_hash)) {
    throw new UnauthorizedError("Email or password is incorrect");
  }
  // Kiểm tra SAU mật khẩu: người không biết mật khẩu không dò được email nào chưa xác nhận
  // Kèm vé chờ để màn hình đăng nhập tự nhận biết khi email được xác nhận (kể cả xác nhận trên máy khác)
  if (!user.email_verified_at) throw new ForbiddenError("Email is not verified", { verificationTicket: tokens.generatePendingTicket(user.id) });
  await getUserAccess(user.id);
  return issueTokens(user);
});

const refresh = serviceAction(async (input) => {
  validateBody(input);
  if (typeof input.refreshToken !== "string" || !input.refreshToken) throw new BadRequestError("refreshToken is required");
  let payload;
  try {
    payload = tokens.verifyRefreshToken(input.refreshToken);
  } catch (error) {
    if (["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(error.name)) throw new UnauthorizedError("Invalid or expired refresh token");
    throw error;
  }
  const user = await getUserAccess(payload.id);
  if ((payload.ver ?? 0) !== (user.token_version ?? 0)) throw new UnauthorizedError("Session has been revoked; please log in again");
  return issueTokens(user);
});

// ---------- Email có link dùng 1 lần (xác nhận email, đặt lại mật khẩu) ----------
const escapeHtml = (s) => String(s).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);
const sendLinkMail = async ({ user, subject, intro, button, link, note }) => {
  const text = `Xin chào ${user.name},\n\n${intro}\n${link}\n\n${note}`;
  const html = `<p>Xin chào <b>${escapeHtml(user.name)}</b>,</p><p>${intro}</p><p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#5B3DF5;color:#fff;border-radius:8px;text-decoration:none">${button}</a></p><p style="color:#666">${note}</p>`;
  try {
    await sendMail({ to: user.email, subject, text, html });
  } catch (error) {
    // Không báo lỗi ra ngoài để không lộ email nào có thật; ghi log để quản trị kiểm tra cấu hình SMTP
    console.error(`Email "${subject}" failed:`, error.message);
  }
};

// ---------- Xác nhận email ----------
const VERIFY_HOURS = 24;
const sendVerificationEmail = async (user, origin) => {
  const token = randomBytes(32).toString("hex");
  await transaction((db) => resets.emailVerifications.createToken(user.id, hashToken(token), new Date(Date.now() + VERIFY_HOURS * 3600 * 1000), db));
  await sendLinkMail({
    user,
    subject: "Xác nhận email SGroup Classroom",
    intro: "Cảm ơn bạn đã đăng ký SGroup Classroom. Bấm nút dưới đây để xác nhận email và kích hoạt tài khoản:",
    button: "Xác nhận email",
    link: `${appUrlFor(origin)}/verify-email?token=${token}`,
    note: `Link hết hạn sau ${VERIFY_HOURS} giờ và chỉ dùng được 1 lần. Nếu bạn không đăng ký, hãy bỏ qua email này.`,
  });
};

const verifyEmail = serviceAction(async (input) => {
  validateBody(input);
  const token = input.token;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw new BadRequestError("Verification link is invalid or has expired");
  await transaction(async (db) => {
    const userId = await resets.emailVerifications.consumeToken(hashToken(token), db);
    if (!userId) throw new BadRequestError("Verification link is invalid or has expired");
    await users.markEmailVerified(userId, db);
    await resets.emailVerifications.revokeAll(userId, db); // đã xác nhận → các link khác hết tác dụng
  });
});

// Màn hình chờ hỏi định kỳ: chỉ người cầm vé (vừa đăng ký / vừa nhập đúng mật khẩu) mới hỏi được
const verificationStatus = serviceAction(async (ticket) => {
  if (typeof ticket !== "string" || !ticket) throw new BadRequestError("ticket is required");
  let payload;
  try {
    payload = tokens.verifyPendingTicket(ticket);
  } catch {
    throw new BadRequestError("Invalid or expired ticket");
  }
  const user = await users.findById(payload.id);
  if (!user) throw new BadRequestError("Invalid or expired ticket");
  return { verified: Boolean(user.email_verified_at) };
});

// Luôn trả cùng kết quả: không lộ email nào đã đăng ký / đã xác nhận
const resendVerification = serviceAction(async (input, origin) => {
  validateBody(input);
  const email = textField(input.email, "email", true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestError("Invalid email");
  const user = await users.findByEmail(email);
  if (user && !user.email_verified_at) await sendVerificationEmail(user, origin);
});

// ---------- Quên mật khẩu ----------
const RESET_MINUTES = 15;
const hashToken = (token) => createHash("sha256").update(token).digest("hex");
const validToken = (token) => {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw new BadRequestError("Reset link is invalid or has expired");
  return token;
};

// Luôn trả cùng một kết quả dù email có tồn tại hay không (không lộ email đã đăng ký)
const forgotPassword = serviceAction(async (input, origin) => {
  validateBody(input);
  const email = textField(input.email, "email", true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestError("Invalid email");
  const user = await users.findByEmail(email);
  if (!user) return;
  const token = randomBytes(32).toString("hex");
  await transaction((db) => resets.createToken(user.id, hashToken(token), new Date(Date.now() + RESET_MINUTES * 60 * 1000), db));
  await sendLinkMail({
    user,
    subject: "Đặt lại mật khẩu SGroup Classroom",
    intro: "Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu SGroup Classroom. Bấm nút dưới đây để đặt mật khẩu mới:",
    button: "Đặt mật khẩu mới",
    link: `${appUrlFor(origin)}/reset-password?token=${token}`,
    note: `Link hết hạn sau ${RESET_MINUTES} phút và chỉ dùng được 1 lần. Nếu không phải bạn, hãy bỏ qua email này – mật khẩu vẫn giữ nguyên.`,
  });
});

const checkResetToken = serviceAction(async (token) => {
  if (!await resets.isTokenValid(hashToken(validToken(token)))) throw new BadRequestError("Reset link is invalid or has expired");
});

const resetPassword = serviceAction(async (input) => {
  validateBody(input);
  const token = validToken(input.token);
  passwords.validateNewPassword(input.newPassword);
  const passwordHash = await passwords.hashPassword(input.newPassword);
  await transaction(async (db) => {
    const userId = await resets.consumeToken(hashToken(token), db);
    if (!userId) throw new BadRequestError("Reset link is invalid or has expired");
    await users.setPassword(userId, passwordHash, false, db);
    await users.markEmailVerified(userId, db); // mở được link trong hộp thư = email là của họ
  });
});

export { issueTokens, register, login, refresh, forgotPassword, checkResetToken, resetPassword, verifyEmail, resendVerification, verificationStatus };
