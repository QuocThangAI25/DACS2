import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { BadgeCheck, GraduationCap, KeyRound, Loader2, MailCheck, Play, UserRound } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { toast } from 'sonner'
import { Field } from '@/components/dialogs'
import { ErrorNote } from '@/components/common'
import { PasswordInput, Star } from '@/components/ui'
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
  const [unverified, setUnverified] = useState<Pending | null>(null)
  const [pending, setPending] = useState(false)
  if (user) return <Navigate to="/" replace />

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setPending(true); setError(''); setUnverified(null)
    try {
      await login(String(f.get('email')), String(f.get('password')))
      const from = (location.state as { from?: string } | null)?.from
      navigate(from || '/', { replace: true })
    } catch (err) {
      const msg = errorMessage(err)
      setError(msg)
      const ticket = axios.isAxiosError(err) ? (err.response?.data as { data?: { verificationTicket?: string } })?.data?.verificationTicket : undefined
      if (msg === UNVERIFIED && ticket) setUnverified({ email: String(f.get('email')), password: String(f.get('password')), ticket })
    } finally { setPending(false) }
  }

  return (
    <AuthShell title="Đăng nhập" description="Chào mừng trở lại! Dùng email đã đăng ký.">
      <form onSubmit={submit} className="stack">
        {error && <ErrorNote message={error} />}
        {unverified && <AwaitVerification {...unverified} />}
        {unverified && <ResendVerification email={unverified.email} />}
        <Field label="Email" htmlFor="email"><input className="input" id="email" name="email" type="email" autoComplete="email" placeholder="ban@sgroup.vn" required /></Field>
        <Field label="Mật khẩu" htmlFor="password"><PasswordInput id="password" name="password" autoComplete="current-password" required /></Field>
        <Link to="/forgot-password" className="small bold" style={{ color: 'var(--accent)', alignSelf: 'flex-end', marginTop: -6 }}>Quên mật khẩu?</Link>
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
  const [registered, setRegistered] = useState<Pending | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const password = String(f.get('password'))
    if (password !== f.get('confirm')) { setError('Mật khẩu nhập lại không khớp'); return }
    setPending(true); setError('')
    try {
      const data = await api<{ verificationTicket: string }>({ url: '/auth/register', method: 'POST', data: { name: f.get('name'), email: f.get('email'), password } })
      setRegistered({ email: String(f.get('email')), password, ticket: data.verificationTicket })
    } catch (err) {
      setError(errorMessage(err))
    } finally { setPending(false) }
  }

  return (
    <AuthShell title="Tạo nhân vật" description="Tài khoản mới bắt đầu với vai trò học viên.">
      {registered ? (
        <div className="stack">
          <div className="card card--flat stack stack--sm" style={{ background: 'var(--lime-soft)' }}>
            <b className="row" style={{ gap: 8 }}><MailCheck size={20} aria-hidden /> Xác nhận email để kích hoạt tài khoản</b>
            <p className="small">Chúng tôi vừa gửi email xác nhận tới <b>{registered.email}</b>. Mở email và bấm <b>Xác nhận email</b> (link dùng trong <b>24 giờ</b>).</p>
            <p className="tiny muted">Không thấy email? Xem thư mục Spam, gửi lại bên dưới, hoặc nhờ Admin xác nhận giúp.</p>
          </div>
          <AwaitVerification {...registered} />
          <ResendVerification email={registered.email} />
          <Link to="/login" className="btn btn--primary btn--block">Đến trang đăng nhập</Link>
        </div>
      ) : (
      <form onSubmit={submit} className="stack">
        {error && <ErrorNote message={error} />}
        <Field label="Họ và tên" htmlFor="name"><input className="input" id="name" name="name" minLength={2} maxLength={50} autoComplete="name" required /></Field>
        <Field label="Email" htmlFor="email"><input className="input" id="email" name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Mật khẩu" htmlFor="password" hint="Tối thiểu 6 ký tự, có cả chữ và số.">
          <PasswordInput id="password" name="password" minLength={6} autoComplete="new-password" required />
        </Field>
        <Field label="Nhập lại mật khẩu" htmlFor="confirm"><PasswordInput id="confirm" name="confirm" autoComplete="new-password" required /></Field>
        <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
          {pending && <Loader2 size={20} className="spin" aria-hidden />} Tạo tài khoản
        </button>
        <p className="small muted" style={{ textAlign: 'center' }}>Đã có tài khoản? <Link to="/login" className="bold" style={{ color: 'var(--accent)' }}>Đăng nhập</Link></p>
      </form>
      )}
    </AuthShell>
  )
}

const UNVERIFIED = 'Email chưa được xác nhận. Hãy mở email xác nhận trong hộp thư của bạn.'

type Pending = { email: string; password: string; ticket: string }
const badTicket = (err: unknown) => axios.isAxiosError(err) && err.response?.status === 400

