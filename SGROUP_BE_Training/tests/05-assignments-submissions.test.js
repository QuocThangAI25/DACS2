// UC17–UC22: Bài tập, nộp bài, chấm điểm
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, makeUser, makeClassroom, isoTime, sql, close } from "./helpers.js";

after(close);
let c, student2, assignment, sub;
before(async () => {
  c = await makeClassroom("asg");
  student2 = await makeUser("asg-student2");
  await api("POST", "/class-members", { token: c.admin.token, body: { classId: c.classId, memberId: student2.id } });
});

test("TC-ASG-01 Mentor tạo bài tập → 201", async () => {
  const r = await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, title: "CRUD API", description: "Lam CRUD", deadline: isoTime(3), maximumScore: 10 } });
  assert.equal(r.status, 201);
  assignment = r.body.data;
});

test("TC-ASG-02 Học viên tạo bài tập → 403", async () => {
  assert.equal((await api("POST", "/assignments", { token: c.student.token, body: { classId: c.classId, title: "X", maximumScore: 10 } })).status, 403);
});

for (const [name, body] of [
  ["điểm tối đa = 0", { title: "Bai", maximumScore: 0 }],
  ["thiếu điểm tối đa", { title: "Bai" }],
  ["hạn nộp sai định dạng", { title: "Bai", maximumScore: 10, deadline: "ngay mai" }],
  ["link ảnh javascript:", { title: "Bai", maximumScore: 10, imageUrl: "javascript:alert(1)" }],
  ["thiếu tiêu đề", { maximumScore: 10 }],
]) {
  test(`TC-ASG-03 Tạo bài tập sai dữ liệu (${name}) → 400`, async () => {
    assert.equal((await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, ...body } })).status, 400);
  });
}

test("TC-ASG-04 Học viên xem bài tập → 200; người ngoài → 403", async () => {
  assert.equal((await api("GET", `/assignments/${assignment.id}`, { token: c.student.token })).status, 200);
  assert.equal((await api("GET", `/assignments/${assignment.id}`, { token: c.outsider.token })).status, 403);
  assert.equal((await api("GET", `/assignments?classId=${c.classId}`, { token: c.outsider.token })).status, 403);
});

test("TC-SUB-01 Học viên lưu nháp (để trống) → 201, trạng thái DRAFT", async () => {
  const r = await api("POST", "/submissions", { token: c.student.token, body: { assignmentId: assignment.id, status: "DRAFT" } });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.status, "DRAFT");
  sub = r.body.data;
});

test("TC-SUB-02 Nộp bài rỗng (không nội dung/link/file) → 400", async () => {
  const r = await api("PUT", `/submissions/${sub.id}`, { token: c.student.token, body: { status: "SUBMITTED", version: Number(sub.version) } });
  assert.equal(r.status, 400);
});

test("TC-SUB-03 Nộp bài có nội dung → 200, SUBMITTED, có thời gian nộp", async () => {
  const r = await api("PUT", `/submissions/${sub.id}`, { token: c.student.token, body: { content: "Bai lam", repositoryUrl: "https://github.com/a/b", status: "SUBMITTED", version: Number(sub.version) } });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.status, "SUBMITTED");
  assert.ok(r.body.data.submitted_at);
  sub = r.body.data;
});

test("TC-SUB-04 Sửa bằng phiên bản cũ (2 tab cùng sửa) → 409", async () => {
  const r = await api("PUT", `/submissions/${sub.id}`, { token: c.student.token, body: { content: "Ban cu", version: Number(sub.version) - 1 } });
  assert.equal(r.status, 409);
});

test("TC-SUB-05 Học viên tự chấm điểm cho mình (gửi score) → 403", async () => {
  assert.equal((await api("PUT", `/submissions/${sub.id}`, { token: c.student.token, body: { score: 10, version: Number(sub.version) } })).status, 403);
});

test("TC-SUB-06 Nộp thay người khác (memberId khác) → 403", async () => {
  assert.equal((await api("POST", "/submissions", { token: student2.token, body: { assignmentId: assignment.id, memberId: c.student.id, content: "x" } })).status, 403);
});

test("TC-SUB-07 Học viên khác xem bài của bạn → 403; mentor → 200; người ngoài nộp → 403", async () => {
  assert.equal((await api("GET", `/submissions/${sub.id}`, { token: student2.token })).status, 403);
  assert.equal((await api("GET", `/submissions/${sub.id}`, { token: c.mentor.token })).status, 200);
  assert.equal((await api("POST", "/submissions", { token: c.outsider.token, body: { assignmentId: assignment.id, content: "x", status: "SUBMITTED" } })).status, 403);
});

test("TC-SUB-08 Danh sách bài nộp: học viên chỉ thấy bài của mình, mentor thấy tất cả", async () => {
  await api("POST", "/submissions", { token: student2.token, body: { assignmentId: assignment.id, content: "Bai cua student2", status: "SUBMITTED" } });
  const mine = await api("GET", `/submissions?assignmentId=${assignment.id}`, { token: c.student.token });
  assert.ok(mine.body.data.every((s) => s.member_id === c.student.id), "học viên không được thấy bài người khác");
  const all = await api("GET", `/submissions?assignmentId=${assignment.id}`, { token: c.mentor.token });
  assert.ok(all.body.data.length >= 2);
});

