import * as repository from "../repository/stats.repository.js";
import { BadRequestError, ForbiddenError } from "../core/error.response.js";
import { requireActor, requireClassAccess, isAdmin, sameId } from "./authorization.service.js";
import { serviceAction, validateId } from "../utils/serviceHelper.js";

const XP_PER_LEVEL = 300; // giống frontend
const PERIODS = { all: null, week: 7, month: 30 };
const DAY = 864e5;

/**
 * Bảng xếp hạng XP.
 * classId: 1 lớp (phải thuộc lớp / là mentor / Admin). Bỏ trống = gộp mọi lớp mình tham gia (Admin: mọi lớp).
 * period: all | week (7 ngày) | month (30 ngày).
 * Chỉ trả tên + avatar + số liệu học tập, không trả email.
 */
const getLeaderboard = serviceAction(async (query = {}, actor) => {
  requireActor(actor);
  const period = query.period ?? "all";
  if (!(period in PERIODS)) throw new BadRequestError("period must be all, week or month");
  let classIds;
  if (query.classId !== undefined && query.classId !== "") {
    validateId(query.classId, "classId");
    await requireClassAccess(actor, query.classId);
    classIds = [query.classId];
  } else {
    classIds = await repository.visibleClassIds(actor.id, isAdmin(actor));
  }
  const since = PERIODS[period] ? new Date(Date.now() - PERIODS[period] * DAY).toISOString() : null;
  const rows = classIds.length ? await repository.leaderboard(classIds, since) : [];

  // Cùng XP thì cùng hạng (1, 2, 2, 4…)
  let rank = 0;
  const ranked = rows.map((r, i) => {
    if (i === 0 || r.xp !== rows[i - 1].xp) rank = i + 1;
    return { rank, id: r.id, name: r.name, avt_url: r.avt_url, xp: r.xp, lessons: r.lessons, bosses: r.bosses, level: Math.floor(r.xp / XP_PER_LEVEL) + 1 };
  });
  const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
  return {
    period,
    total: ranked.length,
    items: ranked.slice(0, limit),
    me: ranked.find((r) => sameId(r.id, actor.id)) ?? null, // hạng của mình kể cả khi ngoài top
  };
});

/**
 * Thống kê cho Admin / Mentor: các con số tổng, từng bài tập, hoạt động 14 ngày, học viên chậm tiến độ.
 * classId: 1 lớp mình quản lý; bỏ trống = mọi lớp mình quản lý (Admin: mọi lớp).
 */
// Thống kê chỉ dành cho Admin (mentor theo dõi lớp mình qua Bảng điểm)
const getOverview = serviceAction(async (query = {}, actor) => {
  requireActor(actor);
  if (!isAdmin(actor)) throw new ForbiddenError("Only administrators can view statistics");
  let classIds;
  if (query.classId !== undefined && query.classId !== "") {
    validateId(query.classId, "classId");
    await requireClassAccess(actor, query.classId, true);
    classIds = [query.classId];
  } else {
    classIds = await repository.managedClassIds(actor.id, true);
  }
  const days = Math.min(Math.max(Number(query.days) || 14, 7), 60);
  const empty = !classIds.length;
  const [assignments, activity, learners] = empty ? [[], [], []] : await Promise.all([
    repository.assignmentStats(classIds), repository.dailyActivity(classIds, days), repository.learnerProgress(classIds),
  ]);

  const now = Date.now();
  const INACTIVE_DAYS = 7;
  const atRisk = learners.map((l) => {
    const since = l.last_active ?? l.join_at;
    const inactiveDays = since ? Math.floor((now - new Date(since).getTime()) / DAY) : null;
    const progress = l.total_lessons ? Math.round((l.done_lessons / l.total_lessons) * 100) : null;
    const reasons = [];
    if (l.missing > 0) reasons.push("MISSING");
    if (inactiveDays !== null && inactiveDays >= INACTIVE_DAYS) reasons.push("INACTIVE");
    return {
      classId: l.class_id, className: l.class_name, id: l.id, name: l.name, email: l.email,
      progress, doneLessons: l.done_lessons, totalLessons: l.total_lessons, missing: l.missing,
      lastActive: l.last_active, inactiveDays, reasons,
    };
  }).filter((l) => l.reasons.length)
    .sort((a, b) => b.missing - a.missing || (b.inactiveDays ?? 0) - (a.inactiveDays ?? 0))
    .slice(0, 20);

  const graded = assignments.reduce((n, a) => n + a.graded, 0);
  const weightedPct = assignments.reduce((n, a) => n + (a.avg_pct ?? 0) * a.graded, 0);
  const expected = assignments.reduce((n, a) => n + a.students, 0);
  const submitted = assignments.reduce((n, a) => n + a.submitted, 0);
  const avgProgress = learners.length
    ? Math.round(learners.reduce((n, l) => n + (l.total_lessons ? l.done_lessons / l.total_lessons : 0), 0) / learners.length * 100)
    : null;

  return {
    classCount: classIds.length,
    totals: {
      students: new Set(learners.map((l) => String(l.id))).size,
      assignments: assignments.length,
      submissionRate: expected ? Math.round((submitted / expected) * 100) : null, // % (học viên × bài tập) đã nộp
      pending: assignments.reduce((n, a) => n + a.pending, 0),
      averageScorePct: graded ? Math.round((weightedPct / graded) * 10) / 10 : null,
      averageProgress: avgProgress,
      atRisk: atRisk.length,
    },
    assignments: assignments.map((a) => ({
      id: a.id, title: a.title, classId: a.class_id, className: a.class_name, deadline: a.deadline, maximumScore: Number(a.maximum_score),
      students: a.students, submitted: a.submitted, pending: a.pending, graded: a.graded, averagePct: a.avg_pct,
    })),
    activity,
    atRisk,
  };
});

export { getLeaderboard, getOverview };
