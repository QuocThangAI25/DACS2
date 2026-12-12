import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../core/error.response.js";
import * as repository from "../repository/class_members.repository.js";
import * as users from "../repository/users.repository.js";
import { requirePermission, requireClassAccess, getUserAccess, sameId, isAdmin } from "./authorization.service.js";
import { isClassMentor } from "../utils/accessHelper.js";
import { serviceAction, requireRecord, validateId, validateBody, dateField } from "../utils/serviceHelper.js";
import { findPage } from "../repository/list.repository.js";

// Theo đề: chỉ Admin thêm / xoá thành viên của lớp ("Member không tự enroll"; mentor chỉ quản lý bài học, bài tập, chấm bài)
const requireMemberManager = (actor) => {
  if (!isAdmin(actor)) throw new ForbiddenError("Only administrators can add or remove class members");
};

const getAllClassMembers = serviceAction(async (options = {}, actor) => {
  requirePermission(actor, "classes:read");
  if (options.classId !== undefined) {
    await requireClassAccess(actor, options.classId);
  }
  return findPage("class_members", options, actor);
});

const getClassMemberById = serviceAction(async (id, actor) => {
  requirePermission(actor, "classes:read");
  validateId(id);
  const member = requireRecord(await repository.findById(id), "Class member");
  await requireClassAccess(actor, member.class_id);
  return member;
});

const createClassMember = serviceAction(async (body, actor) => {
  requireMemberManager(actor);
  requirePermission(actor, "classes:members");
  validateBody(body);
  await requireClassAccess(actor, body.classId, true);
  // Thêm theo memberId (chọn từ danh sách) hoặc theo email đăng ký
  if ((body.memberId === undefined) === (body.email === undefined)) throw new BadRequestError("Provide either memberId or email");
  let user;
  if (body.email !== undefined) {
    if (typeof body.email !== "string" || !/^\S+@\S+\.\S+$/.test(body.email.trim())) throw new BadRequestError("email is invalid");
    user = await users.findByEmail(body.email.trim());
    if (!user) throw new NotFoundError("No account is registered with this email");
  } else {
    validateId(body.memberId, "memberId");
    user = requireRecord(await users.findById(body.memberId), "Member");
  }
  const access = await getUserAccess(user.id);
  if (!access.roles.includes("MEMBER")) throw new BadRequestError("Only users with the MEMBER role can join a class");
  dateField(body.joinAt, "joinAt");
  if (await repository.findByClassAndMember(body.classId, user.id)) throw new ConflictError("Member already belongs to this class");
  return repository.create({ classId: body.classId, memberId: user.id, joinAt: body.joinAt });
});

const deleteClassMember = serviceAction(async (id, actor) => {
  requireMemberManager(actor);
  requirePermission(actor, "classes:members");
  validateId(id);
  const member = requireRecord(await repository.findById(id), "Class member");
  const classroom = await requireClassAccess(actor, member.class_id, true);
  if (isClassMentor(classroom, member.member_id)) throw new BadRequestError("Remove this member from the class mentors before removing them from the class");
  return requireRecord(await repository.deleteById(id), "Class member");
});

export {
  getAllClassMembers,
  getClassMemberById,
  createClassMember,
  deleteClassMember,
};
