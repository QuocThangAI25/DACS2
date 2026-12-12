// UC20 Trả bài để sửa · UC21 Bảng điểm + Excel · UC22 Thông báo
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { api, makeClassroom, makeUser, isoTime, sql, close } from "./helpers.js";
import { runDeadlineReminders } from "../src/services/notifications.service.js";

after(close);
let c, asg, sub, other;
const notes = async (user) => (await api("GET", "/notifications", { token: user.token })).body.data;

before(async () => {
  c = await makeClassroom("rev");
  other = await makeUser("rev-student2");
  await api("POST", "/class-members", { token: c.admin.token, body: { classId: c.classId, memberId: other.id } });
});

test("TC-NOTI-01 Mentor tạo bài tập → học viên nhận thông báo, người tạo không nhận", async () => {
  const r = await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, title: "Bai CRUD", maximumScore: 10, deadline: isoTime(3) } });
  assert.equal(r.status, 201);
  asg = r.body.data;
  const s = await notes(c.student);
  assert.ok(s.items.some((n) => n.type === "ASSIGNMENT_NEW" && n.link === `/assignments/${asg.id}`));
  assert.ok(s.unread >= 1);
  assert.ok(!(await notes(c.mentor)).items.some((n) => n.type === "ASSIGNMENT_NEW" && n.link === `/assignments/${asg.id}`));
});

test("TC-REV-R01 Học viên nộp → mentor nhận thông báo 'đã nộp'", async () => {
  const r = await api("POST", "/submissions", { token: c.student.token, body: { assignmentId: asg.id, content: "Lan 1", status: "SUBMITTED" } });
  assert.equal(r.status, 201);
  sub = r.body.data;
  assert.ok((await notes(c.mentor)).items.some((n) => n.type === "SUBMISSION_NEW" && n.title.includes("đã nộp")));
});

test("TC-REV-R02 Nộp bài thứ 2 cho cùng bài tập → 409", async () => {
  const r = await api("POST", "/submissions", { token: c.student.token, body: { assignmentId: asg.id, content: "Trung", status: "SUBMITTED" } });
  assert.equal(r.status, 409);
});

test("TC-REV-R03 Trả bài: thiếu nhận xét → 400; học viên / người ngoài → 403", async () => {
  assert.equal((await api("PUT", `/submissions/${sub.id}/return`, { token: c.mentor.token, body: { feedback: "  " } })).status, 400);
  assert.equal((await api("PUT", `/submissions/${sub.id}/return`, { token: c.student.token, body: { feedback: "x" } })).status, 403);
  assert.equal((await api("PUT", `/submissions/${sub.id}/return`, { token: c.outsider.token, body: { feedback: "x" } })).status, 403);
});

test("TC-REV-R04 Mentor trả bài → RETURNED, học viên nhận thông báo 'cần sửa lại'", async () => {
  const r = await api("PUT", `/submissions/${sub.id}/return`, { token: c.mentor.token, body: { feedback: "Thiếu validate" } });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.status, "RETURNED");
  assert.equal(r.body.data.feedback, "Thiếu validate");
  sub = r.body.data;
  assert.ok((await notes(c.student)).items.some((n) => n.type === "SUBMISSION_RETURNED" && n.body === "Thiếu validate"));
  assert.equal((await api("PUT", `/submissions/${sub.id}/review`, { token: c.mentor.token, body: { score: 5 } })).status, 400, "bài đang chờ sửa thì chưa chấm được");
});

test("TC-REV-R05 Học viên lưu nháp vẫn giữ 'cần sửa'; hết hạn vẫn nộp lại được; mentor nhận 'đã nộp lại'", async () => {
  const draft = await api("PUT", `/submissions/${sub.id}`, { token: c.student.token, body: { content: "Dang sua", version: Number(sub.version) } });
  assert.equal(draft.status, 200);
  assert.equal(draft.body.data.status, "RETURNED");
  await sql("UPDATE assignments SET deadline = NOW() - interval '1 hour' WHERE id = $1", [asg.id]);
  const again = await api("PUT", `/submissions/${sub.id}`, { token: c.student.token, body: { content: "Lan 2 da sua", status: "SUBMITTED", version: Number(draft.body.data.version) } });
  assert.equal(again.status, 200);
  assert.equal(again.body.data.status, "SUBMITTED");
  sub = again.body.data;
  assert.ok((await notes(c.mentor)).items.some((n) => n.type === "SUBMISSION_NEW" && n.title.includes("nộp lại")));
});

