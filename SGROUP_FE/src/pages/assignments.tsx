import { useEffect, useState, type ReactElement } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Check, ExternalLink, FileText, History, Pencil, RotateCcw, Send, Swords, Trash2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { EmptyState, ErrorNote, ListSkeleton, SubmissionBadge, useUserName } from '@/components/common'
import { ConfirmDialog, Field, FormDialog } from '@/components/dialogs'
import { Avatar, BossRobot, Stars } from '@/components/ui'
import { AttachmentField, AttachmentList, FileImage, ImageField, readAttachments } from '@/components/files'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useApiMutation, useAssignment, useAssignments, useClass, useClasses, useSubmissions } from '@/lib/queries'
import { fmtDateTime, isPast, relativeDeadline, toDateTimeInput } from '@/lib/format'
import { bossXp, starsFor } from '@/lib/game'
import { cx } from '@/lib/utils'
import type { Assignment, Attachment, Submission, SubmissionAttempt } from '@/lib/types'

const ASSIGNMENT_KEYS = [['assignments'], ['assignment']]

/** Form tạo / sửa bài tập (trùm) */
export function AssignmentFormDialog({ classId, assignment, trigger }: { classId: string; assignment?: Assignment; trigger: ReactElement<{ onClick?: () => void }> }) {
  const save = useApiMutation(
    (data: Record<string, unknown>) =>
      assignment ? api({ url: `/assignments/${assignment.id}`, method: 'PUT', data }) : api({ url: '/assignments', method: 'POST', data: { ...data, classId } }),
    { success: assignment ? 'Đã cập nhật bài tập' : 'Đã giao bài tập', invalidate: ASSIGNMENT_KEYS },
  )
  return (
    <FormDialog
      trigger={trigger}
      title={assignment ? 'Sửa bài tập' : 'Giao bài tập mới (trùm)'}
      submitLabel={assignment ? 'Lưu' : 'Giao bài'}
      pending={save.isPending}
      onSubmit={async (f) => {
        const data: Record<string, unknown> = {
          title: String(f.get('title')),
          description: String(f.get('description') ?? ''),
          maximumScore: Number(f.get('maximumScore')),
        }
        const deadline = String(f.get('deadline') ?? '')
        if (deadline) data.deadline = new Date(deadline).toISOString()
        if (f.get('imageUrl__busy') === '1') { toast.error('Đợi ảnh tải lên xong rồi lưu nhé'); return false }
        const image = String(f.get('imageUrl') ?? '').trim()
        // Gửi chuỗi rỗng khi bỏ ảnh của bài tập đang có ảnh
        if (image || assignment?.image_url) data.imageUrl = image
        try { await save.mutateAsync(data); return true } catch { return false }
      }}
    >
      <Field label="Tiêu đề" htmlFor="a-title"><input className="input" id="a-title" name="title" required defaultValue={assignment?.title} /></Field>
      <Field label="Yêu cầu" htmlFor="a-desc"><textarea className="textarea" id="a-desc" name="description" rows={6} defaultValue={assignment?.description ?? ''} /></Field>
      <div className="grid-2">
        <Field label="Hạn nộp" htmlFor="a-deadline"><input className="input" id="a-deadline" name="deadline" type="datetime-local" defaultValue={toDateTimeInput(assignment?.deadline)} /></Field>
        <Field label="Điểm tối đa" htmlFor="a-max"><input className="input" id="a-max" name="maximumScore" type="number" min={0.01} step="any" required defaultValue={assignment ? Number(assignment.maximum_score) : 10} /></Field>
      </div>
      <Field label="Ảnh minh hoạ (tuỳ chọn)"><ImageField name="imageUrl" defaultValue={assignment?.image_url} /></Field>
    </FormDialog>
  )
}

/** Ô ngày nhỏ bên trái mỗi nhiệm vụ */
function QuestDate({ value }: { value?: string | null }) {
  if (!value) return <span className="quest__date"><small>Hạn</small><b>∞</b></span>
  const d = new Date(value)
  return <span className="quest__date"><small>Th{d.getMonth() + 1}</small><b className="num">{d.getDate()}</b></span>
}

