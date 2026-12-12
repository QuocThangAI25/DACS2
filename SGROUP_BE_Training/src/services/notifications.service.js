import * as repository from "../repository/notifications.repository.js";
import * as classes from "../repository/classes.repository.js";
import { serviceAction, validateId, requireRecord } from "../utils/serviceHelper.js";
import { sendMail } from "../utils/mailer.js";

const appUrl = () => (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
const escapeHtml = (s) => String(s).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);

/**
 * Gửi thông báo. KHÔNG bao giờ làm hỏng thao tác chính: lỗi chỉ ghi log.
 * Email kèm theo chỉ gửi khi .env có NOTIFY_EMAIL=true (mặc định tắt để không spam hộp thư).
 */
const notify = async (userIds, payload) => {
  try {
    const ids = [...new Set(userIds.filter(Boolean).map(String))];
    const created = await repository.createMany(ids, payload);
    if (created.length && process.env.NOTIFY_EMAIL === "true") {
      const people = await repository.findEmails(created.map((n) => n.user_id));
      const link = payload.link ? `${appUrl()}${payload.link}` : appUrl();
      await Promise.allSettled(people.map((p) => sendMail({
        to: p.email,
        subject: `[SGroup] ${payload.title}`,
        text: `Xin chào ${p.name},\n\n${payload.title}\n${payload.body ?? ""}\n\nXem chi tiết: ${link}`,
        html: `<p>Xin chào <b>${escapeHtml(p.name)}</b>,</p><p><b>${escapeHtml(payload.title)}</b></p>${payload.body ? `<p>${escapeHtml(payload.body)}</p>` : ""}<p><a href="${link}">Xem chi tiết</a></p>`,
      })));
    }
    return created;
  } catch (error) {
    console.error("Notification failed:", error.message);
    return [];
  }
};

const classMentorIds = async (classId) => (await classes.findById(classId))?.mentor_ids ?? [];

// ---------- Sự kiện ----------
// Báo cho học viên của lớp (không báo người tạo và các mentor của lớp)
const assignmentCreated = async (assignment) => {
  const mentors = new Set((await classMentorIds(assignment.class_id)).map(String));
  const ids = (await repository.activeClassMemberIds(assignment.class_id)).filter((id) => String(id) !== String(assignment.created_by) && !mentors.has(String(id)));
  return notify(ids, {
  type: "ASSIGNMENT_NEW",
  title: `Bài tập mới: ${assignment.title}`,
  body: assignment.deadline ? `Hạn nộp: ${new Date(assignment.deadline).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}` : null,
  link: `/assignments/${assignment.id}`,
  });
};

// Báo cho mọi mentor của lớp
const submissionSubmitted = async (assignment, member, resubmit) => notify(await classMentorIds(assignment.class_id), {
  type: "SUBMISSION_NEW",
  title: `${member.name ?? "Học viên"} ${resubmit ? "đã nộp lại" : "đã nộp"} bài "${assignment.title}"`,
  body: "Bài đang chờ bạn chấm.",
  link: `/assignments/${assignment.id}`,
});

const submissionReviewed = async (assignment, submission) => notify([submission.member_id], {
  type: "SUBMISSION_REVIEWED",
  title: `Bài "${assignment.title}" đã được chấm: ${Number(submission.score)}/${Number(assignment.maximum_score)}`,
  body: submission.feedback || null,
  link: `/assignments/${assignment.id}`,
});

const submissionReturned = async (assignment, submission) => notify([submission.member_id], {
  type: "SUBMISSION_RETURNED",
  title: `Bài "${assignment.title}" cần sửa lại`,
  body: submission.feedback || null,
  link: `/assignments/${assignment.id}`,
});

/** Nhắc hạn nộp: mỗi người chỉ được nhắc 1 lần cho mỗi bài tập (dedup) */
const runDeadlineReminders = async () => {
  try {
    const rows = await repository.findDeadlineReminders();
    let sent = 0;
    for (const row of rows) {
      const created = await notify([row.member_id], {
        type: "DEADLINE_SOON",
        title: `Sắp hết hạn: ${row.title}`,
        body: `Hạn nộp ${new Date(row.deadline).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} – bạn chưa nộp bài.`,
        link: `/assignments/${row.assignment_id}`,
        dedupKey: `deadline:${row.assignment_id}`,
      });
      sent += created.length;
    }
    return sent;
  } catch (error) {
    console.error("Deadline reminders failed:", error.message);
    return 0;
  }
};

// ---------- API của người dùng (chỉ thấy thông báo của mình) ----------
const listMine = serviceAction(async (actor) => ({
  items: await repository.findByUser(actor.id),
  unread: await repository.countUnread(actor.id),
}));
const markRead = serviceAction(async (id, actor) => {
  validateId(id);
  return requireRecord(await repository.markRead(id, actor.id), "Notification");
});
const markAllRead = serviceAction(async (actor) => ({ updated: await repository.markAllRead(actor.id) }));

export { notify, assignmentCreated, submissionSubmitted, submissionReviewed, submissionReturned, runDeadlineReminders, listMine, markRead, markAllRead };
