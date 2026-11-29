import { scaleLinear } from 'd3-scale'

/** Bars for the last few cycles; the selected cycle is drawn solid. */
export function Spark({ values, at, color, w = 84, h = 22 }: { values: number[]; at: number; color: string; w?: number; h?: number }) {
  const max = Math.max(...values, 1)
  const bw = Math.min(10, (w - (values.length - 1) * 2) / values.length)
  const y = scaleLinear().domain([0, max]).range([0, h - 2])
  return <svg width={w} height={h} className="spark" aria-hidden>
    <line x1={0} x2={w} y1={h - 0.5} y2={h - 0.5} className="spark-base" />
    {values.map((v, i) => {
      const bh = Math.max(v > 0 ? 1.5 : 0, y(Math.max(0, v)))
      return <rect key={i} x={w - (values.length - i) * (bw + 2) + 2} y={h - 1 - bh} width={bw} height={bh} rx={1.5}
        fill={color} opacity={i === at ? 1 : 0.35} />
    })}
  </svg>
}

/** A thin share bar inside a table cell. */
export function Share({ frac, color }: { frac: number; color: string }) {
  return <div className="share"><i style={{ width: Math.max(0, Math.min(1, frac)) * 100 + '%', background: color }} /></div>
}
