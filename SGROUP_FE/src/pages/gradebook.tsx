import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Download, Loader2, RotateCcw, Table2 } from 'lucide-react'
import { EmptyState, ErrorNote, ListSkeleton } from '@/components/common'
import { Avatar } from '@/components/ui'
import { api, errorMessage, http } from '@/lib/api'
import { fmtDateTime } from '@/lib/format'
import { cx } from '@/lib/utils'
import type { Gradebook, GradeCellStatus } from '@/lib/types'

const CELL: Record<GradeCellStatus, { label: string; cls: string }> = {
  NONE: { label: '—', cls: 'muted' },
  MISSING: { label: 'Chưa nộp', cls: 'grade--missing' },
  DRAFT: { label: 'Nháp', cls: 'muted' },
  SUBMITTED: { label: 'Chờ chấm', cls: 'grade--pending' },
  RETURNED: { label: 'Cần sửa', cls: 'grade--returned' },
  REVIEWED: { label: '', cls: '' },
  GRADED: { label: '', cls: '' },
}

/** Tải file Excel bảng điểm (backend tạo file, có công thức Tổng / % / Trung bình) */
async function downloadExcel(classId: string) {
  const res = await http.get<Blob>(`/classes/${classId}/gradebook/export`, { responseType: 'blob' })
  const name = /filename="([^"]+)"/.exec(String(res.headers['content-disposition'] ?? ''))?.[1] ?? 'BangDiem.xlsx'
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export function GradebookPage() {
  const { id = '' } = useParams()
  const book = useQuery({ queryKey: ['gradebook', id], queryFn: () => api<Gradebook>({ url: `/classes/${id}/gradebook` }), enabled: !!id })
  const [downloading, setDownloading] = useState(false)
  const g = book.data

  const download = async () => {
    setDownloading(true)
    try {
      await downloadExcel(id)
      toast.success('Đã tải bảng điểm')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally { setDownloading(false) }
  }

  return (
    <div className="stack">
      <Link to={`/classes/${id}`} className="back-link" style={{ marginBottom: -10 }}>← Về lớp học</Link>
      <div className="row" style={{ gap: 12 }}>
        <div className="stack stack--sm">
          <h1 className="row" style={{ gap: 10 }}><Table2 size={28} aria-hidden /> Bảng điểm</h1>
          <span className="muted">{g?.classroom.name ?? '…'} · điểm lấy theo lần chấm mới nhất</span>
        </div>
        <button type="button" className="btn btn--primary" style={{ marginLeft: 'auto' }} disabled={!g || downloading} onClick={download}>
          {downloading ? <Loader2 size={18} className="spin" aria-hidden /> : <Download size={18} aria-hidden />} Tải Excel
        </button>
      </div>

      {book.error ? <ErrorNote message={errorMessage(book.error)} /> : !g ? <ListSkeleton rows={5} /> : !g.rows.length || !g.assignments.length ? (
        <EmptyState title={!g.rows.length ? 'Lớp chưa có học viên' : 'Lớp chưa có bài tập'} />
      ) : (
        <section className="card">
          <div className="table-wrap">
            <table className="table gradebook">
              <thead>
                <tr>
                  <th scope="col">Học viên</th>
                  {g.assignments.map((a) => (
                    <th key={a.id} scope="col" className="center">
                      <Link to={`/assignments/${a.id}`} className="gradebook__title">{a.title}</Link>
                      <span className="tiny muted" style={{ display: 'block' }}>tối đa {a.maximum_score}{a.deadline ? ` · hạn ${fmtDateTime(a.deadline)}` : ''}</span>
                    </th>
                  ))}
                  <th scope="col" className="center">Tổng</th>
                  <th scope="col" className="center">%</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((row) => (
                  <tr key={row.member.id}>
                    <th scope="row">
                      <span className="row row--nowrap"><Avatar name={row.member.name} />
                        <span><b>{row.member.name}</b><span className="tiny muted" style={{ display: 'block' }}>{row.member.email}</span></span>
                      </span>
                    </th>
                    {row.cells.map((c) => (
                      <td key={c.assignmentId} className={cx('center', CELL[c.status].cls)} title={c.submittedAt ? `Nộp ${fmtDateTime(c.submittedAt)}` : undefined}>
                        {c.score !== null ? <b className="num">{c.score}</b> : CELL[c.status].label}
                        {(c.late || (c.attempts ?? 0) > 1) && (
                          <span className="tiny" style={{ display: 'block' }}>
                            {c.late && <span className="badge badge--salmon">trễ</span>}{' '}
                            {(c.attempts ?? 0) > 1 && <span className="muted"><RotateCcw size={11} aria-hidden /> {c.attempts} lần</span>}
                          </span>
                        )}
                      </td>
                    ))}
                    <td className="center"><b className="num">{row.total}</b><span className="tiny muted">/{g.maxTotal}</span></td>
                    <td className="center num">{row.percent ?? '—'}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="small">Trung bình · đã chấm</th>
                  {g.stats.map((s) => (
                    <td key={s.assignmentId} className="center small">
                      <b className="num">{s.average ?? '—'}</b>
                      <span className="tiny muted" style={{ display: 'block' }}>{s.graded}/{g.rows.length} đã chấm</span>
                    </td>
                  ))}
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
