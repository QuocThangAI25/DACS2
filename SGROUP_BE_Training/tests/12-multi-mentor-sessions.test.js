// UC25 Một lớp nhiều mentor · UC26 Thu hồi phiên khi đổi / đặt lại mật khẩu
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, makeClassroom, makeUser, PASSWORD, isoTime, close } from "./helpers.js";

after(close);
let c, mentor2;
const addMentor = (id) => api("PUT", `/classes/${c.classId}/set-mentor`, { token: c.admin.token, body: { mentorId: id } });
const removeMentor = (id) => api("PUT", `/classes/${c.classId}/unassign-mentor`, { token: c.admin.token, body: { mentorId: id } });
const cookieOf = (res) => res.headers.get("set-cookie")?.match(/refreshToken=[^;]+/)?.[0];
const login = async (email, password = PASSWORD) => {
  const res = await api("POST", "/auth/login", { body: { email, password }, raw: true });
  const body = await res.json();
  return { status: res.status, token: body.data?.accessToken, cookie: cookieOf(res) };
};

before(async () => {
  c = await makeClassroom("mm");
  mentor2 = await makeUser("mm-mentor2");
  await api("POST", "/class-members", { token: c.admin.token, body: { classId: c.classId, memberId: mentor2.id } });
});

test("TC-MM-01 Thêm mentor thứ 2: lớp có 2 mentor, gọi lại không trùng", async () => {
  const r = await addMentor(mentor2.id);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.mentor_ids, [c.mentor.id, mentor2.id]);
  assert.deepEqual((await addMentor(mentor2.id)).body.data.mentor_ids, [c.mentor.id, mentor2.id]);
  const list = (await api("GET", "/classes?limit=100", { token: c.admin.token })).body.data;
  assert.deepEqual(list.find((x) => x.id === c.classId).mentor_ids, [c.mentor.id, mentor2.id]);
  // học viên cũng thấy tên các mentor
  const mine = (await api("GET", `/classes/${c.classId}`, { token: c.student.token })).body.data;
  assert.deepEqual(mine.mentors.map((m) => m.id), [c.mentor.id, mentor2.id]);
  assert.ok(mine.mentors.every((m) => typeof m.name === "string" && m.name && !("email" in m)));
});

test("TC-MM-02 Cả 2 mentor đều quản lý được: tạo bài học, chấm bài; cả 2 nhận thông báo bài nộp", async () => {
  assert.equal((await api("POST", "/lessons", { token: mentor2.token, body: { classId: c.classId, title: "Bai cua mentor 2" } })).status, 201);
  const asg = (await api("POST", "/assignments", { token: c.mentor.token, body: { classId: c.classId, title: "Bai 2 mentor", maximumScore: 10, deadline: isoTime(3) } })).body.data;
  // mentor 2 không nhận thông báo "bài tập mới" như học viên
  const n2 = (await api("GET", "/notifications", { token: mentor2.token })).body.data.items;
  assert.ok(!n2.some((n) => n.type === "ASSIGNMENT_NEW" && n.link === `/assignments/${asg.id}`));
  const sub = (await api("POST", "/submissions", { token: c.student.token, body: { assignmentId: asg.id, content: "bai", status: "SUBMITTED" } })).body.data;
  for (const m of [c.mentor, mentor2]) {
    const items = (await api("GET", "/notifications", { token: m.token })).body.data.items;
    assert.ok(items.some((n) => n.type === "SUBMISSION_NEW" && n.link?.includes(asg.id)), "mọi mentor được báo có bài nộp");
  }
  assert.equal((await api("PUT", `/submissions/${sub.id}/review`, { token: mentor2.token, body: { score: 7 } })).status, 200);
});

