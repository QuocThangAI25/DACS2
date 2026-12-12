// Khởi động backend thật trên cổng ngẫu nhiên, nối vào database test.
import { randomUUID } from "node:crypto";
import "dotenv/config";

// Không bao giờ gửi email thật khi chạy test: mailer sẽ in nội dung ra console
// Đặt rỗng (không xoá): env.config.js gọi lại dotenv sẽ không ghi đè biến đã có → test không bao giờ gửi mail thật
for (const key of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"]) process.env[key] = "";
process.env.NODE_ENV = "test";

// Phải đổi DB_NAME TRƯỚC khi nạp cấu hình của app
process.env.DB_NAME = process.env.TEST_DB_NAME || `${process.env.DB_NAME}_test`;
const { default: pool } = await import("../src/config/db.config.js");
const { default: app } = await import("../src/app.js");

const server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

export const PASSWORD = "Test1234";
export const run = randomUUID().slice(0, 8); // tách dữ liệu giữa các file test

/** Gọi API, trả về { status, body, headers } */
export async function api(method, path, { token, body, cookie, form, contentType, raw, origin } = {}) {
  const headers = {};
  if (origin) headers.Origin = origin;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (contentType) headers["Content-Type"] = contentType;
  const res = await fetch(base + path, { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  if (raw) return res; // file tải về (vd. Excel)
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, body: json, headers: res.headers };
}

export const sql = (text, params) => pool.query(text, params);

/** Đăng ký + đăng nhập. role = "ADMIN" thì nâng quyền trực tiếp trong DB (không có API tạo admin). */
export async function makeUser(label, role = "MEMBER") {
  const email = `${label}.${run}@test.local`;
  const reg = await api("POST", "/auth/register", { body: { name: `Test ${label}`, email, password: PASSWORD } });
  if (reg.status !== 201) throw new Error(`register ${label}: ${reg.status} ${JSON.stringify(reg.body)}`);
  const id = reg.body.data.id;
  // Bỏ qua bước bấm link trong email (đã có test riêng cho xác nhận email)
  await sql("UPDATE users SET email_verified_at = NOW() WHERE id = $1", [id]);
  if (role === "ADMIN") {
    await sql("UPDATE users SET role = 'ADMIN' WHERE id = $1", [id]);
    await sql("UPDATE user_roles SET role_id = (SELECT id FROM roles WHERE code = 'ADMIN') WHERE user_id = $1", [id]);
  }
  const login = await api("POST", "/auth/login", { body: { email, password: PASSWORD } });
  return { id, email, token: login.body.data.accessToken };
}

const day = 24 * 3600 * 1000;
export const isoDate = (offsetDays = 0) => new Date(Date.now() + offsetDays * day).toISOString().slice(0, 10);
export const isoTime = (offsetDays = 0) => new Date(Date.now() + offsetDays * day).toISOString();

/** Lớp có sẵn: admin, mentor (đã gán), student, outsider (không thuộc lớp) */
export async function makeClassroom(prefix) {
  const [admin, mentor, student, outsider] = await Promise.all(
    ["admin", "mentor", "student", "outsider"].map((r) => makeUser(`${prefix}-${r}`, r === "admin" ? "ADMIN" : "MEMBER")),
  );
  const cls = await api("POST", "/classes", { token: admin.token, body: { name: `Lop ${prefix} ${run}`, startDate: isoDate(-1), endDate: isoDate(30) } });
  const classId = cls.body.data.id;
  for (const u of [mentor, student]) await api("POST", "/class-members", { token: admin.token, body: { classId, memberId: u.id } });
  await api("PUT", `/classes/${classId}/set-mentor`, { token: admin.token, body: { mentorId: mentor.id } });
  return { admin, mentor, student, outsider, classId };
}

export async function close() {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
}

export const r2Configured = /^[a-f0-9]{32}$/.test(process.env.R2_ACCOUNT_ID ?? "");