/** Danh sách bài tập dạng "bảng nhiệm vụ" */
export function QuestList({ assignments, showClass, limit }: { assignments: Assignment[]; showClass?: (a: Assignment) => string; limit?: number }) {
  const { user, isAdmin, mentorClassIds } = useAuth()
  const mine = useSubmissions({ memberId: user?.id }, !!user && !isAdmin)
  const subBy = new Map(mine.data?.map((s) => [s.assignment_id, s]))
  if (!assignments.length) return <EmptyState title="Chưa có nhiệm vụ nào" description="Khi mentor giao bài tập, nó sẽ hiện ở đây." />
  const list = limit ? assignments.slice(0, limit) : assignments

  return (
    <div className="stack stack--sm">
      {list.map((a) => {
        const managing = isAdmin || mentorClassIds.has(a.class_id)
        const sub = subBy.get(a.id)
        const max = Number(a.maximum_score)
        const done = !managing && sub?.status === 'REVIEWED'
        // Gấp: còn dưới 3 ngày mà chưa nộp
        const urgent = !managing && !sub?.submitted_at && !!a.deadline && !isPast(a.deadline) && new Date(a.deadline).getTime() - Date.now() < 3 * 864e5
        return (
          <Link key={a.id} to={`/assignments/${a.id}`} className={cx('quest', urgent && 'quest--urgent', done && 'quest--done')}>
            <QuestDate value={a.deadline} />
            <span className="quest__body">
              <span className="quest__title truncate">{a.title}</span>
              <span className="tiny muted truncate">
                {showClass ? `${showClass(a)} · ` : ''}{relativeDeadline(a.deadline)} · tối đa <span className="num">{max}</span> điểm
              </span>
            </span>
            {managing ? (
              <span className={cx('badge', isPast(a.deadline) ? 'badge--muted' : 'badge--lav')}>{isPast(a.deadline) ? 'Đã hết hạn' : 'Đang mở'}</span>
            ) : done ? (
              <span className="row row--nowrap" style={{ gap: 6 }}>
                <Stars count={starsFor(Number(sub!.score), max)} />
                <span className="badge badge--lime num">{Number(sub!.score)}/{max}</span>
              </span>
            ) : (
              <span className="row row--nowrap" style={{ gap: 6 }}>
                {!sub && <span className="badge badge--xp">+{XP_HINT} XP</span>}
                <SubmissionBadge status={sub?.status} />
              </span>
            )}
          </Link>
        )
      })}
    </div>
  )
}
const XP_HINT = bossXp(1, 1)

export function AssignmentsPage() {
  const classes = useClasses()
  const { isAdmin, mentorClassIds } = useAuth()
  const managing = isAdmin
  const mentoring = mentorClassIds.size > 0
  const [classId, setClassId] = useState('')
  const assignments = useAssignments(classId || undefined)
  const className = (id: string) => classes.data?.find((c) => c.id === id)?.name ?? ''
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{managing ? 'Bài tập & chấm bài' : 'Bảng nhiệm vụ'}</h1>
          <p className="page-head__desc">{managing ? 'Mở một bài để xem bài nộp và chấm điểm.' : mentoring ? 'Bài tập của các lớp bạn học (hạ trùm để nhận XP) và lớp bạn dẫn dắt (mở để chấm bài).' : 'Mỗi bài tập là một trùm — hạ trùm để nhận XP và sao.'}</p>
        </div>
        <select aria-label="Lọc theo lớp" className="select" style={{ width: 240 }} value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">Tất cả lớp</option>
          {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </header>
      {assignments.error ? <ErrorNote message={errorMessage(assignments.error)} /> : assignments.isLoading ? <ListSkeleton /> : (
        <QuestList assignments={assignments.data ?? []} showClass={(a) => className(a.class_id)} />
      )}
    </>
  )
}

// ---------- Chi tiết bài tập ----------

