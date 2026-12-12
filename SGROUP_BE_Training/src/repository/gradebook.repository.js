import pool from "../config/db.config.js";

const findMembers = async (classId) => (await pool.query(
  `SELECT u.id, u.name, u.email FROM class_members cm JOIN users u ON u.id = cm.member_id AND u.is_deleted = FALSE
   WHERE cm.class_id = $1 AND cm.is_deleted = FALSE ORDER BY u.name, u.email`,
  [classId]
)).rows;

const findAssignments = async (classId) => (await pool.query(
  `SELECT id, title, deadline, maximum_score FROM assignments
   WHERE class_id = $1 AND is_deleted = FALSE ORDER BY deadline NULLS LAST, created_at`,
  [classId]
)).rows;

/** Bài nộp mới nhất của mỗi học viên cho mỗi bài tập của lớp + số lần đã chấm/trả */
const findSubmissions = async (classId) => (await pool.query(
  `SELECT DISTINCT ON (s.assignment_id, s.member_id)
          s.id, s.assignment_id, s.member_id, s.status, s.score, s.submitted_at,
          (SELECT count(*)::int FROM submission_attempts a WHERE a.submission_id = s.id) AS attempts
   FROM submissions s JOIN assignments asg ON asg.id = s.assignment_id AND asg.is_deleted = FALSE
   WHERE asg.class_id = $1 AND s.is_deleted = FALSE
   ORDER BY s.assignment_id, s.member_id, s.updated_at DESC`,
  [classId]
)).rows;

export { findMembers, findAssignments, findSubmissions };
