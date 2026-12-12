import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Bell, CheckCheck, Clock, FilePlus2, RotateCcw, Send, Star } from 'lucide-react'
import { api } from '@/lib/api'
import { fmtDateTime } from '@/lib/format'
import { cx } from '@/lib/utils'
import type { AppNotification } from '@/lib/types'

const ICON: Record<AppNotification['type'], typeof Bell> = {
  ASSIGNMENT_NEW: FilePlus2,
  SUBMISSION_NEW: Send,
  SUBMISSION_REVIEWED: Star,
  SUBMISSION_RETURNED: RotateCcw,
  DEADLINE_SOON: Clock,
}

type Feed = { items: AppNotification[]; unread: number }

/** Chuông thông báo: tự cập nhật mỗi 30 giây, bấm vào thông báo thì mở trang liên quan */
export function NotificationBell() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const lastUnread = useRef<number | null>(null)
  const feed = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<Feed>({ url: '/notifications' }),
    refetchInterval: 30_000,
  })
  const unread = feed.data?.unread ?? 0

  // Có thông báo mới trong lúc đang dùng → báo nhẹ 1 lần
  useEffect(() => {
    if (!feed.data) return
    const newest = feed.data.items.find((n) => !n.read_at)
    if (lastUnread.current !== null && unread > lastUnread.current && newest) toast(newest.title, { icon: '🔔' })
    lastUnread.current = unread
  }, [feed.data, unread])

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey) }
  }, [open])

  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] })
  const openItem = async (n: AppNotification) => {
    setOpen(false)
    if (!n.read_at) await api({ url: `/notifications/${n.id}/read`, method: 'PATCH' }).catch(() => undefined)
    refresh()
    if (n.link) navigate(n.link)
  }
  const readAll = async () => {
    await api({ url: '/notifications/read-all', method: 'POST' })
    refresh()
  }

  return (
    <div className="notif" ref={box}>
      <button type="button" className={cx('hud-chip notif__button', unread > 0 && 'notif__button--unread')} aria-label={`Thông báo${unread ? ` (${unread} chưa đọc)` : ''}`}
        aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Bell size={20} aria-hidden />
        {unread > 0 && <span className="notif__count num">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="notif__panel" role="dialog" aria-label="Thông báo">
          <div className="notif__head">
            <b>Thông báo</b>
            {unread > 0 && <button type="button" className="btn btn--sm btn--ghost" onClick={readAll}><CheckCheck size={14} aria-hidden /> Đọc hết</button>}
          </div>
          {!feed.data?.items.length ? <p className="small muted" style={{ padding: 16 }}>Chưa có thông báo nào.</p> : (
            <ul className="notif__list">
              {feed.data.items.map((n) => {
                const Icon = ICON[n.type] ?? Bell
                return (
                  <li key={n.id}>
                    <button type="button" className={cx('notif__item', !n.read_at && 'notif__item--unread')} onClick={() => openItem(n)}>
                      <span className={cx('notif__icon', `notif__icon--${n.type.toLowerCase()}`)}><Icon size={16} aria-hidden /></span>
                      <span className="notif__text">
                        <b className="small">{n.title}</b>
                        {n.body && <span className="tiny muted notif__body">{n.body}</span>}
                        <span className="tiny muted">{fmtDateTime(n.created_at)}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
