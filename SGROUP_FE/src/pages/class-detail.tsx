import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Crown as CrownIcon, Pencil, Play, Plus, Swords, Table2, UserMinus, UserPlus } from 'lucide-react'
import { EmptyState, ErrorNote, ListSkeleton, useMentorNames, useUserName } from '@/components/common'
import { ConfirmDialog, Field, FormDialog } from '@/components/dialogs'
import { Avatar, Bar, Crown, Ring } from '@/components/ui'
import { LessonFormDialog, LevelMap, useCompletedLessons } from '@/pages/lessons'
import { AssignmentFormDialog, QuestList } from '@/pages/assignments'
import { ClassFormDialog, classStatus } from '@/pages/classes'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useApiMutation, useAssignments, useClass, useClassMembers, useClassProgress, useClasses, useLessons, useUsers, useDirectory } from '@/lib/queries'
import { fmtDate } from '@/lib/format'
import { worldColor, worldInk } from '@/lib/game'
import type { ClassMember, Classroom } from '@/lib/types'

function AddMemberDialog({ classroom, existing }: { classroom: Classroom; existing: Set<string> }) {
  // Theo đề: chỉ Admin thêm thành viên vào lớp (chọn từ danh sách người dùng)
  const users = useUsers(true)
  const add = useApiMutation(
    (who: { memberId: string }) => api({ url: '/class-members', method: 'POST', data: { classId: classroom.id, ...who } }),
    { success: 'Đã thêm người chơi vào lớp', invalidate: [['members', classroom.id], ['directory']] },
  )
  // Chỉ người dùng vai trò MEMBER mới được vào lớp
  const candidates = (users.data ?? []).filter((u) => u.role !== 'ADMIN' && !existing.has(u.id))
  return (
    <FormDialog
      trigger={<button type="button" className="btn btn--sm btn--lime"><UserPlus size={16} aria-hidden /> Thêm người chơi</button>}
      title="Thêm thành viên vào lớp"
      submitLabel="Thêm"
      pending={add.isPending}
      onSubmit={async (f) => {
        try { await add.mutateAsync({ memberId: String(f.get('memberId')) }); return true } catch { return false }
      }}
    >
      <Field label="Chọn người dùng" htmlFor="m-user">
        <select id="m-user" name="memberId" required className="select" defaultValue="">
          <option value="" disabled>— Chọn —</option>
          {candidates.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.email}</option>)}
        </select>
      </Field>
    </FormDialog>
  )
}

function MemberProgress({ classId, memberId }: { classId: string; memberId: string }) {
  const { data, isLoading, error } = useClassProgress(classId, memberId)
  if (isLoading) return <span className="tiny muted">…</span>
  if (error || !data) return <span className="tiny muted">—</span>
  return (
    <span className="row row--nowrap" style={{ minWidth: 180 }}>
      <Bar value={data.progress} tone={data.progress < 30 ? 'coral' : undefined} label="Tiến độ" />
      <span className="num small">{data.completedLessons}/{data.totalLessons}</span>
      {data.progress < 30 && data.totalLessons > 0 && <span className="badge badge--coral">Tụt lại</span>}
    </span>
  )
}

