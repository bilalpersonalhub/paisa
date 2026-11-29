import { useMemo } from 'react'
import { sankey, sankeyLinkHorizontal, type SankeyNode, type SankeyLink } from 'd3-sankey'
import { useApp, useTip } from '../ui'
import { fnum, fshort } from '../data'

type N = { id: string; name: string; color: string; cat?: string }
type L = { source: string; target: string; value: number }
const SRC: Record<string, string> = { salary: '#6cc28e', payout: '#d8a64a', balance: '#8b9099' }

/** Where this cycle's money came from and where it went. */
export default function Flow({ width }: { width: number }) {
  const { m, ci, inspect } = useApp()
  const { el, setTip } = useTip()
  const st = m.stats[ci]

  const graph = useMemo(() => {
    const sal = m.byCategory(ci, false), pay = m.byCategory(ci, true)
    const cats = [...new Set([...sal.keys(), ...pay.keys()])]
      .map(id => ({ id, v: (sal.get(id) || 0) + (pay.get(id) || 0) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v)
    const keep = cats.slice(0, 8), rest = cats.slice(8)
    const nodes: N[] = [], links: L[] = []
    const spentSal = [...sal.values()].filter(v => v > 0).reduce((s, v) => s + v, 0)
    const fromBal = Math.max(0, spentSal - st.salary)
    if (st.salary > 0) nodes.push({ id: 'salary', name: 'Salary', color: SRC.salary })
    const payIn = Math.max(st.payoutIn, [...pay.values()].reduce((s, v) => s + v, 0))
    if (payIn > 0) nodes.push({ id: 'payout', name: 'Payout', color: SRC.payout })
    if (fromBal > 0) nodes.push({ id: 'balance', name: 'Earlier balance', color: SRC.balance })
    const salShare = spentSal > 0 ? Math.min(1, st.salary / spentSal) : 1
    const add = (id: string, name: string, color: string, sv: number, pv: number, cat?: string) => {
      if (sv <= 0 && pv <= 0) return
      nodes.push({ id, name, color, cat })
      if (sv > 0) { links.push({ source: 'salary', target: id, value: sv * salShare }); if (salShare < 1) links.push({ source: 'balance', target: id, value: sv * (1 - salShare) }) }
      if (pv > 0) links.push({ source: 'payout', target: id, value: pv })
    }
    for (const k of keep) add('c:' + k.id, m.catName(k.id), m.catColor(k.id), Math.max(0, sal.get(k.id) || 0), Math.max(0, pay.get(k.id) || 0), k.id)
    if (rest.length) add('c:rest', `${rest.length} more`, '#74807a', rest.reduce((s, k) => s + Math.max(0, sal.get(k.id) || 0), 0), rest.reduce((s, k) => s + Math.max(0, pay.get(k.id) || 0), 0))
    if (st.salary - spentSal > 0) { nodes.push({ id: 'left', name: 'Left of salary', color: '#3a3f46' }); links.push({ source: 'salary', target: 'left', value: st.salary - spentSal }) }
    const payUsed = [...pay.values()].reduce((s, v) => s + v, 0)
    if (payIn - payUsed > 0) { nodes.push({ id: 'kept', name: 'Kept in payout', color: '#3a3f46' }); links.push({ source: 'payout', target: 'kept', value: payIn - payUsed }) }
    return { nodes, links }
  }, [m, ci, st])

  const H = Math.max(220, Math.min(360, graph.nodes.length * 34))
  const layout = useMemo(() => {
    if (!graph.links.length) return null
    const gen = sankey<N, L>().nodeId(d => d.id).nodeWidth(10).nodePadding(12).nodeSort(null)
      .extent([[120, 8], [width - 190, H - 8]])
    return gen({ nodes: graph.nodes.map(d => ({ ...d })), links: graph.links.map(d => ({ ...d })) })
  }, [graph, width, H])

  if (!layout) return <div className="nodata">Nothing was spent in this cycle yet.</div>
  const path = sankeyLinkHorizontal<N, L>()
  type SN = SankeyNode<N, L>; type SL = SankeyLink<N, L>
  const total = layout.nodes.filter(n => !n.targetLinks?.length).reduce((s, n) => s + (n.value || 0), 0)

  return <div className="chart" style={{ height: H }}>
    <svg width={width} height={H} role="img" aria-label="Money in and where it went this cycle">
      <g className="links">
        {layout.links.map((l: SL, i) => {
          const s = l.source as SN, t = l.target as SN
          return <path key={i} d={path(l) || ''} stroke={(s.color)} strokeWidth={Math.max(1, l.width || 0)} className="lk"
            onPointerMove={e => { const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect(); setTip({ x: Math.min(e.clientX - r.left + 12, width - 220), y: e.clientY - r.top + 12, body: <><div className="tip-h">{s.name} to {t.name}</div><div className="tip-r"><span>Amount</span><b className="num">{fnum(l.value)}</b></div></> }) }}
            onPointerLeave={() => setTip(null)}
            onClick={() => t.cat && inspect({ kind: 'cat', id: t.cat })} />
        })}
      </g>
      {layout.nodes.map((n: SN) => {
        const left = !n.targetLinks?.length, h = (n.y1 || 0) - (n.y0 || 0)
        const pct = !left && total ? Math.round((n.value || 0) / total * 100) : 0
        return <g key={n.id} className={'nd' + (n.cat ? ' click' : '')} onClick={() => n.cat && inspect({ kind: 'cat', id: n.cat })}>
          <rect x={n.x0} y={n.y0} width={(n.x1 || 0) - (n.x0 || 0)} height={Math.max(1, h)} rx={2} fill={n.color} />
          {left
            ? <text x={(n.x0 || 0) - 10} y={((n.y0 || 0) + (n.y1 || 0)) / 2} textAnchor="end"><tspan className="nd-n" x={(n.x0 || 0) - 10} dy="-0.25em">{n.name}</tspan><tspan className="nd-v" x={(n.x0 || 0) - 10} dy="1.25em">{fnum(n.value || 0)}</tspan></text>
            : <text x={(n.x1 || 0) + 10} y={((n.y0 || 0) + (n.y1 || 0)) / 2} dy="0.32em"><tspan className="nd-n">{n.name}</tspan><tspan className="nd-v" dx="8">{fshort(n.value || 0)}</tspan>{pct > 0 && <tspan className="nd-p" dx="6">{pct}%</tspan>}</text>}
        </g>
      })}
    </svg>
    {el}
  </div>
}
