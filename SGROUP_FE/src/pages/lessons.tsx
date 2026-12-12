import { useMemo, useState, type ReactElement } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, BookOpen, Check, GripVertical, Pencil, Play, Swords, Trash2 } from 'lucide-react'
import { EmptyState, ErrorNote, ListSkeleton, PageHeader, SubmissionBadge } from '@/components/common'
import { ConfirmDialog, Field, FormDialog } from '@/components/dialogs'
import { BossFace, Crown, Stars } from '@/components/ui'
import { AttachmentField, AttachmentList, readAttachments } from '@/components/files'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useApiMutation, useClass, useClasses, useLesson, useLessons, useMyLessonProgress } from '@/lib/queries'
import { fmtDate, fmtDateTime, relativeDeadline } from '@/lib/format'
import { starsFor, usePlayer, XP_PER_BOSS, XP_PER_LESSON } from '@/lib/game'
import { cx } from '@/lib/utils'
import type { Assignment, Attachment, Lesson } from '@/lib/types'

const LESSON_KEYS = [['lessons'], ['lesson'], ['class-progress']]
const PROGRESS_KEYS = [['lesson-progress'], ['class-progress']]

export function LessonFormDialog({ classId, lesson, trigger }: { classId: string; lesson?: Lesson; trigger: ReactElement<{ onClick?: () => void }> }) {
  const save = useApiMutation(
    (data: { title: string; content: string; attachments: Attachment[] }) =>
      lesson ? api({ url: `/lessons/${lesson.id}`, method: 'PUT', data }) : api({ url: '/lessons', method: 'POST', data: { ...data, classId } }),
    { success: lesson ? 'Đã cập nhật chặng' : 'Đã thêm chặng mới', invalidate: LESSON_KEYS },
  )
  return (
    <FormDialog
      trigger={trigger}
      title={lesson ? 'Sửa chặng (bài học)' : 'Thêm chặng mới'}
      pending={save.isPending}
      onSubmit={async (f) => {
        const attachments = readAttachments(f, 'attachments')
        if (!attachments) return false // đang upload dở
        try { await save.mutateAsync({ title: String(f.get('title')), content: String(f.get('content') ?? ''), attachments }); return true } catch { return false }
      }}
    >
      <Field label="Tiêu đề" htmlFor="l-title"><input className="input" id="l-title" name="title" minLength={2} maxLength={255} required defaultValue={lesson?.title} /></Field>
      <Field label="Nội dung" htmlFor="l-content" hint="Có thể dán link tài liệu, video hoặc ghi chú bài giảng.">
        <textarea className="textarea" id="l-content" name="content" rows={10} defaultValue={lesson?.content ?? ''} />
      </Field>
      <Field label="Tài liệu đính kèm" hint="Slide, PDF, ảnh… học viên trong lớp tải về được.">
        <AttachmentField name="attachments" defaultValue={lesson?.attachments} />
      </Field>
    </FormDialog>
  )
}

export function useCompletedLessons() {
  const { user } = useAuth()
  const progress = useMyLessonProgress(user?.id)
  return useMemo(() => new Set(progress.data?.filter((p) => p.member_id === user?.id).map((p) => p.lesson_id)), [progress.data, user?.id])
}

/** Nút sửa / xoá bài học cho mentor & admin */
/** Đổi thứ tự bài học: cập nhật giao diện ngay, lỗi thì tải lại từ server */
function useReorderLessons(classId: string) {
  const qc = useQueryClient()
  const key = ['lessons', classId]
  return async (next: Lesson[]) => {
    const prev = qc.getQueryData<Lesson[]>(key)
    qc.setQueryData(key, next)
    try {
      await api({ url: '/lessons/reorder', method: 'PUT', data: { classId, lessonIds: next.map((l) => l.id) } })
      toast.success('Đã đổi thứ tự chặng')
    } catch (err) {
      qc.setQueryData(key, prev)
      toast.error(errorMessage(err))
    } finally {
      qc.invalidateQueries({ queryKey: ['lessons'] })
    }
  }
}

function LessonTools({ lesson, onMove, first, last }: { lesson: Lesson; onMove?: (dir: -1 | 1) => void; first?: boolean; last?: boolean }) {
  const remove = useApiMutation((id: string) => api({ url: `/lessons/${id}`, method: 'DELETE' }), { success: 'Đã xoá chặng', invalidate: LESSON_KEYS })
  return (
    <span className="row row--nowrap" style={{ gap: 6 }}>
      {onMove && <>
        <button type="button" className="btn btn--icon" disabled={first} aria-label={`Đưa ${lesson.title} lên trước`} title="Lên trước" onClick={() => onMove(-1)}><ArrowUp size={16} aria-hidden /></button>
        <button type="button" className="btn btn--icon" disabled={last} aria-label={`Đưa ${lesson.title} xuống sau`} title="Xuống sau" onClick={() => onMove(1)}><ArrowDown size={16} aria-hidden /></button>
      </>}
      <LessonFormDialog classId={lesson.class_id} lesson={lesson} trigger={<button type="button" className="btn btn--icon" aria-label={`Sửa ${lesson.title}`}><Pencil size={16} aria-hidden /></button>} />
      <ConfirmDialog
        trigger={<button type="button" className="btn btn--icon btn--danger" aria-label={`Xoá ${lesson.title}`}><Trash2 size={16} aria-hidden /></button>}
        title={`Xoá chặng "${lesson.title}"?`} onConfirm={() => remove.mutate(lesson.id)}
      />
    </span>
  )
}

