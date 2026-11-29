import { useApp, Amt, Swatch, sameSel, type Sel } from './ui'
import { Spark } from './charts/Small'
import { dayLabel, keyLabel, sum, WD, pd, payOf, type Entry } from './data'

export default function Inspector() {
  const { sel, inspect } = useApp()
  return <aside className="insp" aria-label="Inspector">
    <header className="insp-h"><h2>{title(sel)}</h2>{sel && <button className="ib" onClick={() => inspect(null)} aria-label="Close" title="Close  Esc">×</button>}</header>
    <div className="insp-b">
      {!sel && <CycleSummary />}
      {sel?.kind === 'entry' && <EntryView id={sel.id} />}
      {sel?.kind === 'note' && <NoteView k={sel.k} />}
      {sel?.kind === 'cat' && <CatView id={sel.id} />}
      {sel?.kind === 'day' && <DayView date={sel.date} />}
      {sel?.kind === 'acc' && <AccView id={sel.id} />}
      {sel?.kind === 'veh' && <VehView id={sel.id} />}
    </div>
  </aside>
}
const title = (s: Sel) => !s ? 'This cycle' : { entry: 'Entry', note: 'Note', cat: 'Category', day: 'Day', acc: 'Account', veh: 'Vehicle' }[s.kind]

function List({ es, limit = 12 }: { es: Entry[]; limit?: number }) {
  const { m, sel, inspect } = useApp()
  const shown = es.slice().reverse().slice(0, limit)
  return <>
    <ul className="ilist">{shown.map(e => {
      const s = { kind: 'entry' as const, id: e.id }
      return <li key={e.id + (e.payout ? 'p' : '')}><button className={sameSel(sel, s) ? 'on' : ''} onClick={() => inspect(s)}>
        <span className="muted">{dayLabel(e.date)}</span><span className="il-n"><Swatch color={m.catColor(e.cat)} />{e.note?.trim() || m.catName(e.cat)}</span><Amt v={e.type === 'income' ? e.amount : e.amount} cls={e.type === 'income' ? 'inc' : ''} />
      </button></li>
    })}</ul>
    {es.length > limit && <div className="muted small">and {es.length - limit} more</div>}
  </>
}

function KV({ k, children }: { k: string; children: React.ReactNode }) { return <div className="ikv"><span>{k}</span><b>{children}</b></div> }

function CycleSummary() {
  const { m, ci } = useApp()
  const st = m.stats[ci], c = m.cycles[ci]
  const inc = st.es.filter(e => e.type === 'income')
  return <>
    <p className="muted">Select a row, a day, a category or a link in a chart to look at it here. Esc comes back to this summary.</p>
    <KV k="Salary"><Amt v={st.salary} /></KV>
    <KV k="Spent from salary"><Amt v={st.spent} /></KV>
    <KV k={st.left >= 0 ? 'Left' : 'Over'}><Amt v={Math.abs(st.left)} /></KV>
    <KV k="Other income"><Amt v={st.extra} /></KV>
    <KV k="Paid from payout"><Amt v={st.payout} /></KV>
    <KV k="Entries">{st.es.length}</KV>
    {inc.length > 0 && <><h3>Money in, {keyLabel(c.key)}</h3><List es={inc} /></>}
  </>
}

function EntryView({ id }: { id: string }) {
  const { m, inspect } = useApp()
  const e = m.entries.find(x => x.id === id); if (!e) return <p className="muted">This entry is not in the backup.</p>
  const k = m.noteKey(e.note)
  const same = k ? m.entries.filter(x => x.type === e.type && m.noteKey(x.note) === k) : []
  const part = e.payout && e.payAmt != null && e.payAmt < e.amount
  const d = pd(e.date)
  return <>
    <div className={'ibig ' + (e.type === 'income' ? 'inc' : '')}><Amt v={e.amount} /></div>
    <div className="inote">{e.note?.trim() || <span className="muted">No note</span>}</div>
    <KV k="Date">{WD[d.getDay()]} {dayLabel(e.date)} {d.getFullYear()}</KV>
    <KV k="Type">{e.type === 'income' ? 'Income' : e.type === 'expense' ? (e.refund ? 'Refund' : 'Expense') : 'Transfer'}</KV>
    {e.type !== 'transfer' && <KV k="Category"><button className="link" onClick={() => e.cat && inspect({ kind: 'cat', id: e.cat })}><Swatch color={m.catColor(e.cat)} />{m.catName(e.cat)}</button></KV>}
    <KV k={e.type === 'transfer' ? 'From' : 'Account'}><button className="link" onClick={() => inspect({ kind: 'acc', id: e.acc })}>{m.accName(e.acc)}</button></KV>
    {e.type === 'transfer' && <KV k="To">{m.accName(e.toAcc)}</KV>}
    {e.startsMonth && <KV k="Starts the month">Yes, this is payday</KV>}
    {e.payout && e.type === 'income' && <KV k="Payout">Goes into the payout pot</KV>}
    {e.payout && e.type === 'expense' && <KV k="From payout"><Amt v={payOf(e)} cls="pay" /></KV>}
    {part && <KV k="From salary"><Amt v={e.amount - payOf(e)} /></KV>}
    {e.veh && <KV k="Vehicle">{m.vehicles.find(v => v.id === e.veh)?.name}</KV>}
    {e.litres && <KV k="Litres">{e.litres}</KV>}
    {same.length > 1 && <>
      <h3><button className="link" onClick={() => inspect({ kind: 'note', k })}>{m.noteLabel(k)}</button>, {same.length} times</h3>
      <KV k="In all"><Amt v={sum(same, x => x.amount)} /></KV>
      <KV k="Each time, on average"><Amt v={sum(same, x => x.amount) / same.length} /></KV>
      <List es={same} limit={8} />
    </>}
  </>
}

