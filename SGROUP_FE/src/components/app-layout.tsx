import { useEffect, useState, type ComponentType } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3, BookOpen, ClipboardCheck, GraduationCap, LayoutDashboard, LogOut, Map as MapIcon, Menu, School, Swords, Trophy, UserRound, Users, X,
} from 'lucide-react'
import { Avatar, Crown, Flame } from './ui'
import { useAuth } from '@/lib/auth'
import { useClasses, useUsers } from '@/lib/queries'
import { useGradingQueue, usePlayer, useRole, type Role } from '@/lib/game'
import { cx } from '@/lib/utils'
import { useQueryClient } from '@tanstack/react-query'
import { ChangePasswordForm } from '@/pages/users'
import { NotificationBell } from './notifications'

type NavItem = { to: string; label: string; icon: ComponentType<{ size?: number }>; badge?: number; hot?: boolean }

const TIPS: Record<Role | 'mentor', [string, string]> = {
  member: ['Mẹo hôm nay', 'Đánh dấu chặng xong ngay khi học để giữ chuỗi ngày và nhận XP.'],
  mentor: ['Mẹo chấm bài', 'Nhận xét ngắn: 1 điểm tốt và 1 điểm cần sửa giúp người chơi tiến bộ nhanh hơn.'],
  admin: ['Ghi nhớ', 'Mentor phải là thành viên của lớp. Thêm thành viên trước, rồi mới đặt mentor.'],
}

/** Thẻ người chơi ở đầu sidebar: thành viên thấy cấp độ + XP (kèm nhãn nếu đang dẫn dắt lớp), Admin thấy vương miện */
function PlayerCard({ role }: { role: Role }) {
  const { user, mentorClassIds } = useAuth()
  const p = usePlayer()
  if (role === 'member') {
    const c = 2 * Math.PI * 24
    return (
      <div className="player-card">
        <div className="player-card__top">
          <div className="level-avatar">
            <svg aria-hidden width="54" height="54" viewBox="0 0 54 54">
              <circle cx="27" cy="27" r="24" fill="none" stroke="#45406A" strokeWidth="5" />
              <circle cx="27" cy="27" r="24" fill="none" stroke="var(--lime)" strokeWidth="5" strokeLinecap="round"
                strokeDasharray={`${(c * p.pct) / 100} ${c}`} transform="rotate(-90 27 27)" />
            </svg>
            <Avatar name={user?.name} src={user?.avt_url} />
            <span className="level-avatar__lv">LV.{p.level}</span>
          </div>
          <div className="stack stack--sm" style={{ gap: 2, minWidth: 0 }}>
            <span className="player-card__name truncate">{user?.name}</span>
            <span className="player-card__title">{p.title}</span>
            {mentorClassIds.size > 0 && <span className="role-tag pixel" style={{ alignSelf: 'flex-start' }}>MENTOR · {mentorClassIds.size} LỚP</span>}
          </div>
        </div>
        <div className="stack stack--sm" style={{ gap: 5 }}>
          <div className="xp-bar" style={{ height: 12, borderColor: '#45406A' }}><div className="xp-bar__fill" style={{ width: `${p.pct}%` }} /></div>
          <div className="player-card__meta"><span className="num">{p.into} / {p.need} XP</span><span>còn {p.need - p.into}</span></div>
        </div>
      </div>
    )
  }
  return (
    <div className="player-card">
      <div className="player-card__top">
        <div style={{ position: 'relative' }}>
          <Avatar name={user?.name} src={user?.avt_url} size={50} color="var(--role)" />
          <span style={{ position: 'absolute', top: -14, left: '50%', translate: '-50% 0' }}><Crown size={26} /></span>
        </div>
        <div className="stack stack--sm" style={{ gap: 4, minWidth: 0 }}>
          <span className="player-card__name truncate">{user?.name}</span>
          <span className="role-tag pixel">ADMIN</span>
        </div>
      </div>
    </div>
  )
}

