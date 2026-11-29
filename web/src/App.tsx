import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildModel, parseBackup, fnum, keyLong, daysBetween, dayLabel, type Backup } from './data'
import { AppCtx, type Sel, type View, Amt } from './ui'
import Overview from './views/Overview'
import Ledger from './views/Ledger'
import Patterns from './views/Patterns'
import Commitments from './views/Commitments'
import Inspector from './Inspector'
import Command from './Command'

const STORE = 'paisa.web.backup'
const load = (): { b: Backup; name: string; at: string } | null => {
  try { const r = localStorage.getItem(STORE); if (!r) return null; const o = JSON.parse(r); return { b: parseBackup(JSON.stringify(o.b)), name: o.name, at: o.at } } catch { return null }
}
const save = (b: Backup, name: string, at: string) => { try { localStorage.setItem(STORE, JSON.stringify({ b, name, at })) } catch { /* storage may be unavailable; the session still works */ } }

const VIEWS: [View, string, string][] = [['overview', 'Overview', '1'], ['ledger', 'Ledger', '2'], ['patterns', 'Patterns', '3'], ['commitments', 'Commitments', '4']]

export default function App() {
  const [src, setSrc] = useState(load)
  const [err, setErr] = useState('')
  const open = useCallback((f: File) => {
    f.text().then(t => {
      try { const b = parseBackup(t); const at = new Date().toISOString(); save(b, f.name, at); setSrc({ b, name: f.name, at }); setErr('') }
      catch (e) { setErr(e instanceof SyntaxError ? 'That file could not be read as JSON. Pick the .json backup the phone app saves.' : (e as Error).message) }
    })
  }, [])
  const pick = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const dropProps = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setDrag(true) },
    onDragLeave: () => setDrag(false),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) open(f) },
  }
  const input = <input ref={pick} type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) open(f); e.target.value = '' }} />

  if (!src) return <div className={'empty' + (drag ? ' drag' : '')} {...dropProps}>
    {input}
    <div className="empty-in">
      <div className="mark">Paisa</div>
      <h1>Open a backup to begin</h1>
      <p>This is the desktop prototype. It reads the backup file the phone app exports and shows the same months, categories and payouts with more room to look at them. Nothing leaves this browser: the file is read here and kept only in this browser’s storage.</p>
      <button className="btn primary" onClick={() => pick.current?.click()}>Choose backup file</button>
      <span className="hint">or drop it anywhere on this page</span>
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  </div>

  return <Shell key={src.at} b={src.b} name={src.name} at={src.at} reopen={() => pick.current?.click()} forget={() => { try { localStorage.removeItem(STORE) } catch { /* ignore */ } setSrc(null) }} dropProps={dropProps} drag={drag} input={input} err={err} />
}

