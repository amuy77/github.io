import type { ReactNode } from 'react'
import { creamById, heightAt, type BaseId, type Draft, type TopId } from './sweets'

/**
 * おかしの絵（枠は 120 × 96）。どんな組み合わせも、作ったとおりの場所に、のせたものを描く（図かん・できあがりのカード・選ぶボタンで同じ）。
 * 3D（shop3d/sweetPieces.ts）と同じ形: ふちまでの長さを 1 として、少し上から見たところ
 */
const INK = 'rgba(58,44,30,0.42)'
const line = { stroke: INK, strokeWidth: 1.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
const thin = { fill: 'none', stroke: INK, strokeWidth: 1.2, strokeLinecap: 'round' } as const
/** ふちまでの長さ・上から見たときの、奥行きのつぶれ方・高さののび方 */
const R = 41, FLAT = 0.42, UP = 35
/** 絵のまん中に来るように、かたちごとの高さ */
const TALL: Record<BaseId, number> = { cake: 0.92, cup: 1.52, tart: 0.47, donut: 0.75, cookie: 0.32, pudding: 0.92 }
const floorOf = (b: BaseId) => 52 + (TALL[b] * UP) / 2 - 4
const f = (n: number) => +n.toFixed(1)
/** 輪（まん中からの長さ r、高さ h）の上の、向き a の点 */
const at = (floor: number, r: number, h: number, a: number): [number, number] => [f(60 + Math.cos(a) * r * R), f(floor - h * UP + Math.sin(a) * r * R * FLAT)]
const poly = (pts: [number, number][]) => `M${pts.map((p) => p.join(' ')).join('L')}Z`
const N = 40
/** たれるクリームのふち（向き a のところで、どれだけ下がるか）。手前がわだけに見える */
const drip = (a: number) => 0.1 + 0.08 * Math.sin(7 * a) + 0.05 * Math.sin(3 * a + 1)
/** 上の輪（奥のふち）と、下の輪（手前のふち）をつないだ、ふたのような形。d: 手前のふちの、たれ方 */
function cap(floor: number, back: [number, number], front: [number, number], d: (a: number) => number = () => 0): string {
  const pts: [number, number][] = []
  for (let i = 0; i <= N; i++) pts.push(at(floor, back[0], back[1], Math.PI + (i / N) * Math.PI))
  for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI; pts.push(at(floor, front[0], front[1] - d(a), a)) }
  return poly(pts)
}
const ring = (floor: number, r: number, h: number, props: object) => <ellipse cx="60" cy={f(floor - h * UP)} rx={f(r * R)} ry={f(r * R * FLAT)} {...props} />