function MembersTab({ classroom, canManage }: { classroom: Classroom; canManage: boolean }) {
  const { isAdmin } = useAuth()
  const members = useClassMembers(classroom.id)
  const userName = useUserName()
  const people = useDirectory()
  const emailOf = (id: string) => people.data?.find((p) => p.id === id)?.email
  const keys = [['members', classroom.id], ['classes'], ['directory']]
  const remove = useApiMutation((id: string) => api({ url: `/class-members/${id}`, method: 'DELETE' }), { success: 'Đã xoá khỏi lớp', invalidate: keys })
  const setMentor = useApiMutation((mentorId: string) => api({ url: `/classes/${classroom.id}/set-mentor`, method: 'PUT', data: { mentorId } }), { success: 'Đã thêm mentor', invalidate: keys })
  const unsetMentor = useApiMutation((mentorId: string) => api({ url: `/classes/${classroom.id}/unassign-mentor`, method: 'PUT', data: { mentorId } }), { success: 'Đã bỏ mentor', invalidate: keys })

  if (members.error) return <ErrorNote message={errorMessage(members.error)} />
  if (members.isLoading) return <ListSkeleton />
  const list = members.data ?? []
  const existing = new Set(list.map((m) => m.member_id))
  const isMentor = (m: ClassMember) => classroom.mentor_ids.includes(m.member_id)

  return (
    <section className="card">
      <div className="card__head">
        <h2>Đồng đội <span className="num muted" style={{ fontSize: 18 }}>{list.length}</span></h2>
        {isAdmin && <AddMemberDialog classroom={classroom} existing={existing} />}
      </div>
      {list.length === 0 ? <EmptyState title="Lớp chưa có thành viên" /> : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Người chơi</th>
                <th scope="col">Tham gia</th>
                {canManage && <th scope="col">Tiến độ</th>}
                {isAdmin && <th scope="col" className="right">Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id}>
                  <td>
                    <span className="row row--nowrap">
                      <Avatar name={userName(m.member_id)} />
                      <span><b>{userName(m.member_id)}</b>{canManage && emailOf(m.member_id) && <span className="tiny muted" style={{ display: 'block' }}>{emailOf(m.member_id)}</span>}</span>
                      {isMentor(m) && <span className="badge badge--gold"><Crown size={14} /> Mentor</span>}
                    </span>
                  </td>
                  <td className="muted">{fmtDate(m.join_at)}</td>
                  {canManage && <td>{isMentor(m) ? <span className="tiny muted">Người dẫn dắt</span> : <MemberProgress classId={classroom.id} memberId={m.member_id} />}</td>}
                  {isAdmin && (
                    <td className="right">
                      <span className="row row--nowrap row--end" style={{ gap: 6 }}>
                        {isMentor(m)
                          ? <button type="button" className="btn btn--sm" disabled={unsetMentor.isPending} onClick={() => unsetMentor.mutate(m.member_id)}>Bỏ mentor</button>
                          : <button type="button" className="btn btn--sm btn--gold" disabled={setMentor.isPending} onClick={() => setMentor.mutate(m.member_id)}><CrownIcon size={16} aria-hidden /> Thêm làm mentor</button>}
                        {!isMentor(m) && (
                          <ConfirmDialog
                            trigger={<button type="button" className="btn btn--icon btn--danger" aria-label="Xoá khỏi lớp"><UserMinus size={16} aria-hidden /></button>}
                            title="Xoá thành viên khỏi lớp?" confirmLabel="Xoá khỏi lớp" onConfirm={() => remove.mutate(m.id)}
                          />
                        )}
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

type Tab = 'map' | 'quests' | 'team'

export function ClassDetailPage() {
  const { id } = useParams()
  const { isAdmin, mentorClassIds } = useAuth()
  const classroom = useClass(id)
  const classes = useClasses()
  const lessons = useLessons(id)
  const assignments = useAssignments(id)
  const members = useClassMembers(id)
  const mentorNames = useMentorNames()
  const completed = useCompletedLessons()
  const canManage = isAdmin || (!!id && mentorClassIds.has(id))
  const myProgress = useClassProgress(id, undefined, !canManage)
  const [tab, setTab] = useState<Tab>('map')

  if (classroom.error) return <ErrorNote message={errorMessage(classroom.error)} />
  if (classroom.isLoading || !classroom.data) return <ListSkeleton />
  const c = classroom.data
  const index = Math.max(0, classes.data?.findIndex((x) => x.id === c.id) ?? 0)
  const color = worldColor(index)
  const ink = worldInk(color)
  const nextLesson = (lessons.data ?? []).find((l) => !completed.has(l.id))
  const st = classStatus(c)

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'map', label: 'Bản đồ chặng', count: lessons.data?.length },
    { key: 'quests', label: 'Nhiệm vụ', count: assignments.data?.length },
    { key: 'team', label: 'Đồng đội', count: members.data?.length },
  ]

  return (
    <>
      <Link to="/classes" className="back-link" style={{ marginBottom: -10 }}>← Tất cả lớp học</Link>

      {/* Banner thế giới */}
      <section className="hero" style={{ backgroundColor: color, color: ink }}>
        <div className="hero__body">
          <span className="row">
            <span className="tag-pixel">WORLD {index + 1}</span>
            <span className={st.cls}>{st.label}</span>
          </span>
          <h1 className="hero__title">{c.name}</h1>
          {c.description && <p className="hero__text">{c.description}</p>}
          <span className="row small bold">
            <span className="badge" style={{ fontSize: 13, padding: '3px 12px' }}><Crown size={18} /> Mentor: {mentorNames(c)}</span>
            <span className="badge badge--dark" style={{ fontSize: 13, padding: '3px 12px' }}>{fmtDate(c.start_date)} – {fmtDate(c.end_date)}</span>
            <span className="badge badge--dark" style={{ fontSize: 13, padding: '3px 12px' }}>{members.data?.length ?? '…'} người chơi</span>
          </span>
          <div className="hero__actions">
            {canManage ? (
              <>
                {isAdmin && <ClassFormDialog classroom={c} trigger={<button type="button" className="btn"><Pencil size={18} aria-hidden /> Sửa lớp</button>} />}
                <LessonFormDialog classId={c.id} trigger={<button type="button" className="btn btn--lime"><Plus size={18} aria-hidden /> Thêm chặng</button>} />
                <AssignmentFormDialog classId={c.id} trigger={<button type="button" className="btn btn--dark"><Swords size={18} aria-hidden /> Tạo trùm</button>} />
                <Link to={`/classes/${c.id}/gradebook`} className="btn"><Table2 size={18} aria-hidden /> Bảng điểm</Link>
              </>
            ) : nextLesson ? (
              <Link to={`/lessons/${nextLesson.id}`} className="btn btn--lime"><Play size={18} fill="currentColor" aria-hidden /> Học tiếp: {nextLesson.title}</Link>
            ) : lessons.data?.length ? <span className="badge badge--lime" style={{ fontSize: 14, padding: '6px 14px' }}>Đã qua hết các chặng!</span> : null}
          </div>
        </div>
        {!canManage && myProgress.data && (
          <div className="sticker">
            <Ring pct={myProgress.data.progress}>
              <span><b className="num" style={{ fontSize: 30, display: 'block', lineHeight: 1 }}>{myProgress.data.completedLessons}/{myProgress.data.totalLessons}</b><span className="tiny muted">chặng</span></span>
            </Ring>
            <span className="small bold" style={{ textAlign: 'center' }}>Tiến độ {myProgress.data.progress}%</span>
          </div>
        )}
      </section>

      <div className="tabs" role="tablist" aria-label="Nội dung lớp">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" className="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>
            {t.label}{t.count !== undefined && <span className="tab__count">{t.count}</span>}
          </button>
        ))}
      </div>

      {tab === 'map' && (
        <section className="card card--grid-bg" aria-label="Bản đồ chặng">
          <div className="card__head">
            <h2>Hành trình chinh phục</h2>
            <span className="small muted">{canManage ? 'Kéo thả hoặc bấm ↑ ↓ để đổi thứ tự · trùm = bài tập' : 'Học theo thứ tự, cuối đường là trùm'}</span>
          </div>
          {lessons.error ? <ErrorNote message={errorMessage(lessons.error)} /> : lessons.isLoading || assignments.isLoading ? <ListSkeleton /> : (
            <LevelMap classId={c.id} lessons={lessons.data ?? []} bosses={assignments.data ?? []} managing={canManage} />
          )}
        </section>
      )}
      {tab === 'quests' && (
        assignments.error ? <ErrorNote message={errorMessage(assignments.error)} /> : assignments.isLoading ? <ListSkeleton /> : (
          <QuestList assignments={assignments.data ?? []} />
        )
      )}
      {tab === 'team' && <MembersTab classroom={c} canManage={canManage} />}
    </>
  )
}
