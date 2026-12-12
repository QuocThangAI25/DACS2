// UC19 Xác nhận email khi đăng ký
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, makeUser, PASSWORD, run, sql, close } from "./helpers.js";

after(close);
let admin;
before(async () => { admin = await makeUser("ver-admin", "ADMIN"); });

/** Bắt link trong email (mailer in ra console khi chưa cấu hình SMTP) */
async function capture(fn) {
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(" "));
  try {
    const r = await fn();
    return { r, token: logs.join("\n").match(/verify-email\?token=([a-f0-9]{64})/)?.[1] };
  } finally { console.log = original; }
}
const register = (label) => {
  const email = `${label}.${run}@test.local`;
  return capture(() => api("POST", "/auth/register", { body: { name: `Test ${label}`, email, password: PASSWORD } })).then((x) => ({ ...x, email }));
};
const login = (email) => api("POST", "/auth/login", { body: { email, password: PASSWORD } });
const verify = (token) => api("POST", "/auth/verify-email", { body: { token } });
const resend = (email) => capture(() => api("POST", "/auth/resend-verification", { body: { email } }));

let a;
test("TC-VER-01 Đăng ký → 201, gửi email có link xác nhận", async () => {
  a = await register("ver-a");
  assert.equal(a.r.status, 201);
  assert.equal(a.r.body.data.emailVerified, false);
  assert.ok(a.token, "phải có link trong email");
});

test("TC-VER-02 Chưa xác nhận → đăng nhập 403; sai mật khẩu vẫn là 401 (không lộ trạng thái)", async () => {
  const r = await login(a.email);
  assert.equal(r.status, 403);
  assert.equal(r.body.message, "Email is not verified");
  assert.equal((await api("POST", "/auth/login", { body: { email: a.email, password: "Sai12345" } })).status, 401);
});

test("TC-VER-03 Link sai / giả → 400", async () => {
  assert.equal((await verify("0".repeat(64))).status, 400);
  assert.equal((await verify("abc")).status, 400);
});

test("TC-VER-04 Gửi lại → link CŨ vẫn dùng được (Gmail hiện thư cũ trước); xác nhận xong mọi link khác hết tác dụng", async () => {
  const again = await resend(a.email);
  assert.equal(again.r.status, 200);
  assert.ok(again.token);
  assert.equal((await verify(a.token)).status, 200, "link trong email đầu tiên vẫn phải dùng được");
  assert.equal((await verify(again.token)).status, 400, "đã xác nhận rồi thì link còn lại hết tác dụng");
});

test("TC-VER-05 Đã xác nhận → đăng nhập 200; dùng lại link → 400", async () => {
  assert.equal((await login(a.email)).status, 200);
  assert.equal((await verify(a.token)).status, 400);
});

test("TC-VER-06 Gửi lại cho email đã xác nhận / chưa đăng ký → vẫn 200 nhưng không gửi mail", async () => {
  const done = await resend(a.email);
  const none = await resend(`khongco.${run}@test.local`);
  assert.equal(done.r.status, 200);
  assert.equal(none.r.status, 200);
  assert.equal(done.r.body.message, none.r.body.message);
  assert.equal(done.token, undefined);
  assert.equal(none.token, undefined);
});

test("TC-VER-07 Link quá 24 giờ → 400", async () => {
  const b = await register("ver-b");
  await sql("UPDATE email_verification_tokens SET expires_at = NOW() - interval '1 minute' WHERE used_at IS NULL AND user_id = $1", [b.r.body.data.id]);
  assert.equal((await verify(b.token)).status, 400);
});

test("TC-VER-08 Đặt lại mật khẩu qua email cũng xác nhận luôn email", async () => {
  const c = await register("ver-c");
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(" "));
  try { await api("POST", "/auth/forgot-password", { body: { email: c.email } }); } finally { console.log = original; }
  const token = logs.join("\n").match(/reset-password\?token=([a-f0-9]{64})/)[1];
  assert.equal((await api("POST", "/auth/reset-password", { body: { token, newPassword: "Moi12345" } })).status, 200);
  assert.equal((await api("POST", "/auth/login", { body: { email: c.email, password: "Moi12345" } })).status, 200);
});

test("TC-VER-09 Admin xác nhận thủ công → đăng nhập được; học viên gọi → 403", async () => {
  const d = await register("ver-d");
  const id = d.r.body.data.id;
  const users = await api("GET", `/users?limit=100&sort=created_at&order=desc`, { token: admin.token });
  const row = users.body.data.find((u) => u.id === id);
  assert.ok(row, "người dùng mới phải có trong danh sách");
  assert.equal(row.email_verified_at, null, "danh sách phải cho biết chưa xác nhận");
  const student = await makeUser("ver-student");
  assert.equal((await api("POST", `/users/${id}/verify-email`, { token: student.token })).status, 403);
  const r = await api("POST", `/users/${id}/verify-email`, { token: admin.token });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.email_verified_at);
  assert.equal((await login(d.email)).status, 200);
});

test("TC-VER-10 Vé chờ: đăng ký / đăng nhập bị chặn trả vé; xác nhận ở nơi khác → vé báo verified", async () => {
  const e = await register("ver-e");
  const ticket = e.r.body.data.verificationTicket;
  assert.ok(ticket);
  const status = () => api("GET", `/auth/verification-status?ticket=${encodeURIComponent(ticket)}`);
  assert.deepEqual((await status()).body.data, { verified: false });
  const blocked = await login(e.email);
  assert.equal(blocked.status, 403);
  assert.ok(blocked.body.data.verificationTicket, "đăng nhập đúng mật khẩu nhưng chưa xác nhận → có vé");
  assert.equal((await verify(e.token)).status, 200);
  assert.deepEqual((await status()).body.data, { verified: true });
});

test("TC-VER-11 Vé sai / access token thường không dùng làm vé được → 400; sai mật khẩu không có vé", async () => {
  assert.equal((await api("GET", "/auth/verification-status?ticket=abc")).status, 400);
  assert.equal((await api("GET", `/auth/verification-status?ticket=${admin.token}`)).status, 400);
  const f = await register("ver-f");
  const wrong = await api("POST", "/auth/login", { body: { email: f.email, password: "Sai12345" } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.data, undefined);
});
