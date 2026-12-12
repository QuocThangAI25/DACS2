// UC23–UC26: Upload file lên Cloudflare R2, đính kèm, quyền xem file
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { api, makeClassroom, isoTime, r2Configured, close } from "./helpers.js";

const uploaded = [];
after(async () => {
  if (uploaded.length) {
    const { deleteFile } = await import("../src/services/upload.service.js");
    await Promise.allSettled(uploaded.map((k) => deleteFile(k)));
  }
  await close();
});

let c;
before(async () => { c = await makeClassroom("file"); });

const fakeKey = (user, ext = "pdf") => `uploads/${user.id}/${randomUUID()}.${ext}`;
const att = (key, name = "tai-lieu.pdf") => ({ key, name, size: 1234, type: "application/pdf" });
const form = (n, size = 10) => {
  const f = new FormData();
  for (let i = 0; i < n; i++) f.append("files", new Blob([Buffer.alloc(size, 65)], { type: "text/plain" }), `file-${i}.txt`);
  return f;
};

test("TC-FILE-01 Upload khi chưa đăng nhập → 401", async () => {
  assert.equal((await api("POST", "/upload/multiple", { form: form(1) })).status, 401);
});

test("TC-FILE-02 Upload không kèm file → 400", async () => {
  assert.equal((await api("POST", "/upload/multiple", { token: c.student.token, form: new FormData() })).status, 400);
});

test("TC-FILE-03 Upload 6 file (quá 5) → 400", async () => {
  assert.equal((await api("POST", "/upload/multiple", { token: c.student.token, form: form(6) })).status, 400);
});

test("TC-FILE-04 Upload file > 10MB → 413", async () => {
  assert.equal((await api("POST", "/upload/multiple", { token: c.student.token, form: form(1, 10 * 1024 * 1024 + 1) })).status, 413);
});

test("TC-FILE-05 Upload 2 file thật lên R2 → 201, key nằm trong thư mục của người upload, tải về đúng nội dung", { skip: !r2Configured && "chưa cấu hình R2" }, async () => {
  const r = await api("POST", "/upload/multiple", { token: c.student.token, form: form(2) });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.data.files.length, 2);
  for (const f of r.body.data.files) {
    uploaded.push(f.key);
    assert.ok(f.key.startsWith(`uploads/${c.student.id}/`));
    const got = await fetch(f.url);
    assert.equal(got.status, 200);
    assert.equal((await got.text()).length, 10);
  }
});

let lessonKey, subKey, imgKey;
test("TC-FILE-06 Mentor đính kèm tài liệu của mình vào bài học → 201", async () => {
  lessonKey = fakeKey(c.mentor);
  const r = await api("POST", "/lessons", { token: c.mentor.token, body: { classId: c.classId, title: "Bai co tai lieu", attachments: [att(lessonKey)] } });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.attachments[0].key, lessonKey);
});

test("TC-FILE-07 Đính kèm file của người khác → 403", async () => {
  const r = await api("POST", "/lessons", { token: c.mentor.token, body: { classId: c.classId, title: "Gan trom", attachments: [att(fakeKey(c.student))] } });
  assert.equal(r.status, 403);
});

for (const [name, attachments] of [
  ["6 file", Array.from({ length: 6 }, () => att("KEY"))],
  ["key sai định dạng", [att("../../etc/passwd")]],
  ["thiếu tên file", [{ key: "KEY", size: 1 }]],
  ["size âm", [{ key: "KEY", name: "a.pdf", size: -5 }]],
  ["không phải mảng", "abc"],
]) {
  test(`TC-FILE-08 Danh sách đính kèm sai (${name}) → 400`, async () => {
    const fix = (a) => (a && typeof a === "object" && a.key === "KEY" ? { ...a, key: fakeKey(c.mentor) } : a);
    const body = { classId: c.classId, title: "Sai dinh kem", attachments: Array.isArray(attachments) ? attachments.map(fix) : attachments };
    assert.equal((await api("POST", "/lessons", { token: c.mentor.token, body })).status, 400);
  });
}

test("TC-FILE-09 Bài tập có ảnh minh hoạ (key R2) → 201", async () => {
  imgKey = fakeKey(c.mentor, "png");
  const r = await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, title: "Bai co anh", maximumScore: 10, deadline: isoTime(2), imageUrl: imgKey } });
  assert.equal(r.status, 201);
  c.assignmentId = r.body.data.id;
});

test("TC-FILE-10 Học viên nộp bài chỉ có file đính kèm → 201 SUBMITTED", async () => {
  subKey = fakeKey(c.student, "zip");
  const r = await api("POST", "/submissions", { token: c.student.token, body: { assignmentId: c.assignmentId, status: "SUBMITTED", attachments: [att(subKey, "bai-lam.zip")] } });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.attachments.length, 1);
});

for (const [name, who, keyOf, expect] of [
  ["học viên xem tài liệu bài học", "student", () => lessonKey, 200],
  ["người ngoài xem tài liệu bài học", "outsider", () => lessonKey, 403],
  ["học viên xem ảnh bài tập", "student", () => imgKey, 200],
  ["người ngoài xem ảnh bài tập", "outsider", () => imgKey, 403],
  ["mentor xem file bài nộp", "mentor", () => subKey, 200],
  ["học viên xem file bài nộp của mình", "student", () => subKey, 200],
  ["người ngoài xem file bài nộp", "outsider", () => subKey, 403],
  ["admin xem mọi file", "admin", () => subKey, 200],
  ["key sai định dạng", "admin", () => "../secret", 400],
]) {
  test(`TC-FILE-11 Xin link xem file: ${name} → ${expect}`, async () => {
    assert.equal((await api("POST", "/upload/url", { token: c[who].token, body: { key: keyOf() } })).status, expect);
  });
}

test("TC-FILE-12 Link tải về giữ tên gốc tiếng Việt", async () => {
  const r = await api("POST", "/upload/url", { token: c.student.token, body: { key: lessonKey, downloadName: "tài liệu.pdf" } });
  assert.equal(r.status, 200);
  assert.match(decodeURIComponent(r.body.data.url), /filename\*=UTF-8''/);
});