/** Đồng hồ đếm ngược tới hạn nộp (cập nhật mỗi phút) */
function Countdown({ deadline }: { deadline?: string | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t) }, [])
  if (!deadline) return null
  const left = Math.max(0, new Date(deadline).getTime() - now)
  const cells = [
    { v: Math.floor(left / 864e5), l: 'ngày' },
    { v: Math.floor(left / 36e5) % 24, l: 'giờ' },
    { v: Math.floor(left / 6e4) % 60, l: 'phút' },
  ]
  return (
    <div className="timer" aria-label={`Hạn nộp ${fmtDateTime(deadline)}`}>
      <span className="pixel small">{left > 0 ? 'THỜI GIAN CÒN LẠI' : 'ĐÃ HẾT GIỜ'}</span>
      <div className="timer__cells">
        {cells.map((c) => <span key={c.l} className="timer__cell"><b className="num">{String(c.v).padStart(2, '0')}</b>{c.l}</span>)}
      </div>
      <span className="tiny" style={{ color: '#d6d2e6' }}>Hạn: {fmtDateTime(deadline)}</span>
    </div>
  )
}

/** Thanh 4 bước: Nhận nhiệm vụ → Nháp → Nộp → Chấm */
function Stepper({ sub }: { sub?: Submission }) {
  const at = !sub ? 1 : sub.status === 'DRAFT' || sub.status === 'RETURNED' ? 1 : sub.status === 'SUBMITTED' ? 3 : 4
  const steps = [
    { label: 'Nhận nhiệm vụ', sub: 'Đọc yêu cầu' },
    { label: 'Làm bài', sub: sub?.status === 'RETURNED' ? 'Cần sửa lại' : sub?.status === 'DRAFT' ? 'Đã lưu nháp' : 'Lưu nháp' },
    { label: 'Nộp bài', sub: sub?.submitted_at ? fmtDateTime(sub.submitted_at) : 'Trước hạn' },
    { label: 'Nhận điểm', sub: sub?.status === 'REVIEWED' ? 'Đã chấm' : 'Mentor chấm' },
  ]
  return (
    <section className="card" aria-label="Tiến trình">
      <div className="stepper">
        {steps.map((s, i) => {
          const state = i < at ? 'done' : i === at ? 'current' : ''
          return (
            <span key={s.label} style={{ display: 'contents' }}>
              {i > 0 && <span className={cx('step-line', i <= at && 'step-line--done')} />}
              <span className={cx('step', state && `step--${state}`)}>
                <span className="step__dot">{i < at ? <Check size={22} strokeWidth={3} aria-hidden /> : <b className="num">{i + 1}</b>}</span>
                <span className="step__label">{s.label}</span>
                <span className="step__sub">{s.sub}</span>
              </span>
            </span>
          )
        })}
      </div>
    </section>
  )
}

function SubmissionView({ sub }: { sub: Submission }) {
  return (
    <div className="stack stack--sm small">
      {sub.repository_url && (
        <a href={sub.repository_url} target="_blank" rel="noreferrer noopener" className="bold" style={{ wordBreak: 'break-all' }}>
          {sub.repository_url} <ExternalLink size={14} aria-hidden />
        </a>
      )}
      {sub.content && <p className="pre card card--flat" style={{ padding: 12 }}>{sub.content}</p>}
      <AttachmentList items={sub.attachments} />
      {!sub.repository_url && !sub.content && !sub.attachments?.length && <p className="muted">(Trống)</p>}
    </div>
  )
}