/** Hỏi backend mỗi 4 giây: email được xác nhận (ở tab khác, máy khác, điện thoại…) thì tự đăng nhập luôn */
function AwaitVerification({ email, password, ticket }: Pending) {
  const { login } = useAuth()
  const navigate = useNavigate()
  const done = useRef(false)
  const status = useQuery({
    queryKey: ['verification-status', ticket],
    queryFn: () => api<{ verified: boolean }>({ url: '/auth/verification-status', params: { ticket } }),
    // Dừng khi đã xác nhận hoặc vé hỏng (400); lỗi mạng / backend đang khởi động lại thì cứ hỏi tiếp
    refetchInterval: (q) => (q.state.data?.verified || badTicket(q.state.error) ? false : 4000),
    refetchIntervalInBackground: true,
    retry: false,
  })
  useEffect(() => {
    if (!status.data?.verified || done.current) return
    done.current = true
    login(email, password)
      .then(() => { toast.success('Email đã được xác nhận – chào mừng bạn!'); navigate('/', { replace: true }) })
      .catch((err) => toast.error(errorMessage(err)))
  }, [status.data?.verified, email, password, login, navigate])

  if (badTicket(status.error)) return null // vé hết hạn (24 giờ): người dùng cứ đăng nhập lại như thường
  return (
    <p className="row small muted" style={{ gap: 8 }} role="status">
      {status.data?.verified ? <BadgeCheck size={16} aria-hidden /> : <Loader2 size={16} className="spin" aria-hidden />}
      {status.data?.verified ? 'Đã xác nhận, đang vào hệ thống…' : 'Đang chờ xác nhận – bấm link ở máy nào cũng được, trang này sẽ tự vào hệ thống.'}
    </p>
  )
}

/** Nút gửi lại email xác nhận (đợi 60 giây giữa 2 lần bấm) */
function ResendVerification({ email }: { email: string }) {
  const [wait, setWait] = useState(0)
  const [pending, setPending] = useState(false)
  useEffect(() => {
    if (!wait) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])
  const resend = async () => {
    setPending(true)
    try {
      await api({ url: '/auth/resend-verification', method: 'POST', data: { email } })
      toast.success('Đã gửi lại email xác nhận')
      setWait(60)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally { setPending(false) }
  }
  return (
    <button type="button" className="btn btn--block" disabled={pending || wait > 0} onClick={resend}>
      {pending ? <Loader2 size={18} className="spin" aria-hidden /> : <MailCheck size={18} aria-hidden />}
      {wait > 0 ? `Gửi lại sau ${wait}s` : 'Gửi lại email xác nhận'}
    </button>
  )
}

/** Mở link trong email xác nhận → kích hoạt tài khoản */
export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [state, setState] = useState<'loading' | 'ok' | 'error'>(token ? 'loading' : 'error')
  const [error, setError] = useState(token ? '' : 'Thiếu mã xác nhận trong link.')
  const sent = useRef(false) // StrictMode chạy effect 2 lần khi dev → chỉ gửi 1 lần (link dùng 1 lần)
  useEffect(() => {
    if (!token || sent.current) return
    sent.current = true
    api({ url: '/auth/verify-email', method: 'POST', data: { token } })
      .then(() => setState('ok'))
      .catch((err) => { setError(errorMessage(err)); setState('error') })
  }, [token])

  return (
    <AuthShell title="Xác nhận email" description="Kích hoạt tài khoản SGroup Classroom của bạn.">
      {state === 'loading' ? <p className="row muted"><Loader2 size={18} className="spin" aria-hidden /> Đang xác nhận…</p>
        : state === 'ok' ? (
          <div className="stack">
            <div className="card card--flat stack stack--sm" style={{ background: 'var(--lime-soft)' }}>
              <b className="row" style={{ gap: 8 }}><BadgeCheck size={20} aria-hidden /> Email đã được xác nhận!</b>
              <p className="small">Tài khoản của bạn đã được kích hoạt. Đăng nhập để bắt đầu học nhé.</p>
            </div>
            <Link to="/login" className="btn btn--primary btn--block"><Play size={18} fill="currentColor" aria-hidden /> Đăng nhập</Link>
          </div>
        ) : (
          <div className="stack">
            <ErrorNote message={error} />
            <p className="small muted">Nếu bạn đã xác nhận trước đó, cứ đăng nhập bình thường. Nếu chưa, nhập email để nhận link mới:</p>
            <ResendByEmail />
            <Link to="/login" className="btn btn--block">Quay lại đăng nhập</Link>
          </div>
        )}
    </AuthShell>
  )
}

function ResendByEmail() {
  const [email, setEmail] = useState('')
  return (
    <div className="stack stack--sm">
      <Field label="Email" htmlFor="resend-email"><input className="input" id="resend-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@sgroup.vn" /></Field>
      {/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && <ResendVerification email={email} />}
    </div>
  )
}

