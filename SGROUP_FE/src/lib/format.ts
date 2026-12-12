const dateFmt = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export const fmtDate = (v?: string | null) => (v ? dateFmt.format(new Date(v)) : '—')
export const fmtDateTime = (v?: string | null) => (v ? dateTimeFmt.format(new Date(v)) : '—')

/** "2026-12-06T10:00:00Z" → "2026-12-06" cho input[type=date] */
/** Giá trị cho input[type=date] theo ngày địa phương (toISOString sẽ lùi 1 ngày ở múi giờ +7) */
export const toDateInput = (v?: string | null) => {
  if (!v) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v
  const d = new Date(v)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** Giá trị cho input[type=datetime-local] theo giờ địa phương */
export const toDateTimeInput = (v?: string | null) => {
  if (!v) return ''
  const d = new Date(v)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export const isPast = (v?: string | null) => !!v && new Date(v).getTime() < Date.now()

export function relativeDeadline(v?: string | null) {
  if (!v) return 'Không có hạn'
  const diff = new Date(v).getTime() - Date.now()
  const abs = Math.abs(diff)
  const hours = Math.round(abs / 36e5)
  const days = Math.round(abs / 864e5)
  const text = hours < 24 ? `${hours} giờ` : `${days} ngày`
  return diff < 0 ? `Quá hạn ${text}` : `Còn ${text}`
}

/** 2 chữ cái đầu của 2 từ cuối trong tên. Bỏ phần trong ngoặc như "(bạn)" và các từ không bắt đầu bằng chữ cái (vd. "#b572…") */
export const initials = (name?: string | null) =>
  (name ?? '')
    .replace(/\(.*?\)/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.match(/^\p{L}/u)?.[0])
    .filter(Boolean)
    .slice(-2)
    .map((c) => c!.toUpperCase())
    .join('') || '?'

export const shortId = (id: string) => id.slice(0, 8)
