import { useId } from 'react'
import { SKY_H, SKY_W, type Figure } from './stars'

/** 夜空の色（上 → 下）。カードの背景にも */
const NIGHT = ['#141d48', '#2c3c7c', '#5a609c'] as const
const LINE = '#f6d98f', LIT = '#fff2cf', FREE = '#b9c6f2'
/** 絵の、いちばんせまい幅（小さな星座でも、大きくしすぎない） */
const LEAST = 46

/** つかった星が、ちょうど入る四角（空と同じ、よこ長の形で） */
function frameOf({ at, lines }: Figure): [number, number, number, number] {
  const used = [...new Set(lines.flat())].map((i) => at[i]).filter(Boolean)
  if (!used.length) return [0, 0, SKY_W, SKY_H]
  const xs = used.map((p) => p[0]), ys = used.map((p) => p[1]), pad = 11, k = SKY_H / SKY_W
  const w = Math.min(SKY_W, Math.max(LEAST, Math.max(...xs) - Math.min(...xs) + pad * 2, (Math.max(...ys) - Math.min(...ys) + pad * 2) / k)), h = w * k
  const mid = (a: number[]) => (Math.min(...a) + Math.max(...a)) / 2, fit = (v: number, size: number, all: number) => Math.min(all - size, Math.max(0, v - size / 2))
  return [fit(mid(xs), w, SKY_W), fit(mid(ys), h, SKY_H), w, h]
}
/** 四つの角がとがった、きらっとした星 */
const spark = (x: number, y: number, r: number) => { const q = r * 0.3; return `M${x} ${y - r}L${x + q} ${y - q}L${x + r} ${y}L${x + q} ${y + q}L${x} ${y + r}L${x - q} ${y + q}L${x - r} ${y}L${x - q} ${y - q}Z` }

/** 星座の絵（図かん・できあがりのカード）。hidden: まだ見つけていない（線を出さない） */
export function StarsArt({ figure, hidden, className }: { figure: Figure; hidden?: boolean; className?: string }) {
  const id = useId(), box = frameOf(figure), [x, y, w, h] = box, k = w / SKY_W, used = new Set(figure.lines.flat())
  return (
    <svg viewBox={box.map((v) => +v.toFixed(2)).join(' ')} className={className} aria-hidden="true">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">{NIGHT.map((c, i) => <stop key={c} offset={i / 2} stopColor={c} />)}</linearGradient></defs>
      <rect x={x} y={y} width={w} height={h} rx={6 * k} fill={`url(#${id})`} />
      {!hidden && figure.lines.map(([a, b]) => { const p = figure.at[a], q = figure.at[b]; return p && q ? <line key={`${a}-${b}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={LINE} strokeWidth={1.7 * k} strokeLinecap="round" /> : null })}
      {figure.at.map(([px, py], i) => {
        const on = used.has(i) && !hidden
        return on
          ? <g key={i}><circle cx={px} cy={py} r={4.6 * k} fill={LIT} opacity="0.22" /><path d={spark(px, py, 4.4 * k)} fill={LIT} /><circle cx={px} cy={py} r={1.9 * k} fill="#fff" /></g>
          : <circle key={i} cx={px} cy={py} r={(hidden && used.has(i) ? 1.9 : 1.2) * k} fill={FREE} opacity={hidden && used.has(i) ? 0.8 : 0.55} />
      })}
    </svg>
  )
}
