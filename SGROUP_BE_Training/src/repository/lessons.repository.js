import pool from "../config/db.config.js";

const findAll = async ({ sortBy = "id", order = "ASC" } = {}) => {
  const validColumns = ["id", "title", "created_at", "updated_at"];
  if (!validColumns.includes(sortBy)) {
    throw new Error(`Invalid sortBy column: ${sortBy}`);
  }
  const validOrders = ["asc", "desc"];
  if (typeof order !== "string" || !validOrders.includes(order.toLowerCase())) {
    throw new Error(`Invalid order: ${order}`);
  }
  const result = await pool.query(
    `SELECT * FROM lessons WHERE is_deleted = FALSE ORDER BY ${sortBy} ${order}`
  );
  return result.rows;
};

const findById = async (id) => {
  const result = await pool.query(
    "SELECT * FROM lessons WHERE id = $1 AND is_deleted = FALSE",
    [id]
  );
  return result.rows[0] || null;
};

const findByClassId = async (classId) => {
  const result = await pool.query(
    "SELECT * FROM lessons WHERE class_id = $1 AND is_deleted = FALSE ORDER BY position ASC, created_at ASC",
    [classId]
  );
  return result.rows;
};

const create = async ({ classId, title, content, createdBy, attachments }) => {
  const result = await pool.query(
    // Bài mới luôn nằm cuối lớp
    `INSERT INTO lessons (class_id, title, content, created_by, attachments, position)
     VALUES ($1, $2, $3, $4, COALESCE($5::jsonb, '[]'::jsonb),
             (SELECT COALESCE(MAX(position), 0) + 1 FROM lessons WHERE class_id = $1 AND is_deleted = FALSE))
     RETURNING *`,
    [classId ?? null, title ?? null, content ?? null, createdBy ?? null, attachments ? JSON.stringify(attachments) : null]
  );
  return result.rows[0];
};

const update = async ({ id, classId, title, content, createdBy, attachments }) => {
  const result = await pool.query(
    `UPDATE lessons
     SET class_id = COALESCE($1, class_id),
         title = COALESCE($2, title),
         content = COALESCE($3, content),
         created_by = COALESCE($4, created_by),
         attachments = COALESCE($6::jsonb, attachments),
         updated_at = NOW()
     WHERE id = $5 AND is_deleted = FALSE
     RETURNING *`,
    [classId ?? null, title ?? null, content ?? null, createdBy ?? null, id, attachments ? JSON.stringify(attachments) : null]
  );
  return result.rows[0] || null;
};

const deleteById = async (id) => {
  const result = await pool.query(
    `UPDATE lessons
     SET is_deleted = TRUE, updated_at = NOW()
     WHERE id = $1 AND is_deleted = FALSE
     RETURNING *`,
    [id]
  );
  return result.rows[0] || null;
};

const countByClassId = async (classId) => {
  const result = await pool.query(
    "SELECT COUNT(id)::int AS count FROM lessons WHERE class_id = $1 AND is_deleted = FALSE",
    [classId]
  );
  return result.rows[0]?.count ?? 0;
};

/** Đặt lại thứ tự: lessonIds[0] thành bài 1, lessonIds[1] thành bài 2... */
const reorder = async (classId, lessonIds, db = pool) => {
  await db.query(
    `UPDATE lessons l SET position = o.ord, updated_at = NOW()
     FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, ord)
     WHERE l.id = o.id AND l.class_id = $1 AND l.is_deleted = FALSE`,
    [classId, lessonIds]
  );
  const result = await db.query("SELECT * FROM lessons WHERE class_id = $1 AND is_deleted = FALSE ORDER BY position ASC", [classId]);
  return result.rows;
};

const lockActiveIds = async (classId, db) => {
  const result = await db.query("SELECT id FROM lessons WHERE class_id = $1 AND is_deleted = FALSE FOR UPDATE", [classId]);
  return result.rows.map((r) => r.id);
};

export { findAll, findById, findByClassId, countByClassId, create, update, deleteById, reorder, lockActiveIds };
