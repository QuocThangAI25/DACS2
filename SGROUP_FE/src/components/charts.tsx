/**
 * Biểu đồ tự vẽ bằng SVG/HTML (không thêm thư viện).
 * Màu theo bảng màu đã kiểm tra mù màu (dataviz validator): xanh #257de0, cam #f47230, ngọc #00b894.
 * Cam và ngọc dưới 3:1 so với nền trắng → luôn có nhãn ở cuối đường + chế độ xem dạng bảng.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'

export const SERIES = ['#257de0', '#f47230', '#00b894'] as const

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.floor(e.contentRect.width))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

const niceMax = (v: number) => {
  if (v <= 4) return 4
  const step = Math.pow(10, Math.floor(Math.log10(v)))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= v) return m * step
  return 10 * step
}

export type LineSeries = { key: string; label: string; color: string; values: number[] }

/** Biểu đồ đường nhiều chuỗi theo ngày: thước dọc + tooltip liệt kê mọi chuỗi, nhãn tên ở cuối mỗi đường */
export function LineChart({ labels, series, height = 240, formatX }: {
  labels: string[]; series: LineSeries[]; height?: number; formatX: (l: string) => string
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const pad = { top: 12, right: 124, bottom: 28, left: 34 }
  const w = width - pad.left - pad.right
  const h = height - pad.top - pad.bottom
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)))
  const x = (i: number) => pad.left + (labels.length > 1 ? (i / (labels.length - 1)) * w : w / 2)
  const y = (v: number) => pad.top + h - (v / max) * h
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max].filter((t) => Number.isInteger(t))
  const every = Math.ceil(labels.length / Math.max(2, Math.floor(w / 64)))

  // nhãn cuối đường: tránh chồng nhau (cách nhau ≥ 14px)
  const ends = series.map((s) => ({ s, y: y(s.values.at(-1) ?? 0) })).sort((a, b) => a.y - b.y)
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const rel = (e.clientX - box.left) / box.width
    setHover(Math.max(0, Math.min(labels.length - 1, Math.round(rel * (labels.length - 1)))))
  }

  return (
    <div ref={ref} className="chart" style={{ position: 'relative' }}>
      <svg width={width} height={height} role="img" aria-label={`Biểu đồ đường: ${series.map((s) => s.label).join(', ')} theo ngày`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={pad.left + w} y1={y(t)} y2={y(t)} className="chart__grid" />
            <text x={pad.left - 8} y={y(t)} className="chart__axis" textAnchor="end" dominantBaseline="middle">{t}</text>
          </g>
        ))}
        {/* luôn có ngày cuối; bỏ các nhãn quá sát ngày cuối để không chồng chữ */}
        {labels.map((l, i) => ((i % every === 0 && labels.length - 1 - i >= Math.ceil(every * 0.75)) || i === labels.length - 1) && (
          <text key={l} x={x(i)} y={height - 8} className="chart__axis" textAnchor="middle">{formatX(l)}</text>
        ))}
        {series.map((s) => (
          <polyline key={s.key} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
            points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
        ))}
        {ends.map(({ s, y: ly }) => (
          <text key={s.key} x={pad.left + w + 8} y={ly} className="chart__label" dominantBaseline="middle">
            <tspan fill={s.color}>●</tspan> {s.label}
          </text>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + h} className="chart__crosshair" />
            {series.map((s) => <circle key={s.key} cx={x(hover)} cy={y(s.values[hover])} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} />)}
          </g>
        )}
        <rect x={pad.left} y={pad.top} width={w} height={h} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
      </svg>
      {hover !== null && (
        <div className="chart__tip" style={{ left: Math.min(x(hover) + 12, width - 170), top: pad.top }}>
          <span className="tiny muted">{formatX(labels[hover])}</span>
          {series.map((s) => (
            <span key={s.key} className="row row--nowrap small" style={{ gap: 6 }}>
              <span className="chart__swatch" style={{ background: s.color }} /><b className="num">{s.values[hover]}</b> {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export type BarItem = { key: string; label: string; sub?: string; value: number | null; tip: ReactNode }

/** Cột ngang 1 màu (độ lớn), giá trị ghi ở cuối cột, rê chuột xem chi tiết */
export function BarList({ items, max = 100, unit = '%', color = SERIES[0], empty = '—' }: {
  items: BarItem[]; max?: number; unit?: string; color?: string; empty?: string
}) {
  const [tip, setTip] = useState<{ key: string; x: number; y: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const move = (key: string) => (e: React.PointerEvent) => {
    const box = ref.current!.getBoundingClientRect()
    setTip({ key, x: e.clientX - box.left, y: e.clientY - box.top })
  }
  const current = items.find((i) => i.key === tip?.key)
  return (
    <div ref={ref} className="barlist" style={{ position: 'relative' }}>
      {items.map((it) => (
        <div key={it.key} className="barlist__row" tabIndex={0} onPointerMove={move(it.key)} onPointerLeave={() => setTip(null)}
          onFocus={(e) => { const b = ref.current!.getBoundingClientRect(); const r = e.currentTarget.getBoundingClientRect(); setTip({ key: it.key, x: r.left - b.left + 40, y: r.top - b.top + 20 }) }}
          onBlur={() => setTip(null)}>
          <span className="barlist__label truncate" title={it.label}>{it.label}{it.sub && <span className="tiny muted"> · {it.sub}</span>}</span>
          <span className="barlist__track">
            {it.value !== null && <span className="barlist__bar" style={{ width: `${Math.max(0, Math.min(100, (it.value / max) * 100))}%`, background: color }} />}
          </span>
          <b className="barlist__value num">{it.value === null ? empty : `${Math.round(it.value * 10) / 10}${unit}`}</b>
        </div>
      ))}
      {tip && current && <div className="chart__tip" style={{ left: Math.min(tip.x + 14, (ref.current?.clientWidth ?? 300) - 200), top: tip.y + 12 }}>{current.tip}</div>}
    </div>
  )
}
