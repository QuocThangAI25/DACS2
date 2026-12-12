// UC08–UC12: Quản lý lớp, thành viên, mentor
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, makeUser, makeClassroom, isoDate, run, close } from "./helpers.js";

after(close);
let c, extra;
before(async () => {
  c = await makeClassroom("cls");
  extra = await makeUser("cls-extra");
});

test("TC-CLASS-01 Admin tạo lớp → 201", async () => {
  const r = await api("POST", "/classes", { token: c.admin.token, body: { name: `Lop moi ${run}`, description: "abc", startDate: isoDate(), endDate: isoDate(10) } });
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.data.mentor_ids, []);
});

test("TC-CLASS-02 Học viên tạo lớp → 403", async () => {
  assert.equal((await api("POST", "/classes", { token: c.student.token, body: { name: "Lop trai phep" } })).status, 403);
});

for (const [name, body] of [
  ["thiếu tên", { description: "x" }],
  ["ngày kết thúc trước ngày bắt đầu", { name: "Lop sai ngay", startDate: isoDate(5), endDate: isoDate() }],
  ["ngày sai định dạng", { name: "Lop sai ngay", startDate: "31/12/2026" }],
  ["gửi mentorId khi tạo", { name: "Lop", mentorId: "00000000-0000-4000-8000-000000000000" }],
]) {
  test(`TC-CLASS-03 Tạo lớp sai dữ liệu (${name}) → 400`, async () => {
    assert.equal((await api("POST", "/classes", { token: c.admin.token, body })).status, 400);
  });
}

test("TC-CLASS-04 Danh sách lớp: thành viên thấy lớp mình, người ngoài không thấy", async () => {
  const mine = await api("GET", "/classes", { token: c.student.token });
  assert.ok(mine.body.data.some((x) => x.id === c.classId));
  const other = await api("GET", "/classes", { token: c.outsider.token });
  assert.ok(!other.body.data.some((x) => x.id === c.classId));
});

test("TC-CLASS-05 Xem chi tiết lớp: thành viên 200, người ngoài 403, không tồn tại 404", async () => {
  assert.equal((await api("GET", `/classes/${c.classId}`, { token: c.student.token })).status, 200);
  assert.equal((await api("GET", `/classes/${c.classId}`, { token: c.outsider.token })).status, 403);
  assert.equal((await api("GET", "/classes/00000000-0000-4000-8000-000000000000", { token: c.admin.token })).status, 404);
});

test("TC-CLASS-06 Chỉ Admin thêm thành viên: mentor → 403, Admin → 201", async () => {
  const m = await api("POST", "/class-members", { token: c.mentor.token, body: { classId: c.classId, memberId: extra.id } });
  assert.equal(m.status, 403);
  assert.equal(m.body.message, "Only administrators can add or remove class members");
  const r = await api("POST", "/class-members", { token: c.admin.token, body: { classId: c.classId, memberId: extra.id } });
  assert.equal(r.status, 201);
});

test("TC-CLASS-07 Thêm trùng thành viên → 409", async () => {
  assert.equal((await api("POST", "/class-members", { token: c.admin.token, body: { classId: c.classId, memberId: extra.id } })).status, 409);
});

test("TC-CLASS-08 Học viên thường thêm thành viên → 403", async () => {
  assert.equal((await api("POST", "/class-members", { token: c.student.token, body: { classId: c.classId, memberId: c.outsider.id } })).status, 403);
});

test("TC-CLASS-09 Thêm Admin làm thành viên lớp → 400", async () => {
  assert.equal((await api("POST", "/class-members", { token: c.admin.token, body: { classId: c.classId, memberId: c.admin.id } })).status, 400);
});

test("TC-CLASS-10 Danh sách thành viên: thành viên lớp 200, người ngoài 403", async () => {
  const r = await api("GET", `/class-members?classId=${c.classId}`, { token: c.student.token });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.length >= 3);
  assert.equal((await api("GET", `/class-members?classId=${c.classId}`, { token: c.outsider.token })).status, 403);
});

test("TC-CLASS-11 Gán mentor là người ngoài lớp → 400; học viên tự gán → 403", async () => {
  assert.equal((await api("PUT", `/classes/${c.classId}/set-mentor`, { token: c.admin.token, body: { mentorId: c.outsider.id } })).status, 400);
  assert.equal((await api("PUT", `/classes/${c.classId}/set-mentor`, { token: c.student.token, body: { mentorId: c.student.id } })).status, 403);
});

test("TC-CLASS-12 Không xoá được mentor đang phụ trách khỏi lớp → 400", async () => {
  const list = await api("GET", `/class-members?classId=${c.classId}`, { token: c.admin.token });
  const row = list.body.data.find((m) => m.member_id === c.mentor.id);
  assert.equal((await api("DELETE", `/class-members/${row.id}`, { token: c.admin.token })).status, 400);
});

test("TC-CLASS-13 Chỉ Admin xoá thành viên: mentor → 403; Admin xoá → học viên mất quyền xem lớp", async () => {
  const list = await api("GET", `/class-members?classId=${c.classId}`, { token: c.mentor.token });
  const row = list.body.data.find((m) => m.member_id === extra.id);
  assert.equal((await api("DELETE", `/class-members/${row.id}`, { token: c.mentor.token })).status, 403);
  assert.ok([200, 204].includes((await api("DELETE", `/class-members/${row.id}`, { token: c.admin.token })).status));
  assert.equal((await api("GET", `/classes/${c.classId}`, { token: extra.token })).status, 403);
});

test("TC-CLASS-14 Gỡ mentor: người không phải mentor → 409, đúng → 200", async () => {
  assert.equal((await api("PUT", `/classes/${c.classId}/unassign-mentor`, { token: c.admin.token, body: { mentorId: c.student.id } })).status, 409);
  const r = await api("PUT", `/classes/${c.classId}/unassign-mentor`, { token: c.admin.token, body: { mentorId: c.mentor.id } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.mentor_ids, []);
  // Mentor cũ không còn quyền quản lý
  assert.equal((await api("POST", "/lessons", { token: c.mentor.token, body: { classId: c.classId, title: "Bai sau khi go" } })).status, 403);
  // Gán lại cho các test sau
  assert.equal((await api("PUT", `/classes/${c.classId}/set-mentor`, { token: c.admin.token, body: { mentorId: c.mentor.id } })).status, 200);
});

test("TC-CLASS-15 Chỉ Admin được xoá lớp (mentor, học viên → 403)", async () => {
  assert.equal((await api("DELETE", `/classes/${c.classId}`, { token: c.student.token })).status, 403);
  assert.equal((await api("DELETE", `/classes/${c.classId}`, { token: c.mentor.token })).status, 403);
});

test("TC-CLASS-16 Admin xoá lớp → không xem được nữa (404)", async () => {
  const tmp = await api("POST", "/classes", { token: c.admin.token, body: { name: `Lop xoa ${run}` } });
  assert.equal((await api("DELETE", `/classes/${tmp.body.data.id}`, { token: c.admin.token })).status, 204);
  assert.equal((await api("GET", `/classes/${tmp.body.data.id}`, { token: c.admin.token })).status, 404);
});
