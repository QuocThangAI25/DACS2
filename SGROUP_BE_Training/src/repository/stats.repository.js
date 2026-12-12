import pool from "../config/db.config.js";

// Công thức XP giống hệt frontend (src/lib/game.ts): 50 XP / bài học xong + (điểm / điểm tối đa) × 200 XP / bài tập được chấm
const XP_PER_LESSON = 50;
const XP_PER_BOSS = 200;

/** Lớp mà người dùng thấy được: Admin = tất cả; người khác = lớp mình là mentor hoặc thành viên */
const visibleClassIds = async (userId, admin) => (await pool.query(
  admin
    ? "SELECT id FROM classes WHERE is_deleted = FALSE"
    : `SELECT id FROM classes WHERE is_deleted = FALSE AND (id IN (SELECT class_id FROM class_mentors WHERE user_id = $1) OR id IN (SELECT class_id FROM class_members WHERE member_id = $1 AND is_deleted = FALSE))`,
  admin ? [] : [userId]
)).rows.map((r) => r.id);

/** Lớp mà người dùng quản lý (để xem thống kê): Admin = tất cả; mentor = lớp mình dẫn */
const managedClassIds = async (userId, admin) => (await pool.query(
  admin ? "SELECT id FROM classes WHERE is_deleted = FALSE" : "SELECT id FROM classes WHERE is_deleted = FALSE AND id IN (SELECT class_id FROM class_mentors WHERE user_id = $1)",
  admin ? [] : [userId]
)).rows.map((r) => r.id);

// Học viên của các lớp (mentor của chính lớp đó không tính là học viên)
const LEARNERS = `
  SELECT DISTINCT cm.class_id, cm.member_id
  FROM class_members cm
  JOIN classes c ON c.id = cm.class_id AND c.is_deleted = FALSE
  JOIN users u ON u.id = cm.member_id AND u.is_deleted = FALSE
  WHERE cm.is_deleted = FALSE AND cm.class_id = ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM class_mentors km WHERE km.class_id = cm.class_id AND km.user_id = cm.member_id)`;

/**
 * Bảng xếp hạng XP. since = null → toàn thời gian; có since → chỉ XP kiếm được từ thời điểm đó
 * (bài học hoàn thành sau since, bài tập được chấm sau since)
 */
const leaderboard = async (classIds, since = null) => (await pool.query(
  `WITH learners AS (${LEARNERS}),
   lesson_xp AS (
     SELECT l.member_id, count(*)::int AS lessons
     FROM learners l
     JOIN lessons ls ON ls.class_id = l.class_id AND ls.is_deleted = FALSE
     JOIN lesson_progress p ON p.lesson_id = ls.id AND p.member_id = l.member_id AND p.is_deleted = FALSE AND p.completed_at IS NOT NULL
     WHERE $2::timestamptz IS NULL OR p.completed_at >= $2
     GROUP BY l.member_id),
   boss_xp AS (
     SELECT l.member_id, count(*)::int AS bosses,
            sum(round(s.score / NULLIF(a.maximum_score, 0) * ${XP_PER_BOSS}))::int AS xp
     FROM learners l
     JOIN assignments a ON a.class_id = l.class_id AND a.is_deleted = FALSE
     JOIN submissions s ON s.assignment_id = a.id AND s.member_id = l.member_id AND s.is_deleted = FALSE
       AND s.status IN ('REVIEWED', 'GRADED') AND s.score IS NOT NULL
     WHERE $2::timestamptz IS NULL OR s.reviewed_at >= $2
     GROUP BY l.member_id)
   SELECT u.id, u.name, u.avt_url,
          COALESCE(lx.lessons, 0) AS lessons, COALESCE(bx.bosses, 0) AS bosses,
          COALESCE(lx.lessons, 0) * ${XP_PER_LESSON} + COALESCE(bx.xp, 0) AS xp
   FROM (SELECT DISTINCT member_id FROM learners) m
   JOIN users u ON u.id = m.member_id
   LEFT JOIN lesson_xp lx ON lx.member_id = m.member_id
   LEFT JOIN boss_xp bx ON bx.member_id = m.member_id
   ORDER BY xp DESC, bosses DESC, lessons DESC, u.name`,
  [classIds, since]
)).rows;

