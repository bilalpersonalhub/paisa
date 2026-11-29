import { useMemo, useState } from 'react'
import { useApp, Panel, Amt, Seg, useTip, useWidth, sameSel } from '../ui'
import { addDays, dayLabel, daysBetween, fnum, pd, sum, WD, type Entry } from '../data'

const STEPS = [500, 1500, 3000, 6000]
const RAMP = ['#243140', '#2b4a6a', '#35699c', '#4f8ccb', '#8dbbe9']
const LIMIT = 20000

export default function Patterns() {
  const { m } = useApp()
  // Everyday spending: from salary, no fixed costs, no single entry of 20,000 or more.
  const everyday = useMemo(() => m.stats.flatMap(s => s.exp).filter(e => !e.payout && !m.isFixed(m.cat(e.cat)) && e.amount > 0 && e.amount < LIMIT), [m])
  return <div className="view">
    <Panel title="Every day so far" aside={<span className="muted">Everyday spending: from salary, leaving out fixed costs and single entries of {fnum(LIMIT)} or more</span>}>
      <Heat list={everyday} />
    </Panel>
    <div className="two">
      <Weekdays list={everyday} />
      <Rhythm list={everyday} />
    </div>
    <Places />
  </div>
}

function Heat({ list }: { list: Entry[] }) {
  const { m, ci, sel, inspect } = useApp()
  const { el, setTip } = useTip()
  const [ref, w] = useWidth<HTMLDivElement>()
  const byDay = useMemo(() => { const g = new Map<string, Entry[]>(); for (const e of list) { const a = g.get(e.date) || []; a.push(e); g.set(e.date, a) } return g }, [list])
  const first = m.entries[0]?.date || m.now
  const start = addDays(first, -pd(first).getDay())
  const weeks = Math.ceil((daysBetween(start, m.now) + 1) / 7)
  const cell = Math.max(14, Math.min(34, Math.floor((w - 300) / Math.max(weeks, 1)) - 4)), gap = 4
  const c = m.cycles[ci]
  const step = (v: number) => v <= 0 ? -1 : STEPS.findIndex(s => v < s) === -1 ? 4 : STEPS.findIndex(s => v < s)
  const facts = useMemo(() => {
    let none = 0, run = 0, best = 0, top = { d: '', v: 0 }, days = 0
    for (let d = first; d <= m.now; d = addDays(d, 1)) {
      days++; const v = sum(byDay.get(d) || [], e => e.amount)
      if (v > top.v) top = { d, v }
      if (v <= 0) { none++; run++; best = Math.max(best, run) } else run = 0
    }
    return { none, best, top, days, avg: sum(list, e => e.amount) / Math.max(1, days) }
  }, [byDay, first, m.now, list])
  return <div ref={ref} className="chart heat">
    <div className="heat-row">
    <svg width={40 + weeks * (cell + gap)} height={7 * (cell + gap) + 30} role="img" aria-label="Calendar of everyday spending">
      {[1, 3, 5].map(d => <text key={d} className="ax" x={0} y={18 + d * (cell + gap) + cell / 2} dy="0.32em">{WD[d]}</text>)}
      {Array.from({ length: weeks }, (_, wk) => {
        const wkStart = addDays(start, wk * 7); const dd = pd(wkStart)
        return <g key={wk} transform={`translate(${40 + wk * (cell + gap)},18)`}>
          {(dd.getDate() <= 7 || wk === 0) && <text className="ax" x={0} y={-6}>{dayLabel(wkStart).split(' ')[1]}</text>}
          {Array.from({ length: 7 }, (_, d) => {
            const date = addDays(wkStart, d); if (date < first || date > m.now) return null
            const es = byDay.get(date) || [], v = sum(es, e => e.amount), s = step(v)
            const inC = m.inCyc(c, date), isSel = sameSel(sel, { kind: 'day', date })
            return <rect key={d} x={0} y={d * (cell + gap)} width={cell} height={cell} rx={3}
              className={'hc' + (inC ? ' in' : '') + (isSel ? ' sel' : '')} fill={s < 0 ? 'var(--raise)' : RAMP[s]}
              onClick={() => inspect({ kind: 'day', date })}
              onPointerMove={ev => { const r = ref.current!.getBoundingClientRect(); setTip({ x: Math.min(ev.clientX - r.left + 12, w - 220), y: ev.clientY - r.top + 14, body: <><div className="tip-h">{WD[pd(date).getDay()]} {dayLabel(date)}</div><div className="tip-r"><span>Everyday spending</span><b className="num">{fnum(v)}</b></div>{es.length > 0 && <div className="tip-f">{es.slice(0, 4).map(e => e.note?.trim() || m.catName(e.cat)).join(', ')}{es.length > 4 ? ` and ${es.length - 4} more` : ''}</div>}</> }) }}
              onPointerLeave={() => setTip(null)} />
          })}
        </g>
      })}
    </svg>
    <dl className="facts">
      <div><dt>A typical day</dt><dd><Amt v={facts.avg} /></dd></div>
      <div><dt>Busiest day</dt><dd>{facts.top.d ? <button className="link" onClick={() => inspect({ kind: 'day', date: facts.top.d })}>{dayLabel(facts.top.d)}, <Amt v={facts.top.v} /></button> : '—'}</dd></div>
      <div><dt>Days with nothing spent</dt><dd>{facts.none} of {facts.days}</dd></div>
      <div><dt>Longest run without</dt><dd>{facts.best} day{facts.best === 1 ? '' : 's'}</dd></div>
    </dl>
    </div>
    <div className="legend">
      <span>None</span><i style={{ background: 'var(--raise)' }} />
      {RAMP.map((c, i) => <i key={i} style={{ background: c }} title={i === 0 ? `under ${fnum(STEPS[0])}` : i < 4 ? `${fnum(STEPS[i - 1])} to ${fnum(STEPS[i])}` : `${fnum(STEPS[3])} or more`} />)}
      <span>{fnum(STEPS[3])}+ a day</span>
      <span className="legend-note">Outlined days are in the selected cycle</span>
    </div>
    {el}
  </div>
}

