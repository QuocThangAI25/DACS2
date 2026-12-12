/**
 * Trang Tổng quan:
 *  - Admin      : AdminHome – số liệu toàn hệ thống, quản lý lớp, người dùng, bảng quyền
 *  - Thành viên : MentorHome (nếu đang dẫn dắt lớp nào) + StudentHome (nếu đang học lớp nào).
 *    Mentor là vai trò trong từng lớp: một người có thể dẫn lớp A và học lớp B, nên thấy cả hai phần.
 */
import { Link } from 'react-router-dom'
import { BookOpen, ClipboardCheck, Flame as FlameIcon, Play, School, Star as StarIcon, Swords, Trash2, Trophy, Users, Zap } from 'lucide-react'
import { EmptyState, ListSkeleton, StatTile, useMentorNames, useUserName } from '@/components/common'
import { ConfirmDialog } from '@/components/dialogs'
import { Avatar, Chest, Crown, HexBadge, XpBar } from '@/components/ui'
import { CreateClassDialog, WorldCard, classStatus } from '@/pages/classes'
import { QuestList } from '@/pages/assignments'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useApiMutation, useAssignments, useClasses, useLessons, useUsers } from '@/lib/queries'
import { fmtDate, fmtDateTime, isPast } from '@/lib/format'
import { firstName, todayLabel, useGradingQueue, usePlayer, useRole, worldCode, worldColor, worldInk } from '@/lib/game'
import { cx } from '@/lib/utils'
import type { Assignment, Classroom } from '@/lib/types'

/** Bài tập chưa hết hạn, hạn gần nhất lên đầu */
function upcomingOf(list: Assignment[]) {
  return list
    .filter((a) => !isPast(a.deadline))
    .sort((a, b) => (a.deadline ? +new Date(a.deadline) : Infinity) - (b.deadline ? +new Date(b.deadline) : Infinity))
}

/** Lưới thẻ thế giới (lớp học), giữ màu theo vị trí lớp trong danh sách chung */
function WorldGrid({ list, all }: { list: Classroom[]; all: Classroom[] }) {
  if (!list.length) return <EmptyState title="Chưa có lớp học" description="Khi được thêm vào lớp, thế giới của bạn sẽ hiện ở đây." />
  return (
    <div className="world-grid">
      {list.map((c) => <WorldCard key={c.id} classroom={c} index={all.findIndex((x) => x.id === c.id)} />)}
    </div>
  )
}

