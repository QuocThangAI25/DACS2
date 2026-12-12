// Tài liệu OpenAPI 3 cho toàn bộ API – hiển thị tại /api-docs (Swagger UI), bản JSON tại /api-docs.json
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const ok = (schema, description = "Thành công") => ({ description, content: { "application/json": { schema: { allOf: [ref("Success"), { type: "object", properties: { data: schema } }] } } } });
const list = (name) => ok({ type: "array", items: ref(name) });
const err = (description) => ({ description, content: { "application/json": { schema: ref("Error") } } });
const E = {
  400: err("Dữ liệu không hợp lệ"),
  401: err("Chưa đăng nhập / token hết hạn"),
  403: err("Không có quyền"),
  404: err("Không tìm thấy"),
  409: err("Xung đột (trùng dữ liệu / dữ liệu đã bị thay đổi)"),
};
const pick = (...codes) => Object.fromEntries(codes.map((c) => [c, E[c]]));
const idParam = (name = "id") => ({ name, in: "path", required: true, schema: { type: "string", format: "uuid" } });
const q = (name, description, schema = { type: "string", format: "uuid" }) => ({ name, in: "query", schema, description });
const paging = [
  q("page", "Trang (bắt đầu từ 1)", { type: "integer", minimum: 1 }),
  q("limit", "Số dòng mỗi trang (tối đa 100)", { type: "integer", minimum: 1, maximum: 100 }),
  q("sortBy", "Cột sắp xếp", { type: "string" }),
  q("order", "Chiều sắp xếp", { type: "string", enum: ["ASC", "DESC"] }),
];
const body = (schema, required = true) => ({ required, content: { "application/json": { schema } } });
const obj = (properties, required = []) => ({ type: "object", properties, required });
const S = { type: "string" };
const uuid = { type: "string", format: "uuid" };
const date = { type: "string", format: "date", example: "2026-12-31" };
const dateTime = { type: "string", format: "date-time" };
const attachments = { type: "array", maxItems: 5, items: ref("Attachment") };

const op = (tag, summary, extra = {}) => ({ tags: [tag], summary, ...extra });

