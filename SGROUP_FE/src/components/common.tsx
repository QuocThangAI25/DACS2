import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Inbox } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { useDirectory } from '@/lib/queries'
import { shortId } from '@/lib/format'
import { cx } from '@/lib/utils'
import type { SubmissionStatus } from '@/lib/types'

/** Tiêu đề trang + nút quay lại + các nút thao tác bên phải */
export function PageHeader({ title, description, actions, back }: {
  title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: { to: string; label: string }
}) {
  return (
    <div>
      {back && <Link to={back.to} className="back-link"><ArrowLeft size={18} aria-hidden /> {back.label}</Link>}
      <div className="page-head">
        <div className="grow">
          <h1>{title}</h1>
          {description && <p className="page-head__desc">{description}</p>}
        </div>
        {actions && <div className="row">{actions}</div>}
      </div>
    </div>
  )
}

export function EmptyState({ title, description, action, className }: {
  title: string; description?: string; action?: ReactNode; className?: string
}) {
  return (
    <div className={cx('empty', className)}>
      <span className="empty__icon"><Inbox size={24} aria-hidden /></span>
      <p className="empty__title">{title}</p>
      {description && <p className="muted small" style={{ maxWidth: 380 }}>{description}</p>}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  )
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="stack stack--sm" aria-busy="true" aria-label="Đang tải">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" />)}
    </div>
  )
}

export function ErrorNote({ message }: { message: string }) {
  return <div role="alert" className="alert">{message}</div>
}

const STATUS: Record<SubmissionStatus, { label: string; cls: string }> = {
  DRAFT: { label: 'Bản nháp', cls: 'badge' },
  SUBMITTED: { label: 'Đã nộp · chờ chấm', cls: 'badge badge--lav' },
  RETURNED: { label: 'Cần sửa lại', cls: 'badge badge--coral' },
  REVIEWED: { label: 'Đã chấm', cls: 'badge badge--lime' },
}
export function SubmissionBadge({ status }: { status?: SubmissionStatus | null }) {
  if (!status) return <span className="badge badge--muted">Chưa làm</span>
  return <span className={STATUS[status].cls}>{STATUS[status].label}</span>
}

/** Ô số liệu lớn có icon góc phải */
export function StatTile({ label, value, hint, icon, tone }: {
  label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: 'lime' | 'coral' | 'gold' | 'lav' | 'salmon'
}) {
  return (
    <div className={cx('stat-tile', tone && `stat-tile--${tone}`)}>
      {icon && <span className="stat-tile__icon" aria-hidden>{icon}</span>}
      <span className="stat-tile__label">{label}</span>
      <span className="stat-tile__value">{value}</span>
      {hint && <span className="stat-tile__hint">{hint}</span>}
    </div>
  )
}

/** Tên các mentor của lớp: "An, Bình" hoặc "Chưa có" (dùng tên backend trả kèm, học viên cũng thấy được) */
export function useMentorNames() {
  const { user } = useAuth()
  const userName = useUserName()
  return (c: { mentor_ids: string[]; mentors?: { id: string; name: string }[] }) => {
    if (!c.mentor_ids.length) return 'Chưa có'
    return c.mentor_ids.map((id) => {
      const name = c.mentors?.find((m) => m.id === id)?.name
      return name ? (id === user?.id ? `${name} (bạn)` : name) : userName(id)
    }).join(', ')
  }
}

/**
 * Tên hiển thị của một user theo id, lấy từ danh bạ (những người học chung lớp với mình; Admin thấy tất cả).
 * Người không chung lớp nào → hiện mã rút gọn.
 */
export function useUserName() {
  const { user } = useAuth()
  const people = useDirectory(!!user && !user.must_change_password)
  return (id?: string | null) => {
    if (!id) return '—'
    if (id === user?.id) return `${user.name} (bạn)`
    const found = people.data?.find((u) => u.id === id)
    return found ? found.name : `Thành viên #${shortId(id)}`
  }
}