/** Phần bài làm của học viên */
function MySubmission({ assignment }: { assignment: Assignment }) {
  const { user } = useAuth()
  const subs = useSubmissions({ assignmentId: assignment.id, memberId: user?.id }, !!user)
  const sub = subs.data?.find((s) => s.member_id === user?.id)
  const returned = sub?.status === 'RETURNED'
  // Bài mentor trả về để sửa thì vẫn nộp lại được sau hạn
  const closed = isPast(assignment.deadline) && !returned
  const max = Number(assignment.maximum_score)
  const keys = [['submissions']]
  const save = useApiMutation(
    (data: { content: string; repositoryUrl: string; attachments: Attachment[]; status?: 'DRAFT' | 'SUBMITTED' }) =>
      sub ? api({ url: `/submissions/${sub.id}`, method: 'PUT', data: { ...data, version: Number(sub.version) } })
        : api({ url: '/submissions', method: 'POST', data: { ...data, assignmentId: assignment.id } }),
    { invalidate: keys },
  )
  const remove = useApiMutation(() => api({ url: `/submissions/${sub?.id}`, method: 'DELETE' }), { success: 'Đã xoá bài làm', invalidate: keys })

  if (subs.isLoading) return <ListSkeleton rows={2} />

  const submit = (status: 'DRAFT' | 'SUBMITTED') => (e: React.MouseEvent<HTMLButtonElement>) => {
    const form = e.currentTarget.form
    if (!form || !form.reportValidity()) return
    const f = new FormData(form)
    const attachments = readAttachments(f, 'attachments')
    if (!attachments) return // file đang tải lên dở
    save.mutate(
      // Đang "cần sửa" mà chỉ lưu nháp thì giữ nguyên trạng thái để mentor vẫn thấy bài đang được sửa
      { content: String(f.get('content') ?? ''), repositoryUrl: String(f.get('repositoryUrl') ?? ''), attachments, status: returned && status === 'DRAFT' ? undefined : status },
      { onSuccess: () => toast.success(status === 'SUBMITTED' ? 'Đã nộp bài — chờ mentor chấm nhé!' : 'Đã lưu nháp') },
    )
  }

  return (
    <>
      <Stepper sub={sub} />
      {sub?.status === 'REVIEWED' ? (
        <section className="card" style={{ background: 'var(--lime-soft)' }}>
          <div className="card__head">
            <h2>Hạ trùm thành công!</h2>
            <span className="badge badge--xp">+{bossXp(Number(sub.score), max)} XP</span>
          </div>
          <div className="row" style={{ gap: 20 }}>
            <p className="num" style={{ fontSize: 56, fontWeight: 800, lineHeight: 1 }}>{Number(sub.score)}<span className="muted" style={{ fontSize: 24 }}>/{max}</span></p>
            <Stars count={starsFor(Number(sub.score), max)} size={34} />
          </div>
          <p className="tiny muted">Chấm lúc {fmtDateTime(sub.reviewed_at)}</p>
          {sub.feedback && (
            <div className="stack stack--sm">
              <b className="small">Nhận xét của mentor</b>
              <p className="pre card card--flat" style={{ padding: 12 }}>{sub.feedback}</p>
            </div>
          )}
          <SubmissionView sub={sub} />
        </section>
      ) : (
        <section className="card">
          <div className="card__head">
            <h2>Bài làm của bạn</h2>
            <SubmissionBadge status={sub?.status} />
          </div>
          {returned ? (
            <div className="card card--flat stack stack--sm" style={{ background: 'var(--coral-soft)' }} role="status">
              <b className="row" style={{ gap: 8 }}><RotateCcw size={18} aria-hidden /> Mentor yêu cầu sửa lại</b>
              {sub?.feedback && <p className="pre small">{sub.feedback}</p>}
              <p className="tiny muted">Sửa theo nhận xét rồi bấm <b>Nộp lại</b> – được nộp lại kể cả khi đã qua hạn.</p>
            </div>
          ) : (
            <p className="small muted">{sub?.submitted_at ? `Nộp lúc ${fmtDateTime(sub.submitted_at)} – bạn vẫn có thể sửa và nộp lại trước hạn.` : 'Lưu nháp trước, nộp khi đã hoàn thành.'}</p>
          )}
          <form key={sub?.id ?? 'new'} className="stack" onSubmit={(e) => e.preventDefault()}>
            <Field label="Link repository / sản phẩm" htmlFor="s-repo"><input className="input" id="s-repo" name="repositoryUrl" type="url" placeholder="https://github.com/…" defaultValue={sub?.repository_url ?? ''} disabled={closed} /></Field>
            <Field label="Nội dung / ghi chú" htmlFor="s-content"><textarea className="textarea" id="s-content" name="content" rows={6} defaultValue={sub?.content ?? ''} disabled={closed} /></Field>
            {closed
              ? <AttachmentList items={sub?.attachments} />
              : <Field label="File đính kèm (ảnh, PDF, zip…)"><AttachmentField name="attachments" defaultValue={sub?.attachments} /></Field>}
            {closed ? <ErrorNote message="Đã quá hạn nộp bài." /> : (
              <div className="row row--end">
                {sub && sub.status === 'DRAFT' && (
                  <ConfirmDialog trigger={<button type="button" className="btn btn--ghost"><Trash2 size={16} aria-hidden /> Xoá nháp</button>} title="Xoá bản nháp?" onConfirm={() => remove.mutate()} />
                )}
                <button type="button" className="btn" disabled={save.isPending} onClick={submit('DRAFT')}><FileText size={16} aria-hidden /> Lưu nháp</button>
                <button type="button" className="btn btn--primary" disabled={save.isPending} onClick={submit('SUBMITTED')}><Send size={16} aria-hidden /> {sub?.status === 'SUBMITTED' || returned ? 'Nộp lại' : 'Nộp bài'}</button>
              </div>
            )}
          </form>
        </section>
      )}
      {sub && <AttemptHistory submissionId={sub.id} max={max} />}
    </>
  )
}

