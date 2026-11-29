import { createContext, useContext, useState, useRef, useLayoutEffect, type ReactNode, type CSSProperties } from 'react'
import type { Model } from './data'
import { fnum } from './data'

export type Sel =
  | { kind: 'entry'; id: string }
  | { kind: 'cat'; id: string }
  | { kind: 'note'; k: string }
  | { kind: 'day'; date: string }
  | { kind: 'acc'; id: string }
  | { kind: 'veh'; id: string }
  | null

export type Ctx = {
  m: Model; ci: number; setCi: (i: number) => void
  sel: Sel; inspect: (s: Sel) => void
  go: (v: View) => void; setQuery: (q: string) => void
}
export type View = 'overview' | 'ledger' | 'patterns' | 'commitments'
export const AppCtx = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(AppCtx)

export const sameSel = (a: Sel, b: Sel) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b)

/** Money as a plain figure; the currency lives in column headers and labels. */
export function Amt({ v, sign, cls }: { v: number; sign?: boolean; cls?: string }) {
  const s = sign && v > 0 ? '+' : v < 0 ? '−' : ''
  return <span className={'num ' + (cls || '')}>{s}{fnum(Math.abs(v))}</span>
}

export function Swatch({ color, style }: { color: string; style?: CSSProperties }) {
  return <i className="sw" style={{ background: color, ...style }} />
}

export function Panel({ title, aside, children, className }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={'panel ' + (className || '')}>
    {(title || aside) && <header className="ph"><h2>{title}</h2>{aside && <div className="pa">{aside}</div>}</header>}
    {children}
  </section>
}

/** Small floating readout used by every chart. */
export function useTip() {
  const [tip, setTip] = useState<{ x: number; y: number; body: ReactNode } | null>(null)
  const el = tip && <div className="tip" style={{ left: tip.x, top: tip.y }}>{tip.body}</div>
  return { tip, setTip, el }
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="seg" role="radiogroup">
    {options.map(([v, l]) => <button key={v} role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}
  </div>
}

/** Width of an element, kept up to date as the window or panels resize. */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)))
    ro.observe(el); setW(Math.floor(el.getBoundingClientRect().width))
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}