/** Bước 1: nhập email để nhận link đặt lại mật khẩu */
export function ForgotPasswordPage() {
  const { user } = useAuth()
  const [sentTo, setSentTo] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  if (user) return <Navigate to="/profile" replace />

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const email = String(new FormData(e.currentTarget).get('email')).trim()
    setPending(true); setError('')
    try {
      await api({ url: '/auth/forgot-password', method: 'POST', data: { email } })
      setSentTo(email)
    } catch (err) {
      setError(errorMessage(err))
    } finally { setPending(false) }
  }

  return (
    <AuthShell title="Quên mật khẩu" description="Nhập email đã đăng ký, chúng tôi sẽ gửi link đặt mật khẩu mới.">
      {sentTo ? (
        <div className="stack">
          <div className="card card--flat stack stack--sm" style={{ background: 'var(--lime-soft)' }}>
            <b className="row" style={{ gap: 8 }}><MailCheck size={20} aria-hidden /> Kiểm tra hộp thư của bạn</b>
            <p className="small">Nếu <b>{sentTo}</b> đã đăng ký, một email chứa link đặt lại mật khẩu vừa được gửi tới. Link dùng được <b>1 lần</b> trong <b>15 phút</b>.</p>
            <p className="tiny muted">Không thấy email? Xem thư mục Spam, hoặc nhờ Admin đặt lại mật khẩu cho bạn.</p>
          </div>
          <button type="button" className="btn btn--block" onClick={() => setSentTo('')}>Gửi lại</button>
          <Link to="/login" className="btn btn--primary btn--block">Quay lại đăng nhập</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="stack">
          {error && <ErrorNote message={error} />}
          <Field label="Email" htmlFor="email"><input className="input" id="email" name="email" type="email" autoComplete="email" placeholder="ban@sgroup.vn" required autoFocus /></Field>
          <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
            {pending ? <Loader2 size={20} className="spin" aria-hidden /> : <MailCheck size={18} aria-hidden />} Gửi link đặt lại
          </button>
          <p className="small muted" style={{ textAlign: 'center' }}>Nhớ ra rồi? <Link to="/login" className="bold" style={{ color: 'var(--accent)' }}>Đăng nhập</Link></p>
        </form>
      )}
    </AuthShell>
  )
}

/** Bước 2: mở link trong email → đặt mật khẩu mới */
export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  // Kiểm tra link ngay khi mở trang, để báo sớm nếu link đã hỏng
  const check = useQuery({
    queryKey: ['reset-token', token],
    // API không trả data → trả true, vì React Query không cho kết quả undefined
    queryFn: () => api({ url: '/auth/reset-password', params: { token } }).then(() => true),
    enabled: !!token, retry: false, staleTime: Infinity,
  })

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const newPassword = String(f.get('password'))
    if (newPassword !== f.get('confirm')) { setError('Mật khẩu nhập lại không khớp'); return }
    if (!/\p{L}/u.test(newPassword) || !/\p{Nd}/u.test(newPassword)) { setError('Mật khẩu phải có cả chữ và số'); return }
    setPending(true); setError('')
    try {
      await api({ url: '/auth/reset-password', method: 'POST', data: { token, newPassword } })
      toast.success('Đã đặt mật khẩu mới, hãy đăng nhập')
      navigate('/login', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally { setPending(false) }
  }

  const broken = !token || check.isError
  return (
    <AuthShell title="Đặt mật khẩu mới" description="Chọn mật khẩu mới cho tài khoản của bạn.">
      {check.isLoading ? <p className="row muted"><Loader2 size={18} className="spin" aria-hidden /> Đang kiểm tra link…</p> : broken ? (
        <div className="stack">
          <ErrorNote message={token ? errorMessage(check.error) : 'Thiếu mã đặt lại mật khẩu trong link.'} />
          <Link to="/forgot-password" className="btn btn--primary btn--block">Gửi link mới</Link>
          <Link to="/login" className="btn btn--block">Quay lại đăng nhập</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="stack">
          {error && <ErrorNote message={error} />}
          <Field label="Mật khẩu mới" htmlFor="password" hint="Tối thiểu 6 ký tự, có cả chữ và số.">
            <PasswordInput id="password" name="password" minLength={6} autoComplete="new-password" required autoFocus />
          </Field>
          <Field label="Nhập lại mật khẩu mới" htmlFor="confirm"><PasswordInput id="confirm" name="confirm" minLength={6} autoComplete="new-password" required /></Field>
          <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
            {pending ? <Loader2 size={20} className="spin" aria-hidden /> : <KeyRound size={18} aria-hidden />} Lưu mật khẩu mới
          </button>
        </form>
      )}
    </AuthShell>
  )
}
