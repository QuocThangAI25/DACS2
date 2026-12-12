const sameId = (left, right) => left != null && right != null && String(left).toLowerCase() === String(right).toLowerCase();
const hasPermission = (actor, permission) => actor?.permissions?.includes(permission) === true || actor?.permissions?.includes("*") === true;

const isAdmin = (actor) => actor?.roles?.includes("ADMIN") === true;

/** Người dùng có phải một trong các mentor của lớp không (classroom lấy từ classes.repository → có mentor_ids) */
const isClassMentor = (classroom, userId) => Array.isArray(classroom?.mentor_ids) && classroom.mentor_ids.some((id) => sameId(id, userId));

export { isAdmin, sameId, hasPermission, isClassMentor };