function Weekdays({ list }: { list: Entry[] }) {
  const { m } = useApp()
  const { el, setTip } = useTip()
  const data = useMemo(() => {
    const first = m.entries[0]?.date || m.now
    const count = new Array(7).fill(0); for (let d = first; d <= m.now; d = addDays(d, 1)) count[pd(d).getDay()]++
    const tot = new Array(7).fill(0); for (const e of list) tot[pd(e.date).getDay()] += e.amount
    return [1, 2, 3, 4, 5, 6, 0].map(d => ({ d, avg: count[d] ? tot[d] / count[d] : 0, n: count[d], tot: tot[d] }))
  }, [m, list])
  const max = Math.max(...data.map(x => x.avg), 1)
  const avg = sum(data, x => x.tot) / Math.max(1, sum(data, x => x.n))
  const H = 150
  const [ref, w] = useWidth<HTMLDivElement>()
  const W = Math.max(280, w), col = (W - 16) / 7
  return <Panel title="By weekday" aside={<span className="muted">Average everyday spending</span>}>
    <div className="chart" ref={ref} style={{ height: H + 26 }}>
      {w > 0 && <svg width={W} height={H + 26} role="img" aria-label="Average spending by weekday">
        <line className="ref" x1={8} x2={W - 8} y1={H - avg / max * (H - 14)} y2={H - avg / max * (H - 14)} />
        {data.map((x, i) => {
          const h = x.avg / max * (H - 14), bx = 8 + i * col
          return <g key={x.d} onPointerMove={() => setTip({ x: Math.min(bx, W - 210), y: 4, body: <><div className="tip-h">{WD[x.d]}</div><div className="tip-r"><span>Average</span><b className="num">{fnum(x.avg)}</b></div><div className="tip-f">{x.n} {WD[x.d]}s, {fnum(x.tot)} in all</div></> })} onPointerLeave={() => setTip(null)}>
            <rect x={bx} y={0} width={col} height={H} fill="transparent" />
            <rect x={bx + col / 2 - 13} y={H - h} width={26} height={Math.max(h, 1)} rx={3} className={x.avg >= avg ? 'bar hi' : 'bar'} />
            <text className="ax" x={bx + col / 2} y={H + 16} textAnchor="middle">{WD[x.d]}</text>
          </g>
        })}
      </svg>}
      {el}
    </div>
    <div className="foot-hint">The line is the average across all days, <Amt v={avg} />.</div>
  </Panel>
}

