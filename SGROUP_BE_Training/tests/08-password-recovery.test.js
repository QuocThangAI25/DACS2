// UC17 Quên mật khẩu qua email · UC18 Admin đặt lại mật khẩu
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, makeUser, PASSWORD, run, sql, close } from "./helpers.js";

after(close);
let admin, alice, bob;
before(async () => {
  [admin, alice, bob] = await Promise.all([makeUser("rec-admin", "ADMIN"), makeUser("rec-alice"), makeUser("rec-bob")]);
});

/** Gọi quên mật khẩu và bắt link trong "email" (mailer in ra console khi chưa cấu hình SMTP) */
async function requestReset(email, origin) {
  const logs = [];
  const original = console.log;
  console.log = (...args) => logs.push(args.join(" "));
  try {
    const r = await api("POST", "/auth/forgot-password", { body: { email }, origin });
    const text = logs.join("\n");
    const token = text.match(/reset-password\?token=([a-f0-9]{64})/)?.[1];
    const link = text.match(/(\S+)\/reset-password\?token=/)?.[1];
    return { status: r.status, message: r.body?.message, token, link };
  } finally {
    console.log = original;
  }
}
const resetWith = (token, newPassword) => api("POST", "/auth/reset-password", { body: { token, newPassword } });
const login = (email, password) => api("POST", "/auth/login", { body: { email, password } });

let first;
test("TC-FP-01 Email đã đăng ký → 200, gửi mail có link chứa token", async () => {
  first = await requestReset(alice.email);
  assert.equal(first.status, 200);
  assert.ok(first.token, "phải có link trong email");
});

test("TC-FP-02 Email chưa đăng ký → cùng 200, cùng thông báo, KHÔNG gửi mail", async () => {
  const r = await requestReset(`khongco.${run}@test.local`);
  assert.equal(r.status, 200);
  assert.equal(r.message, first.message);
  assert.equal(r.token, undefined);
});

test("TC-FP-03 Email sai định dạng → 400", async () => {
  assert.equal((await api("POST", "/auth/forgot-password", { body: { email: "abc" } })).status, 400);
});

test("TC-FP-04 DB chỉ lưu mã băm, không lưu token gốc", async () => {
  const { rows } = await sql("SELECT token_hash FROM password_reset_tokens t JOIN users u ON u.id = t.user_id WHERE u.email = $1", [alice.email]);
  assert.ok(rows.length >= 1);
  assert.ok(rows.every((r) => r.token_hash !== first.token));
});

test("TC-FP-05 Kiểm tra link: đúng → 200, sai → 400", async () => {
  assert.equal((await api("GET", `/auth/reset-password?token=${first.token}`)).status, 200);
  assert.equal((await api("GET", `/auth/reset-password?token=${"0".repeat(64)}`)).status, 400);
  assert.equal((await api("GET", "/auth/reset-password?token=abc")).status, 400);
});

test("TC-FP-06 Yêu cầu link mới → link cũ hết hiệu lực", async () => {
  const second = await requestReset(alice.email);
  assert.equal((await resetWith(first.token, "Moi12345")).status, 400);
  first = second;
});

test("TC-FP-07 Mật khẩu mới không hợp lệ → 400, link vẫn còn dùng được", async () => {
  assert.equal((await resetWith(first.token, "abc")).status, 400);
  assert.equal((await resetWith(first.token, "abcdefgh")).status, 400);
  assert.equal((await api("GET", `/auth/reset-password?token=${first.token}`)).status, 200);
});

test("TC-FP-08 Đặt lại đúng → đăng nhập bằng mật khẩu mới; mật khẩu cũ bị từ chối", async () => {
  assert.equal((await resetWith(first.token, "Moi12345")).status, 200);
  assert.equal((await login(alice.email, PASSWORD)).status, 401);
  assert.equal((await login(alice.email, "Moi12345")).status, 200);
});

test("TC-FP-09 Dùng lại link đã dùng → 400", async () => {
  assert.equal((await resetWith(first.token, "Khac12345")).status, 400);
});

test("TC-FP-10 Link quá 15 phút → 400", async () => {
  const r = await requestReset(bob.email);
  await sql("UPDATE password_reset_tokens SET expires_at = NOW() - interval '1 minute' WHERE used_at IS NULL AND user_id = $1", [bob.id]);
  assert.equal((await resetWith(r.token, "Moi12345")).status, 400);
});