test("TC-REV-R06 Chấm lần 2 → lịch sử có 2 lần (trả bài + chấm); học viên nhận điểm", async () => {
  const r = await api("PUT", `/submissions/${sub.id}/review`, { token: c.mentor.token, body: { score: 9, feedback: "Tốt" } });
  assert.equal(r.status, 200);
  const h = await api("GET", `/submissions/${sub.id}/attempts`, { token: c.student.token });
  assert.equal(h.status, 200);
  assert.deepEqual(h.body.data.map((a) => [a.attempt_no, a.outcome]), [[2, "REVIEWED"], [1, "RETURNED"]]);
  assert.equal(h.body.data[1].content, "Lan 1", "lần 1 giữ đúng nội dung lúc bị trả");
  assert.equal(h.body.data[0].content, "Lan 2 da sua");
  assert.ok((await notes(c.student)).items.some((n) => n.type === "SUBMISSION_REVIEWED" && n.title.includes("9/10")));
  assert.equal((await api("GET", `/submissions/${sub.id}/attempts`, { token: other.token })).status, 403);
});

test("TC-GB-01 Bảng điểm: mentor/Admin xem được; học viên → 403", async () => {
  assert.equal((await api("GET", `/classes/${c.classId}/gradebook`, { token: c.student.token })).status, 403);
  const r = await api("GET", `/classes/${c.classId}/gradebook`, { token: c.mentor.token });
  assert.equal(r.status, 200);
  const g = r.body.data;
  assert.equal(g.assignments.length, 1);
  const me = g.rows.find((row) => row.member.id === c.student.id);
  assert.equal(me.cells[0].score, 9);
  assert.equal(me.cells[0].attempts, 2);
  assert.equal(me.total, 9);
  assert.equal(me.percent, 90);
  const none = g.rows.find((row) => row.member.id === other.id);
  assert.equal(none.cells[0].status, "MISSING", "quá hạn mà chưa nộp");
  assert.equal(g.stats[0].graded, 1);
  assert.ok(!g.rows.some((row) => row.member.id === c.mentor.id), "mentor không phải một dòng học viên");
  assert.equal((await api("GET", `/classes/${c.classId}/gradebook`, { token: c.admin.token })).status, 200);
});

test("TC-GB-02 Xuất Excel: đúng file xlsx, có điểm và công thức", async () => {
  const r = await api("GET", `/classes/${c.classId}/gradebook/export`, { token: c.mentor.token, raw: true });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /spreadsheetml/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await r.arrayBuffer()));
  const ws = wb.getWorksheet("Bảng điểm");
  const values = [];
  ws.eachRow((row) => values.push(row.values.slice(1)));
  const studentRow = values.find((v) => v.includes(c.student.email));
  assert.ok(studentRow.includes(9));
  assert.ok(studentRow.some((v) => v && typeof v === "object" && /SUM\(/.test(v.formula)));
  assert.equal((await api("GET", `/classes/${c.classId}/gradebook/export`, { token: c.student.token, raw: true })).status, 403);
});

test("TC-NOTI-02 Nhắc hạn nộp: chỉ người chưa nộp, chỉ 1 lần", async () => {
  const r = await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, title: "Bai sap het han", maximumScore: 10, deadline: isoTime(0.5) } });
  const id = r.body.data.id;
  await api("POST", "/submissions", { token: other.token, body: { assignmentId: id, content: "Da nop", status: "SUBMITTED" } });
  await runDeadlineReminders();
  await runDeadlineReminders();
  const mine = (await notes(c.student)).items.filter((n) => n.type === "DEADLINE_SOON" && n.link === `/assignments/${id}`);
  assert.equal(mine.length, 1);
  assert.equal((await notes(other)).items.filter((n) => n.type === "DEADLINE_SOON" && n.link === `/assignments/${id}`).length, 0);
});

test("TC-NOTI-03 Đánh dấu đã đọc: 1 cái / tất cả; không đọc được thông báo người khác", async () => {
  const before = await notes(c.student);
  const first = before.items[0];
  assert.equal((await api("PATCH", `/notifications/${first.id}/read`, { token: other.token })).status, 404);
  assert.equal((await api("PATCH", `/notifications/${first.id}/read`, { token: c.student.token })).status, 200);
  assert.equal((await notes(c.student)).unread, before.unread - 1);
  assert.equal((await api("POST", "/notifications/read-all", { token: c.student.token })).status, 200);
  assert.equal((await notes(c.student)).unread, 0);
});