// ---------- Bản đồ chặng: bài học nối nhau bằng con đường uốn lượn, cuối đường là các "trùm" (bài tập) ----------
const ROW_H = 104
const OFFSETS = [0, 96, 192, 96] // độ thụt lề của từng hàng → tạo đường zigzag

export function LevelMap({ classId, lessons, bosses, managing }: { classId: string; lessons: Lesson[]; bosses: Assignment[]; managing: boolean }) {
  const completed = useCompletedLessons()
  const reorder = useReorderLessons(classId)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const moveTo = (id: string, target: number) => {
    const from = lessons.findIndex((l) => l.id === id)
    if (from < 0 || target < 0 || target >= lessons.length || from === target) return
    const next = [...lessons]
    const [item] = next.splice(from, 1)
    next.splice(target, 0, item)
    reorder(next)
  }
  const player = usePlayer()
  const complete = useApiMutation((id: string) => api({ url: `/lessons/${id}/complete`, method: 'POST' }), { success: `Hoàn thành chặng! +${XP_PER_LESSON} XP`, invalidate: PROGRESS_KEYS })

  const total = lessons.length + bosses.length
  if (!total) return <EmptyState title="Bản đồ còn trống" description={managing ? 'Bấm "Thêm chặng" để tạo bài học đầu tiên.' : 'Mentor chưa thêm bài học nào.'} />

  const currentIdx = managing ? -1 : lessons.findIndex((l) => !completed.has(l.id))
  const doneUntil = managing ? -1 : currentIdx === -1 ? lessons.length - 1 : currentIdx

  // tâm của mỗi nút trên bản đồ → vẽ đường SVG nối chúng
  const pts = Array.from({ length: total }, (_, i) => [OFFSETS[i % OFFSETS.length] + 38, i * ROW_H + ROW_H / 2])
  const seg = (i: number) => `C${pts[i - 1][0]} ${pts[i - 1][1] + 56} ${pts[i][0]} ${pts[i][1] - 56} ${pts[i][0]} ${pts[i][1]}`
  const pathAll = `M${pts[0][0]} ${pts[0][1]} ` + pts.slice(1).map((_, k) => seg(k + 1)).join(' ')
  const pathDone = doneUntil > 0 ? `M${pts[0][0]} ${pts[0][1]} ` + pts.slice(1, doneUntil + 1).map((_, k) => seg(k + 1)).join(' ') : ''

  return (
    <div className="level-map">
      <svg className="level-map__path" aria-hidden width="300" height={total * ROW_H}>
        <path d={pathAll} fill="none" stroke="#17132B" strokeWidth="14" strokeLinecap="round" />
        <path d={pathAll} fill="none" stroke="#FBF8F3" strokeWidth="6" strokeLinecap="round" strokeDasharray="2 14" />
        {pathDone && <path d={pathDone} fill="none" stroke="#C6F432" strokeWidth="8" strokeLinecap="round" />}
      </svg>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {lessons.map((l, i) => {
          const done = !managing && completed.has(l.id)
          const current = i === currentIdx
          const no = String(i + 1).padStart(2, '0')
          return (
            <li key={l.id} className={cx('level-row', managing && 'level-row--sortable', overId === l.id && dragId !== l.id && 'level-row--drop')}
              style={{ height: ROW_H, paddingLeft: OFFSETS[i % OFFSETS.length] }}
              draggable={managing}
              onDragStart={managing ? (e) => { setDragId(l.id); e.dataTransfer.effectAllowed = 'move' } : undefined}
              onDragOver={managing ? (e) => { e.preventDefault(); setOverId(l.id) } : undefined}
              onDragLeave={managing ? () => setOverId((v) => (v === l.id ? null : v)) : undefined}
              onDrop={managing ? (e) => { e.preventDefault(); if (dragId) moveTo(dragId, i); setDragId(null); setOverId(null) } : undefined}
              onDragEnd={managing ? () => { setDragId(null); setOverId(null) } : undefined}>
              <Link to={`/lessons/${l.id}`} aria-label={`Chặng ${i + 1}: ${l.title}`}
                className={cx('map-node', done && 'map-node--done', current && 'map-node--current', !done && !current && !managing && 'map-node--todo')}>
                {done ? <Check size={26} strokeWidth={3} aria-hidden /> : current ? <Play size={26} fill="#fff" aria-hidden /> : <span className="num">{i + 1}</span>}
              </Link>
              <div className={cx('map-card', current && 'map-card--current', !done && !current && !managing && 'map-card--todo')}>
                {managing && <GripVertical size={18} className="drag-handle" aria-hidden />}
                <span className="map-card__no">{no}</span>
                <div className="grow stack" style={{ gap: 2 }}>
                  {current && <span className="here-tag">Bạn ở đây</span>}
                  <Link to={`/lessons/${l.id}`} className="map-card__title truncate">{l.title}</Link>
                  <span className="tiny muted">{managing ? `Cập nhật ${fmtDate(l.updated_at)}` : done ? `Đã xong · +${XP_PER_LESSON} XP` : current ? `Chặng tiếp theo · +${XP_PER_LESSON} XP` : 'Chưa học'}</span>
                </div>
                {managing ? <LessonTools lesson={l} first={i === 0} last={i === lessons.length - 1} onMove={(d) => moveTo(l.id, i + d)} /> : current && (
                  <span className="row row--nowrap" style={{ gap: 8 }}>
                    <button type="button" className="btn btn--sm" disabled={complete.isPending} onClick={() => complete.mutate(l.id)}><Check size={16} aria-hidden /> Xong</button>
                    <Link to={`/lessons/${l.id}`} className="btn btn--sm btn--lime">Vào học</Link>
                  </span>
                )}
              </div>
            </li>
          )
        })}
        {bosses.map((a, k) => {
          const i = lessons.length + k
          const sub = player.subByAssignment.get(a.id)
          const max = Number(a.maximum_score)
          return (
            <li key={a.id} className="level-row" style={{ height: ROW_H, paddingLeft: OFFSETS[i % OFFSETS.length] }}>
              <Link to={`/assignments/${a.id}`} className="map-node map-node--boss" aria-label={`Trùm: ${a.title}`} style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', top: -20, left: '50%', translate: '-50% 0' }}><Crown size={32} /></span>
                <BossFace />
              </Link>
              <div className="map-card map-card--boss">
                <div className="grow stack" style={{ gap: 3 }}>
                  <Link to={`/assignments/${a.id}`} className="map-card__title truncate">Trùm: {a.title}</Link>
                  <span className="tiny muted">{relativeDeadline(a.deadline)} · tối đa {max} điểm</span>
                  <span className="row" style={{ gap: 6 }}>
                    <span className="badge badge--gold badge--xp">+{XP_PER_BOSS} XP</span>
                    {!managing && (sub?.status === 'REVIEWED'
                      ? <><span className="badge badge--lime">{Number(sub.score)}/{max}</span><Stars count={starsFor(Number(sub.score), max)} /></>
                      : <SubmissionBadge status={sub?.status} />)}
                  </span>
                </div>
                <Link to={`/assignments/${a.id}`} className="btn btn--sm btn--dark"><Swords size={16} aria-hidden /> {managing ? 'Chấm bài' : sub?.status === 'REVIEWED' ? 'Xem kết quả' : sub ? 'Xem bài nộp' : 'Khiêu chiến'}</Link>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Danh sách bài học dạng thẻ (trang "Bản đồ bài học" gom mọi lớp) */
function LessonList({ lessons, manageable, className }: { lessons: Lesson[]; manageable: (l: Lesson) => boolean; className: (id: string) => string }) {
  const completed = useCompletedLessons()
  if (!lessons.length) return <EmptyState title="Chưa có bài học" />
  return (
    <ol className="stack stack--sm" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {lessons.map((l, i) => {
        const managing = manageable(l)
        const done = !managing && completed.has(l.id)
        return (
          <li key={l.id} className={cx('map-card', done && 'quest--done')} style={{ maxWidth: 'none', background: done ? 'var(--lime-soft)' : undefined }}>
            <span className={cx('map-node', done ? 'map-node--done' : 'map-node--todo')} style={{ width: 40, height: 40, margin: 0, borderWidth: 2, boxShadow: '0 3px 0 currentColor' }} aria-label={done ? 'Đã hoàn thành' : 'Chưa hoàn thành'}>
              {done ? <Check size={18} strokeWidth={3} aria-hidden /> : <span className="num small">{i + 1}</span>}
            </span>
            <div className="grow stack" style={{ gap: 2 }}>
              <Link to={`/lessons/${l.id}`} className="map-card__title truncate">{l.title}</Link>
              <span className="tiny muted">{className(l.class_id)} · cập nhật {fmtDate(l.updated_at)}</span>
            </div>
            {managing ? <LessonTools lesson={l} /> : <span className={cx('badge badge--xp', done ? 'badge--lime' : 'badge--soft')}>{done ? 'Đã xong' : `+${XP_PER_LESSON} XP`}</span>}
          </li>
        )
      })}
    </ol>
  )
}

export function LessonsPage() {
  const { isAdmin, mentorClassIds } = useAuth()
  const classes = useClasses()
  const [classId, setClassId] = useState('')
  const lessons = useLessons(classId || undefined)
  const className = (id: string) => classes.data?.find((c) => c.id === id)?.name ?? ''
  const manageable = (l: Lesson) => isAdmin || mentorClassIds.has(l.class_id)

  return (
    <>
      <PageHeader title="Bản đồ bài học" description="Mọi chặng trong các lớp của bạn. Học xong nhớ đánh dấu để nhận XP." actions={
        <select aria-label="Lọc theo lớp" className="select" style={{ width: 240 }} value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">Tất cả lớp</option>
          {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      } />
      {lessons.error ? <ErrorNote message={errorMessage(lessons.error)} /> : lessons.isLoading ? <ListSkeleton /> : (
        <LessonList lessons={lessons.data ?? []} manageable={manageable} className={className} />
      )}
    </>
  )
}

export function LessonDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAdmin, mentorClassIds } = useAuth()
  const lesson = useLesson(id)
  const classroom = useClass(lesson.data?.class_id)
  const completed = useCompletedLessons()
  const done = !!id && completed.has(id)
  const complete = useApiMutation(() => api({ url: `/lessons/${id}/complete`, method: 'POST' }), { success: `Hoàn thành chặng! +${XP_PER_LESSON} XP`, invalidate: PROGRESS_KEYS })
  const undo = useApiMutation(() => api({ url: `/lessons/${id}/complete`, method: 'DELETE' }), { success: 'Đã bỏ đánh dấu', invalidate: PROGRESS_KEYS })
  const remove = useApiMutation(() => api({ url: `/lessons/${id}`, method: 'DELETE' }), {
    success: 'Đã xoá chặng', invalidate: LESSON_KEYS, onSuccess: () => navigate(`/classes/${lesson.data?.class_id}`),
  })

  if (lesson.error) return <ErrorNote message={errorMessage(lesson.error)} />
  if (lesson.isLoading || !lesson.data) return <ListSkeleton />
  const l = lesson.data
  const canManage = isAdmin || mentorClassIds.has(l.class_id)

  return (
    <>
      <PageHeader
        back={{ to: `/classes/${l.class_id}`, label: classroom.data?.name ?? 'Về lớp học' }}
        title={l.title}
        description={`Cập nhật lúc ${fmtDateTime(l.updated_at)}`}
        actions={canManage && (
          <>
            <LessonFormDialog classId={l.class_id} lesson={l} trigger={<button type="button" className="btn"><Pencil size={18} aria-hidden /> Sửa</button>} />
            <ConfirmDialog trigger={<button type="button" className="btn btn--danger"><Trash2 size={18} aria-hidden /> Xoá</button>} title="Xoá chặng này?" onConfirm={() => remove.mutate()} />
          </>
        )}
      />
      <div className="split">
        <article className="card split__main">
          {l.content?.trim()
            ? <div className="lesson-content pre">{linkify(l.content)}</div>
            : <EmptyState title="Chặng này chưa có nội dung" />}
          <AttachmentList items={l.attachments} title="Tài liệu bài học" />
          <p className="tiny muted row" style={{ gap: 6 }}><BookOpen size={14} aria-hidden /> Thuộc lớp {classroom.data?.name ?? '…'}</p>
        </article>
        {!canManage && (
          <aside className="split__side">
            <div className={cx('card', done && 'card--flat')} style={{ background: done ? 'var(--lime)' : 'var(--accent-soft)' }}>
              <span className="tag-pixel">{done ? 'CLEAR!' : 'STAGE'}</span>
              <h2>{done ? 'Đã hoàn thành chặng' : 'Học xong chặng này?'}</h2>
              <p className="small">{done ? `Bạn đã nhận +${XP_PER_LESSON} XP từ chặng này.` : `Đánh dấu hoàn thành để nhận +${XP_PER_LESSON} XP và giữ chuỗi ngày học.`}</p>
              {done
                ? <button type="button" className="btn" disabled={undo.isPending} onClick={() => undo.mutate()}>Bỏ đánh dấu</button>
                : <button type="button" className="btn btn--lime btn--lg" disabled={complete.isPending} onClick={() => complete.mutate()}><Check size={20} aria-hidden /> Hoàn thành chặng</button>}
            </div>
          </aside>
        )}
      </div>
    </>
  )
}

/** Biến URL trong nội dung bài học thành link bấm được. */
function linkify(text: string) {
  return text.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? <a key={i} href={part} target="_blank" rel="noreferrer noopener">{part}</a> : part,
  )
}