/** Các ô chỉ số trên cùng bên phải: thành viên thấy chuỗi ngày + XP (+ bài chờ chấm nếu đang dẫn dắt lớp) */
function Hud({ role }: { role: Role }) {
  const { mentorClassIds } = useAuth()
  const p = usePlayer()
  const queue = useGradingQueue(role === 'admin' || mentorClassIds.size > 0)
  const users = useUsers(role === 'admin')
  if (role === 'member') {
    return (
      <div className="hud">
        {mentorClassIds.size > 0 && <NavLink to="/grading" className="hud-chip hud-chip--flame" title="Bài nộp chờ bạn chấm"><Swords size={20} aria-hidden /><span className="hud-chip__value">{queue.pending.length}</span><span className="hud-chip__label">chờ chấm</span></NavLink>}
        <div className="hud-chip hud-chip--flame" title="Số ngày học liên tiếp"><Flame /><span className="hud-chip__value">{p.streak}</span><span className="hud-chip__label">ngày liên tiếp</span></div>
        <div className="hud-chip hud-chip--coin" title="Tổng kinh nghiệm"><span className="badge badge--dark badge--xp">XP</span><span className="hud-chip__value">{p.xp.toLocaleString('vi-VN')}</span></div>
      </div>
    )
  }
  return (
    <div className="hud">
      <div className="hud-chip hud-chip--flame"><Swords size={20} aria-hidden /><span className="hud-chip__value">{queue.pending.length}</span><span className="hud-chip__label">bài chờ chấm</span></div>
      <div className="hud-chip"><Users size={20} aria-hidden /><span className="hud-chip__value">{users.data?.length ?? '…'}</span><span className="hud-chip__label">người dùng</span></div>
    </div>
  )
}

export function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  // Mật khẩu tạm: backend chỉ cho xem hồ sơ + đổi mật khẩu → màn hình riêng, không tải dữ liệu lớp học
  if (user?.must_change_password) {
    const doLogout = async () => { navigate('/', { replace: true }); await logout() }
    return (
      <main className="main" style={{ maxWidth: 720, margin: '0 auto' }}>
        <div className="topbar">
          <span className="row row--nowrap"><GraduationCap size={22} aria-hidden /> <b>SGroup Classroom</b></span>
          <span className="muted">Xin chào, <b style={{ color: 'var(--ink)' }}>{user.name}</b></span>
          <button type="button" className="btn btn--sm" onClick={doLogout}><LogOut size={16} aria-hidden /> Đăng xuất</button>
        </div>
        <ForcedPasswordChange />
      </main>
    )
  }
  return <FullLayout />
}

