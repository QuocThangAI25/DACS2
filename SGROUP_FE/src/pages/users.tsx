import { useRef, useState, type ReactElement } from 'react'
import { BadgeCheck, Camera, Copy, Eye, EyeOff, KeyRound, Pencil, Search, Trash2, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState, ErrorNote, ListSkeleton, PageHeader } from '@/components/common'
import { ConfirmDialog, Field, FormDialog } from '@/components/dialogs'
import { Avatar, Crown, Modal, XpBar } from '@/components/ui'
import { api, errorMessage, tokenStore } from '@/lib/api'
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
  const verify = useApiMutation((id: string) => api({ url: `/users/${id}/verify-email`, method: 'POST' }), { success: 'Đã xác nhận email', invalidate: [['users']] })
  const term = q.trim().toLowerCase()
  const list = (data ?? []).filter((u) => !term || u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term))

  return (
    <>
      <PageHeader title="Người dùng" description="Tài khoản Admin tạo hoặc người tự đăng ký đều là thành viên. Đặt mentor trong trang chi tiết lớp (tab Đồng đội)."
        actions={<CreateUserButton />} />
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
                        {!u.email_verified_at && <span className="badge badge--muted tiny">Chưa xác nhận email</span>}
                      </span>
                    </span>
                  </td>
                  <td>{u.phone || '—'}</td>
                  <td className="muted">{fmtDate(u.dob)}</td>
                  <td>{u.role === 'ADMIN' ? <span className="badge badge--salmon">Quản trị</span> : <span className="badge badge--soft">Thành viên</span>}</td>
                  <td className="right">
                    <span className="row row--nowrap row--end" style={{ gap: 6 }}>
                      <EditUserDialog user={u} trigger={<button type="button" className="btn btn--icon btn--sm" aria-label={`Sửa ${u.name}`}><Pencil size={16} aria-hidden /></button>} />
                      {!u.email_verified_at && (
                        <button type="button" className="btn btn--icon btn--sm" aria-label={`Xác nhận email ${u.name}`} title="Xác nhận email thủ công"
                          disabled={verify.isPending} onClick={() => verify.mutate(u.id)}><BadgeCheck size={16} aria-hidden /></button>
                      )}
                      {u.id !== me?.id && <ResetPasswordButton user={u} />}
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

/** Ô hiện mật khẩu tạm (chỉ hiện 1 lần) + nút sao chép */
function TempPassword({ value }: { value: string }) {
  return (
    <span className="row row--nowrap card card--flat" style={{ padding: '10px 14px' }}>
      <code className="grow bold" style={{ fontSize: 20, letterSpacing: 1 }}>{value}</code>
      <button type="button" className="btn btn--sm" onClick={() => navigator.clipboard.writeText(value).then(() => toast.success('Đã sao chép'))}><Copy size={14} aria-hidden /> Sao chép</button>
    </span>
  )
}

/** Admin tạo tài khoản cho thành viên: không gửi email, hệ thống tạo mật khẩu tạm để Admin gửi cho họ */
function CreateUserButton() {
  const [open, setOpen] = useState(false)
  const [created, setCreated] = useState<{ email: string; temporaryPassword: string } | null>(null)
  const create = useApiMutation(
    (body: { name: string; email: string }) => api<{ email: string; temporaryPassword: string }>({ url: '/users', method: 'POST', data: body }),
    { invalidate: [['users']], onSuccess: (r) => setCreated(r) },
  )
  const close = () => { setOpen(false); setCreated(null) }
  return (
    <>
      <button type="button" className="btn btn--lime" onClick={() => setOpen(true)}><UserPlus size={18} aria-hidden /> Tạo tài khoản</button>
      <Modal open={open} onClose={close} labelledBy="create-user-title">
        {created ? (
          <div className="modal__form">
            <h2 id="create-user-title" className="modal__title">Đã tạo tài khoản</h2>
            <p className="modal__desc">Gửi email <b>{created.email}</b> và mật khẩu tạm này cho người dùng. Ở lần đăng nhập đầu, họ sẽ phải đổi sang mật khẩu mới. Mật khẩu tạm chỉ hiện <b>1 lần</b>.</p>
            <TempPassword value={created.temporaryPassword} />
            <div className="modal__foot"><button type="button" className="btn btn--primary" onClick={close} autoFocus>Xong</button></div>
          </div>
        ) : (
          <form className="modal__form" onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            create.mutate({ name: String(f.get('name')).trim(), email: String(f.get('email')).trim() })
          }}>
            <h2 id="create-user-title" className="modal__title">Tạo tài khoản thành viên</h2>
            <p className="modal__desc">Không gửi email. Hệ thống tạo mật khẩu tạm để bạn gửi cho người dùng.</p>
            <Field label="Họ và tên" htmlFor="cu-name"><input className="input" id="cu-name" name="name" required minLength={2} maxLength={50} autoComplete="off" autoFocus /></Field>
            <Field label="Email" htmlFor="cu-email"><input className="input" id="cu-email" name="email" type="email" required autoComplete="off" /></Field>
            <div className="modal__foot">
              <button type="button" className="btn" onClick={close}>Huỷ</button>
              <button type="submit" className="btn btn--primary" disabled={create.isPending}><UserPlus size={16} aria-hidden /> Tạo tài khoản</button>
            </div>
          </form>
        )}
      </Modal>
    </>
  )
}

