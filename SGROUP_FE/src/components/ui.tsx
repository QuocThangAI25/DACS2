/**
 * Các mảnh giao diện nhỏ dùng lại nhiều nơi.
 * Mỗi component chỉ trả về HTML + class CSS (xem src/styles/game.css).
 */
import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { initials } from '@/lib/format'
import { cx } from '@/lib/utils'

// ---------- Hộp thoại dùng thẻ <dialog> gốc của trình duyệt ----------
export function Modal({ open, onClose, labelledBy, children }: {
  open: boolean; onClose: () => void; labelledBy?: string; children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (open && d && !d.open) d.showModal()
  }, [open])
  if (!open) return null
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={labelledBy}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      // bấm ra vùng tối bên ngoài để đóng
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      {children}
    </dialog>
  )
}

// ---------- Ảnh đại diện ----------
export function Avatar({ name, src, size, color, className }: {
  name?: string | null; src?: string | null; size?: number; color?: string; className?: string
}) {
  return (
    <span className={cx('avatar', className)} style={{ width: size, height: size, background: color }}>
      {src ? <img src={src} alt="" /> : initials(name)}
    </span>
  )
}

// ---------- Thanh tiến độ ----------
export function Bar({ value, tone, label }: { value: number; tone?: 'coral' | 'lime' | 'gold'; label?: string }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className={cx('bar', tone && `bar--${tone}`)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="bar__fill" style={{ width: `${v}%` }} />
    </div>
  )
}

export function XpBar({ pct, label = 'Kinh nghiệm' }: { pct: number; label?: string }) {
  return (
    <div className="xp-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="xp-bar__fill" style={{ width: `${pct}%` }} />
    </div>
  )
}