const paths = {
  // ---------- Auth ----------
  "/auth/register": { post: op("Auth", "Đăng ký tài khoản (vai trò MEMBER)", {
    security: [],
    requestBody: body(obj({ name: { type: "string", minLength: 2, maxLength: 50 }, email: { type: "string", format: "email" }, password: { type: "string", minLength: 6, description: "Có cả chữ và số" } }, ["name", "email", "password"])),
    responses: { 201: ok(ref("User"), "Đã tạo – gửi email xác nhận (link 24 giờ); chưa xác nhận thì chưa đăng nhập được"), ...pick(400, 409) },
  }) },
  "/auth/verify-email": { post: op("Auth", "Xác nhận email bằng link trong email (dùng 1 lần, hết hạn sau 24 giờ)", {
    security: [],
    requestBody: body(obj({ token: { type: "string", description: "64 ký tự hex trong link" } }, ["token"])),
    responses: { 200: { description: "Đã xác nhận" }, 400: err("Link sai, đã dùng hoặc hết hạn") },
  }) },
  "/auth/verification-status": { get: op("Auth", "Màn hình chờ hỏi định kỳ: email đã được xác nhận chưa (vé lấy từ đăng ký hoặc từ lỗi 403 khi đăng nhập)", {
    security: [],
    parameters: [{ ...q("ticket", "verificationTicket", { type: "string" }), required: true }],
    responses: { 200: ok(obj({ verified: { type: "boolean" } })), 400: err("Vé sai hoặc hết hạn (24 giờ)") },
  }) },
  "/auth/resend-verification": { post: op("Auth", "Gửi lại email xác nhận (tối đa 5 lần / 15 phút). Luôn trả 200", {
    security: [],
    requestBody: body(obj({ email: { type: "string", format: "email" } }, ["email"])),
    responses: { 200: { description: "Nếu tài khoản chưa xác nhận thì đã gửi email mới" }, 400: E[400], 429: err("Gửi quá nhiều lần") },
  }) },
  "/auth/login": { post: op("Auth", "Đăng nhập – trả accessToken, refreshToken nằm trong cookie HttpOnly", {
    security: [],
    requestBody: body(obj({ email: { type: "string", format: "email" }, password: S }, ["email", "password"])),
    responses: { 200: ok(obj({ accessToken: S })), ...pick(400, 401), 403: err("Email chưa được xác nhận") },
  }) },
  "/auth/refresh": { post: op("Auth", "Lấy accessToken mới bằng cookie refreshToken", { security: [], responses: { 200: ok(obj({ accessToken: S })), ...pick(400, 401) } }) },
  "/auth/forgot-password": { post: op("Auth", "Quên mật khẩu: gửi link đặt lại qua email (tối đa 5 lần / 15 phút). Luôn trả 200 dù email có tồn tại hay không", {
    security: [],
    requestBody: body(obj({ email: { type: "string", format: "email" } }, ["email"])),
    responses: { 200: { description: "Nếu email đã đăng ký thì link đã được gửi" }, 400: E[400], 429: err("Gửi quá nhiều lần") },
  }) },
  "/auth/reset-password": {
    get: op("Auth", "Kiểm tra link đặt lại mật khẩu còn dùng được không", {
      security: [], parameters: [q("token", "Mã trong link email (64 ký tự hex)", { type: "string" })],
      responses: { 200: { description: "Link hợp lệ" }, 400: err("Link sai, đã dùng hoặc hết hạn (15 phút)") },
    }),
    post: op("Auth", "Đặt mật khẩu mới bằng link trong email (link chỉ dùng 1 lần)", {
      security: [],
      requestBody: body(obj({ token: S, newPassword: { type: "string", minLength: 6, description: "Có cả chữ và số" } }, ["token", "newPassword"])),
      responses: { 200: { description: "Đã đặt mật khẩu mới" }, 400: err("Link sai / hết hạn / mật khẩu không hợp lệ") },
    }),
  },
  "/auth/logout": { post: op("Auth", "Đăng xuất (xoá cookie)", { security: [], responses: { 204: { description: "Đã đăng xuất" } } }) },

  // ---------- Users ----------
  "/auth/me": { get: op("Auth", "Người đang đăng nhập (giống GET /users/me)", { responses: { 200: ok(ref("User")), ...pick(401) } }) },
  "/users/me": { get: op("Users", "Hồ sơ của tôi (kèm danh sách quyền)", { responses: { 200: ok(ref("User")), ...pick(401) } }) },
  "/users/directory": { get: op("Users", "Danh bạ: những người học chung lớp với tôi (bạn cùng lớp + mentor; Admin: tất cả). Email chỉ có với Admin / mentor của lớp người đó và với chính mình", {
    responses: { 200: ok({ type: "array", items: obj({ id: uuid, name: S, avt_url: S, email: { ...S, description: "Có thể không có" } }) }), ...pick(401) },
  }) },
  "/users/me/password": { put: op("Users", "Đổi mật khẩu (tối đa 10 lần / 15 phút). Mọi phiên đăng nhập khác bị thu hồi; phiên hiện tại nhận accessToken + refresh cookie mới", {
    requestBody: body(obj({ currentPassword: S, newPassword: { type: "string", minLength: 6, description: "Có cả chữ và số, khác mật khẩu cũ" } }, ["currentPassword", "newPassword"])),
    responses: { 200: ok(obj({ accessToken: S })), 400: err("Sai mật khẩu hiện tại / mật khẩu mới không hợp lệ"), ...pick(401), 429: err("Thử quá nhiều lần") },
  }) },
  "/users/avatar": { post: op("Users", "Đổi ảnh đại diện (ảnh ≤ 10MB, lưu trên Cloudflare R2)", {
    requestBody: { required: true, content: { "multipart/form-data": { schema: obj({ file: { type: "string", format: "binary" } }, ["file"]) } } },
    responses: { 200: ok(ref("User")), ...pick(400, 401) },
  }) },
  "/users": {
    get: op("Users", "Danh sách người dùng (Admin)", { parameters: paging, responses: { 200: list("User"), ...pick(401, 403) } }),
    post: op("Users", "Admin tạo tài khoản thành viên (role MEMBER). Không gửi email; trả mật khẩu tạm một lần, người dùng phải đổi ở lần đăng nhập đầu", {
      requestBody: body(obj({ name: { type: "string", minLength: 2, maxLength: 50 }, email: { type: "string", format: "email" } }, ["name", "email"])),
      responses: { 201: ok(obj({ id: uuid, name: S, email: S, role: S, temporaryPassword: S })), 400: err("Thiếu / sai tên hoặc email"), 409: err("Email đã tồn tại"), ...pick(401, 403) },
    }),
  },
  "/users/{id}/reset-password": { post: op("Users", "Admin tạo mật khẩu tạm cho người dùng (người đó phải đổi ở lần đăng nhập sau)", {
    parameters: [idParam()],
    responses: { 200: ok(obj({ temporaryPassword: S })), 400: err("Không tự đặt lại cho chính mình"), ...pick(403, 404) },
  }) },
  "/users/{id}/verify-email": { post: op("Users", "Admin xác nhận email thủ công", {
    parameters: [idParam()],
    responses: { 200: ok(obj({ id: uuid, email_verified_at: dateTime })), ...pick(403, 404) },
  }) },
  "/users/{id}": {
    parameters: [idParam()],
    get: op("Users", "Xem người dùng (chính mình hoặc Admin)", { responses: { 200: ok(ref("User")), ...pick(400, 403, 404) } }),
    put: op("Users", "Sửa hồ sơ (không đổi được role / mật khẩu ở đây)", {
      requestBody: body(obj({ name: S, email: { type: "string", format: "email" }, phone: S, dob: date })),
      responses: { 200: ok(ref("User")), ...pick(400, 403, 404, 409) },
    }),
    delete: op("Users", "Xoá người dùng (Admin, xoá mềm)", { responses: { 204: { description: "Đã xoá" }, ...pick(400, 403, 404) } }),
  },

  // ---------- Classes ----------
  "/classes": {
    get: op("Classes", "Danh sách lớp (Admin thấy tất cả, người khác thấy lớp mình tham gia)", { parameters: paging, responses: { 200: list("Class") } }),
    post: op("Classes", "Tạo lớp (Admin)", {
      requestBody: body(obj({ name: S, description: S, startDate: date, endDate: date }, ["name"])),
      responses: { 201: ok(ref("Class"), "Đã tạo"), ...pick(400, 403) },
    }),
  },
  "/classes/{id}": {
    parameters: [idParam()],
    get: op("Classes", "Chi tiết lớp (thành viên lớp hoặc Admin)", { responses: { 200: ok(ref("Class")), ...pick(400, 403, 404) } }),
    patch: op("Classes", "Sửa thông tin lớp (Admin) – gửi trường nào sửa trường đó", {
      requestBody: body(obj({ name: S, description: S, startDate: date, endDate: date })),
      responses: { 200: ok(ref("Class")), ...pick(400, 403, 404) },
    }),
    delete: op("Classes", "Xoá lớp", { responses: { 204: { description: "Đã xoá" }, ...pick(403, 404) } }),
  },
  "/classes/{id}/set-mentor": { put: op("Classes", "Thêm 1 mentor cho lớp (Admin; một lớp có thể có nhiều mentor; người đó phải là thành viên lớp; đã là mentor thì không đổi gì)", {
    parameters: [idParam()], requestBody: body(obj({ mentorId: uuid }, ["mentorId"])),
    responses: { 200: ok(ref("Class")), ...pick(400, 403, 404) },
  }) },
  "/classes/{id}/unassign-mentor": { put: op("Classes", "Bỏ 1 mentor khỏi lớp (Admin; 409 nếu người này không phải mentor)", {
    parameters: [idParam()], requestBody: body(obj({ mentorId: uuid }, ["mentorId"])),
    responses: { 200: ok(ref("Class")), ...pick(400, 403, 404, 409) },
  }) },
  "/classes/{id}/gradebook": { get: op("Gradebook", "Bảng điểm lớp: học viên × bài tập (Admin, mentor của lớp)", {
    parameters: [idParam()],
    responses: { 200: ok(obj({ classroom: obj({ id: uuid, name: S }), assignments: { type: "array", items: obj({ id: uuid, title: S, deadline: dateTime, maximum_score: { type: "number" } }) }, rows: { type: "array", items: obj({ member: obj({ id: uuid, name: S, email: S }), cells: { type: "array", items: obj({ assignmentId: uuid, submissionId: uuid, status: { type: "string", enum: ["NONE", "MISSING", "DRAFT", "SUBMITTED", "RETURNED", "REVIEWED"] }, score: { type: "number", nullable: true }, late: { type: "boolean" }, attempts: { type: "integer" } }) }, total: { type: "number" }, percent: { type: "number" } }) }, stats: { type: "array", items: obj({ assignmentId: uuid, submitted: { type: "integer" }, graded: { type: "integer" }, average: { type: "number", nullable: true } }) }, maxTotal: { type: "number" } })), ...pick(403, 404) },
  }) },
  "/classes/{id}/gradebook/export": { get: op("Gradebook", "Tải bảng điểm dạng Excel (.xlsx)", {
    parameters: [idParam()],
    responses: { 200: { description: "File Excel", content: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { schema: { type: "string", format: "binary" } } } }, ...pick(403, 404) },
  }) },
  "/classes/{id}/progress": { get: op("Progress", "Tiến độ học của 1 thành viên trong lớp", {
    parameters: [idParam(), q("memberId", "Bỏ trống = chính mình; mentor/Admin xem được người khác")],
    responses: { 200: ok(obj({ totalLessons: { type: "integer" }, completedLessons: { type: "integer" }, progress: { type: "integer", description: "%" } })), ...pick(403, 404) },
  }) },

  // ---------- Class members ----------
  "/class-members": {
    get: op("Class members", "Danh sách thành viên", { parameters: [q("classId", "Lọc theo lớp"), ...paging], responses: { 200: list("ClassMember"), ...pick(403) } }),
    post: op("Class members", "Thêm thành viên (chỉ Admin). Gửi memberId HOẶC email đăng ký", {
      requestBody: body(obj({ classId: uuid, memberId: uuid, email: S, joinAt: date }, ["classId"])),
      responses: { 201: ok(ref("ClassMember"), "Đã thêm"), 400: err("Thiếu / gửi cả memberId và email, email sai định dạng, người dùng không phải MEMBER"), ...pick(403), 404: err("Email chưa đăng ký tài khoản"), ...pick(409) },
    }),
  },
  "/class-members/{id}": {
    parameters: [idParam()],
    get: op("Class members", "Xem 1 dòng thành viên", { responses: { 200: ok(ref("ClassMember")), ...pick(403, 404) } }),
    delete: op("Class members", "Xoá thành viên khỏi lớp (chỉ Admin; không xoá được mentor đang phụ trách)", { responses: { 204: { description: "Đã xoá" }, ...pick(400, 403, 404) } }),
  },

  // ---------- Lessons ----------
  "/lessons": {
    get: op("Lessons", "Danh sách bài học (sortBy=position để theo thứ tự mentor sắp)", { parameters: [q("classId", "Lọc theo lớp"), ...paging], responses: { 200: list("Lesson"), ...pick(403) } }),
    post: op("Lessons", "Tạo bài học (mentor của lớp / Admin) – tự xếp cuối lớp", {
      requestBody: body(obj({ classId: uuid, title: { type: "string", minLength: 2, maxLength: 255 }, content: S, attachments }, ["classId", "title"])),
      responses: { 201: ok(ref("Lesson"), "Đã tạo"), ...pick(400, 403) },
    }),
  },
  "/lessons/reorder": { put: op("Lessons", "Sắp xếp lại bài học của lớp (gửi đủ mọi bài, mỗi bài 1 lần)", {
    requestBody: body(obj({ classId: uuid, lessonIds: { type: "array", items: uuid, description: "Thứ tự mới, phần tử đầu là bài 1" } }, ["classId", "lessonIds"])),
    responses: { 200: list("Lesson"), ...pick(400, 403, 404) },
  }) },
  "/lessons/{id}": {
    parameters: [idParam()],
    get: op("Lessons", "Chi tiết bài học", { responses: { 200: ok(ref("Lesson")), ...pick(403, 404) } }),
    put: op("Lessons", "Sửa bài học", { requestBody: body(obj({ title: S, content: S, attachments })), responses: { 200: ok(ref("Lesson")), ...pick(400, 403, 404) } }),
    delete: op("Lessons", "Xoá bài học", { responses: { 204: { description: "Đã xoá" }, ...pick(403, 404) } }),
  },
  "/lessons/{id}/complete": {
    parameters: [idParam()],
    post: op("Progress", "Đánh dấu đã học xong", { responses: { 201: { description: "Đã đánh dấu" }, ...pick(403, 404, 409) } }),
    delete: op("Progress", "Bỏ đánh dấu đã học", { responses: { 200: { description: "Đã bỏ" }, ...pick(403, 404) } }),
  },
  "/lesson-progress": { get: op("Progress", "Danh sách bản ghi tiến độ", { parameters: [q("lessonId", "Lọc theo bài"), q("memberId", "Lọc theo người"), ...paging], responses: { 200: { description: "Danh sách" } } }) },
  "/lesson-progress/{id}": {
    parameters: [idParam()],
    get: op("Progress", "Xem 1 bản ghi tiến độ", { responses: { 200: { description: "OK" }, ...pick(403, 404) } }),
    delete: op("Progress", "Xoá 1 bản ghi tiến độ", { responses: { 204: { description: "Đã xoá" }, ...pick(403, 404) } }),
  },

  // ---------- Assignments ----------
  "/assignments": {
    get: op("Assignments", "Danh sách bài tập", { parameters: [q("classId", "Lọc theo lớp"), ...paging], responses: { 200: list("Assignment"), ...pick(403) } }),
    post: op("Assignments", "Tạo bài tập (mentor của lớp / Admin)", {
      requestBody: body(obj({ classId: uuid, title: S, description: S, deadline: dateTime, maximumScore: { type: "number", minimum: 0.01 }, imageUrl: { type: "string", description: "Link http(s) hoặc key file đã upload" } }, ["classId", "title", "maximumScore"])),
      responses: { 201: ok(ref("Assignment"), "Đã tạo"), ...pick(400, 403) },
    }),
  },
  "/assignments/{id}": {
    parameters: [idParam()],
    get: op("Assignments", "Chi tiết bài tập", { responses: { 200: ok(ref("Assignment")), ...pick(403, 404) } }),
    put: op("Assignments", "Sửa bài tập (không hạ điểm tối đa dưới điểm đã chấm)", {
      requestBody: body(obj({ title: S, description: S, deadline: dateTime, maximumScore: { type: "number" }, imageUrl: S })),
      responses: { 200: ok(ref("Assignment")), ...pick(400, 403, 404) },
    }),
    delete: op("Assignments", "Xoá bài tập", { responses: { 204: { description: "Đã xoá" }, ...pick(403, 404) } }),
  },

  // ---------- Submissions ----------
  "/submissions": {
    get: op("Submissions", "Danh sách bài nộp (học viên chỉ thấy bài mình, mentor thấy cả lớp)", { parameters: [q("assignmentId", "Lọc theo bài tập"), q("memberId", "Lọc theo học viên"), ...paging], responses: { 200: list("Submission") } }),
    post: op("Submissions", "Tạo bài nộp / nháp", {
      requestBody: body(obj({ assignmentId: uuid, content: S, repositoryUrl: S, attachments, status: { type: "string", enum: ["DRAFT", "SUBMITTED"] } }, ["assignmentId"])),
      responses: { 201: ok(ref("Submission"), "Đã tạo"), ...pick(400, 403, 404) },
    }),
  },
  "/submissions/{id}": {
    parameters: [idParam()],
    get: op("Submissions", "Xem bài nộp (chủ bài, mentor lớp, Admin)", { responses: { 200: ok(ref("Submission")), ...pick(403, 404) } }),
    put: op("Submissions", "Sửa / nộp bài (gửi kèm version để chống ghi đè)", {
      requestBody: body(obj({ content: S, repositoryUrl: S, attachments, status: { type: "string", enum: ["DRAFT", "SUBMITTED"] }, version: { type: "integer" } })),
      responses: { 200: ok(ref("Submission")), ...pick(400, 403, 404, 409) },
    }),
    delete: op("Submissions", "Xoá bài nộp (chưa chấm)", { responses: { 204: { description: "Đã xoá" }, ...pick(400, 403, 404) } }),
  },
  "/submissions/{id}/review": { put: op("Submissions", "Chấm bài (mentor của lớp)", {
    parameters: [idParam()],
    requestBody: body(obj({ score: { type: "number", minimum: 0 }, feedback: S }, ["score"])),
    responses: { 200: ok(ref("Submission")), ...pick(400, 403, 404, 409) },
  }) },
  "/submissions/{id}/return": { put: op("Submissions", "Trả bài để học viên sửa lại (mentor của lớp, bắt buộc có nhận xét). Bài được nộp lại cả khi đã qua hạn", {
    parameters: [idParam()],
    requestBody: body(obj({ feedback: { type: "string", description: "Cần sửa gì" } }, ["feedback"])),
    responses: { 200: ok(ref("Submission")), ...pick(400, 403, 404, 409) },
  }) },
  "/submissions/{id}/attempts": { get: op("Submissions", "Lịch sử các lần nộp: mỗi lần mentor chấm hoặc trả bài (mới nhất trước)", {
    parameters: [idParam()],
    responses: { 200: ok({ type: "array", items: obj({ attempt_no: { type: "integer" }, content: S, repository_url: S, attachments, submitted_at: dateTime, outcome: { type: "string", enum: ["REVIEWED", "RETURNED"] }, score: { type: "number", nullable: true }, feedback: S, reviewer_name: S, reviewed_at: dateTime }) }), ...pick(403, 404) },
  }) },

  // ---------- Stats ----------
  "/stats/leaderboard": { get: op("Stats", "Bảng xếp hạng XP (50 XP / bài học xong + điểm/tối đa × 200 XP / bài tập được chấm). Không trả email", {
    parameters: [
      q("classId", "1 lớp mình tham gia; bỏ trống = gộp mọi lớp mình tham gia (Admin: mọi lớp)"),
      q("period", "all = toàn thời gian, week = 7 ngày, month = 30 ngày", { type: "string", enum: ["all", "week", "month"], default: "all" }),
      q("limit", "Số dòng (1–100, mặc định 50)", { type: "integer" }),
    ],
    responses: { 200: ok(obj({ period: S, total: { type: "integer" }, items: { type: "array", items: ref("LeaderboardRow") }, me: { ...ref("LeaderboardRow"), nullable: true, description: "Hạng của tôi (kể cả ngoài top); null nếu tôi không phải học viên" } })), ...pick(400, 403) },
  }) },
  "/stats/overview": { get: op("Stats", "Thống kê (chỉ Admin): số tổng, từng bài tập, hoạt động theo ngày, học viên chậm tiến độ", {
    parameters: [q("classId", "1 lớp mình quản lý; bỏ trống = mọi lớp mình quản lý (Admin: mọi lớp)"), q("days", "Số ngày của biểu đồ hoạt động (7–60, mặc định 14)", { type: "integer" })],
    responses: { 200: ok(obj({
      classCount: { type: "integer" },
      totals: obj({ students: { type: "integer" }, assignments: { type: "integer" }, submissionRate: { type: "number", nullable: true, description: "%" }, pending: { type: "integer" }, averageScorePct: { type: "number", nullable: true }, averageProgress: { type: "number", nullable: true }, atRisk: { type: "integer" } }),
      assignments: { type: "array", items: obj({ id: uuid, title: S, classId: uuid, className: S, deadline: dateTime, maximumScore: { type: "number" }, students: { type: "integer" }, submitted: { type: "integer" }, pending: { type: "integer" }, graded: { type: "integer" }, averagePct: { type: "number", nullable: true } }) },
      activity: { type: "array", items: obj({ day: { type: "string", format: "date" }, lessons: { type: "integer" }, submissions: { type: "integer" }, reviews: { type: "integer" } }) },
      atRisk: { type: "array", items: obj({ classId: uuid, className: S, id: uuid, name: S, email: S, progress: { type: "number", nullable: true }, missing: { type: "integer", description: "Bài quá hạn chưa nộp" }, lastActive: dateTime, inactiveDays: { type: "integer", nullable: true }, reasons: { type: "array", items: { type: "string", enum: ["MISSING", "INACTIVE"] } } }) },
    })), ...pick(403, 404) },
  }) },

  // ---------- Notifications ----------
  "/notifications": { get: op("Notifications", "30 thông báo mới nhất của tôi + số chưa đọc", {
    responses: { 200: ok(obj({ unread: { type: "integer" }, items: { type: "array", items: obj({ id: uuid, type: { type: "string", enum: ["ASSIGNMENT_NEW", "SUBMISSION_NEW", "SUBMISSION_REVIEWED", "SUBMISSION_RETURNED", "DEADLINE_SOON"] }, title: S, body: S, link: { type: "string", example: "/assignments/<id>" }, read_at: { ...dateTime, nullable: true }, created_at: dateTime }) } })) },
  }) },
  "/notifications/read-all": { post: op("Notifications", "Đánh dấu tất cả đã đọc", { responses: { 200: ok(obj({ updated: { type: "integer" } })) } }) },
  "/notifications/{id}/read": { patch: op("Notifications", "Đánh dấu 1 thông báo đã đọc (chỉ thông báo của mình)", {
    parameters: [idParam()],
    responses: { 200: ok(obj({ id: uuid, read_at: dateTime })), 404: E[404] },
  }) },

  // ---------- Upload ----------
  "/upload": { post: op("Upload", "Upload 1 file (≤ 10MB) lên Cloudflare R2", {
    requestBody: { required: true, content: { "multipart/form-data": { schema: obj({ file: { type: "string", format: "binary" } }, ["file"]) } } },
    responses: { 201: ok(ref("UploadedFile"), "Đã upload"), 400: E[400], 413: err("File quá 10MB"), 503: err("R2 chưa cấu hình / không kết nối được") },
  }) },
  "/upload/multiple": { post: op("Upload", "Upload 1–5 file (mỗi file ≤ 10MB)", {
    requestBody: { required: true, content: { "multipart/form-data": { schema: obj({ files: { type: "array", items: { type: "string", format: "binary" }, maxItems: 5 } }, ["files"]) } } },
    responses: { 201: ok(obj({ count: { type: "integer" }, files: { type: "array", items: ref("UploadedFile") } }), "Đã upload"), 400: E[400], 413: err("File quá 10MB") },
  }) },
  "/upload/url": { post: op("Upload", "Xin link tạm (1 giờ) để xem/tải file – backend kiểm tra quyền", {
    requestBody: body(obj({ key: { type: "string", example: "uploads/<userId>/<uuid>.pdf" }, downloadName: { type: "string", description: "Có thì trình duyệt tải về với tên này" } }, ["key"])),
    responses: { 200: ok(obj({ key: S, url: S, expiresIn: { type: "integer" } })), ...pick(400, 403) },
  }) },
};

