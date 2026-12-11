import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { GraduationCap, Loader2, Play, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Field } from '@/components/dialogs'
import { ErrorNote } from '@/components/common'
import { Star } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'

/** Màn hình mở đầu kiểu game ở bên trái */
function AuthArt() {
  return (
    <section className="auth__art">
      <div className="row">
        <span className="brand__logo" style={{ background: 'var(--lime)' }}><GraduationCap size={24} aria-hidden /></span>
        <span className="brand__name">SGroup Classroom</span>
        <span className="tag-pixel" style={{ background: 'var(--gold)', color: 'var(--ink)', alignSelf: 'center' }}>SEASON 1</span>
      </div>

      <div className="auth__scene" aria-hidden>
        <div className="bob" style={{ position: 'absolute', left: 40, top: 70 }}>
          <svg width="360" height="200" viewBox="0 0 360 200">
            <path d="M30 70h300l-40 70-50 40H130l-60-40Z" fill="#6B4A2B" stroke="#000" strokeWidth="3" strokeLinejoin="round" />
            <ellipse cx="180" cy="70" rx="152" ry="34" fill="#8DB01A" stroke="#000" strokeWidth="3" />
            <ellipse cx="180" cy="62" rx="148" ry="30" fill="#C6F432" />
            <path d="M70 66c30 12 80 16 110 6s70-14 100 0" fill="none" stroke="#FBF8F3" strokeWidth="8" strokeLinecap="round" strokeDasharray="1 16" />
            <circle cx="70" cy="62" r="13" fill="#fff" stroke="#17132B" strokeWidth="3" />
            <path d="m64 62 4 4 8-8" fill="none" stroke="#17132B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="180" cy="70" r="15" fill="#5B3DF5" stroke="#17132B" strokeWidth="3" />
            <path d="M176 63v14l11-7Z" fill="#fff" />
            <rect x="268" y="36" width="34" height="34" rx="7" fill="#FF6B4A" stroke="#17132B" strokeWidth="3" />
            <path d="M273 36 270 24l9 6 6-9 6 9 9-6-3 12" fill="#FFC83D" stroke="#17132B" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M110 50V20" stroke="#17132B" strokeWidth="3" />
            <path d="M110 20h26l-6 8 6 8h-26Z" fill="#FFC83D" stroke="#17132B" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="sticker sticker--tilt-left" style={{ position: 'absolute', left: 0, top: 0, background: 'var(--accent)', color: '#fff', borderColor: '#FBF8F3', boxShadow: '0 6px 0 #000', flexDirection: 'row', alignItems: 'center' }}>
          <span className="lv-pill" style={{ background: 'var(--lime)', color: 'var(--ink)' }}>LV.7</span>
          <span className="bold small">Học giả tập sự</span>
        </div>
        <div className="sticker" style={{ position: 'absolute', left: 340, top: 4, background: 'var(--coral)', borderColor: '#FBF8F3', boxShadow: '0 6px 0 #000', transform: 'rotate(5deg)' }}>
          <span className="tiny bold">Trùm tuần này</span>
          <b className="num" style={{ fontSize: 20 }}>CRUD API</b>
          <span className="badge badge--gold badge--xp">+200 XP</span>
        </div>
        <div className="sticker" style={{ position: 'absolute', left: 10, top: 236, flexDirection: 'row', alignItems: 'center', borderRadius: 999, padding: '8px 16px', borderColor: '#FBF8F3', boxShadow: '0 5px 0 #000' }}>
          <Star size={18} /> <b className="small">Đã chấm 8.5/10 · 3 sao</b>
        </div>
      </div>

      <div className="stack stack--sm">
        <h2 className="auth__headline">Mỗi bài học là một <span style={{ color: 'var(--lime)' }}>chặng</span>, mỗi bài tập là một <span style={{ color: '#FF8F75' }}>trùm</span>.</h2>
        <p style={{ color: '#D6D2E6', maxWidth: 470 }}>Học để lấy XP, giữ chuỗi ngày, mở khóa huy hiệu. Mentor chấm điểm và nhận xét ngay trên bản đồ của bạn.</p>
      </div>
    </section>
  )
}

function AuthShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="auth">
      <AuthArt />
      <section className="auth__side">
        <div className="auth__form">
          <span className="auth__player pixel">PLAYER 1</span>
          <div className="stack stack--sm">
            <h1>{title}</h1>
            <p className="muted">{description}</p>
          </div>
          {children}
        </div>
      </section>
    </div>
  )
}

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  if (user) return <Navigate to="/" replace />

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setPending(true); setError('')
    try {
      await login(String(f.get('email')), String(f.get('password')))
      const from = (location.state as { from?: string } | null)?.from
      navigate(from || '/', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally { setPending(false) }
  }

  return (
    <AuthShell title="Đăng nhập" description="Chào mừng trở lại! Dùng email đã đăng ký.">
      <form onSubmit={submit} className="stack">
        {error && <ErrorNote message={error} />}
        <Field label="Email" htmlFor="email"><input className="input" id="email" name="email" type="email" autoComplete="email" placeholder="ban@sgroup.vn" required /></Field>
        <Field label="Mật khẩu" htmlFor="password"><input className="input" id="password" name="password" type="password" autoComplete="current-password" required /></Field>
        <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
          {pending ? <Loader2 size={20} className="spin" aria-hidden /> : <Play size={18} fill="currentColor" aria-hidden />} Vào lớp học
        </button>
        <div className="divider">Người chơi mới?</div>
        <Link to="/register" className="btn btn--block"><UserRound size={18} aria-hidden /> Tạo tài khoản</Link>
      </form>
    </AuthShell>
  )
}

export function RegisterPage() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const password = String(f.get('password'))
    if (password !== f.get('confirm')) { setError('Mật khẩu nhập lại không khớp'); return }
    setPending(true); setError('')
    try {
      await api({ url: '/auth/register', method: 'POST', data: { name: f.get('name'), email: f.get('email'), password } })
      toast.success('Đăng ký thành công, hãy đăng nhập')
      navigate('/login')
    } catch (err) {
      setError(errorMessage(err))
    } finally { setPending(false) }
  }

  return (
    <AuthShell title="Tạo nhân vật" description="Tài khoản mới bắt đầu với vai trò học viên.">
      <form onSubmit={submit} className="stack">
        {error && <ErrorNote message={error} />}
        <Field label="Họ và tên" htmlFor="name"><input className="input" id="name" name="name" minLength={2} maxLength={50} autoComplete="name" required /></Field>
        <Field label="Email" htmlFor="email"><input className="input" id="email" name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Mật khẩu" htmlFor="password" hint="Tối thiểu 6 ký tự, có cả chữ và số.">
          <input className="input" id="password" name="password" type="password" minLength={6} autoComplete="new-password" required />
        </Field>
        <Field label="Nhập lại mật khẩu" htmlFor="confirm"><input className="input" id="confirm" name="confirm" type="password" autoComplete="new-password" required /></Field>
        <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
          {pending && <Loader2 size={20} className="spin" aria-hidden />} Tạo tài khoản
        </button>
        <p className="small muted" style={{ textAlign: 'center' }}>Đã có tài khoản? <Link to="/login" className="bold" style={{ color: 'var(--accent)' }}>Đăng nhập</Link></p>
      </form>
    </AuthShell>
  )
}
