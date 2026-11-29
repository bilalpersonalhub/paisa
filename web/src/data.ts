// Port of the phone app's data logic (docs/index.html). Same rules, same numbers:
// payday cycles, payout pot, partly covered entries, note merging, fixed costs.

export type Entry = {
  id: string; type: 'income' | 'expense' | 'transfer'; amount: number; date: string
  note?: string; acc: string; toAcc?: string; cat?: string; ts?: number
  startsMonth?: boolean; payout?: boolean; payAmt?: number; refund?: boolean; veh?: string
  litres?: number; full?: boolean
}
export type Category = { id: string; name: string; type: 'income' | 'expense'; icon?: string; col?: number; fixed?: boolean; veh?: string }
export type Account = { id: string; name: string; opening?: number }
export type Part = { amt: number; payout?: number; payoutMonth?: string }
export type Committee = { name?: string; start: string; months: number; friend?: number; unit?: number; parts: Part[] }
export type Backup = {
  app: string; accounts: Account[]; categories: Category[]; entries: Entry[]
  committees?: Committee[]; vehicles?: { id: string; name: string }[]
  watch?: { id: string; name: string; keys: string[] }[]; aliases?: Record<string, string>
  checks?: Record<string, { date: string; gap: number }>
}
export type Cycle = { start: string; end: string | null; key: string; label: string; cal?: boolean }

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
export const pd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d) }
export const daysBetween = (a: string, b: string) => Math.round((+pd(b) - +pd(a)) / 864e5)
export const today = () => iso(new Date())
export const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0)
export const keyLabel = (k: string) => { const [y, m] = k.split('-').map(Number); return MON[m - 1] + ' ' + y }
export const keyLong = (k: string) => { const [y, m] = k.split('-').map(Number); return MONTH[m - 1] + ' ' + y }
export const keyAdd = (k: string, n: number) => { const [y, m] = k.split('-').map(Number); const t = y * 12 + m - 1 + n; return Math.floor(t / 12) + '-' + pad(t % 12 + 1) }
export const keyDiff = (a: string, b: string) => { const [y1, m1] = a.split('-').map(Number); const [y2, m2] = b.split('-').map(Number); return (y1 - y2) * 12 + m1 - m2 }
export const dayLabel = (s: string) => { const d = pd(s); return d.getDate() + ' ' + MON[d.getMonth()] }
export const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const fmt = (n: number) => 'Rs ' + Math.round(n).toLocaleString('en-US')
export const fnum = (n: number) => Math.round(n).toLocaleString('en-US')
export const fshort = (n: number) => { const a = Math.abs(n); return a >= 1e6 ? (n / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'm' : a >= 1e3 ? (n / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(Math.round(n)) }

// The phone's category colours: --s0 … --s8, picked by explicit col or by name.
const CMAP: [RegExp, number][] = [[/cc bill|credit|card/, 7], [/bill|utilit|subscription/, 1], [/food|drink|restaurant|dining|eat/, 2], [/mainten|service|repair/, 6], [/fuel|petrol|car|bike/, 8], [/personal/, 7], [/family/, 5], [/shop|cloth/, 4], [/grocer/, 3], [/office|work|business|freelance/, 1], [/gift|salami/, 5], [/committee/, 6], [/loan|install|debt/, 3], [/medic|health|doctor/, 8], [/transport|ride|taxi/, 2], [/salary|pay/, 6], [/income|bonus|received/, 3], [/home|rent/, 4], [/other/, 8]]
export const SWATCH = ['#74807a', '#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c', '#9085e9', '#e66767']

export const payOf = (e: Entry) => e.type === 'expense' && e.payout ? (e.payAmt != null ? Math.min(e.payAmt, e.amount) : e.amount) : 0
/** Split a partly covered entry into its payout part and its salary part. */
export function xp(list: Entry[]): Entry[] {
  const out: Entry[] = []
  for (const e of list) {
    if (e.type === 'expense' && e.payout && e.payAmt != null && e.payAmt < e.amount) {
      const a = { ...e, amount: e.payAmt }; delete a.payAmt
      const b = { ...e, amount: e.amount - e.payAmt }; delete b.payAmt; delete b.payout
      out.push(a, b)
    } else out.push(e)
  }
  return out
}
const normNote = (n?: string) => (n || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

export type Model = ReturnType<typeof buildModel>

export function buildModel(B: Backup, now = today()) {
  const entries = B.entries.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.ts || 0) - (b.ts || 0))
  const catById = new Map(B.categories.map(c => [c.id, c]))
  const accById = new Map(B.accounts.map(a => [a.id, a]))
  const cat = (id?: string) => id ? catById.get(id) : undefined
  const catName = (id?: string) => cat(id)?.name || 'Uncategorised'
  const accName = (id?: string) => (id && accById.get(id)?.name) || '—'
  const catColor = (id?: string) => {
    const c = cat(id); if (!c) return SWATCH[0]
    if (c.col != null) return SWATCH[c.col] || SWATCH[0]
    const n = c.name.toLowerCase(); const m = CMAP.find(([r]) => r.test(n)); return SWATCH[m ? m[1] : 0]
  }
  const isFixed = (c?: Category) => !!c && (c.fixed !== undefined ? !!c.fixed : /committee|bill|utilit|loan|rent|install|subscription|insurance|fee/i.test(c.name))
  const isSalary = (e: Entry) => e.type === 'income' && (!!e.startsMonth || /^salary$/i.test(catName(e.cat)))
  const vehicles = B.vehicles || []
  const vehKind = (c?: Category) => !c ? '' : (c.veh !== undefined ? c.veh : (/fuel|petrol/i.test(c.name) && !/mainten/i.test(c.name)) ? 'fuel' : (/mainten|service|repair/i.test(c.name) && !/fuel/i.test(c.name)) ? 'service' : '')

  // ---- notes: merge "optp" with "optp fries", apply aliases
  const seen: Record<string, Record<string, number>> = {}
  for (const e of entries) {
    const n = normNote(e.note); if (!n) continue
    const t = (e.note || '').trim().replace(/\s*[:;][()]+\s*$/, '')
    ;(seen[n] = seen[n] || {})[t] = (seen[n][t] || 0) + 1
  }
  const keys = Object.keys(seen).sort((a, b) => a.length - b.length || (a < b ? -1 : 1))
  const pre: Record<string, string> = {}
  for (const k of keys) { let to = k; for (const x of keys) { if (x.length >= k.length) break; if (k.indexOf(x + ' ') === 0) { to = pre[x] || x; break } } pre[k] = to }
  const al = B.aliases || {}
  const fin = (k: string) => { let x = pre[k] || k; for (let i = 0; i < 6 && al[x] && al[x] !== x; i++) x = pre[al[x]] || al[x]; return x }
  const disp: Record<string, string> = {}
  for (const k of keys) { const f = fin(k); if (f !== k && seen[f]) continue; const best = Object.entries(seen[k]).sort((a, b) => b[1] - a[1])[0]; if (best && (!disp[f] || f === k)) disp[f] = best[0] }
  const noteKey = (note?: string) => { const n = normNote(note); return n ? fin(n) : '' }
  const noteLabel = (k: string) => disp[k] || k

  // ---- payday cycles
  const labelFor = (s: string) => { const d = pd(s); let y = d.getFullYear(), m = d.getMonth(); if (d.getDate() >= 15) { m++; if (m > 11) { m = 0; y++ } } return { key: y + '-' + pad(m + 1), label: MON[m] + ' ' + y } }
  const calLabel = (y: number, m: number) => ({ key: y + '-' + pad(m + 1), label: MON[m] + ' ' + y })
  const cycles: Cycle[] = (() => {
    const starts = [...new Set(entries.filter(e => e.type === 'income' && e.startsMonth).map(e => e.date))].sort()
    const bs: Cycle[] = []
    for (const d of starts) { const l = labelFor(d); if (!bs.length || l.key > bs[bs.length - 1].key) bs.push({ start: d, end: null, key: l.key, label: l.label }) }
    const first = entries.length ? entries[0].date : now
    const out: Cycle[] = []
    const calUntil = (from: string, stop: string | null) => {
      let d = pd(from); d = new Date(d.getFullYear(), d.getMonth(), 1)
      const lim = stop || addDays(now, 1)
      while (iso(d) < lim) { const nx = new Date(d.getFullYear(), d.getMonth() + 1, 1); const l = calLabel(d.getFullYear(), d.getMonth()); out.push({ start: iso(d), end: (stop && iso(nx) > stop) ? stop : iso(nx), key: l.key, label: l.label, cal: true }); d = nx }
    }
    if (!bs.length) { calUntil(first < now ? first : now, null); if (out.length) out[out.length - 1].end = null; return out }
    if (first < bs[0].start) calUntil(first, bs[0].start)
    if (out.length && out[out.length - 1].key >= bs[0].key) { const p = out.pop()!; bs[0] = { ...bs[0], start: p.start } }
    bs.forEach((b, i) => out.push({ ...b, end: bs[i + 1] ? bs[i + 1].start : null }))
    return out
  })()
  const inCyc = (c: Cycle, d: string) => d >= c.start && (!c.end || d < c.end)
  const cycleOf = (d: string) => cycles.findIndex(c => inCyc(c, d))
  const cycLen = (c: Cycle) => c.end ? daysBetween(c.start, c.end) : Math.max(30, daysBetween(c.start, now) + 1)
  const current = Math.max(0, cycles.findIndex(c => inCyc(c, now)) >= 0 ? cycles.findIndex(c => inCyc(c, now)) : cycles.length - 1)

  const stats = cycles.map(c => {
    const es = entries.filter(e => inCyc(c, e.date))
    const r = { es, salary: 0, extra: 0, payoutIn: 0, spent: 0, payout: 0, exp: [] as Entry[], left: 0, total: 0 }
    for (const e of es) {
      if (e.type === 'income') { if (isSalary(e)) r.salary += e.amount; else { r.extra += e.amount; if (e.payout) r.payoutIn += e.amount } }
      else if (e.type === 'expense') for (const x of xp([e])) { r.exp.push(x); if (x.payout) r.payout += x.amount; else r.spent += x.amount }
    }
    r.left = r.salary - r.spent; r.total = r.spent + r.payout
    return r
  })

  const balances = (() => {
    const b: Record<string, number> = {}; B.accounts.forEach(a => b[a.id] = +(a.opening || 0))
    for (const e of entries) {
      if (e.type === 'income') b[e.acc] = (b[e.acc] || 0) + e.amount
      else if (e.type === 'expense') b[e.acc] = (b[e.acc] || 0) - e.amount
      else { b[e.acc] = (b[e.acc] || 0) - e.amount; if (e.toAcc) b[e.toAcc] = (b[e.toAcc] || 0) + e.amount }
    }
    return b
  })()

  // payout pot: payout-marked income in, payout share of expenses out
  const pot = (() => {
    let inn = 0, out = 0
    for (const e of entries) { if (e.type === 'income' && e.payout) inn += e.amount; else if (e.type === 'expense' && e.payout) out += payOf(e) }
    return { in: inn, out, left: inn - out }
  })()

  // fixed costs from last cycle that have not shown up yet in this one
  function fixedToCome(i: number) {
    const c = cycles[i]; if (!c || !inCyc(c, now) || i < 1) return { items: [] as { k: string; label: string; amount: number; cat?: string }[], total: 0 }
    const gk = (e: Entry) => noteKey(e.note) || ('cat:' + e.cat)
    const isFx = (e: Entry) => e.type === 'expense' && !e.payout && !e.refund && isFixed(cat(e.cat))
    const recurring = (e: Entry) => /bill|utilit|subscription|committee|rent|insurance|fee/i.test(catName(e.cat))
    const all = xp(entries)
    const prior = cycles.slice(Math.max(0, i - 3), i).map(x => all.filter(e => isFx(e) && inCyc(x, e.date))); const prev = prior[prior.length - 1] || []
    const seenN = (k: string) => prior.filter(l => l.some(e => gk(e) === k)).length
    const nowK = new Set(all.filter(e => isFx(e) && inCyc(c, e.date)).map(gk))
    const g: Record<string, { k: string; label: string; amount: number; cat?: string }> = {}
    for (const e of prev) { const k = gk(e); if (nowK.has(k)) continue; if (!(recurring(e) || seenN(k) >= 2)) continue; g[k] = g[k] || { k, label: noteKey(e.note) ? noteLabel(k) : catName(e.cat), amount: 0, cat: e.cat }; g[k].amount += e.amount }
    const items = Object.values(g).sort((a, b) => b.amount - a.amount); return { items, total: sum(items, x => x.amount) }
  }

  // salary-funded spending only — what the pace and patterns are about
  const salaryExp = (i: number) => stats[i].exp.filter(e => !e.payout)
  function pace(i: number) {
    const c = cycles[i]; const len = cycLen(c); const end = c.end ? len : Math.min(len, daysBetween(c.start, now) + 1)
    const byDay = new Array(len).fill(0)
    for (const e of salaryExp(i)) { const d = daysBetween(c.start, e.date); if (d >= 0 && d < len) byDay[d] += e.amount }
    const pts: { day: number; v: number; daily: number }[] = []; let run = 0
    for (let d = 0; d < end; d++) { run += byDay[d]; pts.push({ day: d, v: run, daily: byDay[d] }) }
    return { len, pts, closed: !!c.end }
  }

  function byCategory(i: number, payout = false) {
    const m = new Map<string, number>()
    for (const e of stats[i].exp) if (!!e.payout === payout) m.set(e.cat || '', (m.get(e.cat || '') || 0) + e.amount)
    return m
  }

  function noteGroups(list: Entry[]) {
    const g: Record<string, { k: string; label: string; n: number; s: number; last: Entry; first: Entry; es: Entry[] }> = {}
    for (const e of list) { const k = noteKey(e.note); if (!k) continue; g[k] = g[k] || { k, label: noteLabel(k), n: 0, s: 0, last: e, first: e, es: [] }; g[k].n++; g[k].s += e.amount; g[k].last = e; g[k].es.push(e) }
    return g
  }

  const committees = (B.committees || []).filter(m => m.months && m.start && m.parts?.length)
  const cmPay = (p: Part, m: Committee) => +(p.payout || 0) > 0 ? +(p.payout || 0) : p.amt * m.months
  const watch = B.watch || []

  function vehLog(id: string) {
    return entries.filter(e => e.type === 'expense' && e.veh === id).map(e => ({ e, kind: vehKind(cat(e.cat)) || 'service' }))
  }

  return {
    B, entries, cycles, stats, current, balances, pot, now,
    cat, catName, catColor, accName, isFixed, isSalary, noteKey, noteLabel, noteGroups, inCyc, cycleOf, cycLen,
    fixedToCome, pace, byCategory, salaryExp, committees, cmPay, watch, vehicles, vehLog, vehKind,
    accounts: B.accounts, categories: B.categories,
  }
}

export function parseBackup(text: string): Backup {
  const d = JSON.parse(text)
  if (!d || d.app !== 'paisa' || !Array.isArray(d.entries) || !Array.isArray(d.accounts)) throw new Error('This file is not a Paisa backup. Export one from the phone app and open that.')
  d.categories = d.categories || []
  return d
}