test("TC-SUB-09 Nộp bài lần 2 cho cùng bài tập (tạo bản mới) → bị chặn 409", async () => {
  const r = await api("POST", "/submissions", { token: c.student.token, body: { assignmentId: assignment.id, content: "Lan 2", status: "SUBMITTED" } });
  assert.equal(r.status, 409, `status ${r.status}: mỗi học viên chỉ nên có 1 bài nộp/bài tập`);
});

test("TC-SUB-10 Mentor sửa nội dung bài của học viên → 403", async () => {
  assert.equal((await api("PUT", `/submissions/${sub.id}`, { token: c.mentor.token, body: { content: "Mentor sua", version: Number(sub.version) } })).status, 403);
});

test("TC-REV-01 Học viên chấm bài → 403; mentor lớp khác → 403", async () => {
  assert.equal((await api("PUT", `/submissions/${sub.id}/review`, { token: c.student.token, body: { score: 10 } })).status, 403);
  assert.equal((await api("PUT", `/submissions/${sub.id}/review`, { token: c.outsider.token, body: { score: 10 } })).status, 403);
});

test("TC-REV-02 Chấm điểm vượt điểm tối đa / điểm âm / thiếu điểm → 400", async () => {
  for (const score of [11, -1, undefined, "muoi"]) {
    assert.equal((await api("PUT", `/submissions/${sub.id}/review`, { token: c.mentor.token, body: { score, feedback: "x" } })).status, 400, `score=${score}`);
  }
});

test("TC-REV-03 Chấm bài còn nháp → 400", async () => {
  const draft = await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, title: "Bai nhap", maximumScore: 5 } });
  const d = await api("POST", "/submissions", { token: c.student.token, body: { assignmentId: draft.body.data.id, status: "DRAFT", content: "x" } });
  assert.equal((await api("PUT", `/submissions/${d.body.data.id}/review`, { token: c.mentor.token, body: { score: 5 } })).status, 400);
});

test("TC-REV-04 Mentor chấm bài → 200, REVIEWED, lưu điểm + nhận xét + người chấm", async () => {
  const r = await api("PUT", `/submissions/${sub.id}/review`, { token: c.mentor.token, body: { score: 8.5, feedback: "Tot" } });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.status, "REVIEWED");
  assert.equal(Number(r.body.data.score), 8.5);
  assert.equal(r.body.data.reviewed_by, c.mentor.id);
});

test("TC-REV-05 Bài đã chấm: học viên sửa → 400, xoá → 400, chấm lại → 400", async () => {
  assert.equal((await api("PUT", `/submissions/${sub.id}`, { token: c.student.token, body: { content: "Sua sau cham" } })).status, 400);
  assert.equal((await api("DELETE", `/submissions/${sub.id}`, { token: c.student.token })).status, 400);
  assert.equal((await api("PUT", `/submissions/${sub.id}/review`, { token: c.mentor.token, body: { score: 9 } })).status, 400);
});

test("TC-REV-06 Hạ điểm tối đa thấp hơn điểm đã chấm → 400", async () => {
  assert.equal((await api("PUT", `/assignments/${assignment.id}`, { token: c.mentor.token, body: { maximumScore: 5 } })).status, 400);
});

test("TC-SUB-11 Nộp bài sau hạn → 400 (lưu nháp vẫn được)", async () => {
  const late = await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, title: "Bai qua han", maximumScore: 10, deadline: isoTime(1) } });
  await sql("UPDATE assignments SET deadline = now() - interval '1 hour' WHERE id = $1", [late.body.data.id]);
  assert.equal((await api("POST", "/submissions", { token: c.student.token, body: { assignmentId: late.body.data.id, content: "tre", status: "SUBMITTED" } })).status, 400);
  assert.equal((await api("POST", "/submissions", { token: c.student.token, body: { assignmentId: late.body.data.id, content: "nhap", status: "DRAFT" } })).status, 201);
});

test("TC-SUB-12 Học viên xoá bản nháp của mình → 200/204", async () => {
  const a = await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, title: "Bai xoa nhap", maximumScore: 10 } });
  const d = await api("POST", "/submissions", { token: student2.token, body: { assignmentId: a.body.data.id, status: "DRAFT" } });
  assert.ok([200, 204].includes((await api("DELETE", `/submissions/${d.body.data.id}`, { token: student2.token })).status));
  assert.equal((await api("GET", `/submissions/${d.body.data.id}`, { token: student2.token })).status, 404);
});

test("TC-ASG-05 Mentor xoá bài tập → 200/204, không xem được nữa", async () => {
  const a = await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, title: "Bai se xoa", maximumScore: 10 } });
  assert.ok([200, 204].includes((await api("DELETE", `/assignments/${a.body.data.id}`, { token: c.mentor.token })).status));
  assert.equal((await api("GET", `/assignments/${a.body.data.id}`, { token: c.student.token })).status, 404);
});