/** Lịch sử các lần nộp: mỗi lần mentor chấm hoặc trả bài (ẩn nếu chưa có) */
function AttemptHistory({ submissionId, max }: { submissionId: string; max: number }) {
  const attempts = useQuery({
    queryKey: ['submissions', submissionId, 'attempts'],
    queryFn: () => api<SubmissionAttempt[]>({ url: `/submissions/${submissionId}/attempts` }),
  })
  if (!attempts.data?.length) return null
  return (
    <section className="card card--flat stack stack--sm" aria-label="Lịch sử nộp bài">
      <b className="row small" style={{ gap: 8 }}><History size={16} aria-hidden /> Lịch sử nộp bài ({attempts.data.length} lần)</b>
      {attempts.data.map((a) => (
        <details key={a.id} className="attempt">
          <summary className="row small" style={{ gap: 8 }}>
            <b>Lần {a.attempt_no}</b>
            {a.outcome === 'RETURNED'
              ? <span className="badge badge--coral">Trả về sửa</span>
              : <span className="badge badge--lime">Chấm <span className="num">{Number(a.score)}/{max}</span></span>}
            <span className="tiny muted">{fmtDateTime(a.reviewed_at)}{a.reviewer_name ? ` · ${a.reviewer_name}` : ''}</span>
          </summary>
          <div className="stack stack--sm" style={{ paddingTop: 8 }}>
            {a.feedback && <p className="pre small"><b>Nhận xét:</b> {a.feedback}</p>}
            <p className="tiny muted">Bài nộp lần này{a.submitted_at ? ` (nộp ${fmtDateTime(a.submitted_at)})` : ''}:</p>
            <SubmissionView sub={{ content: a.content, repository_url: a.repository_url, attachments: a.attachments } as Submission} />
          </div>
        </details>
      ))}
    </section>
  )
}

const QUICK_FEEDBACK = ['Làm tốt lắm!', 'Code gọn, dễ đọc', 'Cần thêm README', 'Nên xử lý lỗi kỹ hơn', 'Thiếu phần yêu cầu']

