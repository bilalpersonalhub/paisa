import { useMemo, useState } from 'react'
import { useApp, Panel, Amt, Swatch, Seg, useWidth, sameSel } from '../ui'
import Pace from '../charts/Pace'
import Flow from '../charts/Flow'
import { Spark, Share } from '../charts/Small'
import { keyLabel, dayLabel, sum, daysBetween } from '../data'

export default function Overview() {
  const { m, ci } = useApp()
  const [ref, w] = useWidth<HTMLDivElement>()
  const c = m.cycles[ci], prev = m.cycles[ci - 1]
  return <div className="view" ref={ref}>
    <Panel title="Spending from salary, day by day" aside={<span className="muted">{prev ? `${keyLabel(c.key)}, with ${keyLabel(prev.key)} behind it` : keyLabel(c.key)}. Click a day to see its entries.</span>}>
      {w > 0 && <Pace width={w - 2} />}
    </Panel>
    <Panel title="Where the money went" aside={<span className="muted">Salary, payout and anything taken from earlier balances</span>}>
      {w > 0 && <Flow width={w - 2} />}
    </Panel>
    <Categories />
    <div className="two">
      <Watch />
      <Largest />
    </div>
  </div>
}

function Categories() {
  const { m, ci, sel, inspect } = useApp()
  const [mode, setMode] = useState<'salary' | 'all'>('salary')
  const N = 6
  const rows = useMemo(() => {
    const span = Array.from({ length: N }, (_, k) => ci - (N - 1) + k).filter(i => i >= 0)
    const per = span.map(i => { const s = m.byCategory(i, false); if (mode === 'all') for (const [k, v] of m.byCategory(i, true)) s.set(k, (s.get(k) || 0) + v); return s })
    const now = per[per.length - 1], before = per.length > 1 ? per[per.length - 2] : null
    const ids = [...now.keys()].filter(k => (now.get(k) || 0) !== 0)
    const tot = sum(ids, k => Math.max(0, now.get(k) || 0))
    return {
      tot, hasPrev: !!before,
      list: ids.map(id => ({ id, v: now.get(id) || 0, p: before?.get(id) || 0, hist: per.map(s => s.get(id) || 0) })).sort((a, b) => b.v - a.v),
      gone: before ? [...before.keys()].filter(k => !now.has(k) && (before.get(k) || 0) > 0).map(id => ({ id, p: before.get(id) || 0 })) : [],
    }
  }, [m, ci, mode])
  const max = Math.max(...rows.list.map(r => r.v), 1)
  return <Panel title="Categories" aside={<Seg value={mode} onChange={setMode} options={[['salary', 'From salary'], ['all', 'Including payout']]} />}>
    <table className="tbl">
      <thead><tr><th>Category</th><th className="r">This cycle</th>{rows.hasPrev && <th className="r">Last cycle</th>}{rows.hasPrev && <th className="r">Change</th>}<th className="w-share">Share of spending</th><th className="r">Recent cycles</th></tr></thead>
      <tbody>
        {rows.list.map(r => {
          const d = r.v - r.p, s = { kind: 'cat' as const, id: r.id }
          return <tr key={r.id} className={'click' + (sameSel(sel, s) ? ' sel' : '')} onClick={() => inspect(s)} tabIndex={0} onKeyDown={e => e.key === 'Enter' && inspect(s)}>
            <td><Swatch color={m.catColor(r.id)} />{m.catName(r.id)}{m.isFixed(m.cat(r.id)) && <span className="tag">fixed</span>}</td>
            <td className="r"><Amt v={r.v} /></td>
            {rows.hasPrev && <td className="r muted"><Amt v={r.p} /></td>}
            {rows.hasPrev && <td className={'r ' + (r.p === 0 ? 'muted' : d > 0 ? 'up' : d < 0 ? 'down' : 'muted')}>{r.p === 0 ? 'new' : <Amt v={d} sign />}</td>}
            <td className="w-share"><Share frac={r.v / max} color={m.catColor(r.id)} /><span className="pct">{rows.tot ? Math.round(Math.max(0, r.v) / rows.tot * 100) : 0}%</span></td>
            <td className="r"><Spark values={r.hist} at={r.hist.length - 1} color={m.catColor(r.id)} /></td>
          </tr>
        })}
        {rows.gone.map(r => <tr key={r.id} className="gone click" onClick={() => inspect({ kind: 'cat', id: r.id })}>
          <td><Swatch color={m.catColor(r.id)} />{m.catName(r.id)}</td><td className="r muted">none yet</td><td className="r muted"><Amt v={r.p} /></td><td className="r muted">—</td><td /><td />
        </tr>)}
      </tbody>
    </table>
  </Panel>
}

function Watch() {
  const { m, ci, inspect } = useApp()
  const c = m.cycles[ci]
  if (!m.watch.length) return <Panel title="Watch list"><div className="nodata">Add watch groups on the phone to follow habits here.</div></Panel>
  const days = c.end && c.end <= m.now ? daysBetween(c.start, c.end) : daysBetween(c.start, m.now) + 1
  return <Panel title="Watch list" aside={<span className="muted">From salary, this cycle</span>}>
    <div className="watch">
      {m.watch.map(g => {
        const es = m.salaryExp(ci).filter(e => g.keys.includes(m.noteKey(e.note)))
        const pv = ci > 0 ? m.salaryExp(ci - 1).filter(e => g.keys.includes(m.noteKey(e.note))) : null
        const t = sum(es, e => e.amount), pt = pv ? sum(pv, e => e.amount) : 0
        return <button key={g.id} className="wg" onClick={() => g.keys[0] && inspect({ kind: 'note', k: g.keys[0] })}>
          <div className="wg-n">{g.name}</div>
          <div className="wg-v"><Amt v={t} /></div>
          <div className="wg-s">{es.length} time{es.length === 1 ? '' : 's'}, about <Amt v={days ? t / days * 7 : 0} /> a week{pv && pt > 0 ? <>. Last cycle <Amt v={pt} /></> : null}</div>
        </button>
      })}
    </div>
  </Panel>
}

function Largest() {
  const { m, ci, sel, inspect } = useApp()
  const list = m.stats[ci].es.filter(e => e.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, 7)
  return <Panel title="Largest entries">
    <table className="tbl compact">
      <tbody>{list.map(e => {
        const s = { kind: 'entry' as const, id: e.id }
        return <tr key={e.id} className={'click' + (sameSel(sel, s) ? ' sel' : '')} onClick={() => inspect(s)}>
          <td className="muted nowrap">{dayLabel(e.date)}</td>
          <td><Swatch color={m.catColor(e.cat)} />{e.note?.trim() || m.catName(e.cat)}</td>
          <td className="r nowrap">{e.payout && <span className="tag pay">{e.payAmt != null && e.payAmt < e.amount ? 'part payout' : 'payout'}</span>}<Amt v={e.amount} /></td>
        </tr>
      })}</tbody>
    </table>
  </Panel>
}
