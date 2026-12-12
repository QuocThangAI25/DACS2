import { requirePermission, requireClassAccess, isAdmin, sameId } from "./authorization.service.js";
import { fileKeyPattern } from "../utils/attachments.js";
import { findUsages } from "../repository/files.repository.js";
import { validateId, validateBody } from "../utils/serviceHelper.js";
import { ForbiddenError } from "../core/error.response.js";
import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import r2Client from "../config/r2.config.js";
import ApiError, { BadRequestError, ServiceUnavailableError } from "../core/error.response.js";

const storageAction = (action) => async (...args) => {
  try { return await action(...args); }
  catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("Storage operation failed:", error.message);
    throw new ServiceUnavailableError("File storage is temporarily unavailable");
  }
};
const deleteFile = storageAction(async (key) => {
  if (!key) return;
  await r2Client.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key }));
});

// downloadName: nếu có, trình duyệt sẽ tải file về với tên gốc thay vì mở trực tiếp.
const getFileUrl = storageAction(async (key, downloadName) => {
  if (!key) return null;
  if (typeof key !== "string") throw new BadRequestError("Invalid file key");
  const disposition = downloadName ? `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}` : undefined;
  return getSignedUrl(r2Client, new GetObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key, ResponseContentDisposition: disposition }), { expiresIn: 3600 });
});

const uploadFile = storageAction(async (file, onUploaded, ownerId) => {
  if (!file || !Buffer.isBuffer(file.buffer) || typeof file.originalname !== "string" || typeof file.mimetype !== "string") throw new BadRequestError("A valid file is required");
  if (file.buffer.length > 10 * 1024 * 1024) throw new BadRequestError("File must not exceed 10MB");
  const extension = file.originalname.split(".").pop();
  const fileName = `${randomUUID()}.${/^[a-z0-9]{1,10}$/i.test(extension) ? extension : "bin"}`;
  if (ownerId !== undefined) validateId(ownerId, "ownerId");
  const key = `uploads/${ownerId !== undefined ? `${ownerId}/` : ""}${fileName}`;
  await r2Client.send(new PutObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key, Body: file.buffer, ContentType: file.mimetype }));
  onUploaded?.(key);
  try {
    return { key, fileName, url: await getFileUrl(key) };
  } catch (error) {
    if (!onUploaded) await deleteFile(key).catch((cleanupError) => console.error("Upload cleanup failed:", cleanupError.message));
    throw error;
  }
});

const uploadMultiFiles = storageAction(async (files, ownerId) => {
  if (!Array.isArray(files) || !files.length || files.length > 5) throw new BadRequestError("Please upload 1 to 5 files");
  const uploadedKeys = [];
  const results = await Promise.allSettled(files.map((file) => uploadFile(file, (key) => uploadedKeys.push(key), ownerId)));
  const failed = results.find((result) => result.status === "rejected");
  if (failed) {
    const cleanup = await Promise.allSettled(uploadedKeys.map(deleteFile));
    cleanup.forEach((result) => { if (result.status === "rejected") console.error("R2 cleanup failed:", result.reason.message); });
    throw failed.reason;
  }
  return results.map((result) => result.value);
});

// Thử lần lượt từng điều kiện; chỉ cần một điều kiện cho phép là được xem file.
const allowedBy = async (check) => { try { await check(); return true; } catch { return false; } };
const canAccessFile = async (key, actor) => {
  if (isAdmin(actor) || key.startsWith(`uploads/${actor.id}/`) || key === actor.avt_url) return true;
  const usage = await findUsages(key);
  for (const { member_id: memberId, class_id: classId } of usage.submissions) {
    // File bài nộp: chủ bài nộp hoặc mentor của lớp
    if (sameId(memberId, actor.id)) return true;
    if (await allowedBy(() => requireClassAccess(actor, classId, true))) return true;
  }
  // Tài liệu bài học / ảnh bài tập: ai xem được lớp thì xem được file
  for (const { class_id: classId } of [...usage.lessons, ...usage.assignments]) {
    if (await allowedBy(() => requireClassAccess(actor, classId))) return true;
  }
  return false;
};

const refreshFileUrl = async (body, actor) => {
  requirePermission(actor, "uploads:write");
  validateBody(body);
  const { key, downloadName } = body;
  if (typeof key !== "string" || !fileKeyPattern.test(key)) throw new BadRequestError("Invalid file key");
  if (downloadName !== undefined && (typeof downloadName !== "string" || !downloadName.trim() || downloadName.length > 200)) throw new BadRequestError("Invalid downloadName");
  if (!await canAccessFile(key, actor)) throw new ForbiddenError("You cannot access this file");
  return { key, url: await getFileUrl(key, downloadName), expiresIn: 3600 };
};

export {
  deleteFile,
  getFileUrl,
  uploadFile,
  uploadMultiFiles,
  refreshFileUrl,
};
