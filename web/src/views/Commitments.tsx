import { useApp, Panel, Amt, Swatch, sameSel } from '../ui'
import { keyAdd, keyDiff, keyLabel, keyLong, dayLabel, sum, type Committee } from '../data'

export default function Commitments() {
  const { m } = useApp()
  return <div className="view">
    {m.committees.map((c, i) => <CommitteePanel key={i} cm={c} n={m.committees.length} i={i} />)}
    <div className="two">
      <Fixed />
      <Pot />
    </div>
    {m.vehicles.length > 0 && <Vehicles />}
  </div>
}

function CommitteePanel({ cm, n, i }: { cm: Committee; n: number; i: number }) {
  const { m } = useApp()
  const nowKey = m.cycles[m.current].key
  const monthly = sum(cm.parts, p => p.amt)
  const paid = Math.max(0, Math.min(cm.months, keyDiff(nowKey, cm.start) + 1))
  const put = paid * monthly, all = cm.months * monthly
  const got = sum(cm.parts.filter(p => p.payoutMonth && p.payoutMonth <= nowKey), p => m.cmPay(p, cm))
  const due = sum(cm.parts, p => m.cmPay(p, cm)) - got
  const net = got - put
  const months = Array.from({ length: cm.months }, (_, k) => keyAdd(cm.start, k))
  const end = months[months.length - 1]
  return <Panel title={cm.name && cm.name !== 'Main' ? cm.name : n > 1 ? `Committee ${i + 1}` : 'Committee'} aside={<span className="muted">{keyLabel(cm.start)} to {keyLabel(end)}, {cm.months} months. Worked out from the setup; nothing here is an entry.</span>}>
    <div className="cm-grid" style={{ gridTemplateColumns: `repeat(${cm.months}, 1fr)` }}>
      {months.map((k, idx) => {
        const pays = cm.parts.filter(p => p.payoutMonth === k)
        const state = k < nowKey ? 'paid' : k === nowKey ? 'now' : 'todo'
        return <div key={k} className={'cm-m ' + state} title={`${keyLong(k)}: instalment ${idx + 1} of ${cm.months}${pays.length ? `, payout ${pays.map(p => Math.round(m.cmPay(p, cm)).toLocaleString('en-US')).join(' and ')}` : ''}`}>
          <div className="cm-bar" />
          {pays.length > 0 && <div className="cm-pay">{pays.map((p, j) => <span key={j}><Amt v={m.cmPay(p, cm)} /></span>)}</div>}
          <div className="cm-k">{k.slice(5) === '01' || idx === 0 ? keyLabel(k) : keyLabel(k).slice(0, 3)}</div>
        </div>
      })}
    </div>
    <div className="kv-row">
      <div className="kv"><span>Instalments paid</span><b className="num">{paid} of {cm.months}</b></div>
      <div className="kv"><span>Each month</span><Amt v={monthly} /></div>
      <div className="kv"><span>Paid in so far</span><Amt v={put} /></div>
      <div className="kv"><span>Still to pay</span><Amt v={all - put} /></div>
      <div className="kv"><span>Received</span><Amt v={got} cls="pay" /></div>
      <div className="kv"><span>Still to come</span><Amt v={due} /></div>
    </div>
    <p className="explain">{net > 0 ? <>Right now you hold <Amt v={net} /> more than you have paid in, and pay it back through the remaining {cm.months - paid} instalments.</> : net < 0 ? <>Right now you have paid in <Amt v={-net} /> more than you have received. It comes back with the payout still to come.</> : 'You have received exactly what you have paid in.'}{' '}
      {cm.parts.filter(p => p.payoutMonth).map(p => `The ${keyLabel(p.payoutMonth!)} payout ${p.payoutMonth! <= nowKey ? 'arrived' : 'arrives'} as about ${Math.round(m.cmPay(p, cm) - monthly).toLocaleString('en-US')} once that month's instalment is taken off.`).join(' ')}
      {cm.parts.some(p => !p.payoutMonth) && ` ${cm.parts.filter(p => !p.payoutMonth).length === 1 ? 'One share has' : 'Some shares have'} no payout month set yet.`}</p>
  </Panel>
}