/** How spending is spread across the cycle: first, middle and last ten days. */
function Rhythm({ list }: { list: Entry[] }) {
  const { m } = useApp()
  const rows = m.cycles.map((c, i) => {
    const es = list.filter(e => m.inCyc(c, e.date))
    const third = [0, 0, 0]; for (const e of es) third[Math.min(2, Math.floor(daysBetween(c.start, e.date) / 10))] += e.amount
    return { c, i, third, t: sum(third, x => x) }
  }).filter(r => r.t > 0).slice(-4)
  const max = Math.max(...rows.map(r => r.t), 1)
  return <Panel title="Through the cycle" aside={<span className="muted">Days 1–10, 11–20, 21 onwards</span>}>
    <div className="rhythm">
      {rows.map(r => <div key={r.i} className="rh">
        <div className="rh-l">{r.c.label}</div>
        <div className="rh-bar" style={{ width: r.t / max * 100 + '%' }}>
          {r.third.map((v, k) => <i key={k} className={'t' + k} style={{ flexGrow: v }} title={`${['Days 1–10', 'Days 11–20', 'Day 21 onwards'][k]}: ${fnum(v)}`} />)}
        </div>
        <div className="rh-v num">{r.third.map(v => fnum(v)).join(' / ')}</div>
      </div>)}
      {!rows.length && <div className="nodata">No everyday spending yet.</div>}
    </div>
    <div className="legend"><i className="t0" /><span>Days 1–10</span><i className="t1" /><span>11–20</span><i className="t2" /><span>21 onwards</span></div>
  </Panel>
}

function Places() {
  const { m, sel, inspect } = useApp()
  const [by, setBy] = useState<'s' | 'n'>('s')
  const rows = useMemo(() => {
    const g = m.noteGroups(m.stats.flatMap(s => s.exp).filter(e => !e.payout && e.amount > 0))
    return Object.values(g).filter(x => x.n >= 2).sort((a, b) => by === 's' ? b.s - a.s : b.n - a.n || b.s - a.s).slice(0, 14)
  }, [m, by])
  const max = Math.max(...rows.map(r => by === 's' ? r.s : r.n), 1)
  return <Panel title="Places and habits" aside={<Seg value={by} onChange={setBy} options={[['s', 'By amount'], ['n', 'By times']]} />}>
    <table className="tbl">
      <thead><tr><th>Note</th><th className="r">Times</th><th className="r">Total</th><th className="r">Each time</th><th>Every</th><th>Last</th><th className="w-share" /></tr></thead>
      <tbody>{rows.map(r => {
        const s = { kind: 'note' as const, k: r.k }
        const span = daysBetween(r.es[0].date, r.last.date), every = r.n > 1 ? span / (r.n - 1) : 0
        return <tr key={r.k} className={'click' + (sameSel(sel, s) ? ' sel' : '')} onClick={() => inspect(s)}>
          <td>{r.label}</td><td className="r num">{r.n}</td><td className="r"><Amt v={r.s} /></td><td className="r muted"><Amt v={r.s / r.n} /></td>
          <td className="muted">{every >= 1 ? `${Math.round(every)} days` : 'same day'}</td>
          <td className="muted nowrap">{dayLabel(r.last.date)}</td>
          <td className="w-share"><div className="share"><i style={{ width: (by === 's' ? r.s : r.n) / max * 100 + '%', background: m.catColor(r.last.cat) }} /></div></td>
        </tr>
      })}</tbody>
    </table>
  </Panel>
}