/** Admin đặt mật khẩu tạm cho người dùng quên mật khẩu */
function ResetPasswordButton({ user }: { user: User }) {
  const [open, setOpen] = useState(false)
  const [temp, setTemp] = useState('')
  const reset = useApiMutation(() => api<{ temporaryPassword: string }>({ url: `/users/${user.id}/reset-password`, method: 'POST' }), {
    onSuccess: (r) => setTemp(r.temporaryPassword),
  })
  const close = () => { setOpen(false); setTemp('') }
  return (
    <>
      <button type="button" className="btn btn--icon btn--sm" aria-label={`Đặt lại mật khẩu ${user.name}`} title="Đặt lại mật khẩu" onClick={() => setOpen(true)}>
        <KeyRound size={16} aria-hidden />
      </button>
      <Modal open={open} onClose={close} labelledBy={`reset-${user.id}`}>
        <div className="modal__form">
          <h2 id={`reset-${user.id}`} className="modal__title">Đặt lại mật khẩu cho {user.name}?</h2>
          {temp ? (
            <>
              <p className="modal__desc">Gửi mật khẩu tạm này cho <b>{user.email}</b>. Ở lần đăng nhập tới, họ sẽ phải đổi sang mật khẩu mới. Mật khẩu tạm chỉ hiện <b>1 lần</b>.</p>
              <TempPassword value={temp} />
              <div className="modal__foot"><button type="button" className="btn btn--primary" onClick={close} autoFocus>Xong</button></div>
            </>
          ) : (
            <>
              <p className="modal__desc">Mật khẩu hiện tại của người này sẽ <b>không dùng được nữa</b>. Hệ thống tạo một mật khẩu tạm để bạn gửi cho họ.</p>
              <div className="modal__foot">
                <button type="button" className="btn" onClick={close} autoFocus>Huỷ</button>
                <button type="button" className="btn btn--primary" disabled={reset.isPending} onClick={() => reset.mutate(undefined)}><KeyRound size={16} aria-hidden /> Tạo mật khẩu tạm</button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </>
  )
}

/** Đổi mật khẩu: nhập mật khẩu hiện tại + mật khẩu mới 2 lần */
export function ChangePasswordForm({ onDone }: { onDone?: () => void } = {}) {
  const [show, setShow] = useState(false)
  const [formKey, setFormKey] = useState(0)
  // Đổi xong: các phiên trên máy khác bị đăng xuất, phiên này nhận token mới
  const change = useApiMutation(async (data: { currentPassword: string; newPassword: string }) => {
    const res = await api<{ accessToken: string }>({ url: '/users/me/password', method: 'PUT', data })
    tokenStore.set(res.accessToken)
    return res
  }, {
    success: 'Đã đổi mật khẩu',
  })
  const type = show ? 'text' : 'password'
  return (
    <form key={formKey} className="stack" onSubmit={(e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget)
      const currentPassword = String(f.get('currentPassword'))
      const newPassword = String(f.get('newPassword'))
      if (newPassword !== String(f.get('confirmPassword'))) return toast.error('Mật khẩu nhập lại không khớp')
      if (!/\p{L}/u.test(newPassword) || !/\p{Nd}/u.test(newPassword)) return toast.error('Mật khẩu mới phải có cả chữ và số')
      if (newPassword === currentPassword) return toast.error('Mật khẩu mới phải khác mật khẩu hiện tại')
      change.mutate({ currentPassword, newPassword }, { onSuccess: () => { setFormKey((k) => k + 1); onDone?.() } })
    }}>
      <div className="card__head">
        <h2 className="row" style={{ gap: 8 }}><KeyRound size={20} aria-hidden /> Đổi mật khẩu</h2>
        <button type="button" className="btn btn--sm btn--ghost" onClick={() => setShow((v) => !v)} aria-pressed={show}>
          {show ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />} {show ? 'Ẩn' : 'Hiện'} mật khẩu
        </button>
      </div>
      <Field label="Mật khẩu hiện tại" htmlFor="pw-current">
        <input className="input" id="pw-current" name="currentPassword" type={type} autoComplete="current-password" required />
      </Field>
      <div className="grid-2">
        <Field label="Mật khẩu mới" htmlFor="pw-new" hint="Ít nhất 6 ký tự, có cả chữ và số.">
          <input className="input" id="pw-new" name="newPassword" type={type} autoComplete="new-password" minLength={6} required />
        </Field>
        <Field label="Nhập lại mật khẩu mới" htmlFor="pw-confirm">
          <input className="input" id="pw-confirm" name="confirmPassword" type={type} autoComplete="new-password" minLength={6} required />
        </Field>
      </div>
      <div className="row row--end"><button type="submit" className="btn btn--primary" disabled={change.isPending}>Đổi mật khẩu</button></div>
    </form>
  )
}

export function ProfilePage() {
  const { user, mentorClassIds } = useAuth()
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
      <PageHeader title="Hồ sơ nhân vật" description="Cập nhật tên, email, ảnh đại diện và mật khẩu." />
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
          {role === 'member' && (
            <span className="row" style={{ gap: 6, justifyContent: 'center' }}>
              <span className="badge badge--lav">Thành viên</span>
              {mentorClassIds.size > 0 && <span className="badge badge--gold"><Crown size={14} /> Mentor {mentorClassIds.size} lớp</span>}
            </span>
          )}
          {role === 'member' ? (
            <div className="stack stack--sm" style={{ width: '100%' }}>
              <span className="row row--between small bold"><span>LV <span className="num">{player.level}</span> · {player.title}</span><span className="num">{player.into}/{player.need} XP</span></span>
              <XpBar pct={player.pct} />
            </div>
          ) : (
            <span className="badge badge--gold" style={{ fontSize: 13, padding: '4px 12px' }}><Crown size={16} /> Quản trị viên</span>
          )}
        </aside>
        <section className="split__main card">
          <div className="card__head"><h2>Thông tin cá nhân</h2></div>
          <form key={user.id + user.name + user.email} className="stack"
            onSubmit={(e) => { e.preventDefault(); save.mutate(userPayload(new FormData(e.currentTarget))) }}>
            <UserFields user={user} />
            <div className="row row--end"><button type="submit" className="btn btn--primary" disabled={save.isPending}>Lưu thay đổi</button></div>
          </form>
          <hr className="section-rule" />
          <ChangePasswordForm />
        </section>
      </div>
    </>
  )
}
