// UC27 Thấy tên người học cùng lớp · UC28 Chỉ Admin thêm thành viên (theo danh sách hoặc email)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, makeClassroom, makeUser, close } from "./helpers.js";

after(close);
let c, newbie, other;
const dir = async (user) => {
  const r = await api("GET", "/users/directory", { token: user.token });
  assert.equal(r.status, 200);
  return new Map(r.body.data.map((p) => [p.id, p]));
};
const add = (user, body) => api("POST", "/class-members", { token: user.token, body: { classId: c.classId, ...body } });

before(async () => {
  c = await makeClassroom("dir");
  newbie = await makeUser("dir-newbie");
  other = await makeClassroom("dir2"); // lớp khác, không liên quan
});

test("TC-DIR-01 Học viên thấy tên bạn cùng lớp + mentor, KHÔNG thấy email người khác, không thấy người lớp khác", async () => {
  const d = await dir(c.student);
  assert.ok(d.get(c.mentor.id)?.name, "thấy tên mentor");
  assert.ok(!("email" in d.get(c.mentor.id)), "không thấy email mentor");
  assert.equal(d.get(c.student.id).email, c.student.email, "thấy email của chính mình");
  assert.ok(!d.has(other.student.id) && !d.has(c.outsider.id), "không thấy người ngoài lớp");
});

test("TC-DIR-02 Mentor thấy tên + email học viên lớp mình; Admin thấy tất cả", async () => {
  const d = await dir(c.mentor);
  assert.equal(d.get(c.student.id).email, c.student.email);
  assert.ok(!d.has(other.student.id));
  const a = await dir(c.admin);
  assert.ok(a.has(other.student.id) && a.has(c.outsider.id));
});

test("TC-ADDM-01 Mentor không thêm được thành viên (kể cả bằng email) → 403", async () => {
  assert.equal((await add(c.mentor, { email: newbie.email })).status, 403);
  assert.equal((await add(c.mentor, { memberId: newbie.id })).status, 403);
  assert.equal((await add(c.student, { email: newbie.email })).status, 403);
});

test("TC-ADDM-02 Admin thêm bằng email → 201 (không phân biệt hoa thường, bỏ khoảng trắng); thêm lại → 409", async () => {
  const r = await add(c.admin, { email: `  ${newbie.email.toUpperCase()} ` });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.member_id, newbie.id);
  assert.equal((await add(c.admin, { email: newbie.email })).status, 409);
  assert.ok((await dir(newbie)).has(c.mentor.id), "vào lớp rồi thì thấy tên mentor");
});

test("TC-ADDM-03 Email chưa đăng ký → 404; sai định dạng / gửi cả 2 / không gửi gì → 400; tài khoản Admin → 400", async () => {
  const r = await add(c.admin, { email: "khong-ton-tai@test.local" });
  assert.equal(r.status, 404);
  assert.equal((await add(c.admin, { email: "abc" })).status, 400);
  assert.equal((await add(c.admin, { email: c.outsider.email, memberId: c.outsider.id })).status, 400);
  assert.equal((await add(c.admin, {})).status, 400);
  assert.equal((await add(c.admin, { email: c.admin.email })).status, 400);
  assert.equal((await add(c.admin, { memberId: c.outsider.id })).status, 201);
});
