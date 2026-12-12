-- Trả bài để sửa lại (lịch sử từng lần nộp) + thông báo trong hệ thống. Chạy lại nhiều lần vẫn an toàn.

-- Mỗi lần mentor CHẤM hoặc TRẢ BÀI, lưu lại bản nộp lúc đó + kết quả → xem được lịch sử từng lần nộp
CREATE TABLE IF NOT EXISTS submission_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  attempt_no int NOT NULL CHECK (attempt_no > 0),
  content text,
  repository_url text,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  submitted_at timestamptz,
  outcome text NOT NULL CHECK (outcome IN ('REVIEWED', 'RETURNED')),
  score numeric,
  feedback text,
  reviewed_by uuid REFERENCES users(id),
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (submission_id, attempt_no)
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  dedup_key text,               -- chống gửi trùng (vd. nhắc hạn nộp chỉ 1 lần / bài tập / người)
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_created_index ON notifications (user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS notifications_dedup_unique ON notifications (user_id, dedup_key) WHERE dedup_key IS NOT NULL;