/** Thống kê từng bài tập: số học viên, đã nộp, đã chấm, điểm TB (% điểm tối đa) */
const assignmentStats = async (classIds) => (await pool.query(
  `WITH learners AS (${LEARNERS})
   SELECT a.id, a.title, a.deadline, a.maximum_score, c.id AS class_id, c.name AS class_name,
          (SELECT count(*) FROM learners l WHERE l.class_id = a.class_id)::int AS students,
          count(s.id) FILTER (WHERE s.status IN ('SUBMITTED', 'RETURNED', 'REVIEWED', 'GRADED'))::int AS submitted,
          count(s.id) FILTER (WHERE s.status IN ('SUBMITTED'))::int AS pending,
          count(s.id) FILTER (WHERE s.status IN ('REVIEWED', 'GRADED') AND s.score IS NOT NULL)::int AS graded,
          round(avg(s.score / NULLIF(a.maximum_score, 0) * 100) FILTER (WHERE s.status IN ('REVIEWED', 'GRADED')), 1)::float AS avg_pct
   FROM assignments a
   JOIN classes c ON c.id = a.class_id
   LEFT JOIN submissions s ON s.assignment_id = a.id AND s.is_deleted = FALSE
     AND EXISTS (SELECT 1 FROM learners l WHERE l.class_id = a.class_id AND l.member_id = s.member_id)
   WHERE a.is_deleted = FALSE AND a.class_id = ANY($1::uuid[])
   GROUP BY a.id, c.id
   ORDER BY a.deadline NULLS LAST, a.created_at`,
  [classIds]
)).rows;

/** Hoạt động mỗi ngày trong N ngày gần nhất (giờ Việt Nam): bài học hoàn thành, bài nộp, bài được chấm */
const dailyActivity = async (classIds, days) => (await pool.query(
  `WITH learners AS (${LEARNERS}),
   d AS (SELECT generate_series((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ($2::int - 1), (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, interval '1 day')::date AS day),
   lessons_done AS (
     SELECT (p.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, count(*)::int AS n
     FROM lesson_progress p JOIN lessons ls ON ls.id = p.lesson_id AND ls.is_deleted = FALSE
     JOIN learners l ON l.class_id = ls.class_id AND l.member_id = p.member_id
     WHERE p.is_deleted = FALSE AND p.completed_at IS NOT NULL GROUP BY 1),
   subs AS (
     SELECT (s.submitted_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, count(*)::int AS n
     FROM submissions s JOIN assignments a ON a.id = s.assignment_id AND a.is_deleted = FALSE
     JOIN learners l ON l.class_id = a.class_id AND l.member_id = s.member_id
     WHERE s.is_deleted = FALSE AND s.submitted_at IS NOT NULL GROUP BY 1),
   reviews AS (
     SELECT (t.reviewed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, count(*)::int AS n
     FROM submission_attempts t JOIN submissions s ON s.id = t.submission_id AND s.is_deleted = FALSE
     JOIN assignments a ON a.id = s.assignment_id AND a.class_id = ANY($1::uuid[]) GROUP BY 1)
   SELECT to_char(d.day, 'YYYY-MM-DD') AS day, COALESCE(ld.n, 0) AS lessons, COALESCE(sb.n, 0) AS submissions, COALESCE(rv.n, 0) AS reviews
   FROM d LEFT JOIN lessons_done ld ON ld.day = d.day LEFT JOIN subs sb ON sb.day = d.day LEFT JOIN reviews rv ON rv.day = d.day
   ORDER BY d.day`,
  [classIds, days]
)).rows;

/** Từng học viên trong từng lớp: tiến độ bài học, số bài quá hạn chưa nộp, lần hoạt động gần nhất */
const learnerProgress = async (classIds) => (await pool.query(
  `WITH learners AS (${LEARNERS})
   SELECT l.class_id, c.name AS class_name, u.id, u.name, u.email, cm.join_at,
     (SELECT count(*) FROM lessons ls WHERE ls.class_id = l.class_id AND ls.is_deleted = FALSE)::int AS total_lessons,
     (SELECT count(*) FROM lesson_progress p JOIN lessons ls ON ls.id = p.lesson_id AND ls.is_deleted = FALSE
        WHERE ls.class_id = l.class_id AND p.member_id = l.member_id AND p.is_deleted = FALSE AND p.completed_at IS NOT NULL)::int AS done_lessons,
     (SELECT count(*) FROM assignments a WHERE a.class_id = l.class_id AND a.is_deleted = FALSE AND a.deadline < now()
        AND NOT EXISTS (SELECT 1 FROM submissions s WHERE s.assignment_id = a.id AND s.member_id = l.member_id AND s.is_deleted = FALSE
                          AND s.status IN ('SUBMITTED', 'RETURNED', 'REVIEWED', 'GRADED')))::int AS missing,
     GREATEST(
       (SELECT max(p.completed_at) FROM lesson_progress p JOIN lessons ls ON ls.id = p.lesson_id WHERE ls.class_id = l.class_id AND p.member_id = l.member_id AND p.is_deleted = FALSE),
       (SELECT max(s.submitted_at) FROM submissions s JOIN assignments a ON a.id = s.assignment_id WHERE a.class_id = l.class_id AND s.member_id = l.member_id AND s.is_deleted = FALSE)
     ) AS last_active
   FROM learners l
   JOIN classes c ON c.id = l.class_id
   JOIN users u ON u.id = l.member_id
   LEFT JOIN class_members cm ON cm.class_id = l.class_id AND cm.member_id = l.member_id AND cm.is_deleted = FALSE`,
  [classIds]
)).rows;

export { visibleClassIds, managedClassIds, leaderboard, assignmentStats, dailyActivity, learnerProgress, XP_PER_LESSON };
