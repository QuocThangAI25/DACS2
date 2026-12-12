import pool from "../config/db.config.js";

const findAll = async({sortBy = "id", order = "ASC"} = {}) => {
    const validColumns = ["id", "name", "email", "created_at"];
    if (!validColumns.includes(sortBy)) {
        throw new Error(`Invalid sortBy column: ${sortBy}`);
    }
    const validOrders = ["asc", "desc"];
    if (typeof order !== "string" || !validOrders.includes(order.toLowerCase())) {
        throw new Error(`Invalid order: ${order}`);
    }
    const data = await pool.query(`SELECT id, name, email, role, phone, dob, avt_url FROM users WHERE is_deleted = FALSE ORDER BY ${sortBy} ${order}`);
    return data.rows;
}


const findById = async(id)  => {
    const result = await pool.query("SELECT id, name, email, role, phone, dob, avt_url, must_change_password, email_verified_at, token_version FROM users WHERE id = $1 AND is_deleted = FALSE", [id]);
    return result.rows[0] || null;
}


const findByEmail = async (email) => {
  const result = await pool.query("SELECT * FROM users WHERE LOWER(email) = LOWER($1) AND is_deleted = FALSE", [email]);
  return result.rows[0] || null;
};

// adminCreated: Admin tạo hộ → email coi như đã xác nhận, bắt đổi mật khẩu tạm ở lần đăng nhập đầu
const create = async({name, email, password_hash, role, phone, dob, avt_url, adminCreated = false}) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `INSERT INTO users(name, email, password_hash, role, phone, dob, avt_url, must_change_password, email_verified_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $8 THEN NOW() END) RETURNING id, name, email, role`,
        [name, email, password_hash, role, phone ?? null, dob ?? null, avt_url ?? null, adminCreated]
      );
      if (role) {
        await client.query(
          `INSERT INTO user_roles (user_id, role_id)
           SELECT $1, id FROM roles WHERE code = $2 AND is_active = TRUE
           ON CONFLICT (user_id, role_id) DO NOTHING`,
          [result.rows[0].id, role]
        );
      }
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
}

const update = async (id, { name, email, phone, dob}) => {
  const result = await pool.query(
    `UPDATE users 
     SET name = COALESCE($1, name), 
         email = COALESCE($2, email),
         phone = COALESCE($3, phone),
         dob = COALESCE($4, dob),
         updated_at = NOW()
     WHERE id = $5 AND is_deleted = FALSE RETURNING id, name, email, role, phone, dob, avt_url`,
    [name ?? null, email ?? null, phone ?? null, dob ?? null, id]
  );
  return result.rows[0] || null;
};

const deleteById = async (id) => {
  const result = await pool.query(
    `UPDATE users
     SET is_deleted = TRUE, updated_at = NOW()
     WHERE id = $1 AND is_deleted = FALSE RETURNING id, name, email, role`,
    [id]
  );
  return result.rows[0] || null;
};

const updateAvatar = async (id, avt_url, previousKey) => {
    const result = await pool.query(
    `UPDATE users 
     SET avt_url = $1, updated_at = NOW()
     WHERE id = $2 AND is_deleted = FALSE AND avt_url IS NOT DISTINCT FROM $3 RETURNING id, name, email, role, phone, dob, avt_url`,
    [avt_url, id, previousKey ?? null]
  );
  return result.rows[0] || null;
}

const findPasswordHash = async (id) => {
  const result = await pool.query("SELECT password_hash FROM users WHERE id = $1 AND is_deleted = FALSE", [id]);
  return result.rows[0]?.password_hash ?? null;
};

// Chỉ đổi khi mật khẩu cũ chưa bị đổi ở nơi khác (so khớp hash cũ).
// Đổi / đặt lại mật khẩu đều tăng token_version → mọi phiên đăng nhập cũ (access + refresh token) hết hiệu lực
const updatePassword = async (id, passwordHash, previousHash) => {
  const result = await pool.query(
    `UPDATE users SET password_hash = $1, must_change_password = FALSE, token_version = token_version + 1, updated_at = NOW()
     WHERE id = $2 AND is_deleted = FALSE AND password_hash = $3 RETURNING id, token_version`,
    [passwordHash, id, previousHash]
  );
  return result.rows[0] || null;
};

// Đặt mật khẩu không cần mật khẩu cũ (link quên mật khẩu / Admin đặt lại)
const setPassword = async (id, passwordHash, mustChange, db = pool) => {
  const result = await db.query(
    `UPDATE users SET password_hash = $1, must_change_password = $2, token_version = token_version + 1, updated_at = NOW()
     WHERE id = $3 AND is_deleted = FALSE RETURNING id, token_version`,
    [passwordHash, mustChange, id]
  );
  return result.rows[0] || null;
};

// Chỉ ghi lần xác nhận đầu tiên
const markEmailVerified = async (id, db = pool) => {
  const result = await db.query(
    `UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW()
     WHERE id = $1 AND is_deleted = FALSE RETURNING id, email_verified_at`,
    [id]
  );
  return result.rows[0] || null;
};

/**
 * "Danh bạ": những người học chung ít nhất 1 lớp với actor (bạn cùng lớp + mentor), Admin thấy tất cả.
 * Chỉ tên + ảnh; email chỉ có khi actor là Admin hoặc là mentor của một lớp có người đó.
 */
const findDirectory = async (actorId, admin) => {
  if (admin) {
    return (await pool.query("SELECT id, name, avt_url, email FROM users WHERE is_deleted = FALSE ORDER BY name")).rows;
  }
  const result = await pool.query(
    `WITH people AS (
       SELECT member_id AS user_id, class_id FROM class_members WHERE is_deleted = FALSE
       UNION SELECT user_id, class_id FROM class_mentors
     ),
     my_classes AS (
       SELECT p.class_id FROM people p JOIN classes c ON c.id = p.class_id AND c.is_deleted = FALSE WHERE p.user_id = $1
     ),
     mentored AS (SELECT class_id FROM class_mentors WHERE user_id = $1)
     SELECT u.id, u.name, u.avt_url,
            CASE WHEN u.id = $1 OR bool_or(p.class_id IN (SELECT class_id FROM mentored)) THEN u.email END AS email
     FROM people p JOIN users u ON u.id = p.user_id AND u.is_deleted = FALSE
     WHERE p.class_id IN (SELECT class_id FROM my_classes)
     GROUP BY u.id ORDER BY u.name`,
    [actorId]
  );
  return result.rows.map(({ email, ...rest }) => (email ? { ...rest, email } : rest));
};

export {findDirectory, findAll, findByEmail, findById, create, deleteById, update, updateAvatar, findPasswordHash, updatePassword, setPassword, markEmailVerified};