/** 土台（クリームをぬる前の色でも、おいしそうに見えるように） */
function base(b: BaseId, y: number): ReactNode {
  if (b === 'cake') return <><path d={cap(y, [1, 0.88], [1, 0])} fill="#f2d5a0" {...line} /><path d={cap(y, [1, 0.42], [1, 0.3])} fill="#fffaf0" />{ring(y, 1, 0.88, { fill: '#f7e0b4', ...line })}</>
  if (b === 'cup') return <><path d={cap(y, [0.95, 0.78], [0.66, 0])} fill="#ef9a80" {...line} />{[-0.7, -0.35, 0, 0.35, 0.7].map((k) => <path key={k} d={`M${f(60 + k * R * 0.92)} ${f(y - 0.64 * UP + (1 - k * k) * R * 0.38)}L${f(60 + k * R * 0.66)} ${f(y - 0.04 * UP + (1 - k * k) * R * 0.26)}`} stroke="#fbd9c8" strokeWidth="3" strokeLinecap="round" />)}<path d={`M${f(60 - 0.95 * R)} ${f(y - 0.72 * UP)}Q60 ${f(y - 1.5 * UP)} ${f(60 + 0.95 * R)} ${f(y - 0.72 * UP)}Q60 ${f(y - 0.72 * UP + 25)} ${f(60 - 0.95 * R)} ${f(y - 0.72 * UP)}Z`} fill="#f2d5a0" {...line} /></>
  if (b === 'tart') return <><path d={cap(y, [1.02, 0.42], [0.82, 0])} fill="#d9a05e" {...line} />{Array.from({ length: 22 }, (_, i) => { const [x, z] = at(y, 0.97, 0.42, (i / 22) * Math.PI * 2 + 0.07); return <circle key={i} cx={x} cy={z} r="4" fill={i % 2 ? '#d9a05e' : '#cf9552'} stroke={INK} strokeWidth="0.8" /> })}{ring(y, 0.88, 0.42, { fill: '#e8bd83', ...line })}</>
  if (b === 'donut') return <><ellipse cx="60" cy={f(y - 0.3 * UP)} rx={R} ry={f(R * FLAT + 9)} fill="#e3b678" {...line} />{ring(y, 0.28, 0.6, { fill: '#fff8ea', ...line })}</>
  if (b === 'cookie') return <><path d={cap(y, [1.06, 0.2], [1.04, 0.02])} fill="#c99b5c" {...line} />{ring(y, 1.02, 0.25, { fill: '#dcab6c', ...line })}</>
  return <><path d={cap(y, [0.68, 0.87], [0.98, 0.02])} fill="#f7dc94" {...line} />{ring(y, 0.68, 0.87, { fill: '#fbe8b4', ...line })}</>
}
/** クリーム */
function cream(b: BaseId, y: number, fill: string): ReactNode {
  const shine = { fill: '#fff', opacity: 0.32 }
  if (b === 'cake') return <><path d={cap(y, [1.03, 0.92], [1.04, 0.72], drip)} fill={fill} {...line} />{ring(y, 0.9, 0.93, shine)}</>
  if (b === 'cup') {
    const pts: [number, number][] = [], ry = Math.hypot(0.78 * UP, 1.04 * R * FLAT)
    for (let i = 0; i <= N; i++) { const a = Math.PI + (i / N) * Math.PI; pts.push([f(60 + Math.cos(a) * 1.05 * R), f(y - 0.74 * UP + Math.sin(a) * ry)]) }
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI; pts.push(at(y, 1.05, 0.74 + 0.05 * Math.sin(9 * a), a)) }
    return <><path d={poly(pts)} fill={fill} {...line} /><path d={`M${f(60 - 0.86 * R)} ${f(y - 1.02 * UP)}Q60 ${f(y - 0.5 * UP + 14)} ${f(60 + 0.9 * R)} ${f(y - 0.98 * UP)}M${f(60 - 0.6 * R)} ${f(y - 1.36 * UP)}Q60 ${f(y - 1.06 * UP + 9)} ${f(60 + 0.66 * R)} ${f(y - 1.3 * UP)}`} {...thin} opacity="0.55" /></>
  }
  if (b === 'tart') return <>{ring(y, 0.86, 0.42, { fill, ...line })}{ring(y, 0.7, 0.43, shine)}</>
  if (b === 'donut') {
    const pts: [number, number][] = [], c = y - 0.52 * UP
    for (let i = 0; i <= N * 2; i++) { const a = (i / N) * Math.PI; pts.push([f(60 + Math.cos(a) * 0.97 * R), f(c + Math.sin(a) * (R * FLAT + 3) + Math.max(0, Math.sin(a)) * drip(a) * 14)]) }
    return <><path d={poly(pts)} fill={fill} {...line} /><path d={`M${f(60 - 0.7 * R)} ${f(c - 4)}Q${f(60 - 0.4 * R)} ${f(c - 14)} 60 ${f(c - 14)}`} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.45" />{ring(y, 0.28, 0.6, { fill: '#fff8ea', ...line })}</>
  }
  if (b === 'cookie') return <>{ring(y, 0.9, 0.31, { fill, ...line })}{ring(y, 0.76, 0.33, shine)}</>
  return <><path d={cap(y, [0.72, 0.92], [0.83, 0.62], (a) => drip(a) * 1.2)} fill={fill} {...line} />{ring(y, 0.6, 0.93, shine)}</>
}