function Fixed() {
  const { m, ci, sel, inspect } = useApp()
  const isNow = ci === m.current
  const paid = m.salaryExp(ci).filter(e => m.isFixed(m.cat(e.cat)) && !e.refund)
  const ftc = isNow ? m.fixedToCome(ci) : { items: [], total: 0 }
  return <Panel title="Fixed costs" aside={<span className="muted">{keyLabel(m.cycles[ci].key)}, from salary</span>}>
    <table className="tbl compact">
      <tbody>
        {paid.sort((a, b) => b.amount - a.amount).map(e => {
          const s = { kind: 'entry' as const, id: e.id }
          return <tr key={e.id + (e.payout ? 'p' : '')} className={'click' + (sameSel(sel, s) ? ' sel' : '')} onClick={() => inspect(s)}>
            <td><Swatch color={m.catColor(e.cat)} />{e.note?.trim() || m.catName(e.cat)}</td><td className="muted nowrap">{dayLabel(e.date)}</td><td className="r"><Amt v={e.amount} /></td>
          </tr>
        })}
        {ftc.items.map(x => <tr key={x.k} className="todo"><td><Swatch color={m.catColor(x.cat)} />{x.label}</td><td className="muted">expected</td><td className="r muted"><Amt v={x.amount} /></td></tr>)}
      </tbody>
      <tfoot><tr><td>Paid</td><td /><td className="r"><Amt v={sum(paid, e => e.amount)} /></td></tr>
        {ftc.total > 0 && <tr><td>Still to come, going by last cycle</td><td /><td className="r"><Amt v={ftc.total} /></td></tr>}</tfoot>
    </table>
  </Panel>
}

function Pot() {
  const { m, sel, inspect } = useApp()
  const rows = m.entries.filter(e => e.payout).slice().reverse()
  return <Panel title="Payout pot" aside={<span className="muted">All time</span>}>
    <div className="kv-row three">
      <div className="kv"><span>Came in</span><Amt v={m.pot.in} /></div>
      <div className="kv"><span>Spent from it</span><Amt v={m.pot.out} /></div>
      <div className="kv"><span>Left</span><Amt v={m.pot.left} cls="pay" /></div>
    </div>
    <table className="tbl compact">
      <tbody>{rows.slice(0, 10).map(e => {
        const s = { kind: 'entry' as const, id: e.id }, part = e.payAmt != null && e.payAmt < e.amount
        return <tr key={e.id} className={'click' + (sameSel(sel, s) ? ' sel' : '')} onClick={() => inspect(s)}>
          <td className="muted nowrap">{dayLabel(e.date)}</td>
          <td>{e.note?.trim() || m.catName(e.cat)}{part && <span className="tag">part</span>}</td>
          <td className={'r ' + (e.type === 'income' ? 'inc' : '')}><Amt v={e.type === 'income' ? e.amount : -(part ? e.payAmt! : e.amount)} sign={e.type === 'income'} /></td>
        </tr>
      })}</tbody>
    </table>
  </Panel>
}

function Vehicles() {
  const { m, sel, inspect } = useApp()
  return <Panel title="Vehicles" aside={<span className="muted">Fuel and maintenance, all time, including payout</span>}>
    <div className="veh">
      {m.vehicles.map(v => {
        const log = m.vehLog(v.id)
        const fuel = sum(log.filter(x => x.kind === 'fuel'), x => x.e.amount), svc = sum(log.filter(x => x.kind !== 'fuel'), x => x.e.amount)
        const s = { kind: 'veh' as const, id: v.id }
        return <button key={v.id} className={'veh-c' + (sameSel(sel, s) ? ' sel' : '')} onClick={() => inspect(s)}>
          <div className="veh-n">{v.name}</div>
          <div className="veh-split">
            <div><span>Fuel</span><Amt v={fuel} /></div>
            <div><span>Maintenance</span><Amt v={svc} /></div>
          </div>
          <div className="veh-bar">{fuel + svc > 0 && <><i className="f" style={{ flexGrow: fuel }} /><i className="s" style={{ flexGrow: svc }} /></>}</div>
          <div className="muted small">{log.length} entr{log.length === 1 ? 'y' : 'ies'}{log.length ? `, last ${dayLabel(log[log.length - 1].e.date)}` : ''}</div>
        </button>
      })}
    </div>
  </Panel>
}