/** Khung chấm bài ngay trong trang (không cần mở hộp thoại) */
function GradePanel({ sub, max, onDone }: { sub: Submission; max: number; onDone: () => void }) {
  const userName = useUserName()
  const [score, setScore] = useState(sub.score != null ? String(Number(sub.score)) : '')
  const [feedback, setFeedback] = useState(sub.feedback ?? '')
  const review = useApiMutation(
    (data: { score: number; feedback: string }) => api({ url: `/submissions/${sub.id}/review`, method: 'PUT', data }),
    { success: 'Đã chấm bài', invalidate: [['submissions']], onSuccess: onDone },
  )
  const giveBack = useApiMutation(
    (data: { feedback: string }) => api({ url: `/submissions/${sub.id}/return`, method: 'PUT', data }),
    { success: 'Đã trả bài – học viên sẽ nhận được thông báo', invalidate: [['submissions']], onSuccess: onDone },
  )
  const n = Number(score)
  const valid = score !== '' && n >= 0 && n <= max
  const gradable = sub.status === 'SUBMITTED'

  return (
    <section className="card" style={{ borderColor: 'var(--accent)', borderWidth: 3 }} aria-label="Chấm bài">
      <div className="card__head">
        <span className="row row--nowrap">
          <Avatar name={userName(sub.member_id)} />
          <span><b>{userName(sub.member_id)}</b><span className="tiny muted" style={{ display: 'block' }}>Nộp {fmtDateTime(sub.submitted_at)}</span></span>
        </span>
        <SubmissionBadge status={sub.status} />
      </div>
      <SubmissionView sub={sub} />
      {!gradable ? (
        <div className="stack stack--sm">
          {sub.status === 'REVIEWED' && <p className="small"><b>Điểm: <span className="num">{Number(sub.score)}/{max}</span></b> · chấm lúc {fmtDateTime(sub.reviewed_at)}</p>}
          {sub.status === 'RETURNED' && <p className="small"><b>Đã trả bài để sửa</b> lúc {fmtDateTime(sub.reviewed_at)} – chờ học viên nộp lại.</p>}
          {sub.feedback && <p className="pre card card--flat small" style={{ padding: 12 }}>{sub.feedback}</p>}
          <AttemptHistory submissionId={sub.id} max={max} />
          <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onDone}>Đóng</button></div>
        </div>
      ) : (
      <form
        className="stack"
        onSubmit={(e) => { e.preventDefault(); if (valid) review.mutate({ score: n, feedback }) }}
      >
        <div className="row" style={{ gap: 16 }}>
          <Field label={`Điểm (0 – ${max})`} htmlFor="r-score">
            <input className="input input--score num" id="r-score" type="number" min={0} max={max} step="any" required value={score} onChange={(e) => setScore(e.target.value)} />
          </Field>
          <span className="stack stack--sm">
            <Stars count={valid ? starsFor(n, max) : 0} size={28} />
            <span className="tiny muted">{valid ? `≈ +${bossXp(n, max)} XP cho học viên` : 'Nhập điểm để xem sao'}</span>
          </span>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {QUICK_FEEDBACK.map((q) => (
            <button key={q} type="button" className="btn btn--sm" onClick={() => setFeedback((f) => (f ? `${f}\n${q}` : q))}>+ {q}</button>
          ))}
        </div>
        <Field label="Nhận xét" htmlFor="r-feedback">
          <textarea className="textarea" id="r-feedback" rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
        </Field>
        <p className="tiny muted">Chưa đạt? Ghi nhận xét rồi bấm <b>Trả bài để sửa</b>: học viên được sửa và nộp lại (kể cả khi đã qua hạn).</p>
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={onDone}>Đóng</button>
          <button type="button" className="btn" disabled={!feedback.trim() || giveBack.isPending} title={feedback.trim() ? undefined : 'Cần ghi nhận xét trước'}
            onClick={() => giveBack.mutate({ feedback })}><RotateCcw size={16} aria-hidden /> Trả bài để sửa</button>
          <button type="submit" className="btn btn--primary" disabled={!valid || review.isPending}><Check size={16} aria-hidden /> Lưu điểm</button>
        </div>
        <AttemptHistory submissionId={sub.id} max={max} />
      </form>
      )}
    </section>
  )
}

type Filter = 'ALL' | 'SUBMITTED' | 'RETURNED' | 'REVIEWED'