/** Vòng tiến độ tròn */
export function Ring({ pct, size = 128, color = 'var(--accent)', children }: { pct: number; size?: number; color?: string; children?: ReactNode }) {
  const r = size / 2 - 10
  const c = 2 * Math.PI * r
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg aria-hidden width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth="14" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="14" strokeLinecap="round"
          strokeDasharray={`${(c * pct) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>{children}</div>
    </div>
  )
}

// ---------- Hình vẽ SVG (trang trí) ----------
export function Star({ size = 14, filled = true }: { size?: number; filled?: boolean }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24">
      <path d="M12 2l2.6 6.4L21 9l-5 4.4L17.5 20 12 16.6 6.5 20 8 13.4 3 9l6.4-.6Z" fill={filled ? '#FFC83D' : '#E4DEFF'} stroke="#17132B" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

export function Stars({ count, size }: { count: number; size?: number }) {
  return (
    <span style={{ display: 'inline-flex', gap: 2 }} role="img" aria-label={`${count} trên 3 sao`}>
      {[0, 1, 2].map((i) => <Star key={i} size={size} filled={i < count} />)}
    </span>
  )
}

export function Crown({ size = 22 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={(size * 24) / 34} viewBox="0 0 34 24">
      <path d="M3 21 1 5l9 7 7-10 7 10 9-7-2 16Z" fill="#FFC83D" stroke="#17132B" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  )
}

export function Flame({ size = 26 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24">
      <path d="M12 2c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.4-5 .2 1.8 1 2.8 2.1 3.2C11 8.5 11 5 12 2Z" fill="#FF6B4A" stroke="#17132B" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12 13c.8 1.4 2.4 2 2.4 4a2.4 2.4 0 0 1-4.8 0c0-1.2.9-2.3 2.4-4Z" fill="#FFC83D" />
    </svg>
  )
}

export function Chest({ size = 170 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={(size * 150) / 170} viewBox="0 0 170 150">
      <ellipse cx="80" cy="140" rx="62" ry="8" fill="#17132B" fillOpacity="0.35" />
      <path d="M126 72 150 58v58l-24 16Z" fill="#C97E00" stroke="#17132B" strokeWidth="3" strokeLinejoin="round" />
      <rect x="24" y="72" width="102" height="60" rx="4" fill="#FFB020" stroke="#17132B" strokeWidth="3" />
      <path d="M24 72V52c0-12 8-20 20-20h62c12 0 20 8 20 20v20Z" fill="#FFC83D" stroke="#17132B" strokeWidth="3" strokeLinejoin="round" />
      <path d="M126 72V52c0-12-8-20-20-20l22-13c12 0 22 8 22 20v19Z" fill="#E09400" stroke="#17132B" strokeWidth="3" strokeLinejoin="round" />
      <rect x="24" y="68" width="102" height="9" fill="#17132B" />
      <rect x="62" y="32" width="9" height="100" fill="#17132B" fillOpacity="0.85" />
      <rect x="80" y="32" width="9" height="100" fill="#17132B" fillOpacity="0.85" />
      <rect x="63" y="62" width="25" height="26" rx="4" fill="#C6F432" stroke="#17132B" strokeWidth="3" />
      <circle cx="75.5" cy="73" r="3.4" fill="#17132B" />
      <path d="M75.5 75v6" stroke="#17132B" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export function BossFace({ size = 36 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#17132B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 11a7 7 0 0 1 14 0v3l2 3H3l2-3Z" fill="#FFFFFF" />
      <circle cx="9.5" cy="12" r="1.3" fill="#17132B" />
      <circle cx="14.5" cy="12" r="1.3" fill="#17132B" />
      <path d="M9 20h6" />
    </svg>
  )
}

export function BossRobot({ size = 190 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 190 190">
      <ellipse cx="95" cy="178" rx="66" ry="9" fill="#17132B" fillOpacity="0.35" />
      <path d="M150 62 172 48v86l-22 18Z" fill="#B5341A" stroke="#17132B" strokeWidth="4" strokeLinejoin="round" />
      <path d="M40 62 62 48h110l-22 14Z" fill="#FFB8A6" stroke="#17132B" strokeWidth="4" strokeLinejoin="round" />
      <rect x="40" y="62" width="110" height="90" rx="10" fill="#FFFFFF" stroke="#17132B" strokeWidth="4" />
      <rect x="54" y="80" width="82" height="34" rx="8" fill="#17132B" />
      <rect x="66" y="90" width="16" height="14" rx="3" fill="#C6F432" />
      <rect x="108" y="90" width="16" height="14" rx="3" fill="#C6F432" />
      <path d="M64 132h62" stroke="#17132B" strokeWidth="5" strokeLinecap="round" />
      <path d="M72 126v12M88 126v12M104 126v12M120 126v12" stroke="#17132B" strokeWidth="3" />
      <path d="M40 100H22v26h18M150 100h18" fill="none" stroke="#17132B" strokeWidth="5" strokeLinecap="round" />
      <path d="M58 48 52 20l20 14 23-24 23 24 20-14-6 28" fill="#FFC83D" stroke="#17132B" strokeWidth="4" strokeLinejoin="round" />
    </svg>
  )
}

/** Huy hiệu hình lục giác */
export function HexBadge({ color, earned, children }: { color: string; earned: boolean; children?: ReactNode }) {
  return (
    <span style={{ position: 'relative', width: 72, height: 80, display: 'inline-block' }}>
      <svg aria-hidden width="72" height="80" viewBox="0 0 72 80" style={{ position: 'absolute', inset: 0 }}>
        {earned && <path d="M36 6 64 22v34L36 72 8 56V22Z" fill="#000" fillOpacity="0.35" transform="translate(0 5)" />}
        <path d="M36 4 64 20v34L36 70 8 54V20Z" fill={earned ? color : '#2C2747'} stroke={earned ? '#FBF8F3' : '#45406A'} strokeWidth="3"
          strokeDasharray={earned ? undefined : '6 5'} strokeLinejoin="round" />
      </svg>
      <span style={{ position: 'absolute', inset: '0 0 8px', display: 'grid', placeItems: 'center' }}>{children}</span>
    </span>
  )
}

// ---------- Ô mật khẩu có nút hiện / ẩn ----------
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [show, setShow] = useState(false)
  return (
    <span className="password-input">
      <input {...props} className={cx('input', props.className)} type={show ? 'text' : 'password'} />
      <button type="button" className="password-input__toggle" onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={show} title={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
        {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
      </button>
    </span>
  )
}
