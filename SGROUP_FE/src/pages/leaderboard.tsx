import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Crown, Trophy } from 'lucide-react'
import { EmptyState, ErrorNote, ListSkeleton } from '@/components/common'
import { Avatar } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useClasses } from '@/lib/queries'
import { levelInfo } from '@/lib/game'
import { cx } from '@/lib/utils'

type Row = { rank: number; id: string; name: string; avt_url: string | null; xp: number; level: number; lessons: number; bosses: number }
type Board = { period: Period; total: number; items: Row[]; me: Row | null }
type Period = 'week' | 'month' | 'all'

const PERIODS: { key: Period; label: string }[] = [
  { key: 'week', label: '7 ngày qua' },
  { key: 'month', label: '30 ngày qua' },
  { key: 'all', label: 'Mọi thời điểm' },
]

export function useLeaderboard(classId: string, period: Period, limit = 50) {
  return useQuery({
    queryKey: ['leaderboard', classId, period, limit],
    queryFn: () => api<Board>({ url: '/stats/leaderboard', params: { classId: classId || undefined, period, limit } }),
  })
}

function Podium({ rows, meId }: { rows: Row[]; meId?: string }) {
  // thứ tự hiển thị: hạng 2 – hạng 1 – hạng 3
  const order = [rows[1], rows[0], rows[2]]
  return (
    <div className="podium" aria-label="Top 3">
      {order.map((r, i) => r && (
        <div key={r.id} className={cx('podium__slot', `podium__slot--${r.rank <= 3 ? r.rank : 3}`, r.id === meId && 'is-me')} style={{ order: i }}>
          {r.rank === 1 && <Crown className="podium__crown" size={28} aria-hidden />}
          <Avatar name={r.name} />
          <b className="podium__name truncate">{r.name}{r.id === meId ? ' (bạn)' : ''}</b>
          <span className="badge badge--dark badge--xp"><span className="num">{r.xp.toLocaleString('vi-VN')}</span> XP</span>
          <div className="podium__block"><span className="num">#{r.rank}</span></div>
        </div>
      ))}
    </div>
  )
}

export function LeaderboardPage() {
  const { user } = useAuth()
  const classes = useClasses()
  const [classId, setClassId] = useState('')
  const [period, setPeriod] = useState<Period>('week')
  const board = useLeaderboard(classId, period)
  const data = board.data
  const meShown = data?.items.some((r) => r.id === user?.id)

  return (
    <div className="stack">
      <div className="row" style={{ gap: 12 }}>
        <div className="stack stack--sm">
          <h1 className="row" style={{ gap: 10 }}><Trophy size={28} aria-hidden /> Bảng xếp hạng</h1>
          <span className="muted">XP = 50 mỗi chặng học xong + tới 200 mỗi trùm (bài tập) theo điểm được chấm</span>
        </div>
      </div>

      <div className="row" style={{ gap: 10 }}>
        <label className="sr-only" htmlFor="lb-class">Lớp</label>
        <select id="lb-class" className="select" style={{ width: 'auto', minWidth: 220 }} value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">Tất cả lớp của tôi</option>
          {(classes.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="tabs" role="tablist" aria-label="Khoảng thời gian">
          {PERIODS.map((p) => (
            <button key={p.key} type="button" role="tab" className="tab" aria-selected={period === p.key} onClick={() => setPeriod(p.key)}>{p.label}</button>
          ))}
        </div>
      </div>

      {data?.me && (
        <section className="card card--flat row" style={{ background: 'var(--lime-soft)', gap: 16 }} aria-label="Hạng của bạn">
          <span className="num" style={{ fontSize: 36, fontWeight: 800 }}>#{data.me.rank}</span>
          <span className="stack stack--sm">
            <b>Hạng của bạn trên {data.total} người chơi</b>
            <span className="small muted">{data.me.xp.toLocaleString('vi-VN')} XP · {data.me.lessons} chặng · {data.me.bosses} trùm · {levelInfo(data.me.xp).title}</span>
          </span>
        </section>
      )}

      {board.error ? <ErrorNote message={errorMessage(board.error)} /> : !data ? <ListSkeleton rows={6} /> : !data.items.length ? (
        <EmptyState title="Chưa có học viên nào trong bảng xếp hạng" />
      ) : (
        <>
          {data.items.some((r) => r.xp > 0) && <Podium rows={data.items.slice(0, 3)} meId={user?.id} />}
          <section className="card">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Hạng</th>
                    <th scope="col">Người chơi</th>
                    <th scope="col" className="center">Cấp</th>
                    <th scope="col" className="center">Chặng</th>
                    <th scope="col" className="center">Trùm</th>
                    <th scope="col" className="right">XP</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.items, ...(!meShown && data.me ? [data.me] : [])].map((r, i) => (
                    <tr key={`${r.id}-${i}`} className={cx(r.id === user?.id && 'is-selected')}>
                      <td><b className="num">{r.rank <= 3 && r.xp > 0 ? ['🥇', '🥈', '🥉'][r.rank - 1] : `#${r.rank}`}</b></td>
                      <td><span className="row row--nowrap"><Avatar name={r.name} /><b>{r.name}</b>{r.id === user?.id && <span className="badge badge--lime">Bạn</span>}</span></td>
                      <td className="center num">{r.level}</td>
                      <td className="center num">{r.lessons}</td>
                      <td className="center num">{r.bosses}</td>
                      <td className="right"><b className="num">{r.xp.toLocaleString('vi-VN')}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