test("TC-FP-11 Gửi quá 5 lần / 15 phút → 429", async () => {
  // Đã gọi 5 lần ở trên (FP-01, 02, 03, 06, 10) → lần này bị chặn
  assert.equal((await api("POST", "/auth/forgot-password", { body: { email: bob.email } })).status, 429);
});

// ---------- Admin đặt lại mật khẩu ----------
let temp;
test("TC-AR-01 Học viên gọi API đặt lại mật khẩu người khác → 403", async () => {
  // alice vừa đặt lại mật khẩu ở test trước → token cũ đã bị thu hồi, dùng một học viên khác
  const carol = await makeUser("rec-carol");
  assert.equal((await api("POST", `/users/${bob.id}/reset-password`, { token: carol.token })).status, 403);
});

test("TC-AR-02 Admin tự đặt lại cho chính mình → 400; người không tồn tại → 404", async () => {
  assert.equal((await api("POST", `/users/${admin.id}/reset-password`, { token: admin.token })).status, 400);
  assert.equal((await api("POST", "/users/00000000-0000-4000-8000-000000000000/reset-password", { token: admin.token })).status, 404);
});

test("TC-AR-03 Admin đặt lại → nhận mật khẩu tạm 10 ký tự có chữ và số", async () => {
  const r = await api("POST", `/users/${bob.id}/reset-password`, { token: admin.token });
  assert.equal(r.status, 200);
  temp = r.body.data.temporaryPassword;
  assert.match(temp, /^(?=.*[a-zA-Z])(?=.*\d)[a-zA-Z\d]{10}$/);
});

test("TC-AR-04 Mật khẩu cũ hết dùng được; đăng nhập bằng mật khẩu tạm → bị đánh dấu phải đổi", async () => {
  assert.equal((await login(bob.email, PASSWORD)).status, 401);
  const r = await login(bob.email, temp);
  assert.equal(r.status, 200);
  bob.token = r.body.data.accessToken;
  assert.equal((await api("GET", "/users/me", { token: bob.token })).body.data.must_change_password, true);
});

test("TC-AR-05 Đổi mật khẩu (mật khẩu hiện tại = mật khẩu tạm) → hết bị bắt đổi", async () => {
  const r = await api("PUT", "/users/me/password", { token: bob.token, body: { currentPassword: temp, newPassword: "Rieng1234" } });
  assert.equal(r.status, 200);
  bob.token = r.body.data.accessToken; // đổi mật khẩu cấp token mới cho phiên hiện tại
  assert.equal((await api("GET", "/users/me", { token: bob.token })).body.data.must_change_password, false);
  assert.equal((await login(bob.email, "Rieng1234")).status, 200);
});

test("TC-LINK-01 Link trong email theo địa chỉ người dùng đang mở web (localhost / IP nội bộ), không theo địa chỉ lạ", async () => {
  const { appUrlFor } = await import("../src/utils/appUrl.js");
  const fallback = (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
  for (const ok of ["http://localhost:5173", "http://192.168.1.176:5173", "http://10.0.0.5:5173", "http://172.20.1.2:5173", "http://127.0.0.1:5173"]) {
    assert.equal(appUrlFor(ok), ok, ok);
  }
  for (const bad of ["https://evil.example", "http://192.168.1.5.evil.example", "http://172.32.0.1:5173", "javascript:alert(1)", "http://user:pw@localhost:5173", "", undefined, "null"]) {
    assert.equal(appUrlFor(bad), fallback, String(bad));
  }
  // Qua HTTP thật (gửi lại email xác nhận; "quên mật khẩu" đã hết lượt giới hạn ở các test trên)
  const dave = await makeUser("rec-dave");
  await sql("UPDATE users SET email_verified_at = NULL WHERE id = $1", [dave.id]);
  const linkFor = async (origin) => {
    const logs = [];
    const original = console.log;
    console.log = (...args) => logs.push(args.join(" "));
    try {
      assert.equal((await api("POST", "/auth/resend-verification", { body: { email: dave.email }, origin })).status, 200);
    } finally { console.log = original; }
    return logs.join("\n").match(/(\S+)\/verify-email\?token=/)?.[1];
  };
  assert.equal(await linkFor("http://192.168.1.176:5173"), "http://192.168.1.176:5173");
  assert.equal(await linkFor("https://evil.example"), fallback);
});
