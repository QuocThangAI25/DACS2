import { useRef, useState, type ReactElement } from 'react'
import { Camera, Copy, Pencil, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState, ErrorNote, ListSkeleton, PageHeader } from '@/components/common'
import { ConfirmDialog, Field, FormDialog } from '@/components/dialogs'
import { Avatar, Crown, XpBar } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useApiMutation, useUsers } from '@/lib/queries'
import { fmtDate, toDateInput } from '@/lib/format'
import { usePlayer, useRole } from '@/lib/game'
import type { User } from '@/lib/types'

/** Lấy các ô có giá trị trong form thành object gửi lên API */
function userPayload(f: FormData) {
  const data: Record<string, string> = {}
  for (const k of ['name', 'email', 'phone', 'dob']) {
    const v = String(f.get(k) ?? '').trim()
    if (v) data[k] = v
  }
  return data
}

function UserFields({ user }: { user: User }) {
  return (
    <>
      <Field label="Họ và tên" htmlFor="u-name"><input className="input" id="u-name" name="name" minLength={2} maxLength={50} required defaultValue={user.name} /></Field>
      <Field label="Email" htmlFor="u-email"><input className="input" id="u-email" name="email" type="email" required defaultValue={user.email} /></Field>
      <div className="grid-2">
        <Field label="Số điện thoại" htmlFor="u-phone"><input className="input" id="u-phone" name="phone" type="tel" defaultValue={user.phone ?? ''} /></Field>
        <Field label="Ngày sinh" htmlFor="u-dob"><input className="input" id="u-dob" name="dob" type="date" defaultValue={toDateInput(user.dob)} /></Field>
      </div>
    </>
  )
}

function EditUserDialog({ user, trigger }: { user: User; trigger: ReactElement<{ onClick?: () => void }> }) {
  const save = useApiMutation((data: Record<string, string>) => api({ url: `/users/${user.id}`, method: 'PUT', data }), {
    success: 'Đã cập nhật thông tin', invalidate: [['users'], ['me']],
  })
  return (
    <FormDialog trigger={trigger} title="Sửa thông tin người dùng" pending={save.isPending}
      onSubmit={async (f) => { try { await save.mutateAsync(userPayload(f)); return true } catch { return false } }}>
      <UserFields user={user} />
    </FormDialog>
  )
}

