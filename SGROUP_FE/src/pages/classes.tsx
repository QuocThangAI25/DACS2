import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Search, Trash2 } from 'lucide-react'
import { EmptyState, ErrorNote, ListSkeleton, PageHeader, useUserName } from '@/components/common'
import { ConfirmDialog, Field, FormDialog } from '@/components/dialogs'
import { Bar, Crown } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useApiMutation, useClassProgress, useClasses } from '@/lib/queries'
import { fmtDate } from '@/lib/format'
import { worldCode, worldColor, worldInk } from '@/lib/game'
import type { Classroom } from '@/lib/types'

export function classStatus(c: Classroom) {
  const now = Date.now()
  if (c.start_date && new Date(c.start_date).getTime() > now) return { label: 'Sắp mở', cls: 'badge badge--lav' }
  if (c.end_date && new Date(c.end_date).getTime() < now) return { label: 'Đã kết thúc', cls: 'badge badge--muted' }
  return { label: 'Đang diễn ra', cls: 'badge badge--lime' }
}

/** Thẻ "thế giới" = 1 lớp học */
export function WorldCard({ classroom: c, index }: { classroom: Classroom; index: number }) {
  const { isAdmin, mentorClassIds } = useAuth()
  const userName = useUserName()
  const managing = isAdmin || mentorClassIds.has(c.id)
  const progress = useClassProgress(c.id, undefined, !managing)
  const color = worldColor(index)
  const ink = worldInk(color)
  const st = classStatus(c)
  return (
    <Link to={`/classes/${c.id}`} className="world-card">
      <div className="world-card__head" style={{ background: color }}>
        <svg className="world-card__mountain" aria-hidden width="120" height="70" viewBox="0 0 120 70">
          <path d="M0 70 30 26l16 18 24-36 50 62Z" fill="#17132B" fillOpacity="0.3" />
          <path d="M58 22 70 8l9 12" fill="#fff" fillOpacity="0.8" />
        </svg>
        <span className="world-card__tag tag-pixel">WORLD {index + 1}</span>
        <span className="world-card__code" style={{ color: ink }}>{worldCode(c.name)}</span>
        <span className={`world-card__status ${st.cls}`}>{st.label}</span>
      </div>
      <div className="world-card__body">
        <h3>{c.name}</h3>
        <span className="small muted">Mentor: {c.mentor_id ? userName(c.mentor_id) : 'Chưa có'} · {fmtDate(c.start_date)} – {fmtDate(c.end_date)}</span>
        <div className="world-card__foot">
          {managing ? (
            <span className="badge badge--gold"><Crown size={16} /> {isAdmin ? 'Bạn quản trị lớp này' : 'Bạn là mentor'}</span>
          ) : progress.data ? (
            <>
              <Bar value={progress.data.progress} label={`Tiến độ lớp ${c.name}`} />
              <span className="num small">{progress.data.completedLessons}/{progress.data.totalLessons}</span>
            </>
          ) : <span className="small muted">Đang tải tiến độ…</span>}
        </div>
      </div>
    </Link>
  )
}

export function CreateClassDialog({ label = 'Tạo lớp mới' }: { label?: string }) {
  const create = useApiMutation(
    (data: Record<string, string>) => api({ url: '/classes', method: 'POST', data }),
    { success: 'Đã tạo lớp học', invalidate: [['classes']] },
  )
  return (
    <FormDialog
      trigger={<button type="button" className="btn btn--salmon"><Plus size={18} aria-hidden /> {label}</button>}
      title="Tạo lớp học mới"
      description="Sau khi tạo, vào trang lớp để thêm thành viên rồi đặt mentor."
      submitLabel="Tạo lớp"
      pending={create.isPending}
      onSubmit={async (f) => {
        const data: Record<string, string> = { name: String(f.get('name')) }
        for (const k of ['description', 'startDate', 'endDate']) if (f.get(k)) data[k] = String(f.get(k))
        try { await create.mutateAsync(data); return true } catch { return false }
      }}
    >
      <Field label="Tên lớp" htmlFor="c-name"><input className="input" id="c-name" name="name" required placeholder="VD: Backend NodeJS K12" /></Field>
      <Field label="Mô tả" htmlFor="c-desc"><textarea className="textarea" id="c-desc" name="description" rows={3} /></Field>
      <div className="grid-2">
        <Field label="Ngày bắt đầu" htmlFor="c-start"><input className="input" id="c-start" name="startDate" type="date" /></Field>
        <Field label="Ngày kết thúc" htmlFor="c-end"><input className="input" id="c-end" name="endDate" type="date" /></Field>
      </div>
    </FormDialog>
  )
}

export function ClassesPage() {
  const { isAdmin } = useAuth()
  const { data, isLoading, error } = useClasses()
  const [q, setQ] = useState('')
  const remove = useApiMutation((id: string) => api({ url: `/classes/${id}`, method: 'DELETE' }), { success: 'Đã xoá lớp', invalidate: [['classes']] })
  const all = data ?? []
  const list = all.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <>
      <PageHeader
        title={isAdmin ? 'Lớp học' : 'Thế giới của tôi'}
        description={isAdmin ? 'Tất cả lớp học trong hệ thống.' : 'Các lớp bạn đang tham gia hoặc dẫn dắt. Mỗi lớp là một thế giới.'}
        actions={isAdmin && <CreateClassDialog />}
      />
      <label className="search">
        <Search size={18} aria-hidden />
        <span className="sr-only">Tìm lớp</span>
        <input className="input" placeholder="Tìm theo tên lớp…" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>

      {error ? <ErrorNote message={errorMessage(error)} /> : isLoading ? <ListSkeleton /> : list.length === 0 ? (
        <EmptyState title={q ? 'Không tìm thấy lớp phù hợp' : 'Chưa có lớp học nào'} description={isAdmin ? 'Bấm "Tạo lớp mới" để bắt đầu.' : 'Gửi mã người dùng (trong trang Hồ sơ) cho mentor để được thêm vào lớp.'} />
      ) : (
        <div className="world-grid">
          {list.map((c) => (
            <div key={c.id} style={{ position: 'relative', display: 'flex', flexDirection: 'column' }}>
              <WorldCard classroom={c} index={all.indexOf(c)} />
              {isAdmin && (
                <div style={{ position: 'absolute', right: 12, bottom: 14 }}>
                  <ConfirmDialog
                    trigger={<button type="button" className="btn btn--icon btn--danger" aria-label={`Xoá lớp ${c.name}`}><Trash2 size={16} aria-hidden /></button>}
                    title={`Xoá lớp "${c.name}"?`}
                    description="Lớp sẽ bị ẩn khỏi hệ thống cùng bài học và bài tập của lớp."
                    onConfirm={() => remove.mutate(c.id)}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  )
}
