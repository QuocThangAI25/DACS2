import { cloneElement, useId, useState, type FormEvent, type MouseEvent, type ReactElement, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { Modal } from './ui'
import { cx } from '@/lib/utils'

type Trigger = ReactElement<{ onClick?: (e: MouseEvent) => void }>

/** Gắn sự kiện mở hộp thoại vào nút trigger mà không cần bọc thêm thẻ */
const withOpen = (trigger: Trigger, open: () => void) =>
  cloneElement(trigger, { onClick: (e: MouseEvent) => { e.preventDefault(); open() } })

/** Hộp thoại chứa form; `onSubmit` trả về false để giữ hộp thoại mở (ví dụ khi lỗi). */
export function FormDialog({ trigger, title, description, submitLabel = 'Lưu', children, onSubmit, pending }: {
  trigger: Trigger
  title: string
  description?: string
  submitLabel?: string
  children: ReactNode
  onSubmit: (form: FormData) => Promise<boolean | void> | boolean | void
  pending?: boolean
}) {
  const [open, setOpen] = useState(false)
  const titleId = useId()
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const ok = await onSubmit(new FormData(e.currentTarget))
    if (ok !== false) setOpen(false)
  }
  return (
    <>
      {withOpen(trigger, () => setOpen(true))}
      <Modal open={open} onClose={() => setOpen(false)} labelledBy={titleId}>
        <form className="modal__form" onSubmit={submit}>
          <h2 id={titleId} className="modal__title">{title}</h2>
          {description && <p className="modal__desc">{description}</p>}
          {children}
          <div className="modal__foot">
            <button type="button" className="btn" onClick={() => setOpen(false)}>Huỷ</button>
            <button type="submit" className="btn btn--primary" disabled={pending}>
              {pending && <Loader2 size={18} className="spin" aria-hidden />} {submitLabel}
            </button>
          </div>
        </form>
      </Modal>
    </>
  )
}

/** Hộp thoại xác nhận trước khi xoá */
export function ConfirmDialog({ trigger, title, description, confirmLabel = 'Xoá', onConfirm }: {
  trigger: Trigger; title: string; description?: string; confirmLabel?: string; onConfirm: () => void
}) {
  const [open, setOpen] = useState(false)
  const titleId = useId()
  return (
    <>
      {withOpen(trigger, () => setOpen(true))}
      <Modal open={open} onClose={() => setOpen(false)} labelledBy={titleId}>
        <div className="modal__form">
          <h2 id={titleId} className="modal__title">{title}</h2>
          {description && <p className="modal__desc">{description}</p>}
          <div className="modal__foot">
            <button type="button" className="btn" onClick={() => setOpen(false)} autoFocus>Huỷ</button>
            <button type="button" className="btn btn--danger" onClick={() => { onConfirm(); setOpen(false) }}>{confirmLabel}</button>
          </div>
        </div>
      </Modal>
    </>
  )
}

/** Nhãn + ô nhập + gợi ý */
export function Field({ label, htmlFor, hint, children, className }: {
  label: string; htmlFor?: string; hint?: string; children: ReactNode; className?: string
}) {
  return (
    <div className={cx('field', className)}>
      {/* Không có htmlFor (ví dụ ô chọn file) thì chỉ là nhãn chữ */}
      {htmlFor ? <label className="label" htmlFor={htmlFor}>{label}</label> : <span className="label">{label}</span>}
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}
