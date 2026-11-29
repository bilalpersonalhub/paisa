import { useMemo, useState, type RefObject } from 'react'
import { useApp, type View } from './ui'
import { keyLong } from './data'

type Sug = { label: string; run: string; hint: string }
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** The terminal half of the tool: one line that moves around and filters. */
export default function Command({ inputRef, echo, setEcho, setView, reopen, status }: {
  inputRef: RefObject<HTMLInputElement>; echo: string; setEcho: (s: string) => void
  view: View; setView: (v: View) => void; reopen: () => void; status: string
}) {
  const { m, ci, setCi, setQuery, inspect } = useApp()
  const [v, setV] = useState('')
  const [hi, setHi] = useState(0)

  const all: Sug[] = useMemo(() => {
    const s: Sug[] = [
      { label: 'overview', run: 'overview', hint: 'Go to the overview' },
      { label: 'ledger', run: 'ledger', hint: 'Every entry in a table' },
      { label: 'patterns', run: 'patterns', hint: 'Days, weekdays and places' },
      { label: 'commitments', run: 'commitments', hint: 'Committees, fixed costs, vehicles' },
      { label: 'prev', run: 'prev', hint: 'Previous cycle' },
      { label: 'next', run: 'next', hint: 'Next cycle' },
      { label: 'open', run: 'open', hint: 'Open another backup file' },
      { label: 'help', run: 'help', hint: 'What this line understands' },
    ]
    m.cycles.forEach(c => s.push({ label: keyLong(c.key).toLowerCase(), run: 'cycle ' + c.key, hint: 'Show this cycle' }))
    m.categories.filter(c => c.type === 'expense').forEach(c => s.push({ label: 'cat:' + c.name.toLowerCase(), run: 'find cat:' + c.name.toLowerCase(), hint: 'Entries in ' + c.name }))
    m.accounts.forEach(a => s.push({ label: 'acc:' + a.name.toLowerCase(), run: 'find acc:' + a.name.toLowerCase(), hint: 'Entries from ' + a.name }))
    const groups = Object.values(m.noteGroups(m.entries)).sort((a, b) => b.n - a.n)
    groups.forEach(g => s.push({ label: g.label.toLowerCase(), run: 'note ' + g.k, hint: `${g.n} time${g.n === 1 ? '' : 's'}` }))
    return s
  }, [m])

  const sugs = useMemo(() => {
    const q = v.trim().toLowerCase(); if (!q) return []
    const starts = all.filter(s => s.label.startsWith(q)), inside = all.filter(s => !s.label.startsWith(q) && s.label.includes(q))
    return [...starts, ...inside].slice(0, 7)
  }, [v, all])

  function run(raw: string) {
    const t = raw.trim(); const l = t.toLowerCase(); if (!t) return
    const views: View[] = ['overview', 'ledger', 'patterns', 'commitments']
    const vw = views.find(x => x === l || (l.length >= 2 && x.startsWith(l)))
    if (vw) { setView(vw); setEcho('') }
    else if (l === 'prev' || l === 'next') { const n = l === 'prev' ? ci - 1 : ci + 1; if (m.cycles[n]) { setCi(n); setEcho('') } else setEcho(`There is no ${l === 'prev' ? 'earlier' : 'later'} cycle.`) }
    else if (l === 'open') reopen()
    else if (l === 'help' || l === '?') setEcho('Type a view (overview, ledger, patterns, commitments), a month (nov, december 2026), prev or next, or anything else to search the ledger. Search understands cat:food, acc:meezan, >5000, <500 and payout. Keys: 1–4 views, [ and ] cycles, / or Ctrl+K here, Esc clears the inspector.')
    else if (l.startsWith('cycle ')) { const i = m.cycles.findIndex(c => c.key === l.slice(6)); if (i >= 0) { setCi(i); setEcho('') } }
    else if (l.startsWith('note ')) { inspect({ kind: 'note', k: t.slice(5) }); setEcho('') }
    else {
      const mm = l.match(/^([a-z]{3})[a-z]*\s*(\d{4})?$/)
      const mi = mm ? MONTHS.indexOf(mm[1]) : -1
      if (mi >= 0) {
        const hits = m.cycles.map((c, i) => ({ c, i })).filter(x => +x.c.key.slice(5) === mi + 1 && (!mm![2] || x.c.key.startsWith(mm![2])))
        if (hits.length) { setCi(hits[hits.length - 1].i); setEcho(''); }
        else setEcho(`No cycle for ${t} in this backup.`)
      } else {
        const q = l.startsWith('find ') ? t.slice(5) : t
        setQuery(q); setView('ledger'); setEcho('')
      }
    }
  }

  return <footer className="cmd">
    {sugs.length > 0 && <ul className="sugs" role="listbox">
      {sugs.map((s, i) => <li key={s.run + i} role="option" aria-selected={i === hi} className={i === hi ? 'on' : ''} onMouseDown={e => { e.preventDefault(); run(s.run); setV('') }}>
        <span>{s.label}</span><em>{s.hint}</em>
      </li>)}
    </ul>}
    <label className="prompt" htmlFor="cmdline">{m.cycles[ci].key} ›</label>
    <input id="cmdline" ref={inputRef} value={v} spellCheck={false} autoComplete="off" placeholder="type to search, or a command. help lists them"
      onChange={e => { setV(e.target.value); setHi(0) }}
      onKeyDown={e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setHi(Math.min(hi + 1, sugs.length - 1)) }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(Math.max(hi - 1, 0)) }
        else if (e.key === 'Tab' && sugs[hi]) { e.preventDefault(); setV(sugs[hi].label) }
        else if (e.key === 'Enter') { const s = sugs[hi]; run(s && v.trim().toLowerCase() !== s.label && !/[:<>]/.test(v) ? s.run : v); setV(''); (e.target as HTMLInputElement).blur() }
        else if (e.key === 'Escape') { setV(''); (e.target as HTMLInputElement).blur() }
      }} />
    <div className="echo" aria-live="polite">{echo || status}</div>
  </footer>
}
