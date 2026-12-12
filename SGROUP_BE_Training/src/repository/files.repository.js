import pool from "../config/db.config.js";

// Tìm các bản ghi đang dùng một file R2 (để quyết định ai được xem file đó).
const findUsages = async (key) => {
  const needle = JSON.stringify([{ key }]);
  const [submissions, lessons, assignments] = await Promise.all([
    pool.query(
      `SELECT s.member_id, a.class_id FROM submissions s JOIN assignments a ON a.id = s.assignment_id
       WHERE s.attachments @> $1::jsonb AND s.is_deleted = FALSE AND a.is_deleted = FALSE`,
      [needle]
    ),
    pool.query("SELECT class_id FROM lessons WHERE attachments @> $1::jsonb AND is_deleted = FALSE", [needle]),
    pool.query("SELECT class_id FROM assignments WHERE image_url = $1 AND is_deleted = FALSE", [key]),
  ]);
  return { submissions: submissions.rows, lessons: lessons.rows, assignments: assignments.rows };
};

export { findUsages };
