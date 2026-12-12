import { Link } from 'react-router-dom'
import { ClipboardCheck, Table2 } from 'lucide-react'
import { EmptyState } from '@/components/common'
import { GradingQueueList } from '@/pages/dashboard'
import { useAuth } from '@/lib/auth'
import { useClasses } from '@/lib/queries'

/** Trang "Chấm bài" của nhóm Dẫn dắt: hàng chờ chấm + lối tắt tới bảng điểm các lớp mình dẫn */
export function GradingPage() {
  const { mentorClassIds, isAdmin } = useAuth()
  const classes = useClasses()
  const mine = (classes.data ?? []).filter((c) => isAdmin || mentorClassIds.has(c.id))
  return (
    <div className="stack">
      <div className="stack stack--sm">
        <h1 className="row" style={{ gap: 10 }}><ClipboardCheck size={28} aria-hidden /> Chấm bài</h1>
        <span className="muted">Bài nộp đang chờ chấm trong các lớp bạn dẫn dắt</span>
      </div>
      <section className="card"><GradingQueueList limit={100} /></section>
      <section className="card">
        <div className="card__head"><h2>Bảng điểm các lớp</h2></div>
        {!mine.length ? <EmptyState title="Bạn chưa dẫn dắt lớp nào" /> : (
          <div className="row" style={{ gap: 8 }}>
            {mine.map((c) => <Link key={c.id} to={`/classes/${c.id}/gradebook`} className="btn btn--sm"><Table2 size={14} aria-hidden /> {c.name}</Link>)}
          </div>
        )}
      </section>
    </div>
  )
}
