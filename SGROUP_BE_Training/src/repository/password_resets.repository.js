import pool from "../config/db.config.js";

// Token dùng 1 lần (đặt lại mật khẩu, xác nhận email): cùng cấu trúc bảng, chỉ khác tên bảng
const TABLES = new Set(["password_reset_tokens", "email_verification_tokens"]);

// revokeOld: tạo token mới thì huỷ token cũ (đặt lại mật khẩu: TRUE; xác nhận email: FALSE –
// Gmail gộp các email cùng tiêu đề thành 1 hội thoại và hiện thư CŨ trước, nên mọi link còn hạn đều phải dùng được)
const oneTimeTokens = (table, revokeOld = true) => {
  if (!TABLES.has(table)) throw new Error("Unknown token table");

  /** Tạo token mới và vô hiệu các token cũ chưa dùng của người đó */
  const createToken = async (userId, tokenHash, expiresAt, db = pool) => {
    if (revokeOld) await revokeAll(userId, db);
    await db.query(`INSERT INTO ${table} (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`, [userId, tokenHash, expiresAt]);
  };

  /** Huỷ mọi token chưa dùng của người đó */
  async function revokeAll(userId, db = pool) {
    await db.query(`UPDATE ${table} SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`, [userId]);
  }

  /** Dùng token đúng 1 lần (nguyên tử): trả user_id nếu token còn hạn và chưa dùng */
  const consumeToken = async (tokenHash, db = pool) => {
    const result = await db.query(
      `UPDATE ${table} t SET used_at = NOW()
       FROM users u
       WHERE t.token_hash = $1 AND t.used_at IS NULL AND t.expires_at > NOW()
         AND u.id = t.user_id AND u.is_deleted = FALSE
       RETURNING t.user_id`,
      [tokenHash]
    );
    return result.rows[0]?.user_id ?? null;
  };

  /** Token còn dùng được không */
  const isTokenValid = async (tokenHash) => {
    const result = await pool.query(`SELECT 1 FROM ${table} WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()`, [tokenHash]);
    return result.rowCount > 0;
  };

  return { createToken, consumeToken, isTokenValid, revokeAll };
};

const { createToken, consumeToken, isTokenValid } = oneTimeTokens("password_reset_tokens");
const emailVerifications = oneTimeTokens("email_verification_tokens", false);

export { createToken, consumeToken, isTokenValid, emailVerifications };
