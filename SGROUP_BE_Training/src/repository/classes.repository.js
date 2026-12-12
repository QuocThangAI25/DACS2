import pool from "../config/db.config.js";

// Danh sách mentor của lớp (theo thứ tự được gán) – thay cho cột cũ classes.mentor_id
// Kèm tên mentor để học viên (không có quyền xem danh sách người dùng) vẫn thấy mentor là ai
const MENTOR_IDS = (alias) => `COALESCE((SELECT array_agg(m.user_id ORDER BY m.created_at, m.user_id) FROM class_mentors m WHERE m.class_id = ${alias}.id), '{}') AS mentor_ids,
  COALESCE((SELECT json_agg(json_build_object('id', u.id, 'name', u.name) ORDER BY m.created_at, m.user_id) FROM class_mentors m JOIN users u ON u.id = m.user_id WHERE m.class_id = ${alias}.id), '[]') AS mentors`;
const COLUMNS = (alias = "classes") => `${alias}.id, ${alias}.name, ${alias}.description, ${alias}.start_date, ${alias}.end_date, ${MENTOR_IDS(alias)}, ${alias}.created_at, ${alias}.updated_at`;

const findAll = async ({ sortBy = "id", order = "ASC" } = {}) => {
  const validColumns = ["id", "name", "start_date", "end_date", "created_at", "updated_at"];
  if (!validColumns.includes(sortBy)) {
    throw new Error(`Invalid sortBy column: ${sortBy}`);
  }
  const validOrders = ["asc", "desc"];
  if (typeof order !== "string" || !validOrders.includes(order.toLowerCase())) {
    throw new Error(`Invalid order: ${order}`);
  }
  const result = await pool.query(`SELECT ${COLUMNS()} FROM classes WHERE is_deleted = FALSE ORDER BY ${sortBy} ${order}`);
  return result.rows;
};

const findById = async (id) => {
  const result = await pool.query(`SELECT ${COLUMNS()} FROM classes WHERE id = $1 AND is_deleted = FALSE`, [id]);
  return result.rows[0] || null;
};

const findByMentorId = async (mentorId) => {
  const result = await pool.query(
    `SELECT ${COLUMNS("c")} FROM classes c JOIN class_mentors cm ON cm.class_id = c.id
     WHERE cm.user_id = $1 AND c.is_deleted = FALSE ORDER BY c.id ASC`,
    [mentorId]
  );
  return result.rows;
};

const create = async ({ name, description, startDate, endDate }) => {
  const result = await pool.query(
    `INSERT INTO classes (name, description, start_date, end_date)
     VALUES ($1, $2, $3, $4)
     RETURNING ${COLUMNS()}`,
    [name, description ?? null, startDate ?? null, endDate ?? null]
  );
  return result.rows[0];
};

const update = async ({ id, name, description, startDate, endDate }) => {
  const result = await pool.query(
    `UPDATE classes
     SET name = COALESCE($1, name),
         description = COALESCE($2, description),
         start_date = COALESCE($3, start_date),
         end_date = COALESCE($4, end_date),
         updated_at = NOW()
     WHERE id = $5 AND is_deleted = FALSE
     RETURNING ${COLUMNS()}`,
    [name ?? null, description ?? null, startDate ?? null, endDate ?? null, id]
  );
  return result.rows[0] || null;
};

// Thêm mentor; đã là mentor thì giữ nguyên (gọi lại không lỗi)
const addMentor = async (id, mentorId) => {
  await pool.query("INSERT INTO class_mentors (class_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [id, mentorId]);
  await pool.query("UPDATE classes SET updated_at = NOW() WHERE id = $1", [id]);
  return findById(id);
};

// Trả về null nếu người này không phải mentor của lớp
const removeMentor = async (id, mentorId) => {
  const result = await pool.query("DELETE FROM class_mentors WHERE class_id = $1 AND user_id = $2 RETURNING user_id", [id, mentorId]);
  if (!result.rowCount) return null;
  await pool.query("UPDATE classes SET updated_at = NOW() WHERE id = $1", [id]);
  return findById(id);
};

const deleteById = async (id) => {
  const result = await pool.query(
    `UPDATE classes
     SET is_deleted = TRUE, updated_at = NOW()
     WHERE id = $1 AND is_deleted = FALSE
     RETURNING ${COLUMNS()}`,
    [id]
  );
  return result.rows[0] || null;
};

export { MENTOR_IDS, findAll, findById, findByMentorId, create, update, addMentor, removeMentor, deleteById };