test("TC-MM-03 Bảng điểm / xếp hạng không tính mentor nào là học viên; không xoá mentor khỏi lớp được", async () => {
  const rows = (await api("GET", `/classes/${c.classId}/gradebook`, { token: mentor2.token })).body.data.rows;
  assert.ok(!rows.some((r) => [c.mentor.id, mentor2.id].includes(r.member.id)));
  const lb = (await api("GET", `/stats/leaderboard?classId=${c.classId}`, { token: c.student.token })).body.data.items;
  assert.ok(!lb.some((r) => [c.mentor.id, mentor2.id].includes(r.id)));
  const members = (await api("GET", `/class-members?classId=${c.classId}&limit=100`, { token: c.admin.token })).body.data;
  const row = members.find((m) => m.member_id === mentor2.id);
  assert.equal((await api("DELETE", `/class-members/${row.id}`, { token: c.admin.token })).status, 400);
});

test("TC-MM-04 Bỏ 1 mentor: người đó mất quyền, mentor còn lại vẫn quản lý; bỏ người không phải mentor → 409", async () => {
  const r = await removeMentor(mentor2.id);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.mentor_ids, [c.mentor.id]);
  assert.equal((await api("POST", "/lessons", { token: mentor2.token, body: { classId: c.classId, title: "Sau khi bo" } })).status, 403);
  assert.equal((await api("POST", "/lessons", { token: c.mentor.token, body: { classId: c.classId, title: "Mentor con lai" } })).status, 201);
  assert.equal((await removeMentor(mentor2.id)).status, 409);
  assert.equal((await api("PUT", `/classes/${c.classId}/set-mentor`, { token: c.mentor.token, body: { mentorId: mentor2.id } })).status, 403, "chỉ Admin thêm mentor");
});

test("TC-SES-01 Đổi mật khẩu: phiên cũ (access + refresh) bị thu hồi, phiên hiện tại nhận token mới", async () => {
  const u = await makeUser("ses-change");
  const other = await login(u.email); // "máy khác"
  const res = await api("PUT", "/users/me/password", { token: u.token, body: { currentPassword: PASSWORD, newPassword: "Moi12345" }, raw: true });
  assert.equal(res.status, 200);
  const fresh = (await res.json()).data.accessToken;
  assert.ok(cookieOf(res), "có refresh cookie mới");
  assert.equal((await api("GET", "/users/me", { token: u.token })).status, 401);
  assert.equal((await api("GET", "/users/me", { token: other.token })).status, 401);
  assert.equal((await api("POST", "/auth/refresh", { cookie: other.cookie })).status, 401);
  assert.equal((await api("GET", "/users/me", { token: fresh })).status, 200);
  assert.equal((await api("POST", "/auth/refresh", { cookie: cookieOf(res) })).status, 200);
});

test("TC-SES-02 Admin đặt lại mật khẩu: phiên cũ bị thu hồi; mật khẩu tạm chỉ được xem hồ sơ + đổi mật khẩu", async () => {
  const admin = await makeUser("ses-admin", "ADMIN");
  const u = await makeUser("ses-reset");
  const temp = (await api("POST", `/users/${u.id}/reset-password`, { token: admin.token })).body.data.temporaryPassword;
  assert.equal((await api("GET", "/users/me", { token: u.token })).status, 401);
  const s = await login(u.email, temp);
  assert.equal(s.status, 200);
  assert.equal((await api("GET", "/users/me", { token: s.token })).status, 200);
  for (const path of ["/classes", "/notifications", "/stats/leaderboard"]) {
    const r = await api("GET", path, { token: s.token });
    assert.equal(r.status, 403, path);
    assert.equal(r.body.message, "You must change your temporary password first");
  }
  const res = await api("PUT", "/users/me/password", { token: s.token, body: { currentPassword: temp, newPassword: "Rieng1234" }, raw: true });
  assert.equal(res.status, 200);
  assert.equal((await api("GET", "/classes", { token: (await res.json()).data.accessToken })).status, 200);
});

test("TC-SES-03 Token cấp trước khi có cơ chế này (không có ver) vẫn dùng được nếu chưa đổi mật khẩu", async () => {
  const { default: jwt } = await import("jsonwebtoken");
  const u = await makeUser("ses-legacy");
  const legacy = jwt.sign({ id: u.id, tokenType: "access" }, process.env.ACCESS_TOKEN_SECRET, { algorithm: "HS256", expiresIn: "5m" });
  assert.equal((await api("GET", "/users/me", { token: legacy })).status, 200);
});
