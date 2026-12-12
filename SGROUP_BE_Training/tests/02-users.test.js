// UC05–UC07: Hồ sơ cá nhân, quản lý người dùng (Admin)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, makeUser, run, PASSWORD, close } from "./helpers.js";

after(close);
let admin, alice, bob;
before(async () => {
  [admin, alice, bob] = await Promise.all([makeUser("u-admin", "ADMIN"), makeUser("u-alice"), makeUser("u-bob")]);
});

test("TC-USER-01 Xem hồ sơ của mình → có permissions, không có mật khẩu", async () => {
  const r = await api("GET", "/users/me", { token: alice.token });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.id, alice.id);
  assert.ok(Array.isArray(r.body.data.permissions));
  assert.equal(r.body.data.password_hash, undefined);
});

test("TC-USER-02 Học viên xem danh sách người dùng → 403; Admin → 200", async () => {
  assert.equal((await api("GET", "/users", { token: alice.token })).status, 403);
  const r = await api("GET", "/users", { token: admin.token });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.some((u) => u.id === alice.id));
  assert.ok(r.body.data.every((u) => u.password_hash === undefined));
});

test("TC-USER-03 Xem hồ sơ người khác: học viên → 403, admin → 200", async () => {
  assert.equal((await api("GET", `/users/${bob.id}`, { token: alice.token })).status, 403);
  assert.equal((await api("GET", `/users/${bob.id}`, { token: admin.token })).status, 200);
});

test("TC-USER-04 Id sai định dạng → 400; không tồn tại → 404", async () => {
  assert.equal((await api("GET", "/users/123", { token: admin.token })).status, 400);
  assert.equal((await api("GET", "/users/00000000-0000-4000-8000-000000000000", { token: admin.token })).status, 404);
});

test("TC-USER-05 Tự sửa tên, SĐT, ngày sinh → 200", async () => {
  const r = await api("PUT", `/users/${alice.id}`, { token: alice.token, body: { name: "Alice Moi", phone: "0901234567", dob: "2004-05-06" } });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.name, "Alice Moi");
});

test("TC-USER-06 Tự nâng quyền (gửi role/password) → 403", async () => {
  assert.equal((await api("PUT", `/users/${alice.id}`, { token: alice.token, body: { role: "ADMIN" } })).status, 403);
  assert.equal((await api("PUT", `/users/${alice.id}`, { token: alice.token, body: { password: "Hack1234" } })).status, 403);
});

test("TC-USER-07 Sửa hồ sơ người khác → 403", async () => {
  assert.equal((await api("PUT", `/users/${bob.id}`, { token: alice.token, body: { name: "Bi sua" } })).status, 403);
});

test("TC-USER-08 Đổi email trùng người khác → 409", async () => {
  assert.equal((await api("PUT", `/users/${alice.id}`, { token: alice.token, body: { email: bob.email } })).status, 409);
});

test("TC-USER-09 Học viên xoá người dùng → 403; Admin tự xoá mình → 400", async () => {
  assert.equal((await api("DELETE", `/users/${bob.id}`, { token: alice.token })).status, 403);
  assert.equal((await api("DELETE", `/users/${admin.id}`, { token: admin.token })).status, 400);
});

test("TC-USER-10 Admin xoá người dùng → người đó không đăng nhập/dùng token cũ được nữa", async () => {
  const r = await api("DELETE", `/users/${bob.id}`, { token: admin.token });
  assert.ok([200, 204].includes(r.status));
  assert.equal((await api("POST", "/auth/login", { body: { email: bob.email, password: PASSWORD } })).status, 401);
  assert.equal((await api("GET", "/users/me", { token: bob.token })).status, 401, "token cũ phải bị từ chối");
  assert.ok(!(await api("GET", "/users", { token: admin.token })).body.data.some((u) => u.id === bob.id));
});

test("TC-USER-11 Đăng ký lại bằng email của tài khoản đã xoá", async () => {
  const r = await api("POST", "/auth/register", { body: { name: "Bob Again", email: bob.email, password: PASSWORD } });
  assert.ok([201, 409].includes(r.status), `status ${r.status}`);
  void run;
});
