import { useEffect, useId, useRef, useState } from 'react'
import { cn } from '@/components/ui/cn'

/**
 * Barras agrupadas por período, com tooltip ao passar o mouse, legenda e tabela.
 * Cores categóricas validadas (dataviz, tema escuro): azul e laranja.
 */
export const SERIES_COLORS = ['#338ced', '#e76624'] as const

export interface BarSeries { key: string; label: string }

export function BarChart({ data, series, format, axisFormat, height = 200, ariaLabel }: {
  data: { label: string; values: Record<string, number> }[]
  series: BarSeries[]
  format: (v: number) => string
  axisFormat?: (v: number) => string
  height?: number
  ariaLabel: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const [showTable, setShowTable] = useState(false)
  const uid = useId()
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [showTable])
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => d.values[s.key] ?? 0)))
  const ticks = niceTicks(max)
  const top = ticks[ticks.length - 1]
  const W = width
  const H = height
  const padL = 44
  const padB = 22
  const plotW = W - padL
  const plotH = H - padB - 6
  const groupW = plotW / Math.max(1, data.length)
  const barW = Math.min(28, (groupW * 0.55) / series.length)
  const af = axisFormat ?? format

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-fg-muted">
        {series.length > 1 && series.map((s, i) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: SERIES_COLORS[i] }} />{s.label}
          </span>
        ))}
        <button type="button" onClick={() => setShowTable((v) => !v)} className="ml-auto text-fg-subtle underline-offset-4 hover:text-fg hover:underline">
          {showTable ? 'Ver gráfico' : 'Ver tabela'}
        </button>
      </div>

      {showTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-fg-subtle"><th className="py-2 font-normal">Período</th>
              {series.map((s) => <th key={s.key} className="py-2 text-right font-normal">{s.label}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {data.map((d) => (
                <tr key={d.label}><td className="py-2 text-fg-muted">{d.label}</td>
                  {series.map((s) => <td key={s.key} className="py-2 text-right tabular-nums">{format(d.values[s.key] ?? 0)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-labelledby={`${uid}-t`} onMouseLeave={() => setHover(null)}>
            <title id={`${uid}-t`}>{ariaLabel}</title>
            {ticks.map((t) => {
              const y = 6 + plotH - (t / top) * plotH
              return (
                <g key={t}>
                  <line x1={padL} x2={W} y1={y} y2={y} stroke="rgb(255 255 255 / 0.06)" />
                  <text x={padL - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#63636b">{af(t)}</text>
                </g>
              )
            })}
            {data.map((d, gi) => {
              const gx = padL + gi * groupW
              const total = series.length * barW + (series.length - 1) * 2
              return (
                <g key={d.label}>
                  {hover === gi && <rect x={gx + 2} y={6} width={groupW - 4} height={plotH} rx={6} fill="rgb(255 255 255 / 0.03)" />}
                  {series.map((s, si) => {
                    const v = d.values[s.key] ?? 0
                    const h = Math.max(v > 0 ? 2 : 0, (v / top) * plotH)
                    const x = gx + (groupW - total) / 2 + si * (barW + 2)
                    const y = 6 + plotH - h
                    return <path key={s.key} d={roundedTop(x, y, barW, h, Math.min(4, h))} fill={SERIES_COLORS[si]}
                      className="transition-opacity duration-200" opacity={hover == null || hover === gi ? 1 : 0.45} />
                  })}
                  <text x={gx + groupW / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="#63636b">{d.label}</text>
                  <rect x={gx} y={0} width={groupW} height={H} fill="transparent" onMouseEnter={() => setHover(gi)}
                    onClick={() => setHover(gi)} />
                </g>
              )
            })}
          </svg>
          {hover != null && data[hover] && (
            <div className={cn('pointer-events-none absolute top-0 z-10 min-w-36 rounded-xl border border-line-strong bg-surface-3 px-3 py-2 text-[12px] shadow-xl animate-fade')}
              style={{ left: `${Math.min(78, Math.max(0, ((padL + hover * groupW + groupW / 2) / W) * 100 - 10))}%` }}>
              <p className="mb-1 text-fg-muted">{data[hover].label}</p>
              {series.map((s, i) => (
                <p key={s.key} className="flex items-center gap-2">
                  <span className="size-2 rounded-[2px]" style={{ background: SERIES_COLORS[i] }} />
                  <span className="text-fg-muted">{s.label}</span>
                  <span className="ml-auto pl-3 tabular-nums text-fg">{format(data[hover].values[s.key] ?? 0)}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  if (h <= 0) return ''
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`
}

function niceTicks(max: number): number[] {
  const raw = max / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  return [0, step, step * 2, step * 3, step * 4]
}

/** Barras horizontais simples (uma série): ranking de categorias, origens etc. */
export function HBarList({ items, format, color = SERIES_COLORS[0] }: {
  items: { label: string; value: number; note?: string }[]
  format: (v: number) => string
  color?: string
}) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.label} className="group">
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate text-fg-muted group-hover:text-fg">{i.label}</span>
            <span className="tabular-nums text-fg">{format(i.value)}{i.note && <span className="ml-2 text-fg-subtle">{i.note}</span>}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.04]">
            <div className="h-full rounded-full transition-[width] duration-700 ease-[var(--ease-out-soft)]" style={{ width: `${(i.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
