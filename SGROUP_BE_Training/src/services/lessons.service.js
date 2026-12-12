import * as repository from "../repository/lessons.repository.js";
import { classResourceService } from "../utils/classResourceService.js";
import { BadRequestError } from "../core/error.response.js";
import { pick, textField, serviceAction, validateBody, validateId } from "../utils/serviceHelper.js";
import { requireClassAccess, requirePermission } from "./authorization.service.js";
import { transaction } from "../utils/transaction.js";
import { validateAttachments } from "../utils/attachments.js";

const prepare = (body, existing, actor) => {
  const data = pick(body, ["title", "content", "attachments"]);
  if (!Object.keys(data).length) throw new BadRequestError("No lesson fields supplied");
  data.title = textField(data.title, "title", !existing);
  if (data.title !== undefined && (data.title.length < 2 || data.title.length > 255)) {
    throw new BadRequestError("Title must be between 2 and 255 characters");
  }
  if (data.content !== undefined && typeof data.content !== "string") throw new BadRequestError("content must be a string");
  data.attachments = validateAttachments(data.attachments, actor, existing?.attachments);
  return data;
};

// Use the shared class-resource flow for UUID validation and class ownership.
const service = classResourceService({ repository, resource: "lessons", label: "Lesson", prepare });
const getAllLessons = service.getAll;
const getLessonById = service.getById;
const createLesson = service.create;
const updateLesson = service.update;
const deleteLesson = service.delete;

// Mentor/Admin sắp xếp lại bài học: phải gửi đủ mọi bài của lớp, mỗi bài đúng 1 lần
const reorderLessons = serviceAction(async (body, actor) => {
  requirePermission(actor, "lessons:write");
  validateBody(body);
  await requireClassAccess(actor, body.classId, true);
  if (!Array.isArray(body.lessonIds) || !body.lessonIds.length) throw new BadRequestError("lessonIds must be a non-empty array");
  body.lessonIds.forEach((id) => validateId(id, "lessonIds"));
  const ids = body.lessonIds.map((id) => id.toLowerCase());
  return transaction(async (db) => {
    const active = await repository.lockActiveIds(body.classId, db);
    const sameSet = new Set(ids).size === ids.length && ids.length === active.length && active.every((id) => ids.includes(id));
    if (!sameSet) throw new BadRequestError("lessonIds must list every lesson of the class exactly once");
    return repository.reorder(body.classId, ids, db);
  });
});

export { getAllLessons, getLessonById, createLesson, updateLesson, deleteLesson, reorderLessons };
