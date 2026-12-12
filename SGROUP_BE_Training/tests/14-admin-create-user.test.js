// UC30 Admin tạo tài khoản cho thành viên (POST /users)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, makeUser, run, sql, close } from "./helpers.js";

after(close);
let admin, member;
const email = `created-${run}@test.local`;
const create = (user, body) => api("POST", "/users", { token: user.token, body });

before(async () => {
  admin = await makeUser("cu-admin", "ADMIN");
  member = await makeUser("cu-member");
});

test("TC-CU-01 Admin tạo tài khoản → 201, role MEMBER, trả mật khẩu tạm; không lộ hash", async () => {
  const r = await create(admin, { name: "Học Viên Mới", email: `  ${email.toUpperCase()} ` });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.email, email);
  assert.equal(r.body.data.role, "MEMBER");
  assert.equal(typeof r.body.data.temporaryPassword, "string");
  assert.equal(r.body.data.password_hash, undefined);
  const row = (await sql("SELECT must_change_password, email_verified_at FROM users WHERE email = $1", [email])).rows[0];
  assert.equal(row.must_change_password, true);
  assert.ok(row.email_verified_at, "Admin tạo → email coi như đã xác nhận");
});

test("TC-CU-02 Người được tạo đăng nhập bằng mật khẩu tạm → chỉ được đổi mật khẩu; đổi xong dùng bình thường", async () => {
  const fresh = await create(admin, { name: "Người Thứ Hai", email: `second-${run}@test.local` });
  const login = await api("POST", "/auth/login", { body: { email: `second-${run}@test.local`, password: fresh.body.data.temporaryPassword } });
  assert.equal(login.status, 200);
  const token = login.body.data.accessToken;
  assert.equal((await api("GET", "/classes", { token })).status, 403);
  const changed = await api("PUT", "/users/me/password", { token, body: { currentPassword: fresh.body.data.temporaryPassword, newPassword: "NewPass123", confirmPassword: "NewPass123" } });
  assert.equal(changed.status, 200);
  assert.equal((await api("GET", "/classes", { token: changed.body.data.accessToken })).status, 200);
});

test("TC-CU-03 Email trùng (khác hoa thường) → 409; thiếu tên / tên 1 ký tự / email sai → 400", async () => {
  assert.equal((await create(admin, { name: "Trùng", email: email.toUpperCase() })).status, 409);
  assert.equal((await create(admin, { email: `x-${run}@test.local` })).status, 400);
  assert.equal((await create(admin, { name: "A", email: `y-${run}@test.local` })).status, 400);
  assert.equal((await create(admin, { name: "Tên Đúng", email: "khong-phai-email" })).status, 400);
});

test("TC-CU-04 Thành viên thường tạo tài khoản → 403; chưa đăng nhập → 401", async () => {
  assert.equal((await create(member, { name: "Lén Tạo", email: `z-${run}@test.local` })).status, 403);
  assert.equal((await api("POST", "/users", { body: { name: "Lén Tạo", email: `z-${run}@test.local` } })).status, 401);
});
