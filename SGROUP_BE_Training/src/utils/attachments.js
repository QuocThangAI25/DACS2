import { BadRequestError, ForbiddenError } from "../core/error.response.js";
import { UUID_PATTERN } from "./idHelper.js";

// Key do POST /upload tạo ra: uploads/<userId>/<uuid>.<ext>
const fileKeyPattern = new RegExp(`^uploads/(?:${UUID_PATTERN}/)?${UUID_PATTERN}\\.[a-z0-9]{1,10}$`, "i");
const isFileKey = (value) => typeof value === "string" && fileKeyPattern.test(value);

const MAX_ATTACHMENTS = 5;
const MAX_SIZE = 10 * 1024 * 1024;

// Chỉ được gắn file do chính mình upload, hoặc file đã có sẵn trong bản ghi (giữ nguyên khi sửa).
const requireOwnFile = (key, actor, existingKeys) => {
  if (existingKeys.has(key) || key.startsWith(`uploads/${actor.id}/`)) return;
  throw new ForbiddenError("You can only attach files you uploaded");
};

/** Kiểm tra mảng file đính kèm gửi lên; trả về mảng đã chuẩn hoá. */
const validateAttachments = (value, actor, existing = []) => {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new BadRequestError("attachments must be an array");
  if (value.length > MAX_ATTACHMENTS) throw new BadRequestError(`At most ${MAX_ATTACHMENTS} attachments are allowed`);
  const existingKeys = new Set((existing ?? []).map((file) => file.key));
  const seen = new Set();
  return value.map((file) => {
    if (!file || typeof file !== "object" || Array.isArray(file)) throw new BadRequestError("Each attachment must be an object");
    const { key, name, size, type } = file;
    if (!isFileKey(key)) throw new BadRequestError("Invalid attachment key");
    if (seen.has(key)) throw new BadRequestError("Duplicate attachment");
    seen.add(key);
    requireOwnFile(key, actor, existingKeys);
    if (typeof name !== "string" || !name.trim() || name.length > 200) throw new BadRequestError("Attachment name must be 1-200 characters");
    if (typeof size !== "number" || !Number.isInteger(size) || size < 0 || size > MAX_SIZE) throw new BadRequestError("Invalid attachment size");
    if (type !== undefined && (typeof type !== "string" || type.length > 100)) throw new BadRequestError("Invalid attachment type");
    return { key, name: name.trim(), size, type: type ?? "application/octet-stream" };
  });
};

/** Ảnh minh hoạ bài tập: chấp nhận link http(s) cũ, key R2 của mình, hoặc chuỗi rỗng (xoá ảnh). */
const validateImageField = (value, actor, existingValue) => {
  if (value === undefined || value === "" || /^https?:\/\//i.test(value)) return value;
  if (!isFileKey(value)) throw new BadRequestError("imageUrl must be an http(s) URL or an uploaded file key");
  requireOwnFile(value, actor, new Set(existingValue ? [existingValue] : []));
  return value;
};

export { fileKeyPattern, isFileKey, validateAttachments, validateImageField };
