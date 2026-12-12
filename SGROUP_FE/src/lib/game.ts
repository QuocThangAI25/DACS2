/**
 * Phần "game" của giao diện: XP, cấp độ, sao, chuỗi ngày, huy hiệu.
 * Backend KHÔNG lưu các số này – tất cả được tính ở frontend từ dữ liệu thật:
 *  - bài học đã hoàn thành (lesson-progress)
 *  - bài nộp đã được chấm (submissions có status REVIEWED)
 */
import { useMemo } from 'react'
import { useAuth } from './auth'
import { useAssignments, useLessons, useMyLessonProgress, useSubmissions } from './queries'
import type { Assignment, Submission } from './types'

export const XP_PER_LESSON = 50
export const XP_PER_BOSS = 200 // điểm tối đa của 1 bài tập quy ra XP
const XP_PER_LEVEL = 300

const TITLES = ['Tân binh', 'Học giả tập sự', 'Chiến binh code', 'Hiệp sĩ API', 'Pháp sư backend', 'Huyền thoại']

export function levelInfo(xp: number) {
  const level = Math.floor(xp / XP_PER_LEVEL) + 1
  const into = xp % XP_PER_LEVEL
  return {
    level,
    title: TITLES[Math.min(Math.floor((level - 1) / 2), TITLES.length - 1)],
    into,
    need: XP_PER_LEVEL,
    pct: Math.round((into / XP_PER_LEVEL) * 100),
  }
}

/** XP nhận được khi bài tập được chấm: tỉ lệ điểm × 200 */
export const bossXp = (score: number, max: number) => (max > 0 ? Math.round((score / max) * XP_PER_BOSS) : 0)

/** Số sao (0–3) theo tỉ lệ điểm */
export function starsFor(score: number, max: number) {
  if (!max) return 0
  const r = score / max
  return r >= 0.85 ? 3 : r >= 0.65 ? 2 : r > 0 ? 1 : 0
}

/** Số ngày học liên tiếp (tính tới hôm nay hoặc hôm qua) dựa trên ngày hoàn thành bài học */
function streakFrom(dates: string[]) {
  const days = new Set(dates.map((d) => new Date(d).toDateString()))
  const cursor = new Date()
  if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1)
  let n = 0
  while (days.has(cursor.toDateString())) {
    n++
    cursor.setDate(cursor.getDate() - 1)
  }
  return n
}

export type Badge = { key: string; name: string; desc: string; earned: boolean; color: string }

/** Tổng hợp chỉ số người chơi của user đang đăng nhập */
export function usePlayer() {
  const { user, mentorClassIds } = useAuth()
  const progress = useMyLessonProgress(user?.id)
  const subs = useSubmissions({ memberId: user?.id }, !!user)
  const assignments = useAssignments()
  const lessons = useLessons()

  return useMemo(() => {
    // XP chỉ tính ở những lớp mình HỌC, không tính lớp mình dẫn dắt
    const lessonClass = new Map((lessons.data ?? []).map((l) => [l.id, l.class_id]))
    const assignmentClass = new Map((assignments.data ?? []).map((a) => [a.id, a.class_id]))
    const learning = (classId?: string) => !classId || !mentorClassIds.has(classId)
    const done = (progress.data ?? []).filter((p) => p.member_id === user?.id && p.completed_at && learning(lessonClass.get(p.lesson_id)))
    const mySubs = (subs.data ?? []).filter((s) => s.member_id === user?.id && learning(assignmentClass.get(s.assignment_id)))
    const maxOf = new Map((assignments.data ?? []).map((a) => [a.id, Number(a.maximum_score)]))
    const reviewed = mySubs.filter((s) => s.status === 'REVIEWED')

    const xp =
      done.length * XP_PER_LESSON +
      reviewed.reduce((sum, s) => sum + bossXp(Number(s.score), maxOf.get(s.assignment_id) ?? 10), 0)

    // điểm trung bình quy về thang 10
    const avg = reviewed.length
      ? reviewed.reduce((sum, s) => sum + (Number(s.score) / (maxOf.get(s.assignment_id) ?? 10)) * 10, 0) / reviewed.length
      : null

    const weekAgo = Date.now() - 7 * 864e5
    const thisWeek = done.filter((p) => new Date(p.completed_at!).getTime() >= weekAgo).length
    const streak = streakFrom(done.map((p) => p.completed_at!))

    const early = mySubs.some((s) => {
      const dl = (assignments.data ?? []).find((a) => a.id === s.assignment_id)?.deadline
      return s.submitted_at && dl && new Date(dl).getTime() - new Date(s.submitted_at).getTime() > 2 * 864e5
    })
    const badges: Badge[] = [
      { key: 'start', name: 'Khởi động', desc: 'Xong bài học đầu tiên', earned: done.length >= 1, color: '#C6F432' },
      { key: 'streak3', name: 'Lửa 3 ngày', desc: 'Học 3 ngày liền', earned: streak >= 3, color: '#FF6B4A' },
      { key: 'early', name: 'Nộp sớm', desc: 'Nộp trước hạn 2 ngày', earned: early, color: '#E4DEFF' },
      { key: 'score8', name: 'Điểm 8+', desc: 'Được chấm từ 8/10', earned: reviewed.some((s) => Number(s.score) / (maxOf.get(s.assignment_id) ?? 10) >= 0.8), color: '#FFC83D' },
      { key: 'boss', name: 'Hạ trùm', desc: 'Có bài tập được chấm', earned: reviewed.length > 0, color: '#FF8F75' },
      { key: 'grind', name: 'Chăm chỉ', desc: 'Xong 10 bài học', earned: done.length >= 10, color: '#5B3DF5' },
    ]

    return {
      loading: progress.isLoading || subs.isLoading,
      xp,
      ...levelInfo(xp),
      lessonsDone: done.length,
      completedIds: new Set(done.map((p) => p.lesson_id)),
      thisWeek,
      weeklyGoal: 3,
      streak,
      avg,
      reviewedCount: reviewed.length,
      subByAssignment: new Map(mySubs.map((s) => [s.assignment_id, s] as [string, Submission])),
      badges,
    }
  }, [progress.data, progress.isLoading, subs.data, subs.isLoading, assignments.data, lessons.data, mentorClassIds, user?.id])
}

