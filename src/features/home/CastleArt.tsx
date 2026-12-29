import type { ReactNode } from 'react'
import { COLS, ROWS, decode, isDeco, type BlockId, type CapId, type Castle, type DecoId, type PieceId } from './castle'

/**
 * すなのお城の絵（図かん・できあがりのカード・選ぶボタン）。形も色も 3D（shop3d/castlePieces.ts）と同じ。
 * ますを、まっすぐ前から少し見下ろした形に、奥の列から順に描く。W = ますのはば、D = 奥行き、H = すな 1 段の高さ
 */
const W = 18, D = 8, H = 12
const INK = '#5a3d28', SAND = '#e8c48a', LIGHT = '#f5dcab', DARK = '#cfa569', WATER = '#74c8d6'
const line = { stroke: INK, strokeWidth: 1.1, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
const thin = { fill: 'none', stroke: INK, strokeWidth: 0.7, strokeLinecap: 'round', opacity: 0.55 } as const
const FLAGS = ['#f0785c', '#4fa3b8', '#f2b63c', '#7fb77e']

/** すな 1 段（手前の下のまん中が、x・y）。bare = この上に何も無い */
const BLOCK: Record<BlockId, (x: number, y: number, bare: boolean) => ReactNode> = {
  kabe: (x, y, bare) => <>
    {bare && [-7, 7].map((d) => <rect key={d} x={x + d - 2.2} y={y - H - D - 3} width="4.4" height="4" fill={LIGHT} {...line} />)}
    <rect x={x - W / 2} y={y - H - D} width={W} height={D} fill={LIGHT} {...line} />
    <rect x={x - W / 2} y={y - H} width={W} height={H} fill={SAND} {...line} />
    {bare && [-7, 0, 7].map((d) => <rect key={d} x={x + d - 2.2} y={y - H - 3.5} width="4.4" height="4.5" fill={LIGHT} {...line} />)}
    <path d={`M${x - 5} ${y - 4}h3M${x + 2} ${y - 7}h3`} {...thin} />
  </>,
  tou: (x, y, bare) => { const c = y - D / 2; return <>
    <path d={`M${x - 7.6} ${c}V${c - H}H${x + 7.6}V${c}A7.6 3.2 0 0 1 ${x - 7.6} ${c}Z`} fill={SAND} {...line} />
    <path d={`M${x - 8.8} ${c - H + 2.5}V${c - H - 0.5}H${x + 8.8}V${c - H + 2.5}A8.8 3.4 0 0 1 ${x - 8.8} ${c - H + 2.5}Z`} fill={LIGHT} {...line} />
    <ellipse cx={x} cy={c - H - 0.5} rx="8.8" ry="3.4" fill={LIGHT} {...line} />
    {bare && [[-6.6, 0.8], [0, 2.6], [6.6, 0.8]].map(([dx, dy]) => <rect key={dx} x={x + dx - 2} y={c - H - 4 + dy} width="4" height="4.2" fill={LIGHT} {...line} />)}
  </> },
  mon: (x, y, bare) => <>
    {bare && [-7, 7].map((d) => <rect key={d} x={x + d - 2.2} y={y - H - D - 3} width="4.4" height="4" fill={LIGHT} {...line} />)}
    <rect x={x - W / 2} y={y - H - D} width={W} height={D} fill={LIGHT} {...line} />
    <rect x={x - W / 2} y={y - H} width={W} height={H} fill={SAND} {...line} />
    <path d={`M${x - 4.6} ${y}V${y - 4.5}A4.6 4.6 0 0 1 ${x + 4.6} ${y - 4.5}V${y}Z`} fill="#8a6138" {...line} />
    {bare && [-7, 0, 7].map((d) => <rect key={d} x={x + d - 2.2} y={y - H - 3.5} width="4.4" height="4.5" fill={LIGHT} {...line} />)}
  </>,
}
const CAP: Record<CapId, (x: number, y: number) => ReactNode> = {
  yane: (x, y) => { const c = y - D / 2; return <><path d={`M${x} ${c - 17}Q${x + 4} ${c - 8} ${x + 10} ${c}A10 3.6 0 0 1 ${x - 10} ${c}Q${x - 4} ${c - 8} ${x} ${c - 17}Z`} fill={DARK} {...line} /><path d={`M${x - 2} ${c - 9}Q${x - 4} ${c - 4} ${x - 5.5} ${c - 0.5}`} {...thin} /></> },
  yama: (x, y) => { const c = y - D / 2; return <><path d={`M${x - 9} ${c}C${x - 9} ${c - 13} ${x + 9} ${c - 13} ${x + 9} ${c}A9 3.4 0 0 1 ${x - 9} ${c}Z`} fill={LIGHT} {...line} /><path d={`M${x - 4.5} ${c - 5.5}Q${x - 3} ${c - 7.5} ${x} ${c - 8}`} {...thin} /></> },
  kaidan: (x, y) => <>{[0, 1, 2].map((i) => { const b = y - D + (i + 1) * (D / 3), h = (H / 3) * (3 - i); return <g key={i}><rect x={x - 8.3} y={b - h - D / 3} width="16.6" height={D / 3} fill={LIGHT} {...line} /><rect x={x - 8.3} y={b - h} width="16.6" height={h} fill={i % 2 ? SAND : DARK} {...line} /></g> })}</>,
}
const CAP_UP: Record<CapId, number> = { yane: 15, yama: 7.5, kaidan: H }
/** かざり（足元のまん中が原点）。k = ますの番号 */
const deco = (id: DecoId, k: number): ReactNode => {
  if (id === 'hata') return <><path d="M0 0V-15" {...line} fill="none" strokeWidth="1.5" /><path d="M0.5 -15Q5 -15.5 10 -11.500Q5 -10 0.5 -9Z" fill={FLAGS[k % FLAGS.length]} {...line} /></>
  if (id === 'akari') return <><circle cy="-5" r="6.5" fill="#ffdf8a" opacity="0.5" /><path d="M-3.5 -8.500L0 -11.500L3.5 -8.500Z" fill="#6b4d35" {...line} /><circle cy="-5" r="3.8" fill="#ffe9ab" {...line} /><path d="M-3.5 -0.800h7" {...line} strokeWidth="1.8" /></>
  if (id === 'kai') return <><path d="M-2.2 0L-6.5 -5.500Q-6.5 -10.5 0 -10.500Q6.5 -10.5 6.5 -5.500L2.2 0Z" fill="#f9c3a8" {...line} /><path d="M0 -0.500V-9.500M-1 -0.500L-3.8 -9M1 -0.500L3.8 -9" {...thin} /></>
  if (id === 'hoshi') return <path transform="translate(0 -5.5) rotate(-8)" d="M0 -6.500Q1.3 -2.8 2 -2.300Q5 -2.6 6.6 -2Q4.2 0.3 3.3 1.200Q4.2 4.6 4 5.700Q1.2 4.2 0 3.300Q-1.2 4.2 -4 5.700Q-4.2 4.6 -3.3 1.200Q-4.2 0.3 -6.6 -2Q-5 -2.6 -2 -2.300Q-1.3 -2.8 0 -6.500Z" fill="#f0805f" {...line} />
  if (id === 'kusa') return <>{[-4.5, 0, 4.5].map((x, i) => <path key={x} d={`M${x * 0.5 - 1.3} 0Q${x - 4} -4 ${x} -7Q${x + 1.5} -9 ${x - 0.5} ${i === 1 ? -14 : -11}Q${x + 5} -8 ${x + 1.5} -5Q${x} -3 ${x * 0.5 + 1.3} 0Z`} fill={i === 1 ? '#63b076' : '#3f8f5e'} {...line} strokeWidth="0.9" />)}</>
  if (id === 'glass') return <><path d="M-7 -2Q-7 -6 -3.5 -6.500Q0 -6.5 0 -2.500Q-0.5 0 -3.5 0Q-6.5 0 -7 -2Z" fill="#7fd1c1" {...line} /><path d="M0.5 -2Q0.5 -5 4 -5.500Q7 -5 6.8 -2Q6.5 0 3.8 0Q1 0 0.5 -2Z" fill="#8ab9ea" {...line} /><path d="M-2.5 -7.500Q-1.5 -10 1 -9.500Q3.5 -9 2.5 -6.500Q0.5 -5 -1.5 -5.800Z" fill="#ffd97a" {...line} /></>
  return <><path d="M0 0Q5 -0.5 6.5 -3Q3 -4 0 -1Z" fill="#3f8f5e" {...line} strokeWidth="0.8" />{[0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * Math.PI * 2; return <circle key={i} cx={(Math.sin(a) * 3.5).toFixed(2)} cy={(-6 - Math.cos(a) * 3.5).toFixed(2)} r="2.9" fill="#f0607f" {...line} strokeWidth="0.9" /> })}<circle cy="-6" r="2.1" fill="#ffd23f" {...line} strokeWidth="0.8" /></>
}
const water = (x: number, y: number) => <><rect x={x - W / 2} y={y - D} width={W} height={D} fill={WATER} stroke={DARK} strokeWidth="1" /><path d={`M${x - 5} ${y - 5}q2 -1.5 4 0M${x + 1} ${y - 2.5}q2 -1.5 4 0`} fill="none" stroke="#fff" strokeWidth="1" strokeLinecap="round" opacity="0.8" /></>