/** Danh sách bài nộp cho mentor / admin */
function SubmissionsPanel({ assignment }: { assignment: Assignment }) {
  const subs = useSubmissions({ assignmentId: assignment.id })
  const userName = useUserName()
  const [filter, setFilter] = useState<Filter>('SUBMITTED')
  const [selected, setSelected] = useState<string | null>(null)
  const max = Number(assignment.maximum_score)
  // Bản nháp là của riêng học viên; mentor chỉ quan tâm bài đã nộp
  const all = (subs.data ?? []).filter((s) => s.status !== 'DRAFT')
  const list = all.filter((s) => filter === 'ALL' || s.status === filter)
  const count = (f: Filter) => all.filter((s) => f === 'ALL' || s.status === f).length
  const current = all.find((s) => s.id === selected)

  const tabs: { key: Filter; label: string }[] = [
    { key: 'SUBMITTED', label: 'Chờ chấm' },
    { key: 'RETURNED', label: 'Cần sửa' },
    { key: 'REVIEWED', label: 'Đã chấm' },
    { key: 'ALL', label: 'Tất cả' },
  ]

  return (
    <>
      <section className="card">
        <div className="card__head">
          <h2>Bài nộp</h2>
          <div className="tabs" role="tablist" aria-label="Lọc bài nộp">
            {tabs.map((t) => (
              <button key={t.key} type="button" role="tab" className="tab" aria-selected={filter === t.key} onClick={() => setFilter(t.key)}>
                {t.label}<span className="tab__count">{count(t.key)}</span>
              </button>
            ))}
          </div>
        </div>
        {subs.error ? <ErrorNote message={errorMessage(subs.error)} /> : subs.isLoading ? <ListSkeleton /> : list.length === 0 ? (
          <EmptyState title={filter === 'SUBMITTED' ? 'Không còn bài chờ chấm' : 'Chưa có bài nộp'} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Học viên</th>
                  <th scope="col">Nộp lúc</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col" className="right">Điểm</th>
                </tr>
              </thead>
              <tbody>
                {list.map((s) => (
                  <tr key={s.id} className={cx(selected === s.id && 'is-selected')}>
                    <td><span className="row row--nowrap"><Avatar name={userName(s.member_id)} /><b>{userName(s.member_id)}</b></span></td>
                    <td className="muted">{fmtDateTime(s.submitted_at)}</td>
                    <td><SubmissionBadge status={s.status} /></td>
                    <td className="right">
                      {s.status === 'SUBMITTED'
                        ? <button type="button" className="btn btn--sm btn--primary" onClick={() => setSelected(s.id)}>Chấm bài</button>
                        : s.status === 'REVIEWED'
                          ? <button type="button" className="btn btn--sm" onClick={() => setSelected(s.id)}><span className="num">{Number(s.score)}/{max}</span> · Xem</button>
                          : <button type="button" className="btn btn--sm" onClick={() => setSelected(s.id)}>Xem</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {current && <GradePanel key={current.id} sub={current} max={max} onDone={() => setSelected(null)} />}
    </>
  )
}

export function AssignmentDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAdmin, mentorClassIds } = useAuth()
  const assignment = useAssignment(id)
  const classroom = useClass(assignment.data?.class_id)
  const remove = useApiMutation(() => api({ url: `/assignments/${id}`, method: 'DELETE' }), {
    success: 'Đã xoá bài tập', invalidate: ASSIGNMENT_KEYS, onSuccess: () => navigate(`/classes/${assignment.data?.class_id}`),
  })

  if (assignment.error) return <ErrorNote message={errorMessage(assignment.error)} />
  if (assignment.isLoading || !assignment.data) return <ListSkeleton />
  const a = assignment.data
  const managing = isAdmin || mentorClassIds.has(a.class_id)

  return (
    <>
      <Link to={`/classes/${a.class_id}`} className="back-link" style={{ marginBottom: -10 }}>← {classroom.data?.name ?? 'Về lớp học'}</Link>

      {/* Banner trùm */}
      <section className="hero hero--coral">
        <div className="hero__body">
          <span className="row"><span className="tag-pixel">BOSS</span><span className="badge badge--dark">{relativeDeadline(a.deadline)}</span></span>
          <h1 className="hero__title">{a.title}</h1>
          <span className="row small bold">
            <span className="badge" style={{ fontSize: 13, padding: '3px 12px' }}>Điểm tối đa <span className="num">{Number(a.maximum_score)}</span></span>
            <span className="badge badge--xp" style={{ fontSize: 13, padding: '3px 12px' }}>Thưởng tới +{bossXp(1, 1)} XP</span>
          </span>
          {managing && (
            <div className="hero__actions">
              <AssignmentFormDialog classId={a.class_id} assignment={a} trigger={<button type="button" className="btn"><Pencil size={16} aria-hidden /> Sửa</button>} />
              <ConfirmDialog trigger={<button type="button" className="btn btn--danger"><Trash2 size={16} aria-hidden /> Xoá</button>} title="Xoá bài tập này?" onConfirm={() => remove.mutate()} />
            </div>
          )}
        </div>
        <span className="bob" aria-hidden><BossRobot size={150} /></span>
        <Countdown deadline={a.deadline} />
      </section>

      <div className="split">
        <div className="split__main stack stack--lg">
          {managing ? <SubmissionsPanel assignment={a} /> : <MySubmission assignment={a} />}
        </div>
        <aside className="split__side card">
          <div className="card__head"><h2><Swords size={20} aria-hidden /> Nhiệm vụ</h2></div>
          <FileImage src={a.image_url} alt="Ảnh minh hoạ bài tập" className="image-preview" />
          <p className="pre lesson-content" style={{ fontSize: 15 }}>{a.description || 'Không có mô tả.'}</p>
        </aside>
      </div>
    </>
  )
}
