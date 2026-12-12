import pool from "../config/db.config.js";

/** Tạo thông báo cho nhiều người; trùng dedup_key thì bỏ qua. Trả về các dòng thực sự được tạo */
const createMany = async (userIds, { type, title, body = null, link = null, dedupKey = null }, db = pool) => {
  if (!userIds.length) return [];
  const result = await db.query(
    `INSERT INTO notifications (user_id, type, title, body, link, dedup_key)
     SELECT u, $2, $3, $4, $5, $6 FROM unnest($1::uuid[]) AS u
     ON CONFLICT (user_id, dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING
     RETURNING *`,
    [userIds, type, title, body, link, dedupKey]
  );
  return result.rows;
};

const findByUser = async (userId, limit = 30) => {
  const result = await pool.query(
    `SELECT id, type, title, body, link, read_at, created_at FROM notifications
     WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [userId, limit]
  );
  return result.rows;
};

const countUnread = async (userId) => {
  const result = await pool.query("SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL", [userId]);
  return result.rows[0].n;
};

const markRead = async (id, userId) => {
  const result = await pool.query(
    "UPDATE notifications SET read_at = COALESCE(read_at, NOW()) WHERE id = $1 AND user_id = $2 RETURNING id, read_at",
    [id, userId]
  );
  return result.rows[0] || null;
};

const markAllRead = async (userId) => {
  const result = await pool.query("UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL", [userId]);
  return result.rowCount;
};

/** Học viên của lớp chưa nộp (chưa SUBMITTED/REVIEWED) bài tập có hạn trong 24 giờ tới */
const findDeadlineReminders = async () => {
  const result = await pool.query(
    `SELECT a.id AS assignment_id, a.title, a.deadline, cm.member_id
     FROM assignments a
     JOIN classes c ON c.id = a.class_id AND c.is_deleted = FALSE
     JOIN class_members cm ON cm.class_id = a.class_id AND cm.is_deleted = FALSE
     JOIN users u ON u.id = cm.member_id AND u.is_deleted = FALSE
     WHERE a.is_deleted = FALSE AND a.deadline > NOW() AND a.deadline <= NOW() + interval '24 hours'
       AND NOT EXISTS (SELECT 1 FROM class_mentors km WHERE km.class_id = a.class_id AND km.user_id = cm.member_id)
       AND NOT EXISTS (
         SELECT 1 FROM submissions s WHERE s.assignment_id = a.id AND s.member_id = cm.member_id
           AND s.is_deleted = FALSE AND s.status IN ('SUBMITTED', 'REVIEWED', 'GRADED'))`
  );
  return result.rows;
};

const activeClassMemberIds = async (classId, db = pool) => {
  const result = await db.query(
    `SELECT cm.member_id FROM class_members cm JOIN users u ON u.id = cm.member_id AND u.is_deleted = FALSE
     WHERE cm.class_id = $1 AND cm.is_deleted = FALSE`,
    [classId]
  );
  return result.rows.map((r) => r.member_id);
};

const findEmails = async (userIds) => {
  const result = await pool.query("SELECT id, name, email FROM users WHERE id = ANY($1::uuid[]) AND is_deleted = FALSE", [userIds]);
  return result.rows;
};

export { createMany, findByUser, countUnread, markRead, markAllRead, findDeadlineReminders, activeClassMemberIds, findEmails };