/** のせるもの（まん中が原点、はばは 20 くらい）。色は 3D と同じ */
const TOP: Record<TopId, ReactNode> = {
  star: <path d="M0 -10L2.900 -3.600L9.800 -2.900L4.600 1.800L6.100 8.600L0 5.100L-6.100 8.600L-4.600 1.800L-9.800 -2.900L-2.900 -3.600Z" fill="#ffd54a" {...line} />,
  moon: <path d="M-10 -5Q-9 8.500 0 8.500Q9 8.500 10 -5Q5.500 1.500 0 1.500Q-5.500 1.500 -10 -5Z" fill="#fff8e4" {...line} />,
  sun: <>{Array.from({ length: 8 }, (_, i) => <circle key={i} cx={f(Math.cos((i / 8) * Math.PI * 2) * 8.4)} cy={f(Math.sin((i / 8) * Math.PI * 2) * 8.4)} r="2.200" fill="#ffc04a" stroke={INK} strokeWidth="0.8" />)}<circle r="6.200" fill="#f5913c" {...line} /></>,
  flower: <>{Array.from({ length: 5 }, (_, i) => <circle key={i} cx={f(Math.sin((i / 5) * Math.PI * 2) * 5.4)} cy={f(-Math.cos((i / 5) * Math.PI * 2) * 5.4)} r="4.300" fill="#a98be6" {...line} strokeWidth={1.1} />)}<circle r="3" fill="#ffd23f" stroke={INK} strokeWidth="0.8" /></>,
  heart: <path d="M0 9C-13 0 -9.500 -9.500 -4.500 -8.600C-2 -8.200 -0.600 -6.400 0 -4.800C0.600 -6.400 2 -8.200 4.500 -8.600C9.500 -9.500 13 0 0 9Z" fill="#f0607f" {...line} />,
  shell: <><path d="M-3 8L-10 -1Q-9 -9 0 -9.500Q9 -9 10 -1L3 8Z" fill="#f9c3a8" {...line} /><path d="M0 7V-8M-1.500 7L-5.500 -7M1.500 7L5.500 -7" {...thin} /></>,
  leaf: <>{[-62, -31, 0, 31, 62].map((a, i) => <path key={a} transform={`rotate(${a} 0 8)`} d="M0 8Q-4.200 -1 0 -10Q4.200 -1 0 8Z" fill={i % 2 ? '#6cb866' : '#4f9e57'} {...line} strokeWidth={1} />)}</>,
  gem: <><path d="M-9 -2.500L-5 -8H5L9 -2.500L0 9Z" fill="#df3f58" {...line} /><path d="M-9 -2.500H9M-5 -8L-2.500 -2.500L0 9L2.500 -2.500L5 -8" {...thin} stroke="#ffd9de" opacity="0.8" /></>,
}
/** のせるもの 1 つの絵（選ぶボタン） */
export const TopArt = ({ id, className }: { id: TopId; className?: string }) => <svg viewBox="-13 -12 26 24" className={className} aria-hidden focusable="false">{TOP[id]}</svg>

/** おかしの絵。hidden: まだ作っていない、ひみつのおかし（お皿と「？」だけ） */
export function SweetArt({ sweet, hidden = false, className }: { sweet: Draft; hidden?: boolean; className?: string }) {
  const b = sweet.base, y = hidden || !b ? 66 : floorOf(b)
  // 奥のものから順に描く（同じところに重ねたものは、あとからのせたほうが上）
  const tops = b && !hidden ? sweet.tops.map((t, i) => ({ t, i, under: sweet.tops.slice(0, i).filter((o) => Math.hypot(o.u - t.u, o.v - t.v) < 0.22).length })).sort((p, q) => p.t.v - q.t.v || p.i - q.i) : []
  return (
    <svg viewBox="0 0 120 96" className={className} aria-hidden focusable="false">
      <ellipse cx="60" cy={f(y + 3)} rx="54" ry="23.500" fill="#fff" {...line} />
      <ellipse cx="60" cy={f(y + 1.500)} rx="47" ry="19.500" fill="#faf5ea" />
      {hidden || !b ? <text x="60" y="66" textAnchor="middle" fontSize="42" fontWeight="700" fill="#b9ab95">？</text> : (
        <>
          {base(b, y)}
          {sweet.cream && cream(b, y, creamById(sweet.cream).hex)}
          {tops.map(({ t, i, under }) => <g key={i} transform={`translate(${f(60 + t.u * R)} ${f(y - (heightAt(b, t.u, t.v) + under * 0.12) * UP + t.v * R * FLAT - 2.5)}) scale(1.05 0.9)`}>{TOP[t.id]}</g>)}
        </>
      )}
    </svg>
  )
}
