// UC01–UC04: Đăng ký, đăng nhập, làm mới phiên, đăng xuất
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { api, run, PASSWORD, close, sql, makeUser } from "./helpers.js";

after(close);
const email = `auth.${run}@test.local`;
let cookie;

test("TC-AUTH-01 Đăng ký hợp lệ → 201, không trả mật khẩu", async () => {
  const r = await api("POST", "/auth/register", { body: { name: "Auth User", email, password: PASSWORD } });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.email, email);
  assert.equal(r.body.data.role, "MEMBER");
  assert.equal(r.body.data.password_hash, undefined);
});

test("TC-AUTH-02 Đăng ký trùng email (khác hoa thường) → 409", async () => {
  const r = await api("POST", "/auth/register", { body: { name: "Auth Dup", email: email.toUpperCase(), password: PASSWORD } });
  assert.equal(r.status, 409);
});

for (const [name, body] of [
  ["email sai định dạng", { name: "Abc", email: "khong-phai-email", password: PASSWORD }],
  ["mật khẩu < 6 ký tự", { name: "Abc", email: `a1.${run}@test.local`, password: "a1" }],
  ["mật khẩu không có số", { name: "Abc", email: `a2.${run}@test.local`, password: "abcdefgh" }],
  ["tên 1 ký tự", { name: "A", email: `a3.${run}@test.local`, password: PASSWORD }],
  ["thiếu tên", { email: `a4.${run}@test.local`, password: PASSWORD }],
]) {
  test(`TC-AUTH-03 Đăng ký sai dữ liệu (${name}) → 400`, async () => {
    assert.equal((await api("POST", "/auth/register", { body })).status, 400);
  });
}

test("TC-AUTH-04a Chưa xác nhận email → đăng nhập bị chặn 403", async () => {
  const r = await api("POST", "/auth/login", { body: { email, password: PASSWORD } });
  assert.equal(r.status, 403);
  assert.equal(r.body.message, "Email is not verified");
  await sql("UPDATE users SET email_verified_at = NOW() WHERE email = $1", [email]);
});

test("TC-AUTH-04 Đăng nhập đúng → accessToken + cookie refreshToken HttpOnly", async () => {
  const r = await api("POST", "/auth/login", { body: { email, password: PASSWORD } });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.accessToken);
  assert.equal(r.body.data.refreshToken, undefined, "refresh token không được lộ trong body");
  const set = r.headers.get("set-cookie");
  assert.match(set, /refreshToken=/);
  assert.match(set, /HttpOnly/i);
  assert.match(set, /Path=\/auth\/refresh/i);
  cookie = set.split(";")[0];
});

test("TC-AUTH-05 Sai mật khẩu và email không tồn tại → cùng 401, cùng thông báo", async () => {
  const a = await api("POST", "/auth/login", { body: { email, password: "Sai12345" } });
  const b = await api("POST", "/auth/login", { body: { email: `khongco.${run}@test.local`, password: PASSWORD } });
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.body.message, b.body.message, "không để lộ email nào đã đăng ký");
});

test("TC-AUTH-06 Làm mới phiên bằng cookie → accessToken mới", async () => {
  const r = await api("POST", "/auth/refresh", { cookie });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.accessToken);
});

test("TC-AUTH-07 Làm mới phiên không có/sai cookie → 400/401", async () => {
  assert.ok([400, 401].includes((await api("POST", "/auth/refresh")).status));
  assert.equal((await api("POST", "/auth/refresh", { cookie: "refreshToken=gia-mao" })).status, 401);
});

test("TC-AUTH-08 Đăng xuất → xoá cookie", async () => {
  const r = await api("POST", "/auth/logout", { cookie });
  assert.ok([200, 204].includes(r.status));
  assert.match(r.headers.get("set-cookie") ?? "", /refreshToken=;|Expires=Thu, 01 Jan 1970/i);
});

test("TC-AUTH-09 Gọi API cần đăng nhập mà không có/sai token → 401", async () => {
  assert.equal((await api("GET", "/users/me")).status, 401);
  assert.equal((await api("GET", "/users/me", { token: "abc.def.ghi" })).status, 401);
});

test("TC-AUTH-10 JSON hỏng → 400, đường dẫn không tồn tại → 404", async () => {
  const bad = await api("POST", "/auth/login", { form: "{khong-phai-json", contentType: "application/json" });
  assert.equal(bad.status, 400);
  assert.equal((await api("GET", "/khong-co-route")).status, 404);
});

test("TC-AUTH-11 GET /auth/me → hồ sơ người đang đăng nhập (giống /users/me), không lộ mật khẩu; không token → 401", async () => {
  const u = await makeUser("authme");
  const me = await api("GET", "/auth/me", { token: u.token });
  assert.equal(me.status, 200);
  assert.equal(me.body.data.id, u.id);
  assert.equal(me.body.data.email, u.email);
  assert.equal(me.body.data.password_hash, undefined);
  assert.deepEqual(me.body.data, (await api("GET", "/users/me", { token: u.token })).body.data);
  assert.equal((await api("GET", "/auth/me")).status, 401);
});
