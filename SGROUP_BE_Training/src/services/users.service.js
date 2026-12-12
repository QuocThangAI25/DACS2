import { findPage } from "../repository/list.repository.js";
import { prepareAvatar } from "../utils/avatar.js";
import { BadRequestError, ConflictError, ForbiddenError } from "../core/error.response.js";
import * as repository from "../repository/users.repository.js";
import * as uploadService from "./upload.service.js";
import * as passwords from "../utils/passwordHelper.js";
import { requireActor, requirePermission, sameId, isAdmin } from "./authorization.service.js";
import { serviceAction, requireRecord, validateId, validateBody, pick, textField, dateField } from "../utils/serviceHelper.js";

const withAvatar = async (user) => ({ ...user, avt_url: await uploadService.getFileUrl(user.avt_url) });

const requireSelfOrPermission = (actor, id, permission) => {
  requireActor(actor);
  if (!sameId(actor.id, id)) requirePermission(actor, permission);
};
const getAllUsers = serviceAction(async (options = {}, actor) => {
  requirePermission(actor, "users:read");
  return Promise.all((await findPage("users", options, actor)).map(withAvatar));
});

const getUserById = serviceAction(async (id, actor) => {
  validateId(id);
  requireSelfOrPermission(actor, id, "users:read");
  return withAvatar(requireRecord(await repository.findById(id), "User"));
});

const updateUser = serviceAction(async (id, body, actor) => {
  validateId(id);
  requireSelfOrPermission(actor, id, "users:write");
  validateBody(body);
  if (["role", "roles", "permissions", "password", "password_hash"].some((field) => body[field] !== undefined)) throw new ForbiddenError("Permissions and credentials cannot be changed through profile updates");
  requireRecord(await repository.findById(id), "User");
  const data = pick(body, ["name", "email", "phone", "dob"]);
  if (!Object.keys(data).length) throw new BadRequestError("No user fields supplied");
  if (data.name !== undefined) {
    data.name = textField(data.name, "name");
    if (data.name.length < 2 || data.name.length > 50) throw new BadRequestError("Name must contain 2 to 50 characters");
  }
  if (data.email !== undefined) {
    data.email = textField(data.email, "email").toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) throw new BadRequestError("Invalid email");
    const duplicate = await repository.findByEmail(data.email);
    if (duplicate && !sameId(duplicate.id, id)) throw new ConflictError("Email already exists");
  }
  if (data.phone !== undefined) data.phone = textField(data.phone, "phone");
  dateField(data.dob, "dob");
  return withAvatar(requireRecord(await repository.update(id, data), "User"));
});

const deleteUser = serviceAction(async (id, actor) => {
  requirePermission(actor, "users:write");
  validateId(id);
  if (sameId(actor.id, id) && isAdmin(actor)) throw new BadRequestError("Administrators cannot delete their own account");
  return requireRecord(await repository.deleteById(id), "User");
});

const getMyProfile = serviceAction(async (actor) => {
  requireActor(actor);
  const user = requireRecord(await repository.findById(actor.id), "User");
  return { ...user, permissions: actor.permissions, avt_url: await uploadService.getFileUrl(user.avt_url) };
});

const updateAvatar = serviceAction(async (actor, file) => {
  requirePermission(actor, "uploads:write");
  const existing = requireRecord(await repository.findById(actor.id), "User");
  const result = await uploadService.uploadFile(await prepareAvatar(file), undefined, actor.id);
  let data;
  try {
    data = await repository.updateAvatar(actor.id, result.key, existing.avt_url);
    if (!data) throw new ConflictError("Avatar changed concurrently; reload before retrying");
  } catch (error) {
    await uploadService.deleteFile(result.key).catch((cleanupError) => console.error("Avatar cleanup failed:", cleanupError.message));
    throw error;
  }
  if (existing.avt_url && existing.avt_url !== result.key) {
    await uploadService.deleteFile(existing.avt_url).catch((error) => console.error("Old avatar cleanup failed:", error.message));
  }
  return { ...data, avt_url: result.url };
});