/** Trang quản lý người dùng (chỉ admin) */
export function UsersPage() {
  const { user: me } = useAuth()
  const { data, isLoading, error } = useUsers()
  const [q, setQ] = useState('')
  const remove = useApiMutation((id: string) => api({ url: `/users/${id}`, method: 'DELETE' }), { success: 'Đã xoá người dùng', invalidate: [['users']] })
  const term = q.trim().toLowerCase()
  const list = (data ?? []).filter((u) => !term || u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term))

  return (
    <>
      <PageHeader title="Người dùng" description="Người tự đăng ký sẽ là học viên. Đặt mentor trong trang chi tiết lớp (tab Đồng đội)." />
      <label className="search">
        <Search size={18} aria-hidden />
        <input className="input" aria-label="Tìm người dùng" placeholder="Tìm theo tên hoặc email…" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {error ? <ErrorNote message={errorMessage(error)} /> : isLoading ? <ListSkeleton /> : list.length === 0 ? <EmptyState title="Không có người dùng" /> : (
        <div className="table-wrap card" style={{ padding: 0 }}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Người dùng</th>
                <th scope="col">Số điện thoại</th>
                <th scope="col">Ngày sinh</th>
                <th scope="col">Vai trò</th>
                <th scope="col" className="right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.id}>
                  <td>
                    <span className="row row--nowrap">
                      <Avatar name={u.name} src={u.avt_url} />
                      <span style={{ minWidth: 0 }}>
                        <b className="truncate" style={{ display: 'block' }}>{u.name}{u.id === me?.id && ' (bạn)'}</b>
                        <span className="tiny muted truncate" style={{ display: 'block' }}>{u.email}</span>
                      </span>
                    </span>
                  </td>
                  <td>{u.phone || '—'}</td>
                  <td className="muted">{fmtDate(u.dob)}</td>
                  <td>{u.role === 'ADMIN' ? <span className="badge badge--salmon">Quản trị</span> : <span className="badge badge--soft">Thành viên</span>}</td>
                  <td className="right">
                    <span className="row row--nowrap row--end" style={{ gap: 6 }}>
                      <EditUserDialog user={u} trigger={<button type="button" className="btn btn--icon btn--sm" aria-label={`Sửa ${u.name}`}><Pencil size={16} aria-hidden /></button>} />
                      {u.id !== me?.id && (
                        <ConfirmDialog trigger={<button type="button" className="btn btn--icon btn--sm btn--danger" aria-label={`Xoá ${u.name}`}><Trash2 size={16} aria-hidden /></button>}
                          title={`Xoá người dùng "${u.name}"?`} description="Tài khoản sẽ không đăng nhập được nữa." onConfirm={() => remove.mutate(u.id)} />
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

/** Trang hồ sơ cá nhân (mọi vai trò) */
export function ProfilePage() {
  const { user } = useAuth()
  const role = useRole()
  const player = usePlayer()
  const fileRef = useRef<HTMLInputElement>(null)
  const save = useApiMutation((data: Record<string, string>) => api({ url: `/users/${user?.id}`, method: 'PUT', data }), {
    success: 'Đã lưu hồ sơ', invalidate: [['me'], ['users']],
  })
  const avatar = useApiMutation((file: File) => {
    const body = new FormData()
    body.append('file', file)
    return api({ url: '/users/avatar', method: 'POST', data: body })
  }, { success: 'Đã đổi ảnh đại diện', invalidate: [['me'], ['users']] })

  if (!user) return <ListSkeleton />
  return (
    <>
      <PageHeader title="Hồ sơ nhân vật" description="Cập nhật tên, email và ảnh đại diện." />
      <div className="split">
        <aside className="split__side card" style={{ alignItems: 'center', textAlign: 'center' }}>
          <span style={{ position: 'relative' }}>
            <Avatar name={user.name} src={user.avt_url} className="avatar--lg" />
            <button type="button" className="btn btn--icon btn--sm btn--primary" style={{ position: 'absolute', right: -6, bottom: -4 }}
              aria-label="Đổi ảnh đại diện" disabled={avatar.isPending} onClick={() => fileRef.current?.click()}>
              <Camera size={16} aria-hidden />
            </button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) avatar.mutate(f); e.target.value = '' }} />
          </span>
          <div>
            <h2>{user.name}</h2>
            <p className="small muted">{user.email}</p>
          </div>
          {role === 'student' ? (
            <div className="stack stack--sm" style={{ width: '100%' }}>
              <span className="row row--between small bold"><span>LV <span className="num">{player.level}</span> · {player.title}</span><span className="num">{player.into}/{player.need} XP</span></span>
              <XpBar pct={player.pct} />
            </div>
          ) : (
            <span className="badge badge--gold" style={{ fontSize: 13, padding: '4px 12px' }}><Crown size={16} /> {role === 'admin' ? 'Quản trị viên' : 'Mentor'}</span>
          )}
          <div className="card card--flat" style={{ width: '100%', textAlign: 'left', padding: 12 }}>
            <p className="tiny muted">Mã người dùng (gửi cho mentor để được thêm vào lớp)</p>
            <span className="row row--nowrap" style={{ marginTop: 4 }}>
              <code className="tiny truncate grow">{user.id}</code>
              <button type="button" className="btn btn--icon btn--sm" aria-label="Sao chép mã"
                onClick={() => navigator.clipboard.writeText(user.id).then(() => toast.success('Đã sao chép'))}>
                <Copy size={14} aria-hidden />
              </button>
            </span>
          </div>
        </aside>
        <section className="split__main card">
          <div className="card__head"><h2>Thông tin cá nhân</h2></div>
          <form key={user.id + user.name + user.email} className="stack"
            onSubmit={(e) => { e.preventDefault(); save.mutate(userPayload(new FormData(e.currentTarget))) }}>
            <UserFields user={user} />
            <div className="row row--end"><button type="submit" className="btn btn--primary" disabled={save.isPending}>Lưu thay đổi</button></div>
          </form>
        </section>
      </div>
    </>
  )
}
