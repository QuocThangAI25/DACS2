-- Dữ liệu mẫu (docker-compose.yml ở thư mục gốc tự nạp khi backend khởi động; hoặc npm run db:seed:demo). Chạy lại cũng không tạo trùng.
-- Tài khoản demo – mật khẩu chung: Sgroup@2026  (ĐỔI mật khẩu nếu đưa lên máy chủ thật)
--   admin@sgroup.demo    – Quản trị
--   mentor@sgroup.demo   – Mentor lớp "BE Basic - Batch 01"
--   student@sgroup.demo  – Học viên lớp đó
DO $$
DECLARE
  pw CONSTANT text := '$2b$10$bHi6k8CxrKfqNlbm3Gcgb.T52s14XLpCZsmR5CV3lr1Fj8T6BvtZS';
  admin_id uuid; mentor_id uuid; student_id uuid; class_id uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE lower(email) = 'admin@sgroup.demo') THEN
    RAISE NOTICE 'Demo data already exists – skipped';
    RETURN;
  END IF;

  INSERT INTO users (name, email, password_hash, role, email_verified_at) VALUES ('Quản trị Demo', 'admin@sgroup.demo', pw, 'ADMIN', now()) RETURNING id INTO admin_id;
  INSERT INTO users (name, email, password_hash, role, email_verified_at) VALUES ('Mentor Demo', 'mentor@sgroup.demo', pw, 'MEMBER', now()) RETURNING id INTO mentor_id;
  INSERT INTO users (name, email, password_hash, role, email_verified_at) VALUES ('Học viên Demo', 'student@sgroup.demo', pw, 'MEMBER', now()) RETURNING id INTO student_id;

  INSERT INTO user_roles (user_id, role_id) SELECT admin_id, id FROM roles WHERE code = 'ADMIN';
  INSERT INTO user_roles (user_id, role_id) SELECT u, id FROM roles, unnest(ARRAY[mentor_id, student_id]) AS u WHERE code = 'MEMBER';

  INSERT INTO classes (name, description, start_date, end_date)
  VALUES ('BE Basic - Batch 01', 'Lớp mẫu: Node.js, Express, PostgreSQL', CURRENT_DATE - 7, CURRENT_DATE + 60)
  RETURNING id INTO class_id;

  INSERT INTO class_members (class_id, member_id) VALUES (class_id, mentor_id), (class_id, student_id);
  INSERT INTO class_mentors (class_id, user_id) VALUES (class_id, mentor_id);

  INSERT INTO lessons (class_id, title, content, created_by, created_at) VALUES
    (class_id, 'Backend Introduction', 'Backend là gì, client – server, vai trò của API.', mentor_id, now() - interval '3 minutes'),
    (class_id, 'HTTP', 'Method, status code, header, body. Tài liệu: https://developer.mozilla.org/en-US/docs/Web/HTTP', mentor_id, now() - interval '2 minutes'),
    (class_id, 'REST API', 'Thiết kế URL, CRUD, Express router.', mentor_id, now() - interval '1 minute');

  INSERT INTO assignments (class_id, title, description, deadline, maximum_score, created_by)
  VALUES (class_id, 'CRUD API', 'Viết REST API CRUD cho todo list bằng Express + PostgreSQL.', now() + interval '7 days', 10, mentor_id);
END $$;
