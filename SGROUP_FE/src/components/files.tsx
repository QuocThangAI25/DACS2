/**
 * Upload / hiển thị file lưu trên Cloudflare R2.
 * - File trên R2 là riêng tư: DB chỉ lưu `key`, muốn xem phải xin link tạm (hết hạn sau 1 giờ) qua POST /upload/url.
 * - Backend tự kiểm tra quyền: chủ file, mentor của lớp (file bài nộp), thành viên lớp (tài liệu bài học, ảnh bài tập).
 */
import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Download, FileText, ImagePlus, Loader2, Paperclip, Trash2, X } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import type { Attachment } from '@/lib/types'

const MAX_FILES = 5
const MAX_SIZE = 10 * 1024 * 1024

const isHttp = (v?: string | null) => !!v && /^https?:\/\//i.test(v)
const isImage = (f: Pick<Attachment, 'type' | 'name'>) => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name)
export const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`)

// ---------- Gọi API ----------
/** Upload 1–5 file lên R2, trả về danh sách file đính kèm (key + tên gốc + kích thước). */
export async function uploadFiles(files: File[]): Promise<Attachment[]> {
  const body = new FormData()
  files.forEach((f) => body.append('files', f))
  const res = await api<{ files: { key: string }[] }>({ url: '/upload/multiple', method: 'POST', data: body })
  return res.files.map((r, i) => ({ key: r.key, name: files[i].name, size: files[i].size, type: files[i].type || 'application/octet-stream' }))
}

/** Xin link tạm để xem/tải file. Có `downloadName` thì trình duyệt tải về với tên gốc. */
export const fetchFileUrl = (key: string, downloadName?: string) =>
  api<{ url: string }>({ url: '/upload/url', method: 'POST', data: { key, ...(downloadName ? { downloadName } : {}) } }).then((r) => r.url)

/** Link xem file (tự lấy lại trước khi hết hạn). Link http cũ dùng thẳng. */
export function useFileUrl(src?: string | null) {
  const q = useQuery({
    queryKey: ['file-url', src],
    queryFn: () => fetchFileUrl(src!),
    enabled: !!src && !isHttp(src),
    staleTime: 50 * 60 * 1000,
    retry: false,
  })
  return { url: isHttp(src) ? src! : q.data, loading: q.isLoading, error: q.error }
}

/** Mở file ở tab mới (ảnh) hoặc tải về (file khác) */
async function openFile(f: Attachment) {
  // Mở tab trước (đồng bộ với cú click) để trình duyệt không chặn popup
  const win = isImage(f) ? window.open('', '_blank') : null
  try {
    const url = await fetchFileUrl(f.key, isImage(f) ? undefined : f.name)
    if (win) win.location.href = url
    else window.location.href = url // file có Content-Disposition: attachment → tải về, không rời trang
  } catch (err) {
    win?.close()
    toast.error(errorMessage(err))
  }
}

// ---------- Hiển thị ----------
function Thumb({ file }: { file: Attachment }) {
  const { url } = useFileUrl(file.key)
  return url ? <img src={url} alt="" className="file-chip__thumb" /> : <span className="file-chip__thumb" />
}

/** Danh sách file đính kèm (chỉ xem) */
export function AttachmentList({ items, title = 'File đính kèm' }: { items?: Attachment[]; title?: string }) {
  if (!items?.length) return null
  return (
    <div className="stack stack--sm">
      <b className="small"><Paperclip size={14} aria-hidden /> {title} ({items.length})</b>
      <div className="file-list">
        {items.map((f) => (
          <button key={f.key} type="button" className="file-chip" onClick={() => openFile(f)} title={isImage(f) ? 'Mở ảnh' : 'Tải về'}>
            {isImage(f) ? <Thumb file={f} /> : <FileText size={20} aria-hidden />}
            <span className="file-chip__name">{f.name}</span>
            <span className="tiny muted">{fmtSize(f.size)}</span>
            <Download size={14} aria-hidden />
          </button>
        ))}
      </div>
    </div>
  )
}

/** Ảnh từ R2 (key) hoặc từ link http */
export function FileImage({ src, alt, className, style }: { src?: string | null; alt: string; className?: string; style?: React.CSSProperties }) {
  const { url, loading } = useFileUrl(src)
  if (!src) return null
  if (loading) return <div className={`skeleton ${className ?? ''}`} style={{ height: 160, ...style }} />
  if (!url) return null
  return <img src={url} alt={alt} className={className} style={style} loading="lazy" />
}

// ---------- Chọn & upload ----------
/** Ô chọn file: upload ngay khi chọn, hiện danh sách file, cho gỡ bớt. */
export function AttachmentPicker({ value, onChange, disabled, onBusy, accept }: {
  value: Attachment[]
  onChange: (next: Attachment[]) => void
  disabled?: boolean
  onBusy?: (busy: boolean) => void
  accept?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const room = MAX_FILES - value.length

  const pick = async (list: FileList | null) => {
    const files = Array.from(list ?? [])
    if (!files.length) return
    if (files.length > room) return toast.error(`Chỉ được thêm ${room} file nữa (tối đa ${MAX_FILES})`)
    const big = files.find((f) => f.size > MAX_SIZE)
    if (big) return toast.error(`"${big.name}" lớn hơn 10MB`)
    setBusy(true); onBusy?.(true)
    try {
      onChange([...value, ...(await uploadFiles(files))])
      toast.success(`Đã tải lên ${files.length} file`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false); onBusy?.(false)
    }
  }

  return (
    <div className="stack stack--sm">
      {value.length > 0 && (
        <div className="file-list">
          {value.map((f) => (
            <span key={f.key} className="file-chip">
              {isImage(f) ? <Thumb file={f} /> : <FileText size={20} aria-hidden />}
              <span className="file-chip__name">{f.name}</span>
              <span className="tiny muted">{fmtSize(f.size)}</span>
              {!disabled && (
                <button type="button" className="file-chip__remove" aria-label={`Gỡ ${f.name}`} onClick={() => onChange(value.filter((x) => x.key !== f.key))}>
                  <X size={14} aria-hidden />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      {!disabled && (
        <span className="row">
          <button type="button" className="btn btn--sm" disabled={busy || room <= 0} onClick={() => inputRef.current?.click()}>
            {busy ? <Loader2 size={16} className="spin" aria-hidden /> : <Paperclip size={16} aria-hidden />}
            {busy ? 'Đang tải lên…' : 'Đính kèm file'}
          </button>
          <span className="tiny muted">Tối đa {MAX_FILES} file, mỗi file ≤ 10MB</span>
        </span>
      )}
      <input ref={inputRef} type="file" multiple hidden accept={accept} onChange={(e) => { pick(e.target.files); e.target.value = '' }} />
    </div>
  )
}

/**
 * Dùng trong form không điều khiển (FormDialog): giá trị được ghi vào ô ẩn `name` dạng JSON.
 * Đọc lại bằng `readAttachments(form, name)`. Khi đang upload, ô `${name}__busy` = "1".
 */
export function AttachmentField({ name, defaultValue }: { name: string; defaultValue?: Attachment[] }) {
  const [value, setValue] = useState<Attachment[]>(defaultValue ?? [])
  const [busy, setBusy] = useState(false)
  return (
    <>
      <AttachmentPicker value={value} onChange={setValue} onBusy={setBusy} />
      <input type="hidden" name={name} value={JSON.stringify(value)} />
      <input type="hidden" name={`${name}__busy`} value={busy ? '1' : ''} />
    </>
  )
}

/** Đọc danh sách file từ form. Trả về null nếu đang upload dở (form chưa nên gửi). */
export function readAttachments(form: FormData, name: string): Attachment[] | null {
  if (form.get(`${name}__busy`) === '1') {
    toast.error('Đợi file tải lên xong rồi lưu nhé')
    return null
  }
  try { return JSON.parse(String(form.get(name) ?? '[]')) as Attachment[] } catch { return [] }
}

/** Chọn 1 ảnh (ảnh minh hoạ bài tập). Giá trị: key R2, link http cũ, hoặc rỗng. */
export function ImageField({ name, defaultValue }: { name: string; defaultValue?: string | null }) {
  const [value, setValue] = useState(defaultValue ?? '')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const pick = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return toast.error('Chỉ chọn file ảnh')
    if (file.size > MAX_SIZE) return toast.error('Ảnh lớn hơn 10MB')
    setBusy(true)
    try {
      const [up] = await uploadFiles([file])
      setValue(up.key)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack stack--sm">
      {value && <FileImage src={value} alt="Ảnh minh hoạ đã chọn" className="image-preview" />}
      <span className="row">
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? <Loader2 size={16} className="spin" aria-hidden /> : <ImagePlus size={16} aria-hidden />}
          {busy ? 'Đang tải lên…' : value ? 'Đổi ảnh' : 'Tải ảnh lên'}
        </button>
        {value && !busy && (
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => setValue('')}><Trash2 size={16} aria-hidden /> Bỏ ảnh</button>
        )}
      </span>
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
      <input type="hidden" name={name} value={value} />
      <input type="hidden" name={`${name}__busy`} value={busy ? '1' : ''} />
    </div>
  )
}
