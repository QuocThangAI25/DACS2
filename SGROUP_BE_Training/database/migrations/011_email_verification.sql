-- Xác thực email khi đăng ký. Chạy lại nhiều lần vẫn an toàn.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'email_verified_at') THEN
    ALTER TABLE users ADD COLUMN email_verified_at timestamptz;
    -- Chỉ chạy đúng 1 lần lúc thêm cột: tài khoản có từ trước coi như đã xác nhận, không bị khoá
    UPDATE users SET email_verified_at = COALESCE(created_at, now());
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,      -- chỉ lưu SHA-256, không lưu token gốc
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_verification_tokens_user_index ON email_verification_tokens (user_id);