function NoteView({ k }: { k: string }) {
  const { m } = useApp()
  const es = m.entries.filter(x => x.type === 'expense' && m.noteKey(x.note) === k)
  const per = m.cycles.map(c => sum(es.filter(e => m.inCyc(c, e.date)), e => e.amount))
  const color = m.catColor(es[es.length - 1]?.cat)
  return <>
    <div className="ibig">{m.noteLabel(k)}</div>
    <KV k="Times">{es.length}</KV>
    <KV k="In all"><Amt v={sum(es, e => e.amount)} /></KV>
    {es.length > 0 && <KV k="Each time, on average"><Amt v={sum(es, e => e.amount) / es.length} /></KV>}
    {per.length > 1 && <div className="ispark"><span className="muted">By cycle</span><Spark values={per.slice(-8)} at={per.slice(-8).length - 1} color={color} w={140} h={30} /></div>}
    <h3>Entries</h3>
    <List es={es} limit={20} />
  </>
}

function CatView({ id }: { id: string }) {
  const { m, ci, inspect } = useApp()
  const es = m.stats[ci].exp.filter(e => e.cat === id)
  const prev = ci > 0 ? m.stats[ci - 1].exp.filter(e => e.cat === id) : []
  const groups = Object.values(m.noteGroups(es)).sort((a, b) => b.s - a.s).slice(0, 8)
  const per = m.stats.map(s => sum(s.exp.filter(e => e.cat === id && !e.payout), e => e.amount))
  return <>
    <div className="ibig"><Swatch color={m.catColor(id)} style={{ width: 12, height: 12 }} />{m.catName(id)}</div>
    <KV k={keyLabel(m.cycles[ci].key)}><Amt v={sum(es, e => e.amount)} /></KV>
    {ci > 0 && <KV k={keyLabel(m.cycles[ci - 1].key)}><Amt v={sum(prev, e => e.amount)} /></KV>}
    <KV k="From payout"><Amt v={sum(es.filter(e => e.payout), e => e.amount)} /></KV>
    <KV k="Counts as fixed">{m.isFixed(m.cat(id)) ? 'Yes' : 'No'}</KV>
    {per.length > 1 && <div className="ispark"><span className="muted">From salary, by cycle</span><Spark values={per.slice(-8)} at={Math.min(ci, 7)} color={m.catColor(id)} w={140} h={30} /></div>}
    {groups.length > 0 && <><h3>Notes in it</h3>
      <ul className="ilist">{groups.map(g => <li key={g.k}><button onClick={() => inspect({ kind: 'note', k: g.k })}><span className="num muted">{g.n}×</span><span className="il-n">{g.label}</span><Amt v={g.s} /></button></li>)}</ul></>}
    <h3>Entries</h3>
    <List es={es} />
  </>
}

function DayView({ date }: { date: string }) {
  const { m } = useApp()
  const es = m.entries.filter(e => e.date === date)
  const d = pd(date)
  return <>
    <div className="ibig">{WD[d.getDay()]} {dayLabel(date)}</div>
    <KV k="Spent"><Amt v={sum(es.filter(e => e.type === 'expense'), e => e.amount)} /></KV>
    <KV k="From payout"><Amt v={sum(es, payOf)} /></KV>
    {es.some(e => e.type === 'income') && <KV k="Came in"><Amt v={sum(es.filter(e => e.type === 'income'), e => e.amount)} /></KV>}
    <h3>{es.length ? 'Entries' : 'No entries this day'}</h3>
    <List es={es} limit={30} />
  </>
}

function AccView({ id }: { id: string }) {
  const { m, ci } = useApp()
  const st = m.stats[ci]
  const es = st.es.filter(e => e.acc === id || e.toAcc === id)
  const inn = sum(es.filter(e => (e.type === 'income' && e.acc === id) || (e.type === 'transfer' && e.toAcc === id)), e => e.amount)
  const out = sum(es.filter(e => (e.type === 'expense' && e.acc === id) || (e.type === 'transfer' && e.acc === id)), e => e.amount)
  const chk = m.B.checks?.[id]
  return <>
    <div className="ibig">{m.accName(id)}</div>
    <KV k="Balance now"><Amt v={m.balances[id] || 0} /></KV>
    <KV k={`In, ${keyLabel(m.cycles[ci].key)}`}><Amt v={inn} /></KV>
    <KV k={`Out, ${keyLabel(m.cycles[ci].key)}`}><Amt v={out} /></KV>
    {chk && <KV k="Last balance check">{dayLabel(chk.date)}, {chk.gap === 0 ? 'matched' : <>off by <Amt v={chk.gap} sign /></>}</KV>}
    <h3>Entries this cycle</h3>
    <List es={es} limit={20} />
  </>
}

function VehView({ id }: { id: string }) {
  const { m } = useApp()
  const log = m.vehLog(id)
  return <>
    <div className="ibig">{m.vehicles.find(v => v.id === id)?.name}</div>
    <KV k="Fuel"><Amt v={sum(log.filter(x => x.kind === 'fuel'), x => x.e.amount)} /></KV>
    <KV k="Maintenance"><Amt v={sum(log.filter(x => x.kind !== 'fuel'), x => x.e.amount)} /></KV>
    <h3>History</h3>
    <List es={log.map(x => x.e)} limit={30} />
  </>
}
