// UC13 Đổi mật khẩu · UC14 Sửa lớp · UC15 Sắp xếp bài học · UC16 Tài liệu API (Swagger)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { api, makeUser, makeClassroom, isoDate, PASSWORD, close } from "./helpers.js";
import { openapi } from "../src/docs/openapi.js";

after(close);
let c, pwUser;
before(async () => {
  c = await makeClassroom("feat");
  pwUser = await makeUser("feat-pw");
});

// ---------- Đổi mật khẩu ----------
const changePw = (token, currentPassword, newPassword) => api("PUT", "/users/me/password", { token, body: { currentPassword, newPassword } });

test("TC-PW-01 Chưa đăng nhập đổi mật khẩu → 401", async () => {
  assert.equal((await api("PUT", "/users/me/password", { body: { currentPassword: PASSWORD, newPassword: "Moi12345" } })).status, 401);
});

test("TC-PW-02 Sai mật khẩu hiện tại → 400 (không phải 401 để không bị đăng xuất)", async () => {
  const r = await changePw(pwUser.token, "Sai12345", "Moi12345");
  assert.equal(r.status, 400);
  assert.equal(r.body.message, "Current password is incorrect");
});

for (const [name, newPw] of [["ngắn hơn 6 ký tự", "a1"], ["không có số", "abcdefgh"], ["không có chữ", "12345678"], ["trùng mật khẩu cũ", PASSWORD]]) {
  test(`TC-PW-03 Mật khẩu mới không hợp lệ (${name}) → 400`, async () => {
    assert.equal((await changePw(pwUser.token, PASSWORD, newPw)).status, 400);
  });
}

test("TC-PW-04 Đổi mật khẩu đúng → đăng nhập bằng mật khẩu mới được, mật khẩu cũ thì không", async () => {
  assert.equal((await changePw(pwUser.token, PASSWORD, "Moi12345")).status, 200);
  assert.equal((await api("POST", "/auth/login", { body: { email: pwUser.email, password: PASSWORD } })).status, 401);
  assert.equal((await api("POST", "/auth/login", { body: { email: pwUser.email, password: "Moi12345" } })).status, 200);
});

// ---------- Sửa lớp ----------
const patchClass = (token, body, id = c.classId) => api("PATCH", `/classes/${id}`, { token, body });

test("TC-CEDIT-01 Admin sửa tên + mô tả lớp → 200, giữ nguyên mentor", async () => {
  const r = await patchClass(c.admin.token, { name: "Lop da sua", description: "Mo ta moi" });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.name, "Lop da sua");
  assert.equal(r.body.data.description, "Mo ta moi");
  assert.deepEqual(r.body.data.mentor_ids, [c.mentor.id]);
});

test("TC-CEDIT-02 Mentor / học viên sửa lớp → 403", async () => {
  assert.equal((await patchClass(c.mentor.token, { name: "Mentor sua" })).status, 403);
  assert.equal((await patchClass(c.student.token, { name: "HV sua" })).status, 403);
});

test("TC-CEDIT-03 Chỉ sửa ngày kết thúc trước ngày bắt đầu đang lưu → 400", async () => {
  assert.equal((await patchClass(c.admin.token, { endDate: isoDate(-30) })).status, 400);
});

test("TC-CEDIT-04 Sửa đúng 1 ngày, cùng ngày với ngày bắt đầu → 200", async () => {
  const cls = await api("GET", `/classes/${c.classId}`, { token: c.admin.token });
  const start = await patchClass(c.admin.token, { startDate: isoDate(2), endDate: isoDate(20) });
  assert.equal(start.status, 200, JSON.stringify(start.body));
  assert.equal((await patchClass(c.admin.token, { endDate: isoDate(2) })).status, 200);
  void cls;
});

for (const [name, body] of [["rỗng", {}], ["tên trắng", { name: "   " }], ["gửi mentorId", { mentorId: "00000000-0000-4000-8000-000000000000" }], ["ngày sai", { startDate: "abc" }]]) {
  test(`TC-CEDIT-05 Sửa lớp sai dữ liệu (${name}) → 400`, async () => {
    assert.equal((await patchClass(c.admin.token, body)).status, 400);
  });
}

test("TC-CEDIT-06 Sửa lớp không tồn tại → 404", async () => {
  assert.equal((await patchClass(c.admin.token, { name: "X" }, "00000000-0000-4000-8000-000000000000")).status, 404);
});

// ---------- Sắp xếp bài học ----------
let L;
const listOrder = async (token = c.student.token) =>
  (await api("GET", `/lessons?classId=${c.classId}&sortBy=position&order=ASC`, { token })).body.data.map((l) => l.id);