function FullLayout() {
  const { user, logout, mentorClassIds } = useAuth()
  const role = useRole()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const classes = useClasses()
  const queue = useGradingQueue(role === 'admin' || mentorClassIds.size > 0)

  useEffect(() => setMenuOpen(false), [pathname]) // đóng menu mobile khi chuyển trang

  const groups: { label: string; items: NavItem[] }[] =
    role === 'admin' ? [
      { label: 'Hệ thống', items: [
        { to: '/', label: 'Bảng điều khiển', icon: LayoutDashboard },
        { to: '/users', label: 'Người dùng', icon: Users },
        { to: '/classes', label: 'Lớp học', icon: School, badge: classes.data?.length },
      ] },
      { label: 'Nội dung', items: [
        { to: '/lessons', label: 'Bài học', icon: BookOpen },
        { to: '/assignments', label: 'Bài tập & chấm bài', icon: Swords, badge: queue.pending.length || undefined, hot: true },
      ] },
      { label: 'Báo cáo', items: [
        { to: '/stats', label: 'Thống kê', icon: BarChart3 },
        { to: '/leaderboard', label: 'Bảng xếp hạng', icon: Trophy },
      ] },
    ] : [
      { label: 'Học tập', items: [
        { to: '/', label: 'Tổng quan', icon: LayoutDashboard },
        { to: '/classes', label: 'Lớp của tôi', icon: School, badge: classes.data?.length },
        { to: '/lessons', label: 'Bản đồ bài học', icon: MapIcon },
        { to: '/assignments', label: 'Nhiệm vụ', icon: Swords },
        { to: '/leaderboard', label: 'Bảng xếp hạng', icon: Trophy },
      ] },
      // Chỉ hiện khi đang dẫn dắt ít nhất 1 lớp (mentor là vai trò trong từng lớp)
      ...(mentorClassIds.size ? [{ label: 'Dẫn dắt', items: [
        { to: '/grading', label: 'Chấm bài', icon: ClipboardCheck, badge: queue.pending.length || undefined, hot: true },
      ] }] : []),
    ]

  const tip = TIPS[role === 'member' && mentorClassIds.size && queue.pending.length ? 'mentor' : role]
  // Về trang chủ trước rồi mới đăng xuất, để người đăng nhập sau không bị đưa vào trang của vai trò cũ
  const doLogout = async () => { navigate('/', { replace: true }); await logout() }

  return (
    <div className="app" data-role={role}>
      {/* thanh trên cùng – chỉ hiện trên màn hình nhỏ */}
      <div className="mobile-bar">
        <span className="row row--nowrap"><GraduationCap size={22} aria-hidden /> <b>SGroup Classroom</b></span>
        <button type="button" className="btn btn--icon" aria-label="Mở menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={18} aria-hidden /></button>
      </div>

      <nav className={cx('sidebar', menuOpen && 'is-open')} aria-label="Điều hướng chính">
        <div className="row row--between row--nowrap">
          <NavLink to="/" className="brand">
            <span className="brand__logo"><GraduationCap size={22} aria-hidden /></span>
            <span><span className="brand__name" style={{ display: 'block' }}>SGroup</span><span className="brand__sub">Classroom</span></span>
          </NavLink>
          {menuOpen && <button type="button" className="btn btn--icon" aria-label="Đóng menu" onClick={() => setMenuOpen(false)}><X size={18} aria-hidden /></button>}
        </div>

        <PlayerCard role={role} />

        {groups.map((g) => (
          <div key={g.label} className="nav-group">
            <span className="nav-group__label">{g.label}</span>
            {g.items.map((it) => (
              <NavLink key={it.to} to={it.to} end={it.to === '/'} className={({ isActive }) => cx('nav-link', isActive && 'is-active')}>
                <it.icon size={20} />
                {it.label}
                {!!it.badge && <span className={cx('nav-link__badge', it.hot && 'nav-link__badge--hot')}>{it.badge}</span>}
              </NavLink>
            ))}
          </div>
        ))}

        <div className="nav-group">
          <span className="nav-group__label">Cá nhân</span>
          <NavLink to="/profile" className={({ isActive }) => cx('nav-link', isActive && 'is-active')}><UserRound size={20} /> Hồ sơ</NavLink>
        </div>

        <div className="sidebar__tip"><strong>{tip[0]}</strong><span>{tip[1]}</span></div>
        <button type="button" className="sidebar__logout" onClick={doLogout}><LogOut size={18} aria-hidden /> Đăng xuất</button>
      </nav>

      <main className="main">
        <div className="topbar">
          <span className="muted">Xin chào, <b style={{ color: 'var(--ink)' }}>{user?.name}</b></span>
          <Hud role={role} />
          <NotificationBell />
        </div>
        <Outlet />
      </main>
    </div>
  )
}

/** Admin vừa đặt mật khẩu tạm → phải đổi mật khẩu trước khi dùng tiếp */
function ForcedPasswordChange() {
  const qc = useQueryClient()
  return (
    <section className="card stack" style={{ maxWidth: 640 }}>
      <div className="stack stack--sm">
        <h1>Đổi mật khẩu để tiếp tục</h1>
        <p className="muted">Bạn đang đăng nhập bằng mật khẩu tạm do Admin cấp. Hãy đặt mật khẩu mới của riêng bạn. Ô "Mật khẩu hiện tại" là mật khẩu tạm.</p>
      </div>
      <ChangePasswordForm onDone={() => qc.invalidateQueries({ queryKey: ['me'] })} />
    </section>
  )
}
