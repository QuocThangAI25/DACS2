// UC13–UC16: Bài học, đánh dấu hoàn thành, tiến độ
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, makeClassroom, close } from "./helpers.js";

after(close);
let c, lesson1, lesson2;
before(async () => { c = await makeClassroom("les"); });

test("TC-LES-01 Mentor tạo bài học → 201", async () => {
  const r = await api("POST", "/lessons", { token: c.mentor.token, body: { classId: c.classId, title: "Bai 1 HTTP", content: "Noi dung" } });
  assert.equal(r.status, 201);
  lesson1 = r.body.data;
  assert.deepEqual(lesson1.attachments, []);
  lesson2 = (await api("POST", "/lessons", { token: c.admin.token, body: { classId: c.classId, title: "Bai 2 REST" } })).body.data;
});

test("TC-LES-02 Học viên / người ngoài tạo bài học → 403", async () => {
  assert.equal((await api("POST", "/lessons", { token: c.student.token, body: { classId: c.classId, title: "Bai trai phep" } })).status, 403);
  assert.equal((await api("POST", "/lessons", { token: c.outsider.token, body: { classId: c.classId, title: "Bai trai phep" } })).status, 403);
});

test("TC-LES-03 Tạo bài học sai dữ liệu (tiêu đề 1 ký tự / thiếu lớp) → 400", async () => {
  assert.equal((await api("POST", "/lessons", { token: c.mentor.token, body: { classId: c.classId, title: "A" } })).status, 400);
  assert.equal((await api("POST", "/lessons", { token: c.mentor.token, body: { title: "Khong co lop" } })).status, 400);
});

test("TC-LES-04 Học viên xem danh sách/chi tiết bài học → 200; người ngoài → 403", async () => {
  const list = await api("GET", `/lessons?classId=${c.classId}`, { token: c.student.token });
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 2);
  assert.equal((await api("GET", `/lessons/${lesson1.id}`, { token: c.student.token })).status, 200);
  assert.equal((await api("GET", `/lessons?classId=${c.classId}`, { token: c.outsider.token })).status, 403);
  assert.equal((await api("GET", `/lessons/${lesson1.id}`, { token: c.outsider.token })).status, 403);
});

test("TC-LES-05 Người ngoài liệt kê toàn bộ bài học (không lọc lớp) → không thấy bài của lớp", async () => {
  const r = await api("GET", "/lessons", { token: c.outsider.token });
  assert.equal(r.status, 200);
  assert.ok(!r.body.data.some((l) => l.class_id === c.classId));
});

test("TC-LES-06 Mentor sửa bài học → 200; học viên sửa → 403; gửi rỗng → 400", async () => {
  const r = await api("PUT", `/lessons/${lesson1.id}`, { token: c.mentor.token, body: { title: "Bai 1 HTTP (sua)" } });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.title, "Bai 1 HTTP (sua)");
  assert.equal((await api("PUT", `/lessons/${lesson1.id}`, { token: c.student.token, body: { title: "Hack" } })).status, 403);
  assert.equal((await api("PUT", `/lessons/${lesson1.id}`, { token: c.mentor.token, body: {} })).status, 400);
});

test("TC-LES-07 Học viên hoàn thành bài học → 201; lặp lại → 409", async () => {
  assert.equal((await api("POST", `/lessons/${lesson1.id}/complete`, { token: c.student.token })).status, 201);
  assert.equal((await api("POST", `/lessons/${lesson1.id}/complete`, { token: c.student.token })).status, 409);
});

test("TC-LES-08 Người ngoài hoàn thành bài học → 403", async () => {
  assert.equal((await api("POST", `/lessons/${lesson1.id}/complete`, { token: c.outsider.token })).status, 403);
});

test("TC-LES-09 Tiến độ lớp: 1/2 bài = 50%", async () => {
  const r = await api("GET", `/classes/${c.classId}/progress`, { token: c.student.token });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data, { totalLessons: 2, completedLessons: 1, progress: 50 });
});

test("TC-LES-10 Mentor xem tiến độ học viên → 200; học viên xem của người khác → 403", async () => {
  const r = await api("GET", `/classes/${c.classId}/progress?memberId=${c.student.id}`, { token: c.mentor.token });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.completedLessons, 1);
  assert.equal((await api("GET", `/classes/${c.classId}/progress?memberId=${c.mentor.id}`, { token: c.student.token })).status, 403);
});

test("TC-LES-11 Bỏ đánh dấu hoàn thành → 200; bỏ lần nữa → 404", async () => {
  assert.equal((await api("DELETE", `/lessons/${lesson1.id}/complete`, { token: c.student.token })).status, 200);
  assert.equal((await api("DELETE", `/lessons/${lesson1.id}/complete`, { token: c.student.token })).status, 404);
});

test("TC-LES-12 Mentor xoá bài học → không xem được nữa; tiến độ chỉ còn 1 bài", async () => {
  assert.ok([200, 204].includes((await api("DELETE", `/lessons/${lesson2.id}`, { token: c.mentor.token })).status));
  assert.equal((await api("GET", `/lessons/${lesson2.id}`, { token: c.student.token })).status, 404);
  const r = await api("GET", `/classes/${c.classId}/progress`, { token: c.student.token });
  assert.equal(r.body.data.totalLessons, 1);
});
