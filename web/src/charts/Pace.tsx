import { useMemo, useRef, useState } from 'react'
import { scaleLinear } from 'd3-scale'
import { line, curveMonotoneX } from 'd3-shape'
import { useApp, useTip } from '../ui'
import { addDays, dayLabel, fnum, fshort, keyLabel, sum } from '../data'

const H = 280, M = { t: 18, r: 64, b: 28, l: 52 }

/** Cumulative salary spending by day of the cycle, with earlier cycles drawn faintly behind. */
export default function Pace({ width }: { width: number }) {
  const { m, ci, inspect } = useApp()
  const { el, setTip } = useTip()
  const [hover, setHover] = useState<number | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const c = m.cycles[ci], st = m.stats[ci]
  const cur = m.pace(ci)
  const prev = useMemo(() => [ci - 1, ci - 2, ci - 3].filter(i => i >= 0).map(i => ({ i, p: m.pace(i), label: keyLabel(m.cycles[i].key) })), [m, ci])

  const len = Math.max(cur.len, ...prev.map(p => p.p.len))
  const top = Math.max(st.salary, ...cur.pts.map(p => p.v), ...prev.map(p => p.p.pts.at(-1)?.v || 0), 1) * 1.06
  const x = scaleLinear().domain([0, len - 1]).range([M.l, width - M.r])
  const y = scaleLinear().domain([0, top]).range([H - M.b, M.t]).nice(5)
  const ln = line<{ day: number; v: number }>().x(d => x(d.day)).y(d => y(d.v)).curve(curveMonotoneX)

  // Mark the days that moved the line most, labelled by their largest entry.
  const marks = useMemo(() => {
    const exp = m.salaryExp(ci)
    const big = cur.pts.filter(p => p.daily >= Math.max(8000, st.salary * 0.05)).sort((a, b) => b.daily - a.daily).slice(0, 4)
    return big.map(p => {
      const d = addDays(c.start, p.day)
      const top = exp.filter(e => e.date === d).sort((a, b) => b.amount - a.amount)[0]
      return { ...p, date: d, label: top ? (top.note?.trim() || m.catName(top.cat)) : '' }
    })
  }, [m, ci, cur, c, st])

  // Labels sit just under their point, inside the area the rising line leaves clear; collisions step down.
  const placed = useMemo(() => {
    const out: (typeof marks[number] & { ly: number; right: boolean; x0: number; x1: number })[] = []
    for (const p of marks.slice().sort((a, b) => a.day - b.day)) {
      const cx = x(p.day), right = cx < width - 220, wpx = (trim(p.label).length + 6) * 6.4
      const x0 = right ? cx : cx - wpx, x1 = right ? cx + wpx : cx
      let ly = y(p.v) + 20
      for (const q of out) if (x0 < q.x1 + 8 && x1 > q.x0 - 8 && Math.abs(ly - q.ly) < 16) ly = q.ly + 18
      out.push({ ...p, ly: Math.min(H - M.b - 6, ly), right, x0, x1 })
    }
    return out
  }, [marks, width, top])

  const ticks = y.ticks(5)
  const xt = Array.from({ length: Math.floor((len - 1) / 7) + 1 }, (_, i) => i * 7)

  function move(ev: React.PointerEvent) {
    const r = svg.current!.getBoundingClientRect()
    const d = Math.round(x.invert(ev.clientX - r.left))
    const day = Math.max(0, Math.min(len - 1, d))
    setHover(day)
    const now = cur.pts[day], pv = prev[0]?.p.pts[Math.min(day, (prev[0]?.p.pts.length || 1) - 1)]
    const date = addDays(c.start, day)
    const dayEntries = m.salaryExp(ci).filter(e => e.date === date)
    setTip({
      x: Math.min(x(day) + 14, width - 230), y: 8,
      body: <>
        <div className="tip-h">Day {day + 1}, {dayLabel(date)}</div>
        {now ? <div className="tip-r"><span>{keyLabel(c.key)} so far</span><b className="num">{fnum(now.v)}</b></div> : <div className="tip-r dim"><span>{keyLabel(c.key)}</span><b>not yet</b></div>}
        {pv && <div className="tip-r dim"><span>{prev[0].label} by this day</span><b className="num">{fnum(pv.v)}</b></div>}
        {now && pv && <div className="tip-r"><span>Difference</span><b className="num">{now.v >= pv.v ? '+' : '−'}{fnum(Math.abs(now.v - pv.v))}</b></div>}
        {dayEntries.length > 0 && <div className="tip-f">{dayEntries.length} entr{dayEntries.length === 1 ? 'y' : 'ies'}, {fnum(sum(dayEntries, e => e.amount))} that day</div>}
      </>
    })
  }
  const curEnd = cur.pts.at(-1)

  return <div className="chart" style={{ height: H }}>
    <svg ref={svg} width={width} height={H} role="img" aria-label={`Spending from salary through ${keyLabel(c.key)}, by day`}
      onPointerMove={move} onPointerLeave={() => { setHover(null); setTip(null) }}
      onClick={() => hover != null && inspect({ kind: 'day', date: addDays(c.start, hover) })}>
      {ticks.map(t => <g key={t}>
        <line className="grid" x1={M.l} x2={width - M.r} y1={y(t)} y2={y(t)} />
        <text className="ax" x={M.l - 8} y={y(t)} dy="0.32em" textAnchor="end">{fshort(t)}</text>
      </g>)}
      {xt.map(d => <text key={d} className="ax" x={x(d)} y={H - 8} textAnchor="middle">{d === 0 ? 'Payday' : 'Day ' + (d + 1)}</text>)}
      {st.salary > 0 && <g>
        <line className="ref" x1={M.l} x2={width - M.r} y1={y(st.salary)} y2={y(st.salary)} />
        <text className="ref-t" x={width - M.r + 6} y={y(st.salary)} dy="0.32em">Salary</text>
      </g>}
      {prev.map((p, k) => <path key={p.i} d={ln(p.p.pts) || ''} className="ln-prev" style={{ opacity: 0.55 - k * 0.15 }} />)}
      {prev[0] && prev[0].p.pts.length > 0 && <text className="ln-prev-t" x={x(prev[0].p.pts.at(-1)!.day) + 6} y={y(prev[0].p.pts.at(-1)!.v) + 14} dy="0.32em">{prev[0].label}</text>}
      {cur.pts.length > 0 && <path d={(ln(cur.pts) || '') + `L${x(curEnd!.day)},${y(0)}L${x(0)},${y(0)}Z`} className="ln-area" />}
      <path d={ln(cur.pts) || ''} className="ln-cur" />
      {placed.map(p => {
        const cx = x(p.day), cy = y(p.v)
        return <g key={p.day} className="mk" onClick={e => { e.stopPropagation(); inspect({ kind: 'day', date: p.date }) }}>
          {p.ly > cy + 24 && <line x1={cx} x2={cx} y1={cy + 5} y2={p.ly - 10} className="mk-l" />}
          <circle cx={cx} cy={cy} r={4.5} />
          <text x={p.right ? cx + 8 : cx - 8} y={p.ly} textAnchor={p.right ? 'start' : 'end'}>{trim(p.label)} <tspan className="mk-v">{fshort(p.daily)}</tspan></text>
        </g>
      })}
      {curEnd && <g>
        <circle cx={x(curEnd.day)} cy={y(curEnd.v)} r={4} className="end" />
        <text className="end-t" x={x(curEnd.day) + 8} y={y(curEnd.v) - 10}>{fnum(curEnd.v)}</text>
      </g>}
      {hover != null && <line className="xh" x1={x(hover)} x2={x(hover)} y1={M.t} y2={H - M.b} />}
      {hover != null && cur.pts[hover] && <circle className="xh-d" cx={x(hover)} cy={y(cur.pts[hover].v)} r={4} />}
    </svg>
    {el}
  </div>
}
const trim = (s: string) => s.length > 26 ? s.slice(0, 25) + '…' : s
