-- 1) Một lớp có nhiều mentor: bảng class_mentors thay cho classes.mentor_id.
--    Cột classes.mentor_id được giữ lại (migration 006 còn đọc tới) nhưng không còn dùng: dữ liệu chuyển sang bảng mới rồi để NULL.
-- 2) Thu hồi phiên đăng nhập: users.token_version tăng mỗi lần đổi / đặt lại mật khẩu → token cũ hết hiệu lực.
-- Chạy lại nhiều lần vẫn an toàn.
CREATE TABLE IF NOT EXISTS class_mentors (
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, user_id)
);
CREATE INDEX IF NOT EXISTS class_mentors_user_index ON class_mentors (user_id);

INSERT INTO class_mentors (class_id, user_id, created_at)
SELECT id, mentor_id, COALESCE(updated_at, now()) FROM classes WHERE mentor_id IS NOT NULL
ON CONFLICT DO NOTHING;
UPDATE classes SET mentor_id = NULL WHERE mentor_id IS NOT NULL;

ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0;
