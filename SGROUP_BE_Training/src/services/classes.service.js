import { findPage } from "../repository/list.repository.js";
import { BadRequestError, ConflictError, ForbiddenError } from "../core/error.response.js";
import * as repository from "../repository/classes.repository.js";
import * as users from "../repository/users.repository.js";
import * as classMembers from "../repository/class_members.repository.js";
import { requirePermission, requireClassAccess, isAdmin, getUserAccess } from "./authorization.service.js";
import { serviceAction, requireRecord, validateId, validateBody, textField, dateField, pick } from "../utils/serviceHelper.js";

// Ngày từ DB là Date (giờ địa phương), ngày từ request là chuỗi → đưa cả hai về "YYYY-MM-DD" để so sánh
const toDay = (value) => {
  if (!(value instanceof Date)) return String(value).slice(0, 10);
  const pad = (n) => String(n).padStart(2, "0");
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
};

const prepare = (body, existing) => {
  validateBody(body);
  if (body.mentorId !== undefined || body.action !== undefined) throw new BadRequestError("Use the set-mentor or unassign-mentor endpoint to manage the class mentor");
  const data = pick(body, ["name", "description", "startDate", "endDate"]);
  if (!Object.keys(data).length) throw new BadRequestError("No class fields supplied");
  data.name = textField(data.name, "name", !existing);
  if (data.description !== undefined && typeof data.description !== "string") throw new BadRequestError("description must be a string");
  dateField(data.startDate, "startDate");
  dateField(data.endDate, "endDate");
  // Khi sửa chỉ 1 ngày thì so với ngày còn lại đang lưu
  const start = data.startDate ?? existing?.start_date;
  const end = data.endDate ?? existing?.end_date;
  if (start && end && toDay(start) > toDay(end)) throw new BadRequestError("endDate must be on or after startDate");
  return data;
};

const getAllClasses = serviceAction(async (options = {}, actor) => {
  requirePermission(actor, "classes:read");
  return findPage("classes", options, actor);
});

const getClassById = serviceAction(async (id, actor) => {
  requirePermission(actor, "classes:read");
  return requireClassAccess(actor, id);
});

const createClass = serviceAction(async (body, actor) => {
  requirePermission(actor, "classes:write");
  if (!isAdmin(actor)) throw new ForbiddenError("Only administrators can create classes");
  return repository.create(prepare(body));
});

const validateMentorRequest = (id, body, actor) => {
  requirePermission(actor, "classes:write");
  if (!isAdmin(actor)) throw new ForbiddenError("Only administrators can manage a class mentor");
  validateId(id, "classId");
  validateBody(body);
  if (Object.keys(body).some((key) => key !== "mentorId")) {
    throw new BadRequestError('Mentor requests accept only "mentorId"');
  }
  validateId(body.mentorId, "mentorId");
};

const setClassMentor = serviceAction(async (id, body, actor) => {
  validateMentorRequest(id, body, actor);
  requireRecord(await repository.findById(id), "Class");
  const mentor = requireRecord(await users.findById(body.mentorId), "Member");
  const access = await getUserAccess(mentor.id);
  if (!access.roles.includes("MEMBER")) throw new BadRequestError("Class mentor must have the MEMBER role");
  if (!await classMembers.findByClassAndMember(id, mentor.id)) throw new BadRequestError("Class mentor must be an active member of this class");
  // Một lớp có thể có nhiều mentor: thêm vào danh sách, gán lại người đã là mentor thì không đổi gì
  return requireRecord(await repository.addMentor(id, mentor.id), "Class");
});

const unassignClassMentor = serviceAction(async (id, body, actor) => {
  validateMentorRequest(id, body, actor);
  requireRecord(await repository.findById(id), "Class");
  const classroom = await repository.removeMentor(id, body.mentorId);
  if (!classroom) throw new ConflictError("This member is not a mentor of the class");
  return classroom;
});

const updateClass = serviceAction(async (id, body, actor) => {
  requirePermission(actor, "classes:write");
  if (!isAdmin(actor)) throw new ForbiddenError("Only administrators can edit classes");
  validateId(id, "classId");
  const existing = requireRecord(await repository.findById(id), "Class");
  return requireRecord(await repository.update({ ...prepare(body, existing), id }), "Class");
});

const deleteClass = serviceAction(async (id, actor) => {
  requirePermission(actor, "classes:write");
  await requireClassAccess(actor, id, true);
  return requireRecord(await repository.deleteById(id), "Class");
});

export {
  getAllClasses,
  getClassById,
  createClass,
  updateClass,
  setClassMentor,
  unassignClassMentor,
  deleteClass,
};
