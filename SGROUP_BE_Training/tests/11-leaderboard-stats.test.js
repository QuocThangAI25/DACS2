// UC23 Bảng xếp hạng XP · UC24 Thống kê cho Admin / Mentor
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, makeClassroom, makeUser, isoTime, sql, close } from "./helpers.js";

after(close);
let c, student2, overdue;
const board = (user, qs = "") => api("GET", `/stats/leaderboard${qs}`, { token: user.token });
const overview = (user, qs = "") => api("GET", `/stats/overview${qs}`, { token: user.token });

before(async () => {
  c = await makeClassroom("lb");
  student2 = await makeUser("lb-student2");
  await api("POST", "/class-members", { token: c.admin.token, body: { classId: c.classId, memberId: student2.id } });
  // student: 2 bài học (100 XP) + bài tập 8/10 (160 XP) = 260 XP; student2: 1 bài học = 50 XP
  const lessons = [];
  for (const title of ["Bai 1", "Bai 2", "Bai 3"]) lessons.push((await api("POST", "/lessons", { token: c.mentor.token, body: { classId: c.classId, title, content: "x" } })).body.data);
  for (const l of lessons.slice(0, 2)) await api("POST", `/lessons/${l.id}/complete`, { token: c.student.token });
  await api("POST", `/lessons/${lessons[0].id}/complete`, { token: student2.token });
  const asg = (await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, title: "Trum 1", maximumScore: 10, deadline: isoTime(3) } })).body.data;
  const sub = (await api("POST", "/submissions", { token: c.student.token, body: { assignmentId: asg.id, content: "bai", status: "SUBMITTED" } })).body.data;
  await api("PUT", `/submissions/${sub.id}/review`, { token: c.mentor.token, body: { score: 8 } });
  overdue = (await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, title: "Trum qua han", maximumScore: 10, deadline: isoTime(2) } })).body.data;
  await sql("UPDATE assignments SET deadline = NOW() - interval '1 day' WHERE id = $1", [overdue.id]);
});

test("TC-LB-01 Xếp hạng lớp: đúng XP, đúng thứ tự, không có mentor, không lộ email", async () => {
  const r = await board(c.student, `?classId=${c.classId}`);
  assert.equal(r.status, 200);
  const { items, me } = r.body.data;
  assert.deepEqual(items.map((x) => [x.rank, x.id, x.xp]), [[1, c.student.id, 260], [2, student2.id, 50]]);
  assert.equal(items[0].lessons, 2);
  assert.equal(items[0].bosses, 1);
  assert.equal(items[0].level, 1);
  assert.ok(!items.some((x) => x.id === c.mentor.id), "mentor không có trong bảng xếp hạng");
  assert.ok(!("email" in items[0]));
  assert.equal(me.rank, 1);
});

test("TC-LB-02 Người ngoài lớp xem xếp hạng lớp → 403; period sai → 400", async () => {
  assert.equal((await board(c.outsider, `?classId=${c.classId}`)).status, 403);
  assert.equal((await board(c.student, "?period=year")).status, 400);
});

test("TC-LB-03 Tuần này: XP cũ hơn 7 ngày không được tính", async () => {
  await sql("UPDATE lesson_progress SET completed_at = NOW() - interval '10 days' WHERE member_id = $1", [student2.id]);
  const week = (await board(c.student, `?classId=${c.classId}&period=week`)).body.data.items;
  assert.equal(week.find((x) => x.id === student2.id).xp, 0);
  const all = (await board(c.student, `?classId=${c.classId}&period=all`)).body.data.items;
  assert.equal(all.find((x) => x.id === student2.id).xp, 50);
});

test("TC-LB-04 Không chọn lớp: gộp các lớp mình tham gia; Admin thấy mọi lớp", async () => {
  const mine = (await board(student2)).body.data;
  assert.ok(mine.items.some((x) => x.id === c.student.id));
  assert.equal(mine.me.id, student2.id);
  const outsider = (await board(c.outsider)).body.data;
  assert.ok(!outsider.items.some((x) => x.id === c.student.id), "không thấy lớp mình không tham gia");
  assert.equal(outsider.me, null);
  assert.ok((await board(c.admin)).body.data.items.some((x) => x.id === c.student.id));
});

test("TC-ST-01 Thống kê chỉ dành cho Admin: học viên / người ngoài / mentor → 403", async () => {
  assert.equal((await overview(c.student)).status, 403);
  assert.equal((await overview(c.outsider, `?classId=${c.classId}`)).status, 403);
  const m = await overview(c.mentor, `?classId=${c.classId}`);
  assert.equal(m.status, 403);
  assert.equal(m.body.message, "Only administrators can view statistics");
  assert.equal((await overview(c.admin)).status, 200);
  assert.equal((await overview(c.admin, `?classId=${c.classId}`)).status, 200);
});

test("TC-ST-02 Số liệu từng bài tập + tổng đúng", async () => {
  const s = (await overview(c.admin, `?classId=${c.classId}`)).body.data;
  assert.equal(s.totals.students, 2);
  assert.equal(s.totals.assignments, 2);
  const first = s.assignments.find((a) => a.title === "Trum 1");
  assert.deepEqual([first.students, first.submitted, first.graded, first.averagePct], [2, 1, 1, 80]);
  assert.equal(s.totals.submissionRate, 25, "1 bài nộp / (2 học viên × 2 bài tập)");
  assert.equal(s.totals.averageScorePct, 80);
});

test("TC-ST-03 Biểu đồ hoạt động đủ số ngày, hôm nay có hoạt động", async () => {
  const s = (await overview(c.admin, `?classId=${c.classId}&days=7`)).body.data;
  assert.equal(s.activity.length, 7);
  const today = s.activity.at(-1);
  assert.ok(today.lessons >= 2 && today.submissions >= 1 && today.reviews >= 1);
});

test("TC-ST-04 Học viên chậm tiến độ: thiếu bài quá hạn / lâu không hoạt động", async () => {
  const s = (await overview(c.admin, `?classId=${c.classId}`)).body.data;
  const s2 = s.atRisk.find((x) => x.id === student2.id);
  assert.ok(s2, "student2 chưa nộp bài quá hạn và 10 ngày không học");
  assert.deepEqual(s2.reasons.sort(), ["INACTIVE", "MISSING"]);
  assert.equal(s2.missing, 1, "chỉ 'Trum qua han' đã quá hạn");
  const s1 = s.atRisk.find((x) => x.id === c.student.id);
  assert.ok(s1 && s1.reasons.includes("MISSING"), "student cũng chưa nộp bài quá hạn");
  assert.ok(!s1.reasons.includes("INACTIVE"));
});
