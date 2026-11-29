import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp, Panel, Amt, Swatch, Seg, sameSel } from '../ui'
import { dayLabel, keyLabel, sum, WD, pd, type Entry, type Model } from '../data'

type Key = 'date' | 'amount' | 'note' | 'cat' | 'acc'

/** Search terms: words match note, category or account; cat:, acc:, >n, <n, payout, income, transfer. */
function matcher(m: Model, q: string) {
  const parts = q.toLowerCase().match(/\S+/g) || []
  const tests = parts.map(p => {
    const n = p.match(/^([<>])(\d+)$/)
    if (n) return (e: Entry) => n[1] === '>' ? e.amount > +n[2] : e.amount < +n[2]
    if (p.startsWith('cat:')) return (e: Entry) => m.catName(e.cat).toLowerCase().includes(p.slice(4))
    if (p.startsWith('acc:')) return (e: Entry) => m.accName(e.acc).toLowerCase().includes(p.slice(4)) || m.accName(e.toAcc).toLowerCase().includes(p.slice(4))
    if (p === 'payout') return (e: Entry) => !!e.payout
    if (p === 'income' || p === 'expense' || p === 'transfer') return (e: Entry) => e.type === p
    return (e: Entry) => ((e.note || '') + ' ' + m.catName(e.cat) + ' ' + m.accName(e.acc)).toLowerCase().includes(p)
  })
  return (e: Entry) => tests.every(t => t(e))
}

export default function Ledger({ query, setQuery }: { query: string; setQuery: (q: string) => void }) {
  const { m, ci, sel, inspect } = useApp()
  const [scope, setScope] = useState<'cycle' | 'all'>('cycle')
  const [sort, setSort] = useState<{ k: Key; d: 1 | -1 }>({ k: 'date', d: -1 })
  const [cursor, setCursor] = useState(-1)
  const body = useRef<HTMLTableSectionElement>(null)

  const rows = useMemo(() => {
    const base = scope === 'cycle' ? m.stats[ci].es : m.entries
    const f = base.filter(matcher(m, query))
    const val = (e: Entry): string | number => sort.k === 'amount' ? (e.type === 'expense' ? -e.amount : e.amount) : sort.k === 'note' ? (e.note || '').toLowerCase() : sort.k === 'cat' ? m.catName(e.cat) : sort.k === 'acc' ? m.accName(e.acc) : e.date + String(e.ts || 0).padStart(15, '0')
    return f.slice().sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.d })
  }, [m, ci, scope, query, sort])

  const out = sum(rows.filter(e => e.type === 'expense'), e => e.amount)
  const inn = sum(rows.filter(e => e.type === 'income'), e => e.amount)

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (t.tagName === 'INPUT') return
      if (e.key === 'j' || e.key === 'k') {
        e.preventDefault()
        const n = Math.max(0, Math.min(rows.length - 1, cursor + (e.key === 'j' ? 1 : -1)))
        setCursor(n); const r = rows[n]; if (r) inspect({ kind: 'entry', id: r.id })
        body.current?.querySelectorAll('tr')[n]?.scrollIntoView({ block: 'nearest' })
      }
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [rows, cursor, inspect])

  const th = (k: Key, l: string, r?: boolean) => <th className={(r ? 'r ' : '') + 'sortable'} aria-sort={sort.k === k ? (sort.d === 1 ? 'ascending' : 'descending') : 'none'}>
    <button onClick={() => setSort(s => ({ k, d: s.k === k ? (s.d === 1 ? -1 : 1) : (k === 'date' || k === 'amount' ? -1 : 1) }))}>{l}{sort.k === k && <span className="dir">{sort.d === 1 ? '▲' : '▼'}</span>}</button>
  </th>

  const grouped = sort.k === 'date'
  return <div className="view">
    <Panel title="Ledger" aside={<Seg value={scope} onChange={setScope} options={[['cycle', keyLabel(m.cycles[ci].key)], ['all', 'All time']]} />}>
      <div className="filter">
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Filter: kfc, cat:food, acc:meezan, >5000, payout" spellCheck={false} aria-label="Filter entries" />
        {query && <button className="clear" onClick={() => setQuery('')}>Clear</button>}
        <div className="filter-sum"><span>{rows.length} entr{rows.length === 1 ? 'y' : 'ies'}</span><span>Out <Amt v={out} /></span>{inn > 0 && <span>In <Amt v={inn} /></span>}</div>
      </div>
      <div className="ledger-scroll">
        <table className="tbl ledger">
          <thead><tr>{th('date', 'Date')}{th('note', 'Note')}{th('cat', 'Category')}{th('acc', 'Account')}<th>Marks</th>{th('amount', 'Amount', true)}</tr></thead>
          <tbody ref={body}>
            {rows.map((e, i) => {
              const s = { kind: 'entry' as const, id: e.id }
              const newDay = grouped && (i === 0 || rows[i - 1].date !== e.date)
              const d = pd(e.date)
              return <tr key={e.id} className={'click' + (sameSel(sel, s) ? ' sel' : '') + (newDay && i > 0 ? ' daybreak' : '')} onClick={() => { setCursor(i); inspect(s) }}>
                <td className="nowrap">{(!grouped || newDay) ? <><span>{dayLabel(e.date)}</span> <span className="muted">{WD[d.getDay()]}</span></> : ''}</td>
                <td className="note">{e.note?.trim() || <span className="muted">No note</span>}</td>
                <td>{e.type === 'transfer' ? <span className="muted">Transfer</span> : <><Swatch color={m.catColor(e.cat)} />{m.catName(e.cat)}</>}</td>
                <td className="muted nowrap">{m.accName(e.acc)}{e.type === 'transfer' && <> to {m.accName(e.toAcc)}</>}</td>
                <td className="marks">
                  {e.startsMonth && <span className="tag inc">payday</span>}
                  {e.payout && <span className="tag pay">{e.type === 'income' ? 'into payout' : e.payAmt != null && e.payAmt < e.amount ? 'part payout' : 'payout'}</span>}
                  {e.refund && <span className="tag">refund</span>}
                  {e.veh && <span className="tag">{m.vehicles.find(v => v.id === e.veh)?.name}</span>}
                </td>
                <td className={'r ' + (e.type === 'income' ? 'inc' : e.type === 'transfer' ? 'muted' : '')}><Amt v={e.type === 'expense' ? -e.amount : e.amount} sign={e.type === 'income'} /></td>
              </tr>
            })}
          </tbody>
        </table>
        {!rows.length && <div className="nodata">No entries match “{query}”.{scope === 'cycle' && <> <button className="link" onClick={() => setScope('all')}>Search all time</button></>}</div>}
      </div>
      <div className="foot-hint">j and k move through rows. Click a column to sort.</div>
    </Panel>
  </div>
}