// ===================== HỌC VIÊN =====================
function StudentHome({ alsoMentoring = false }: { alsoMentoring?: boolean }) {
  const { user, mentorClassIds } = useAuth()
  const p = usePlayer()
  const classes = useClasses()
  const lessons = useLessons()
  const assignments = useAssignments()
  // chỉ những lớp mình HỌC (lớp mình dẫn dắt nằm ở phần "Dẫn dắt")
  const all = (classes.data ?? []).filter((c) => !mentorClassIds.has(c.id))
  const next = (lessons.data ?? []).find((l) => !mentorClassIds.has(l.class_id) && !p.completedIds.has(l.id))
  const upcoming = upcomingOf((assignments.data ?? []).filter((a) => !mentorClassIds.has(a.class_id)))
  const className = (id: string) => all.find((c) => c.id === id)?.name ?? ''
  const weekPct = Math.min(100, Math.round((p.thisWeek / p.weeklyGoal) * 100))

  return (
    <>
      {alsoMentoring && <h2 style={{ marginTop: 12 }}>Việc học của bạn</h2>}
      {/* Banner chính: cấp độ + XP */}
      <section className="hero">
        <div className="hero__body">
          {!alsoMentoring && <span className="hero__date">{todayLabel()}</span>}
          <h1 className="hero__title">{alsoMentoring ? 'Sẵn sàng lên cấp chưa?' : `Chào ${firstName(user?.name)}, sẵn sàng lên cấp chưa?`}</h1>
          <div className="hero__xp">
            <span className="hero__xp-row small bold">
              <span className="lv-pill">LV {p.level}</span> {p.title}
              <span className="grow" />
              <span className="num">{p.into}/{p.need} XP</span>
              <span className="lv-pill lv-pill--next">LV {p.level + 1}</span>
            </span>
            <XpBar pct={p.pct} />
          </div>
          <div className="hero__actions">
            {next
              ? <Link to={`/lessons/${next.id}`} className="btn btn--lime btn--lg"><Play size={18} fill="currentColor" aria-hidden /> Học tiếp: {next.title}</Link>
              : <Link to="/classes" className="btn btn--lime btn--lg">Xem thế giới của tôi</Link>}
            <Link to="/assignments" className="btn btn--outline-light">Bảng nhiệm vụ</Link>
          </div>
        </div>
        <div className="sticker">
          <span className="bob"><Chest size={130} /></span>
          <b className="small">Mục tiêu tuần</b>
          <span className="row row--between small"><span>Xong <span className="num bold">{p.thisWeek}/{p.weeklyGoal}</span> chặng</span><span className="badge badge--xp">+100 XP</span></span>
          <XpBar pct={weekPct} label="Mục tiêu tuần" />
        </div>
      </section>

      <div className="stat-grid">
        <StatTile tone="coral" icon={<FlameIcon size={22} />} label="Chuỗi ngày học" value={<span className="num">{p.streak}</span>} hint={p.streak ? 'Học hôm nay để giữ lửa' : 'Xong 1 chặng để bắt đầu chuỗi'} />
        <StatTile tone="lime" icon={<Zap size={22} />} label="Tổng XP" value={<span className="num">{p.xp}</span>} hint={`Cấp ${p.level} · ${p.title}`} />
        <StatTile tone="lav" icon={<BookOpen size={22} />} label="Chặng đã qua" value={<span className="num">{p.lessonsDone}</span>} hint={`${p.thisWeek} chặng trong 7 ngày`} />
        <StatTile tone="gold" icon={<StarIcon size={22} />} label="Điểm trung bình" value={<span className="num">{p.avg == null ? '—' : p.avg.toFixed(1)}</span>} hint={`${p.reviewedCount} trùm đã hạ`} />
      </div>

      <div className="split">
        <section className="split__main stack">
          <div className="card__head"><h2>Lớp tôi đang học</h2><Link to="/classes" className="small bold">Xem tất cả →</Link></div>
          {classes.isLoading ? <ListSkeleton /> : <WorldGrid list={all.slice(0, 4)} all={all} />}
        </section>
        <section className="split__side card">
          <div className="card__head"><h2>Nhiệm vụ sắp tới</h2><span className="badge badge--coral num">{upcoming.length}</span></div>
          {assignments.isLoading ? <ListSkeleton rows={3} /> : <QuestList assignments={upcoming} showClass={(a) => className(a.class_id)} limit={5} />}
        </section>
      </div>

      {/* Huy hiệu */}
      <section className="card card--dark">
        <div className="card__head">
          <h2><Trophy size={22} aria-hidden /> Huy hiệu</h2>
          <span className="small">{p.badges.filter((b) => b.earned).length}/{p.badges.length} đã mở</span>
        </div>
        <div className="badge-grid">
          {p.badges.map((b) => (
            <div key={b.key} className={cx('badge-item', !b.earned && 'badge-item--locked')}>
              <HexBadge color={b.color} earned={b.earned}><b className="pixel" style={{ color: b.earned ? '#17132B' : '#6E6890', fontSize: 18 }}>{b.earned ? '★' : '?'}</b></HexBadge>
              <b className="small">{b.name}</b>
              <span className="tiny">{b.desc}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

// ===================== MENTOR =====================
/** Hàng chờ chấm bài của các lớp mình dẫn dắt (Admin: mọi lớp) */
export function GradingQueueList({ limit = 8 }: { limit?: number }) {
  const classes = useClasses()
  const queue = useGradingQueue(true)
  const userName = useUserName()
  const className = (id: string) => (classes.data ?? []).find((c) => c.id === id)?.name ?? ''
  if (queue.loading) return <ListSkeleton />
  if (!queue.pending.length) return <EmptyState title="Không còn bài chờ chấm" />
  return (
    <div className="stack stack--sm">
      {queue.pending.slice(0, limit).map(({ sub, assignment }) => (
        <Link key={sub.id} to={`/assignments/${assignment.id}`} className="quest">
          <Avatar name={userName(sub.member_id)} />
          <span className="quest__body">
            <span className="quest__title truncate">{userName(sub.member_id)} · {assignment.title}</span>
            <span className="tiny muted truncate">{className(assignment.class_id)} · nộp {fmtDateTime(sub.submitted_at)}</span>
          </span>
          <span className="btn btn--sm btn--primary">Chấm</span>
        </Link>
      ))}
    </div>
  )
}

function MentorHome() {
  const { user, mentorClassIds } = useAuth()
  const classes = useClasses()
  const lessons = useLessons()
  const assignments = useAssignments()
  const queue = useGradingQueue(true)
  const all = classes.data ?? []
  const mine = all.filter((c) => mentorClassIds.has(c.id))
  const myLessons = (lessons.data ?? []).filter((l) => mentorClassIds.has(l.class_id)).length
  const myAssignments = (assignments.data ?? []).filter((a) => mentorClassIds.has(a.class_id))
  const openBosses = myAssignments.filter((a) => !isPast(a.deadline)).length
  const first = queue.pending[0]

  return (
    <>
      <section className="hero hero--gold">
        <div className="hero__body">
          <span className="hero__date">{todayLabel()}</span>
          <h1 className="hero__title">Chào mentor {firstName(user?.name)}!</h1>
          <p className="hero__text">
            {queue.loading ? 'Đang kiểm tra bài nộp…' : queue.pending.length
              ? <>Có <b className="num">{queue.pending.length}</b> bài nộp đang chờ bạn chấm. Chấm sớm để học viên nhận XP nhé.</>
              : 'Không còn bài nào chờ chấm — tuyệt vời!'}
          </p>
          <div className="hero__actions">
            {first && <Link to={`/assignments/${first.assignment.id}`} className="btn btn--dark btn--lg"><ClipboardCheck size={18} aria-hidden /> Chấm bài ngay</Link>}
            <Link to="/grading" className="btn">Hàng chờ chấm</Link>
          </div>
        </div>
        <span className="bob sticker sticker--tilt-left" style={{ alignItems: 'center' }}>
          <Crown size={80} />
          <b className="small">Dẫn dắt <span className="num">{mine.length}</span> lớp</b>
        </span>
      </section>

      <div className="stat-grid">
        <StatTile tone="coral" icon={<ClipboardCheck size={22} />} label="Chờ chấm" value={<span className="num">{queue.loading ? '…' : queue.pending.length}</span>} hint="Bài đã nộp, chưa có điểm" />
        <StatTile tone="lime" icon={<StarIcon size={22} />} label="Đã chấm" value={<span className="num">{queue.loading ? '…' : queue.reviewed}</span>} />
        <StatTile tone="lav" icon={<BookOpen size={22} />} label="Chặng trong lớp" value={<span className="num">{myLessons}</span>} />
        <StatTile tone="gold" icon={<Swords size={22} />} label="Trùm đang mở" value={<span className="num">{openBosses}</span>} hint={`${myAssignments.length} bài tập tất cả`} />
      </div>

      <div className="split">
        <section className="split__main card">
          <div className="card__head"><h2>Hàng chờ chấm bài</h2><Link to="/grading" className="small bold">Xem tất cả →</Link></div>
          <GradingQueueList />
        </section>
        <aside className="split__side card">
          <div className="card__head"><h2>Lối tắt</h2></div>
          <Link to="/lessons" className="btn btn--block"><BookOpen size={16} aria-hidden /> Quản lý chặng & bài học</Link>
          <Link to="/assignments" className="btn btn--block"><Swords size={16} aria-hidden /> Quản lý bài tập</Link>
          <Link to="/profile" className="btn btn--block btn--ghost">Hồ sơ của tôi</Link>
        </aside>
      </div>

      <section className="stack">
        <div className="card__head"><h2>Thế giới tôi dẫn dắt</h2></div>
        {classes.isLoading ? <ListSkeleton /> : <WorldGrid list={mine} all={all} />}
      </section>
    </>
  )
}

// ===================== ADMIN =====================
/** Bảng quyền theo vai trò (tĩnh – mô tả đúng hành vi backend) */
const PERMISSIONS: [string, boolean, boolean, boolean][] = [
  ['Xem lớp & bài học của mình', true, true, true],
  ['Nộp bài tập', true, true, true],
  ['Tạo / sửa bài học, bài tập', false, true, true],
  ['Chấm bài', false, true, true],
  ['Tạo / xoá lớp, đặt mentor', false, false, true],
  ['Quản lý người dùng', false, false, true],
]

function AdminHome() {
  const classes = useClasses()
  const users = useUsers()
  const lessons = useLessons()
  const assignments = useAssignments()
  const queue = useGradingQueue(true)
  const mentorNames = useMentorNames()
  const removeClass = useApiMutation((id: string) => api({ url: `/classes/${id}`, method: 'DELETE' }), { success: 'Đã xoá lớp', invalidate: [['classes']] })
  const all = classes.data ?? []
  const u = users.data ?? []
  const admins = u.filter((x) => x.role === 'ADMIN').length
  const noMentor = all.filter((c) => !c.mentor_ids.length).length

  return (
    <>
      <section className="hero hero--dark">
        <div className="hero__body">
          <span className="hero__date">{todayLabel()}</span>
          <h1 className="hero__title">Phòng điều khiển</h1>
          <p className="hero__text">
            {all.length} thế giới · {u.length} người chơi{noMentor ? <> · <b style={{ color: 'var(--coral)' }}>{noMentor} lớp chưa có mentor</b></> : ''}
          </p>
          <div className="hero__actions">
            <CreateClassDialog label="Tạo thế giới mới" />
            <Link to="/users" className="btn btn--outline-light"><Users size={16} aria-hidden /> Người dùng</Link>
          </div>
        </div>
        {/* Bản đồ lục giác: mỗi ô là một lớp */}
        <div className="hex-map" aria-label="Bản đồ các lớp">
          {all.slice(0, 9).map((c, i) => (
            <Link key={c.id} to={`/classes/${c.id}`} title={c.name}>
              <HexBadge color={worldColor(i)} earned><b style={{ color: worldInk(worldColor(i)), fontSize: 14 }}>{worldCode(c.name)}</b></HexBadge>
            </Link>
          ))}
        </div>
      </section>

      <div className="stat-grid">
        <StatTile tone="lav" icon={<Users size={22} />} label="Người dùng" value={<span className="num">{users.isLoading ? '…' : u.length}</span>} hint={`${admins} quản trị`} />
        <StatTile tone="lime" icon={<School size={22} />} label="Lớp học" value={<span className="num">{classes.isLoading ? '…' : all.length}</span>} hint={noMentor ? `${noMentor} lớp chưa có mentor` : 'Lớp nào cũng có mentor'} />
        <StatTile tone="gold" icon={<BookOpen size={22} />} label="Bài học" value={<span className="num">{lessons.data?.length ?? '…'}</span>} hint={`${assignments.data?.length ?? 0} bài tập`} />
        <StatTile tone="coral" icon={<ClipboardCheck size={22} />} label="Bài chờ chấm" value={<span className="num">{queue.loading ? '…' : queue.pending.length}</span>} />
      </div>

      <section className="card">
        <div className="card__head"><h2>Các lớp học</h2><Link to="/classes" className="small bold">Mở trang lớp →</Link></div>
        {classes.isLoading ? <ListSkeleton /> : all.length === 0 ? <EmptyState title="Chưa có lớp học" /> : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Lớp</th>
                  <th scope="col">Mentor</th>
                  <th scope="col">Thời gian</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col" className="right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {all.map((c, i) => {
                  const st = classStatus(c)
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link to={`/classes/${c.id}`} className="row row--nowrap" style={{ color: 'var(--ink)', textDecoration: 'none' }}>
                          <span className="avatar" style={{ background: worldColor(i), color: worldInk(worldColor(i)), borderRadius: 10 }}>{worldCode(c.name)}</span>
                          <b>{c.name}</b>
                        </Link>
                      </td>
                      <td>{c.mentor_ids.length ? <span className="row row--nowrap"><Crown size={16} /> {mentorNames(c)}</span> : <span className="badge badge--coral">Chưa có mentor</span>}</td>
                      <td className="muted">{fmtDate(c.start_date)} – {fmtDate(c.end_date)}</td>
                      <td><span className={st.cls}>{st.label}</span></td>
                      <td className="right">
                        <ConfirmDialog
                          trigger={<button type="button" className="btn btn--icon btn--sm btn--danger" aria-label={`Xoá lớp ${c.name}`}><Trash2 size={16} aria-hidden /></button>}
                          title={`Xoá lớp "${c.name}"?`} description="Bài học, bài tập và thành viên của lớp sẽ không còn truy cập được." confirmLabel="Xoá lớp"
                          onConfirm={() => removeClass.mutate(c.id)}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="split">
        <section className="split__main card">
          <div className="card__head"><h2>Bảng quyền</h2></div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th scope="col">Quyền</th><th scope="col">Học viên</th><th scope="col">Mentor</th><th scope="col">Admin</th></tr>
              </thead>
              <tbody>
                {PERMISSIONS.map(([name, ...cols]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    {cols.map((ok, i) => <td key={i}><span className={ok ? 'perm-yes' : 'perm-no'} aria-label={ok ? 'Có' : 'Không'}>{ok ? '✓' : '–'}</span></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <aside className="split__side card">
          <div className="card__head"><h2>Người dùng</h2><Link to="/users" className="small bold">Tất cả →</Link></div>
          {users.isLoading ? <ListSkeleton rows={3} /> : (
            <div className="stack stack--sm">
              {u.slice(0, 6).map((x) => (
                <span key={x.id} className="row row--nowrap">
                  <Avatar name={x.name} src={x.avt_url} />
                  <span className="grow" style={{ minWidth: 0 }}>
                    <b className="truncate" style={{ display: 'block' }}>{x.name}</b>
                    <span className="tiny muted truncate" style={{ display: 'block' }}>{x.email}</span>
                  </span>
                  {x.role === 'ADMIN' && <span className="badge badge--salmon">Admin</span>}
                </span>
              ))}
            </div>
          )}
        </aside>
      </div>
    </>
  )
}

export function DashboardPage() {
  const role = useRole()
  const { mentorClassIds } = useAuth()
  const classes = useClasses()
  if (role === 'admin') return <AdminHome />
  const mentoring = mentorClassIds.size > 0
  const learning = (classes.data ?? []).some((c) => !mentorClassIds.has(c.id))
  return (
    <>
      {mentoring && <MentorHome />}
      {(learning || !mentoring) && <StudentHome alsoMentoring={mentoring} />}
    </>
  )
}
