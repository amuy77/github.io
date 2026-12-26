import type { CSSProperties, ReactNode } from 'react'
import type { ThingId } from './scope'

/**
 * 「見つけたもの」の絵（枠は 120 × 96）。影絵（まだ見つけていない）は、同じ絵をまっ黒にして薄く出す。
 * 足すとき: scope.ts の THINGS に 1 行・ここの ART・shop3d/scopePieces.ts の BUILD に、同じ id で足す（無いと scopeArt.test.ts が教えてくれる）
 */
const INK = 'rgba(58,44,30,0.4)'
const line = { stroke: INK, strokeWidth: 1.4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
const thin = { fill: 'none', stroke: INK, strokeWidth: 1.2, strokeLinecap: 'round' } as const
const eye = (x: number, y: number, r = 1.9) => <circle cx={x} cy={y} r={r} fill="#3b2f2a" />
/** なみ（下のほうの、水の線） */
const waves = (y = 80, color = '#7cc3cf') => <path d={`M14 ${y}q6 -5 12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0`} fill="none" stroke={color} strokeWidth="3.4" strokeLinecap="round" />
const gull = (x: number, y: number, s = 1, color = '#6f7f8c') => <path d={`M${x - 7 * s} ${y - 3 * s}q${3.5 * s} ${-4 * s} ${7 * s} ${3 * s}q${3.5 * s} ${-7 * s} ${7 * s} ${-3 * s}`} fill="none" stroke={color} strokeWidth={2 * s} strokeLinecap="round" strokeLinejoin="round" />
const puff = (x: number, y: number, s = 1) => <path transform={`translate(${x} ${y}) scale(${s})`} d="M-15 6a7 7 0 0 1 2 -13a9 9 0 0 1 17 -2a8 8 0 0 1 11 9a5 5 0 0 1 -2 6Z" fill="#ffffff" {...line} />
const petals = (cx: number, cy: number, r: number, n: number) => Array.from({ length: n }, (_, i) => i)
  .map((i) => { const a = (i / n) * Math.PI * 2; return <circle key={i} cx={cx + Math.cos(a) * r} cy={cy + Math.sin(a) * r} r="1.6" fill="#fff6dc" /> })
/** ちいさな船の体 */
const boat = (x: number, y: number, w: number, h: number, color: string) => <path d={`M${x} ${y}h${w}q-2 ${h * 0.6} -${h * 0.9} ${h}h-${w - h * 1.5}q-${h * 0.5} -${h * 0.4} -${h * 0.6} -${h}Z`} fill={color} {...line} />

const ART: Record<ThingId, ReactNode> = {
  kujira: <>
    <path d="M52 34Q50 18 40 16M52 34Q52 14 52 12M52 34Q54 18 64 16" fill="none" stroke="#8fcfe0" strokeWidth="4" strokeLinecap="round" />
    <path d="M20 66Q22 38 54 38Q82 38 90 58Q98 54 98 44Q92 40 92 32Q100 32 102 40Q106 32 114 34Q113 43 105 46Q106 66 90 76H34Q21 76 20 66Z" fill="#5b86ad" {...line} />
    <path d="M21 66Q36 72 50 70Q66 68 74 76H34Q22 76 21 66Z" fill="#e6eff4" /><path d="M56 66q8 8 16 4q-2 -7 -10 -9Z" fill="#4a7299" {...line} />
    {eye(33, 58)}<path d="M24 64q8 4 14 1" {...thin} />{waves(82)}
  </>,
  iruka: <>
    <path d="M22 66Q18 34 52 22Q58 12 66 10Q66 18 66 22Q92 28 100 56Q110 54 114 62Q106 66 100 64Q98 72 90 74Q90 64 94 58Q84 42 64 42Q44 42 34 62Q30 70 22 66Z" fill="#86a9c4" {...line} />
    <path d="M24 64Q26 46 46 40Q66 34 82 46Q72 40 60 42Q42 44 33 62Q28 68 24 64Z" fill="#e6eff4" /><path d="M52 40q0 10 8 14q3 -8 0 -14Z" fill="#7798b4" {...line} />
    {eye(35, 45)}<path d="M23 60q6 0 9 -5" {...thin} />{waves(84)}
  </>,
  gyosen: <>
    {gull(24, 22)}{gull(42, 13, 0.8)}{gull(98, 20, 0.9)}
    <path d="M66 58V18" stroke="#b08d63" strokeWidth="3" strokeLinecap="round" /><path d="M67 18l16 5l-16 5Z" fill="#d9604c" {...line} /><path d="M67 30l13 4l-13 4Z" fill="#e9b04f" {...line} />
    <rect x="34" y="40" width="24" height="20" rx="2" fill="#ffffff" {...line} /><rect x="32" y="36" width="28" height="5" rx="2" fill="#3c5a7d" {...line} /><rect x="38" y="45" width="16" height="7" rx="1.5" fill="#8fc4d6" {...line} />
    <path d="M14 58h92q-4 14 -14 20H30Q18 74 14 58Z" fill="#ffffff" {...line} /><path d="M16 63h88l-2 5H18Z" fill="#3c5a7d" />{waves(84)}
  </>,
  yotto: <>
    <path d="M58 72V12" stroke="#b08d63" strokeWidth="3" strokeLinecap="round" /><path d="M55 14V62H22Q46 44 55 14Z" fill="#ffffff" {...line} /><path d="M62 22V64H92Q72 50 62 22Z" fill="#f08a6b" {...line} />
    <path d="M37 53h18v-5H42Z" fill="#9fd4c7" /><path d="M58 12l-9 3.500l9 3Z" fill="#e9b04f" {...line} /><path d="M20 68h78q-6 12 -16 13H34Q24 80 20 68Z" fill="#ffffff" {...line} /><path d="M22 71h73l-2 4H24Z" fill="#f08a6b" />{waves(86)}
  </>,
  surfer: <>
    <path d="M8 80Q12 30 56 24Q90 20 98 44Q86 36 74 44Q62 54 78 70Q92 80 112 80Z" fill="#79c3cd" {...line} /><path d="M56 24Q90 20 98 44Q86 36 74 44Q70 34 56 24Z" fill="#f3fbfb" {...line} />
    <path d="M22 72Q34 50 50 44M36 76Q44 62 58 58" fill="none" stroke="#bfe6ea" strokeWidth="3" strokeLinecap="round" />
    <path d="M36 76Q58 80 84 70Q82 78 66 81Q46 84 36 76Z" fill="#e9b04f" {...line} /><path d="M56 74l2 -13l8 1l5 10" fill="none" stroke="#3c5a7d" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M61 62L64 50" stroke="#f08a6b" strokeWidth="9" strokeLinecap="round" /><path d="M62 52L48 54M66 51L79 48" stroke="#f0c7a4" strokeWidth="4" strokeLinecap="round" /><circle cx="66" cy="41" r="6" fill="#f0c7a4" {...line} /><path d="M60 41a6 6 0 0 1 12 -2q-6 1 -12 2Z" fill="#5e4636" />
  </>,
  kikyu: <>
    <path d="M60 8C80 8 92 22 92 38C92 54 74 64 68 72H52C46 64 28 54 28 38C28 22 40 8 60 8Z" fill="#fff4dd" {...line} />
    <path d="M60 8C46 14 40 26 40 38C40 54 52 64 55 72H52C46 64 28 54 28 38C28 22 40 8 60 8Z" fill="#f08a6b" /><path d="M60 8C74 14 80 26 80 38C80 54 68 64 65 72H68C74 64 92 54 92 38C92 22 80 8 60 8Z" fill="#9fd4c7" /><path d="M60 8C54 16 52 26 52 38C52 54 56 64 57.500 72H62.500C64 64 68 54 68 38C68 26 66 16 60 8Z" fill="#e9b04f" />
    <path d="M60 8C80 8 92 22 92 38C92 54 74 64 68 72H52C46 64 28 54 28 38C28 22 40 8 60 8Z" fill="none" {...line} /><path d="M53 73l1 7M67 73l-1 7" {...thin} /><path d="M52 80h16l-2 11H54Z" fill="#c79a62" {...line} />
  </>,
  softkumo: <>
    <path d="M24 84a10 10 0 0 1 2 -19a10 10 0 0 1 8 -14a10 10 0 0 1 8 -14a9 9 0 0 1 8 -12Q54 14 66 8Q66 16 70 22a9 9 0 0 1 6 13a10 10 0 0 1 9 14a10 10 0 0 1 9 16a10 10 0 0 1 2 19Z" fill="#ffffff" {...line} />
    <path d="M36 66Q58 78 84 62M42 50Q60 60 78 46M50 36Q60 42 70 32M57 24q6 2 9 -4" fill="none" stroke="#cfdde4" strokeWidth="3" strokeLinecap="round" />
  </>,
  niji: <>
    {(['#f08a7a', '#f6b66a', '#f7e07a', '#93d39a', '#86b8e6'] as const).map((c, i) => <path key={c} d={`M${16 + i * 5} 76a${44 - i * 5} ${50 - i * 5} 0 0 1 ${88 - i * 10} 0`} fill="none" stroke={c} strokeWidth="5.400" />)}
    {puff(26, 76, 0.95)}{puff(94, 76, 0.95)}
  </>,
  tobiuo: <>
    <path d="M52 46Q34 20 12 18Q16 40 46 56Z" fill="#bfe0ee" {...line} /><path d="M12 18L46 54M20 18L48 50M13 27L44 56" {...thin} />
    <path d="M100 40Q94 32 78 38Q54 44 36 62L22 60Q26 68 26 78Q36 74 42 68Q66 66 84 54Q98 50 100 40Z" fill="#6d9cc4" {...line} /><path d="M98 46Q84 52 72 52Q52 58 42 68Q66 66 84 54Q96 51 98 46Z" fill="#e6eff4" />
    <path d="M70 50Q62 66 48 76Q46 62 60 50Z" fill="#d3ebf4" {...line} />{eye(88, 43)}<path d="M96 45q-4 1 -6 0" {...thin} />{waves(86)}
  </>,
  umigame: <>
    <path d="M84 50Q88 36 100 36Q112 38 110 48Q108 58 92 60Z" fill="#a9b27a" {...line} /><path d="M70 66Q86 74 80 88Q66 86 58 70Z" fill="#a9b27a" {...line} /><path d="M30 64Q14 66 10 78Q24 82 40 70Z" fill="#a9b27a" {...line} />
    <path d="M20 62Q24 30 56 28Q86 30 92 60Q74 70 54 70Q32 70 20 62Z" fill="#8a7a4a" {...line} /><path d="M46 36h18l6 13l-8 12H46l-8 -12Z" fill="#6f6139" {...line} /><path d="M38 49H24M70 49h16M46 61l-4 8M62 61l5 7M46 36l-6 -4M64 36l5 -4" {...thin} />
    {eye(101, 45)}<path d="M109 50q-5 3 -9 1" {...thin} />
  </>,
  wataridori: <>{[[92, 20, 1.15], [74, 32, 1.05], [76, 50, 1.05], [56, 42, 0.95], [58, 66, 0.95], [38, 52, 0.85], [40, 80, 0.85], [20, 62, 0.75]].map(([x, y, s], i) => <g key={i}>{gull(x, y, s, '#6d6357')}<ellipse cx={x + 1} cy={y + 1} rx={4 * s} ry={2 * s} fill="#8d8478" /></g>)}</>,
  ferry: <>
    <rect x="30" y="20" width="11" height="18" rx="2" fill="#3c5a7d" {...line} /><path d="M30 26h11" stroke="#f08a6b" strokeWidth="5" /><rect x="24" y="36" width="60" height="11" rx="2" fill="#ffffff" {...line} /><rect x="70" y="28" width="18" height="10" rx="2" fill="#ffffff" {...line} /><rect x="74" y="31" width="12" height="4" rx="1" fill="#ffd98a" />
    <rect x="18" y="46" width="76" height="12" rx="2" fill="#ffffff" {...line} /><path d="M8 57h106q-4 16 -14 22H18Q9 74 8 57Z" fill="#ffffff" {...line} /><path d="M9.500 66h102l-4 6H12Z" fill="#3c5a7d" />
    {[24, 33, 42, 51, 60, 69, 78, 86].map((x) => <rect key={x} x={x} y="50" width="5" height="4.500" rx="1" fill="#ffd98a" stroke={INK} strokeWidth="0.8" />)}{[29, 38, 47, 56, 65, 74].map((x) => <rect key={x} x={x} y="39" width="5" height="4.500" rx="1" fill="#ffd98a" stroke={INK} strokeWidth="0.8" />)}{waves(85)}
  </>,
  toudai: <>
    <path d="M54 26L10 12V38Z" fill="#ffe9b0" opacity="0.85" /><path d="M66 26L110 12V38Z" fill="#ffe9b0" opacity="0.85" />
    <path d="M52 34h16l5 44H47Z" fill="#ffffff" {...line} /><path d="M50.500 48h19l1.400 12H49Z" fill="#d9604c" /><rect x="48" y="31" width="24" height="4.500" rx="1.5" fill="#c9ced1" {...line} /><rect x="53" y="20" width="14" height="11" rx="1.5" fill="#ffd98a" {...line} /><path d="M50 20Q60 8 70 20Z" fill="#d9604c" {...line} />
    <path d="M57 78v-8a3 3 0 0 1 6 0v8Z" fill="#b08d63" {...line} /><path d="M24 86Q26 74 40 76Q48 70 60 74Q76 70 82 77Q94 76 96 86Z" fill="#9a8f83" {...line} />{waves(90)}
  </>,
  ikatsuri: <>
    <ellipse cx="60" cy="34" rx="50" ry="22" fill="#ffeeb8" opacity="0.6" /><path d="M24 58V30M96 58V30M22 32Q60 40 98 32" fill="none" stroke="#b08d63" strokeWidth="2.6" strokeLinecap="round" />
    {[30, 42, 54, 66, 78, 90].map((x, i) => <circle key={x} cx={x} cy={38 + [0, 1.500, 2.400, 2.400, 1.500, 0][i]} r="4.600" fill="#fff6d6" stroke="#e9b04f" strokeWidth="1.4" />)}
    <rect x="34" y="48" width="20" height="13" rx="2" fill="#ffffff" {...line} /><rect x="38" y="51" width="8" height="5" rx="1" fill="#ffd98a" {...line} />{boat(14, 60, 94, 18, '#ffffff')}<path d="M16 64h88l-2 4H18Z" fill="#3c5a7d" />{waves(86)}
  </>,
  tsuki: <>
    {petals(60, 30, 26, 9)}<circle cx="60" cy="30" r="19" fill="#ffeebb" {...line} /><circle cx="54" cy="25" r="3.600" fill="#f0dca0" /><circle cx="67" cy="34" r="4.800" fill="#f0dca0" /><circle cx="60" cy="41" r="2.400" fill="#f0dca0" />
    {[[60, 60, 13], [58, 67, 17], [62, 74, 21], [59, 81, 25], [61, 88, 29]].map(([x, y, w]) => <path key={y} d={`M${x - w} ${y}h${w * 2}`} stroke="#f7dc8c" strokeWidth="3.600" strokeLinecap="round" />)}
  </>,
}

export function ScopeArt({ id, silhouette, className, style }: { id: ThingId; silhouette?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 120 96" className={className} aria-hidden style={{ ...style, ...(silhouette ? { filter: 'brightness(0)', opacity: 0.16 } : {}) }}>{ART[id]}</svg>
  )
}
