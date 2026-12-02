import { useState } from 'react'
import './RadarChart.css'

export type RadarAxis = { label: string; min: number; max: number }
export type RadarSeries = {
  id: string
  name: string
  values: (number | null)[]
  sds?: (number | null)[]
  color: string
  /** The grey "average of all samples" outline in small multiples. */
  reference?: boolean
}

type Props = { axes: RadarAxis[]; series: RadarSeries[]; label: string; compact?: boolean }

const fmt = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? '–' : v.toFixed(2))

/** Splits a long axis name over two lines. */
function lines(text: string, max: number) {
  if (text.length <= max) return [text]
  const cut = text.lastIndexOf(' ', max)
  if (cut <= 0) return [text.slice(0, max - 1) + '…']
  const rest = text.slice(cut + 1)
  return [text.slice(0, cut), rest.length > max ? rest.slice(0, max - 1) + '…' : rest]
}

export default function RadarChart({ axes, series, label, compact = false }: Props) {
  const [hover, setHover] = useState<{ s: number; a: number } | null>(null)
  const W = compact ? 280 : 480
  const H = compact ? 230 : 360
  const R = compact ? 70 : 125
  const cx = W / 2
  const cy = H / 2 + (compact ? 4 : 6)
  const n = axes.length
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n
  const point = (i: number, frac: number) => [cx + Math.cos(angle(i)) * R * frac, cy + Math.sin(angle(i)) * R * frac] as const
  const frac = (i: number, v: number | null) => {
    const ax = axes[i]
    if (v === null || !Number.isFinite(v) || ax.max === ax.min) return 0
    return Math.max(0, Math.min(1, (v - ax.min) / (ax.max - ax.min)))
  }
  const sameScale = axes.every((a) => a.min === axes[0].min && a.max === axes[0].max)
  const rings = [0.25, 0.5, 0.75, 1]

  const hovered = hover ? { s: series[hover.s], a: axes[hover.a], v: series[hover.s].values[hover.a], sd: series[hover.s].sds?.[hover.a], at: point(hover.a, frac(hover.a, series[hover.s].values[hover.a])) } : null

  return (
    <div className={`rc ${compact ? 'rc-compact' : ''}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {/* grid */}
        {rings.map((r) => (
          <polygon key={r} className="rc-ring" points={axes.map((_, i) => point(i, r).join(',')).join(' ')} />
        ))}
        {axes.map((ax, i) => {
          const [x, y] = point(i, 1)
          const [lx, ly] = point(i, compact ? 1.17 : 1.13)
          const cos = Math.cos(angle(i))
          const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end'
          const parts = lines(ax.label, compact ? 14 : 16)
          const lh = compact ? 12 : 15
          const shift = Math.sin(angle(i)) < -0.5 ? -(parts.length - 1) * lh : Math.sin(angle(i)) > 0.5 ? lh * 0.6 : -((parts.length - 1) * lh) / 2
          return (
            <g key={ax.label + i}>
              <line className="rc-spoke" x1={cx} y1={cy} x2={x} y2={y} />
              <text className="rc-axis" x={lx} y={ly + shift} textAnchor={anchor} dominantBaseline="middle">
                {parts.map((p, k) => (
                  <tspan key={k} x={lx} dy={k === 0 ? 0 : lh}>{p}</tspan>
                ))}
              </text>
            </g>
          )
        })}
        {sameScale && !compact &&
          rings.map((r) => {
            const v = axes[0].min + r * (axes[0].max - axes[0].min)
            // Only whole numbers (e.g. 3, 5, 7, 9 on a 9-point scale); otherwise just the top value.
            if (!Number.isInteger(v) && r !== 1) return null
            const [x, y] = point(0, r)
            return (
              <text key={r} className="rc-tick" x={x + 5} y={y} dominantBaseline="middle">
                {Number.isInteger(v) ? v : v.toFixed(1)}
              </text>
            )
          })}

        {/* series: reference first so the sample sits on top */}
        {[...series.keys()]
          .sort((a, b) => Number(!!series[b].reference) - Number(!!series[a].reference))
          .map((si) => {
            const s = series[si]
            const pts = s.values.map((v, i) => point(i, frac(i, v)).join(',')).join(' ')
            return (
              <g key={s.id} className={s.reference ? 'rc-ref' : 'rc-series'} style={{ ['--c' as string]: s.color }}>
                <polygon className="rc-area" points={pts} />
                {!s.reference &&
                  s.values.map((v, i) => {
                    const [x, y] = point(i, frac(i, v))
                    return (
                      <g key={i}>
                        <circle className="rc-dot" cx={x} cy={y} r={hover?.s === si && hover.a === i ? 5.5 : 4} />
                        <circle
                          className="rc-hit"
                          cx={x}
                          cy={y}
                          r={12}
                          onMouseEnter={() => setHover({ s: si, a: i })}
                          onMouseLeave={() => setHover(null)}
                          onTouchStart={() => setHover({ s: si, a: i })}
                        />
                      </g>
                    )
                  })}
              </g>
            )
          })}
      </svg>
      {hovered && (
        <div
          className="rc-tip"
          role="status"
          style={{ left: `${(hovered.at[0] / W) * 100}%`, top: `${(hovered.at[1] / H) * 100}%` }}
        >
          <span className="rc-tip-swatch" style={{ background: hovered.s.color }} />
          <strong>{hovered.s.name}</strong>
          <span>
            {hovered.a.label}: {fmt(hovered.v)}
            {hovered.sd !== undefined && hovered.sd !== null ? ` ± ${fmt(hovered.sd)}` : ''}
          </span>
        </div>
      )}
    </div>
  )
}