test("TC-ORD-01 Bài mới tạo tự xếp cuối, position tăng dần", async () => {
  L = [];
  for (const t of ["Bai A", "Bai B", "Bai C"]) L.push((await api("POST", "/lessons", { token: c.mentor.token, body: { classId: c.classId, title: t } })).body.data);
  assert.deepEqual(L.map((l) => l.position), [1, 2, 3]);
  assert.deepEqual(await listOrder(), L.map((l) => l.id));
});

test("TC-ORD-02 Mentor sắp xếp lại C, A, B → học viên thấy đúng thứ tự mới", async () => {
  const ids = [L[2].id, L[0].id, L[1].id];
  const r = await api("PUT", "/lessons/reorder", { token: c.mentor.token, body: { classId: c.classId, lessonIds: ids } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.map((l) => l.id), ids);
  assert.deepEqual(await listOrder(), ids);
});

test("TC-ORD-03 Học viên / người ngoài sắp xếp → 403", async () => {
  const body = { classId: c.classId, lessonIds: L.map((l) => l.id) };
  assert.equal((await api("PUT", "/lessons/reorder", { token: c.student.token, body })).status, 403);
  assert.equal((await api("PUT", "/lessons/reorder", { token: c.outsider.token, body })).status, 403);
});

for (const [name, pick] of [
  ["thiếu 1 bài", () => [L[0].id, L[1].id]],
  ["trùng bài", () => [L[0].id, L[0].id, L[1].id]],
  ["bài của lớp khác / không tồn tại", () => [L[0].id, L[1].id, "00000000-0000-4000-8000-000000000000"]],
  ["mảng rỗng", () => []],
  ["id sai định dạng", () => [L[0].id, L[1].id, "abc"]],
]) {
  test(`TC-ORD-04 Danh sách sắp xếp sai (${name}) → 400, thứ tự cũ giữ nguyên`, async () => {
    const before = await listOrder();
    assert.equal((await api("PUT", "/lessons/reorder", { token: c.mentor.token, body: { classId: c.classId, lessonIds: pick() } })).status, 400);
    assert.deepEqual(await listOrder(), before);
  });
}

test("TC-ORD-05 Xoá 1 bài rồi sắp xếp phần còn lại → 200; bài mới vẫn xếp cuối", async () => {
  await api("DELETE", `/lessons/${L[1].id}`, { token: c.mentor.token });
  const ids = [L[0].id, L[2].id];
  assert.equal((await api("PUT", "/lessons/reorder", { token: c.mentor.token, body: { classId: c.classId, lessonIds: ids } })).status, 200);
  const d = (await api("POST", "/lessons", { token: c.mentor.token, body: { classId: c.classId, title: "Bai D" } })).body.data;
  assert.deepEqual(await listOrder(), [...ids, d.id]);
});

// ---------- Swagger ----------
test("TC-DOC-01 /api-docs mở được, /api-docs.json là OpenAPI 3", async () => {
  const page = await api("GET", "/api-docs/");
  assert.equal(page.status, 200);
  assert.match(String(page.body), /swagger-ui/i);
  const json = await api("GET", "/api-docs.json");
  assert.equal(json.status, 200);
  assert.match(json.body.openapi, /^3\./);
});

test("TC-DOC-02 Mọi route của backend đều có trong tài liệu Swagger", async () => {
  // Đọc tiền tố từ route.js (router.use("/auth", auth)...) rồi nạp từng file route
  const { readFile } = await import("node:fs/promises");
  const main = await readFile(new URL("../src/routes/route.js", import.meta.url), "utf8");
  const files = Object.fromEntries([...main.matchAll(/import (\w+) from "\.\/([\w.]+)";/g)].map((m) => [m[1], m[2]]));
  const routes = [];
  for (const [, prefix, name] of main.matchAll(/router\.use\("([^"]+)", (\w+)\)/g)) {
    const sub = (await import(`../src/routes/${files[name]}`)).default;
    for (const layer of sub.stack) if (layer.route) for (const m of Object.keys(layer.route.methods)) {
      routes.push([m, (prefix + (layer.route.path === "/" ? "" : layer.route.path)).replace(/:(\w+)/g, "{$1}")]);
    }
  }
  assert.ok(routes.length > 30, `chỉ tìm thấy ${routes.length} route`);
  assert.deepEqual(routes.filter(([m, p]) => !openapi.paths[p]?.[m]), [], "route chưa có trong Swagger");
});