/** ます 1 つ（手前の下のまん中が、x・y） */
function cell(c: Castle, i: number, x: number, y: number) {
  const z = c[i]
  if (!z) return null
  const top = y - z.blocks.length * H
  return (
    <g key={i}>
      {z.wet && water(x, y)}
      {z.blocks.map((b, l) => <g key={l}>{BLOCK[b](x, y - l * H, l === z.blocks.length - 1 && !z.cap)}</g>)}
      {z.cap && CAP[z.cap](x, top)}
      {z.deco && <g transform={`translate(${x} ${top - D / 2 + 1 - (z.cap ? CAP_UP[z.cap] : 0)})`}>{deco(z.deco, i)}</g>}
    </g>
  )
}
/** お城の絵。hidden: まだ作っていない、ひみつのお城（すなの台と「？」だけ） */
export function CastleArt({ castle, hidden = false, className }: { castle: Castle | string; hidden?: boolean; className?: string }) {
  const c = typeof castle === 'string' ? decode(castle) : castle
  return (
    <svg viewBox="0 0 120 96" className={className} aria-hidden focusable="false">
      <rect x="8" y="56" width="104" height="37" rx="7" fill="#e6cb9b" {...line} />
      {hidden || !c ? <text x="60" y="70" textAnchor="middle" fontSize="42" fontWeight="700" fill="#a58a5e">？</text>
        : Array.from({ length: COLS * ROWS }, (_, i) => cell(c, i, 60 + ((i % COLS) - (COLS - 1) / 2) * W, 90 - (ROWS - 1 - Math.floor(i / COLS)) * D))}
    </svg>
  )
}
/** ひとつの絵（選ぶボタン） */
export const PieceArt = ({ id, className }: { id: PieceId | 'shovel'; className?: string }) => (
  <svg viewBox="-13 -21 26 23" className={className} aria-hidden focusable="false">
    {id === 'shovel' ? <g transform="translate(1.5 -9.5) rotate(38)"><path d="M0 -10V2" fill="none" stroke="#b98a5a" strokeWidth="2.6" strokeLinecap="round" /><path d="M-3.5 -10.500H3.5" {...line} stroke="#3f8296" strokeWidth="2.8" /><path d="M-4.6 1H4.600V5.500Q4.2 10 0 11.500Q-4.2 10 -4.6 5.500Z" fill="#4fa3b8" {...line} /></g>
      : isDeco(id) ? <g transform="translate(0 -1) scale(1.3)">{deco(id, 0)}</g>
        : id === 'hori' ? <g transform="translate(0 -4) scale(1.15)">{water(0, 0)}</g>
          : id === 'yane' || id === 'yama' ? <g transform="translate(0 2)">{CAP[id](0, 0)}</g>
            : id === 'kaidan' ? CAP.kaidan(0, 0) : BLOCK[id](0, 0, false)}
  </svg>
)