function Shell({ b, name, at, reopen, forget, dropProps, drag, input, err }: { b: Backup; name: string; at: string; reopen: () => void; forget: () => void; dropProps: object; drag: boolean; input: JSX.Element; err: string }) {
  const m = useMemo(() => buildModel(b), [b])
  // A cycle only a few days old has little to show; open the one that just closed.
  const initial = m.current > 0 && daysBetween(m.cycles[m.current].start, m.now) < 4 ? m.current - 1 : m.current
  const [ci, setCiRaw] = useState(initial)
  const setCi = useCallback((i: number) => setCiRaw(Math.max(0, Math.min(m.cycles.length - 1, i))), [m])
  const [view, setView] = useState<View>('overview')
  const [sel, setSel] = useState<Sel>(null)
  const [query, setQuery] = useState('')
  const [echo, setEcho] = useState(initial !== m.current ? `Opened ${keyLong(m.cycles[initial].key)}, the cycle that just closed. ] moves to ${keyLong(m.cycles[m.current].key)}.` : '')
  const cmdRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); cmdRef.current?.focus(); return }
      if (typing) return
      if (e.key === '/' || e.key === ':') { e.preventDefault(); cmdRef.current?.focus() }
      else if (e.key === '[') setCi(ci - 1)
      else if (e.key === ']') setCi(ci + 1)
      else if (e.key === 'Escape') setSel(null)
      else { const v = VIEWS.find(x => x[2] === e.key); if (v) setView(v[0]) }
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [ci, setCi])

  const c = m.cycles[ci], st = m.stats[ci], isNow = ci === m.current
  const ftc = isNow ? m.fixedToCome(ci) : null
  const dayN = Math.min(m.cycLen(c), daysBetween(c.start, c.end && c.end <= m.now ? c.end : m.now) + (c.end && c.end <= m.now ? 0 : 1))
  const net = Object.values(m.balances).reduce((s, x) => s + x, 0)

  const ctx = { m, ci, setCi, sel, inspect: setSel, go: setView, setQuery }
  return <AppCtx.Provider value={ctx}>
    <div className={'app' + (drag ? ' drag' : '')} {...dropProps}>
      {input}
      <aside className="side">
        <div className="brand">Paisa <span>desktop</span></div>
        <nav>
          {VIEWS.map(([v, l, key]) => <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)} aria-current={view === v ? 'page' : undefined}><span>{l}</span><kbd>{key}</kbd></button>)}
        </nav>
        <div className="side-sec">
          <h3>Accounts</h3>
          {m.accounts.map(a => <button key={a.id} className={'acc' + (sel?.kind === 'acc' && sel.id === a.id ? ' on' : '')} onClick={() => setSel({ kind: 'acc', id: a.id })}>
            <span>{a.name}</span><Amt v={m.balances[a.id] || 0} />
          </button>)}
          <div className="acc total"><span>All accounts</span><Amt v={net} /></div>
          <div className="acc pot"><span>Payout pot left</span><Amt v={m.pot.left} /></div>
        </div>
        <div className="side-foot">
          <div className="file" title={name}>{name}</div>
          <div>Loaded {new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
          <div className="side-act"><button onClick={reopen}>Open another</button><button onClick={forget}>Forget file</button></div>
        </div>
      </aside>

      <header className="top">
        <nav className="mnav">{VIEWS.map(([v, l]) => <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{l}</button>)}</nav>
        <div className="cyc">
          <button className="ib" onClick={() => setCi(ci - 1)} disabled={ci === 0} aria-label="Previous cycle" title="Previous cycle  [">‹</button>
          <div className="cyc-t">
            <div className="cyc-n">{keyLong(c.key)}</div>
            <div className="cyc-d">{dayLabel(c.start)} to {c.end ? dayLabel(c.end) : 'next payday'}{isNow ? `, day ${dayN}` : ''}{c.cal ? ', calendar month' : ''}</div>
          </div>
          <button className="ib" onClick={() => setCi(ci + 1)} disabled={ci === m.cycles.length - 1} aria-label="Next cycle" title="Next cycle  ]">›</button>
        </div>
        <div className="figs">
          <Fig label="Salary" v={st.salary} />
          <Fig label="Spent from salary" v={st.spent} onClick={() => setView('ledger')} />
          <Fig label={st.left >= 0 ? 'Left of salary' : 'Over salary'} v={Math.abs(st.left)} tone={st.left < 0 ? 'over' : 'inc'} />
          <Fig label="Paid from payout" v={st.payout} tone="pay" />
          {ftc && ftc.total > 0 && <Fig label="Fixed costs to come" v={ftc.total} hint={ftc.items.map(x => x.label).join(', ')} />}
        </div>
      </header>

      <main className="main" id="main">
        {view === 'overview' && <Overview />}
        {view === 'ledger' && <Ledger query={query} setQuery={setQuery} />}
        {view === 'patterns' && <Patterns />}
        {view === 'commitments' && <Commitments />}
      </main>

      <Inspector />

      <Command inputRef={cmdRef} echo={err || echo} setEcho={setEcho} view={view} setView={setView} reopen={reopen}
        status={`${fnum(m.entries.length)} entries, ${m.cycles.length} cycles, read from file`} />
    </div>
  </AppCtx.Provider>
}

function Fig({ label, v, tone, hint, onClick }: { label: string; v: number; tone?: string; hint?: string; onClick?: () => void }) {
  const C = onClick ? 'button' : 'div'
  return <C className={'fig' + (tone ? ' ' + tone : '')} title={hint} onClick={onClick}>
    <div className="fig-l">{label}</div>
    <div className="fig-v"><Amt v={v} /></div>
  </C>
}