// PATCH là bí danh của PUT cho bài nộp và chấm bài
for (const p of ["/submissions/{id}", "/submissions/{id}/review"]) paths[p].patch = { ...paths[p].put, summary: `${paths[p].put.summary} (giống PUT)` };

const schemas = {
  Success: obj({ success: { type: "boolean", example: true }, message: S }),
  Error: obj({ success: { type: "boolean", example: false }, message: S, errors: { type: "array", items: {} } }),
  Attachment: obj({ key: S, name: S, size: { type: "integer" }, type: S }, ["key", "name", "size"]),
  UploadedFile: obj({ key: S, fileName: S, url: S }),
  User: obj({ id: uuid, name: S, email: S, role: { type: "string", enum: ["ADMIN", "MEMBER"] }, phone: S, dob: date, avt_url: S, must_change_password: { type: "boolean", description: "TRUE: đang dùng mật khẩu tạm, phải đổi" }, email_verified_at: { ...dateTime, nullable: true, description: "null = chưa xác nhận email" }, permissions: { type: "array", items: S } }),
  Class: obj({ id: uuid, name: S, description: S, start_date: date, end_date: date, mentor_ids: { type: "array", items: uuid, description: "Các mentor của lớp" }, mentors: { type: "array", items: obj({ id: uuid, name: S }) }, created_at: dateTime, updated_at: dateTime }),
  ClassMember: obj({ id: uuid, class_id: uuid, member_id: uuid, join_at: dateTime }),
  Lesson: obj({ id: uuid, class_id: uuid, title: S, content: S, position: { type: "integer" }, attachments, created_by: uuid, created_at: dateTime, updated_at: dateTime }),
  Assignment: obj({ id: uuid, class_id: uuid, title: S, description: S, deadline: dateTime, maximum_score: { type: "number" }, image_url: S, created_by: uuid }),
  LeaderboardRow: obj({ rank: { type: "integer" }, id: uuid, name: S, avt_url: S, xp: { type: "integer" }, level: { type: "integer" }, lessons: { type: "integer" }, bosses: { type: "integer" } }),
  Submission: obj({ id: uuid, assignment_id: uuid, member_id: uuid, content: S, repository_url: S, attachments, status: { type: "string", enum: ["DRAFT", "SUBMITTED", "RETURNED", "REVIEWED"] }, score: { type: "number" }, feedback: S, version: { type: "integer" }, submitted_at: dateTime, reviewed_by: uuid, reviewed_at: dateTime }),
};

export const openapi = {
  openapi: "3.0.3",
  info: {
    title: "S-Group Learning Platform API",
    version: "1.0.0",
    description: "Đăng nhập ở **POST /auth/login**, copy `accessToken` rồi bấm **Authorize** để thử các API cần đăng nhập.\n\nMọi response có dạng `{ success, message, data }`.",
  },
  servers: [{ url: "/", description: "Gọi thẳng backend" }, { url: "/api", description: "Qua proxy của frontend" }],
  security: [{ bearerAuth: [] }],
  tags: ["Auth", "Users", "Classes", "Class members", "Lessons", "Progress", "Assignments", "Submissions", "Gradebook", "Stats", "Notifications", "Upload"].map((name) => ({ name })),
  components: { securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } }, schemas },
  paths,
};
