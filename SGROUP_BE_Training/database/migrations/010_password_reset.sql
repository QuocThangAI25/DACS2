-- Quên mật khẩu (link qua email) và Admin đặt lại mật khẩu tạm. Chạy lại nhiều lần vẫn an toàn.
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,      -- chỉ lưu SHA-256, không lưu token gốc
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_reset_tokens_user_index ON password_reset_tokens (user_id);

-- TRUE khi Admin vừa đặt mật khẩu tạm: người dùng phải đổi mật khẩu trước khi dùng tiếp
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;