// Đổi mật khẩu của chính mình: phải nhập đúng mật khẩu hiện tại.
// Mật khẩu sai trả 400 (không phải 401) để giao diện không hiểu nhầm là hết phiên đăng nhập.
const changePassword = serviceAction(async (actor, body) => {
  requireActor(actor);
  validateBody(body);
  const { currentPassword, newPassword } = body;
  if (typeof currentPassword !== "string" || !currentPassword) throw new BadRequestError("currentPassword is required");
  passwords.validateNewPassword(newPassword);
  if (newPassword === currentPassword) throw new BadRequestError("New password must be different from the current password");
  const hash = requireRecord(await repository.findPasswordHash(actor.id), "User");
  if (!await passwords.comparePassword(currentPassword, hash)) throw new BadRequestError("Current password is incorrect");
  const updated = await repository.updatePassword(actor.id, await passwords.hashPassword(newPassword), hash);
  if (!updated) throw new ConflictError("Password changed concurrently; try again");
  return updated; // { id, token_version } – phiên hiện tại được cấp token mới, các phiên khác bị đăng xuất
});

// Admin đặt mật khẩu tạm cho người dùng quên mật khẩu; người đó phải đổi ở lần đăng nhập kế tiếp
const resetUserPassword = serviceAction(async (id, actor) => {
  requirePermission(actor, "users:write");
  if (!isAdmin(actor)) throw new ForbiddenError("Only administrators can reset passwords");
  validateId(id);
  if (sameId(actor.id, id)) throw new BadRequestError("Use the profile page to change your own password");
  requireRecord(await repository.findById(id), "User");
  const temporaryPassword = passwords.generateTemporaryPassword();
  requireRecord(await repository.setPassword(id, await passwords.hashPassword(temporaryPassword), true), "User");
  return { temporaryPassword };
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Admin tạo tài khoản cho thành viên: không gửi email, trả mật khẩu tạm MỘT lần để Admin đưa cho người dùng.
// Người dùng phải đổi mật khẩu ở lần đăng nhập đầu (must_change_password)
const createUser = serviceAction(async (input, actor) => {
  requirePermission(actor, "users:write");
  if (!isAdmin(actor)) throw new ForbiddenError("Only administrators can create accounts");
  validateBody(input);
  const name = textField(input.name, "name", true);
  if (name.length < 2 || name.length > 50) throw new BadRequestError("Name must contain 2 to 50 characters");
  const email = textField(input.email, "email", true).toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 255) throw new BadRequestError("email is invalid");
  if (await repository.findByEmail(email)) throw new ConflictError("Email already exists");
  const temporaryPassword = passwords.generateTemporaryPassword();
  const user = await repository.create({
    name, email, role: "MEMBER", adminCreated: true,
    password_hash: await passwords.hashPassword(temporaryPassword),
  });
  return { ...user, temporaryPassword };
});

// Admin xác nhận email thủ công (học viên không nhận được mail)
const verifyUserEmail = serviceAction(async (id, actor) => {
  requirePermission(actor, "users:write");
  if (!isAdmin(actor)) throw new ForbiddenError("Only administrators can verify emails");
  validateId(id);
  return requireRecord(await repository.markEmailVerified(id), "User");
});

// Danh bạ người học chung lớp (để hiện tên thay vì mã), không cần quyền users:read
const getDirectory = serviceAction(async (actor) => {
  requireActor(actor);
  return repository.findDirectory(actor.id, isAdmin(actor));
});

export {
  createUser,
  getDirectory,
  verifyUserEmail,
  changePassword,
  resetUserPassword,
  getAllUsers,
  getUserById,
  updateUser,
  deleteUser,
  getMyProfile,
  updateAvatar,
};