/** Bài nộp đang chờ chấm trong các lớp user làm mentor (hoặc mọi lớp nếu là admin) */
export function useGradingQueue(enabled: boolean) {
  const { isAdmin, mentorClassIds } = useAuth()
  const subs = useSubmissions({}, enabled)
  const assignments = useAssignments()
  return useMemo(() => {
    const byId = new Map((assignments.data ?? []).map((a) => [a.id, a] as [string, Assignment]))
    const mine = (subs.data ?? []).filter((s) => {
      const a = byId.get(s.assignment_id)
      return a && (isAdmin || mentorClassIds.has(a.class_id))
    })
    return {
      loading: subs.isLoading,
      pending: mine.filter((s) => s.status === 'SUBMITTED').map((s) => ({ sub: s, assignment: byId.get(s.assignment_id)! })),
      reviewed: mine.filter((s) => s.status === 'REVIEWED').length,
    }
  }, [subs.data, subs.isLoading, assignments.data, isAdmin, mentorClassIds])
}

// ---------- màu & mã cho mỗi "thế giới" (lớp học) ----------
const WORLD_COLORS = ['#5B3DF5', '#FF6B4A', '#C6F432', '#FFC83D', '#E4DEFF', '#FFB8A6', '#0F766E', '#E8467C']
export const worldColor = (i: number) => WORLD_COLORS[i % WORLD_COLORS.length]
/** chữ trắng trên nền đậm, chữ đen trên nền sáng */
export const worldInk = (color: string) => (['#5B3DF5', '#0F766E', '#E8467C'].includes(color) ? '#FFFFFF' : '#17132B')
export function worldCode(name: string) {
  const words = name.replace(/[–-]/g, ' ').split(/\s+/).filter(Boolean)
  if (words[0] && words[0].length <= 3) return words[0].toUpperCase()
  return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase()
}

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
export function todayLabel() {
  const d = new Date()
  return `${WEEKDAYS[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}
export const firstName = (name?: string) => (name ?? '').trim().split(/\s+/).slice(-2).join(' ')

/**
 * Vai trò toàn hệ thống: Admin hoặc Thành viên. "Mentor" KHÔNG phải vai trò chung mà là vai trò trong từng lớp:
 * một thành viên có thể dẫn dắt lớp A và học ở lớp B (xem useAuth().mentorClassIds).
 */
export type Role = 'admin' | 'member'

export function useRole(): Role {
  const { isAdmin } = useAuth()
  return isAdmin ? 'admin' : 'member'
}
