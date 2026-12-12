import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, BarChart3, BookOpen, ClipboardCheck, Send, Star, Table2, Users } from 'lucide-react'
import { EmptyState, ErrorNote, ListSkeleton, StatTile } from '@/components/common'
import { Avatar } from '@/components/ui'
import { BarList, LineChart, SERIES } from '@/components/charts'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useClasses } from '@/lib/queries'
import { fmtDateTime } from '@/lib/format'

type Overview = {
  classCount: number
  totals: { students: number; assignments: number; submissionRate: number | null; pending: number; averageScorePct: number | null; averageProgress: number | null; atRisk: number }
  assignments: { id: string; title: string; classId: string; className: string; deadline: string | null; maximumScore: number; students: number; submitted: number; pending: number; graded: number; averagePct: number | null }[]
  activity: { day: string; lessons: number; submissions: number; reviews: number }[]
  atRisk: { classId: string; className: string; id: string; name: string; email: string; progress: number | null; doneLessons: number; totalLessons: number; missing: number; lastActive: string | null; inactiveDays: number | null; reasons: ('MISSING' | 'INACTIVE')[] }[]
}

const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`
const pct = (v: number | null) => (v === null ? '—' : `${v}%`)

export function StatsPage() {
  const { isAdmin, mentorClassIds } = useAuth()
  const classes = useClasses()
  const [classId, setClassId] = useState('')
  const [days, setDays] = useState(14)
  const [asTable, setAsTable] = useState(false)
  const stats = useQuery({
    queryKey: ['stats', classId, days],
    queryFn: () => api<Overview>({ url: '/stats/overview', params: { classId: classId || undefined, days } }),
  })
  const managed = (classes.data ?? []).filter((c) => isAdmin || mentorClassIds.has(c.id))
  const s = stats.data
  const multiClass = !classId && (s?.classCount ?? 0) > 1

  const series = s ? [
    { key: 'lessons', label: 'Chặng học xong', color: SERIES[0], values: s.activity.map((a) => a.lessons) },
    { key: 'submissions', label: 'Bài nộp', color: SERIES[1], values: s.activity.map((a) => a.submissions) },
    { key: 'reviews', label: 'Lượt chấm', color: SERIES[2], values: s.activity.map((a) => a.reviews) },
  ] : []

  return (
    <div className="stack">
      <div className="stack stack--sm">
        <h1 className="row" style={{ gap: 10 }}><BarChart3 size={28} aria-hidden /> Thống kê</h1>
        <span className="muted">{isAdmin ? 'Toàn hệ thống hoặc từng lớp' : 'Các lớp bạn dẫn dắt'}</span>
      </div>

      {/* bộ lọc: 1 hàng phía trên mọi biểu đồ */}
      <div className="row" style={{ gap: 10 }}>
        <label className="sr-only" htmlFor="st-class">Lớp</label>
        <select id="st-class" className="select" style={{ width: 'auto', minWidth: 220 }} value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">{isAdmin ? 'Tất cả lớp' : 'Tất cả lớp tôi dẫn dắt'}</option>
          {managed.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label className="sr-only" htmlFor="st-days">Khoảng thời gian</label>
        <select id="st-days" className="select" style={{ width: 'auto' }} value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={14}>14 ngày qua</option>
          <option value={30}>30 ngày qua</option>
        </select>
      </div>

      {stats.error ? <ErrorNote message={errorMessage(stats.error)} /> : !s ? <ListSkeleton rows={6} /> : (
        <>
          <div className="stat-grid">
            <StatTile tone="lav" icon={<Users size={22} />} label="Học viên" value={<span className="num">{s.totals.students}</span>} hint={`${s.classCount} lớp · ${s.totals.assignments} bài tập`} />
            <StatTile tone="lime" icon={<Send size={22} />} label="Tỉ lệ nộp bài" value={<span className="num">{pct(s.totals.submissionRate)}</span>} hint="Số bài đã nộp / (học viên × bài tập)" />
            <StatTile tone="gold" icon={<Star size={22} />} label="Điểm trung bình" value={<span className="num">{pct(s.totals.averageScorePct)}</span>} hint="Theo % điểm tối đa, bài đã chấm" />
            <StatTile tone="coral" icon={<BookOpen size={22} />} label="Tiến độ bài học TB" value={<span className="num">{pct(s.totals.averageProgress)}</span>} hint={`${s.totals.pending} bài chờ chấm`} />
          </div>

          <section className="card">
            <div className="card__head">
              <h2>Hoạt động {days} ngày qua</h2>
              <button type="button" className="btn btn--sm" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
                {asTable ? <BarChart3 size={14} aria-hidden /> : <Table2 size={14} aria-hidden />} {asTable ? 'Xem biểu đồ' : 'Xem dạng bảng'}
              </button>
            </div>
            <div className="row small muted" style={{ gap: 14 }} aria-hidden>
              {series.map((x) => <span key={x.key} className="row row--nowrap" style={{ gap: 6 }}><span className="chart__swatch" style={{ background: x.color }} />{x.label}</span>)}
            </div>
            {asTable ? (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th scope="col">Ngày</th>{series.map((x) => <th key={x.key} scope="col" className="right">{x.label}</th>)}</tr></thead>
                  <tbody>{s.activity.map((a) => (
                    <tr key={a.day}><td>{dm(a.day)}</td><td className="right num">{a.lessons}</td><td className="right num">{a.submissions}</td><td className="right num">{a.reviews}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <LineChart labels={s.activity.map((a) => a.day)} series={series} formatX={dm} />}
          </section>

          {!s.assignments.length ? <EmptyState title="Chưa có bài tập để thống kê" /> : (
            <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
              <section className="card">
                <div className="card__head"><h2>Tỉ lệ nộp theo bài tập</h2></div>
                <BarList items={s.assignments.map((a) => ({
                  key: a.id, label: a.title, sub: multiClass ? a.className : undefined,
                  value: a.students ? (a.submitted / a.students) * 100 : null,
                  tip: <><b className="small">{a.title}</b><span className="small"><b className="num">{a.submitted}/{a.students}</b> học viên đã nộp</span><span className="tiny muted">{a.pending} chờ chấm{a.deadline ? ` · hạn ${fmtDateTime(a.deadline)}` : ''}</span></>,
                }))} />
              </section>
              <section className="card">
                <div className="card__head"><h2>Điểm trung bình theo bài tập</h2></div>
                <BarList empty="chưa chấm" items={s.assignments.map((a) => ({
                  key: a.id, label: a.title, sub: multiClass ? a.className : undefined,
                  value: a.averagePct,
                  tip: <><b className="small">{a.title}</b><span className="small">{a.averagePct === null ? 'Chưa có bài được chấm' : <><b className="num">{Math.round((a.averagePct / 100) * a.maximumScore * 100) / 100}/{a.maximumScore}</b> điểm trung bình</>}</span><span className="tiny muted">{a.graded} bài đã chấm</span></>,
                }))} />
              </section>
            </div>
          )}

          <section className="card">
            <div className="card__head">
              <h2 className="row" style={{ gap: 8 }}><AlertTriangle size={20} aria-hidden /> Học viên cần chú ý</h2>
              <span className="badge badge--coral">{s.atRisk.length}</span>
            </div>
            <p className="small muted">Có bài tập đã quá hạn mà chưa nộp, hoặc 7 ngày trở lên không học / nộp bài.</p>
            {!s.atRisk.length ? <EmptyState title="Không có học viên nào chậm tiến độ" /> : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Học viên</th>
                      {multiClass && <th scope="col">Lớp</th>}
                      <th scope="col">Lý do</th>
                      <th scope="col" className="center">Tiến độ bài học</th>
                      <th scope="col">Hoạt động gần nhất</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.atRisk.map((r) => (
                      <tr key={`${r.classId}-${r.id}`}>
                        <td><span className="row row--nowrap"><Avatar name={r.name} /><span><b>{r.name}</b><span className="tiny muted" style={{ display: 'block' }}>{r.email}</span></span></span></td>
                        {multiClass && <td><Link to={`/classes/${r.classId}`}>{r.className}</Link></td>}
                        <td>
                          <span className="row" style={{ gap: 4 }}>
                            {r.missing > 0 && <span className="badge badge--coral">Thiếu {r.missing} bài quá hạn</span>}
                            {r.reasons.includes('INACTIVE') && <span className="badge badge--gold">{r.inactiveDays} ngày không hoạt động</span>}
                          </span>
                        </td>
                        <td className="center num">{r.totalLessons ? `${r.doneLessons}/${r.totalLessons} (${r.progress}%)` : '—'}</td>
                        <td className="muted small">{r.lastActive ? fmtDateTime(r.lastActive) : 'Chưa hoạt động'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {s.totals.pending > 0 && (
            <Link to="/assignments" className="btn btn--primary" style={{ alignSelf: 'flex-start' }}><ClipboardCheck size={18} aria-hidden /> Chấm {s.totals.pending} bài đang chờ</Link>
          )}
        </>
      )}
    </div>
  )
}
