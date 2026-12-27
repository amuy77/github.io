import type { CSSProperties, ReactNode } from 'react'
import type { RelicId } from './isle'

/**
 * 「島のたから」の絵（枠は 120 × 96）。影絵（まだ見つけていない）は、同じ絵をまっ黒にして薄く出す。
 * 足すとき: isle.ts の RELICS に 1 行・ここの ART・shop3d/relicPieces.ts の BUILD に、同じ id で足す（無いと isleArt.test.ts が教えてくれる）
 */
const INK = 'rgba(58,44,30,0.42)'
const line = { stroke: INK, strokeWidth: 1.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
const thin = { fill: 'none', stroke: INK, strokeWidth: 1.3, strokeLinecap: 'round' } as const
/** きらっ */
const spark = (x: number, y: number, r = 5) => <path d={`M${x} ${y - r}Q${x + r * 0.15} ${y - r * 0.15} ${x + r} ${y}Q${x + r * 0.15} ${y + r * 0.15} ${x} ${y + r}Q${x - r * 0.15} ${y + r * 0.15} ${x - r} ${y}Q${x - r * 0.15} ${y - r * 0.15} ${x} ${y - r}Z`} fill="#fffdf4" />
/** 足元の砂 */
const sand = <path d="M12 86Q26 77 44 80Q60 75 78 80Q96 77 108 86Q92 92 60 92Q28 92 12 86Z" fill="#ecd9ae" />

const ART: Record<RelicId, ReactNode> = {
  coin: <>
    {sand}<circle cx="60" cy="47" r="31" fill="#c9922e" {...line} /><circle cx="60" cy="47" r="25" fill="#ebbd58" {...line} /><path d="M51 38h18v18H51Z" fill="#fbf3df" {...line} />
    <path d="M60 25v7M60 62v7M38 47h7M75 47h7" stroke="#b07f24" strokeWidth="3" strokeLinecap="round" />{spark(80, 26, 7)}
  </>,
  kagi: <>
    {sand}<path d="M47 34L88 69L83 75L77 70L72 76L65 70L70 64L41 40Z" fill="#b86f45" {...line} /><circle cx="37" cy="29" r="16" fill="#b86f45" {...line} /><circle cx="37" cy="29" r="7.500" fill="#fbf3df" {...line} />
    <path d="M26 24q3 -6 9 -7" fill="none" stroke="#e2a57f" strokeWidth="3" strokeLinecap="round" /><circle cx="60" cy="49" r="2" fill="#8f5231" /><circle cx="73" cy="60" r="1.700" fill="#8f5231" />
  </>,
  tsubo: <>
    {sand}<path d="M48 22Q60 18 72 22L69 32Q92 42 88 62Q84 82 68 84H52Q36 82 32 62Q28 42 51 32Z" fill="#d1895a" {...line} /><ellipse cx="60" cy="22" rx="13" ry="4" fill="#7d4a2e" {...line} />
    <path d="M33 53q6 6 13.500 0t13.500 0t13.500 0t13.500 0" fill="none" stroke="#f3dcbf" strokeWidth="3.400" strokeLinecap="round" /><path d="M34 65Q60 72 86 65" {...thin} /><path d="M40 46q3 -6 8 -8" fill="none" stroke="#eab894" strokeWidth="4" strokeLinecap="round" />
  </>,
  biidama: <>
    {sand}<circle cx="52" cy="50" r="29" fill="#a5dbe6" {...line} /><path d="M33 62Q38 40 54 50Q70 58 71 36" fill="none" stroke="#ef8a6b" strokeWidth="8" strokeLinecap="round" /><path d="M39 69Q48 56 60 63Q70 66 76 52" fill="none" stroke="#fdf3d8" strokeWidth="5" strokeLinecap="round" />
    <ellipse cx="41" cy="33" rx="7" ry="4.500" fill="#ffffff" opacity="0.9" transform="rotate(-34 41 33)" /><circle cx="91" cy="72" r="13" fill="#b6dfa6" {...line} /><path d="M83 76q8 -10 16 -6" fill="none" stroke="#4f9a7a" strokeWidth="4" strokeLinecap="round" /><circle cx="87" cy="66" r="2.600" fill="#fff" />
  </>,
  samenoha: <>
    {sand}<path d="M60 84Q53 56 28 38Q24 26 38 24Q50 28 60 24Q70 28 82 24Q96 26 92 38Q67 56 60 84Z" fill="#fbf6e8" {...line} /><path d="M28 38Q24 26 38 24Q50 28 60 24Q70 28 82 24Q96 26 92 38Q76 32 60 40Q44 32 28 38Z" fill="#a89f93" {...line} />
    <path d="M60 46v24M50 48q2 8 5 13M70 48q-2 8 -5 13" {...thin} />
  </>,
  magatama: <>
    {sand}<path d="M46 14Q60 28 78 14" fill="none" stroke="#b0703f" strokeWidth="3.400" strokeLinecap="round" /><path d="M62 21Q84 24 82 46Q80 74 46 82Q38 83 41 77Q56 68 54 58Q38 54 40 38Q43 21 62 21Z" fill="#66b594" {...line} />
    <circle cx="61" cy="37" r="5" fill="#fbf3df" {...line} /><path d="M74 38Q76 54 63 67" fill="none" stroke="#b9e6d0" strokeWidth="4" strokeLinecap="round" />{spark(88, 26)}
  </>,
  ammonite: <>
    {sand}<circle cx="59" cy="50" r="32" fill="#b98458" {...line} /><path d="M59 18a32 32 0 1 1 -22 9q14 -9 22 -9" fill="#cf9a6b" {...line} />
    <path d="M59 50q0 -5 5 -5q8 2 7 10q-3 11 -14 10q-14 -3 -13 -17q4 -16 20 -15q19 4 18 23q-5 20 -25 20" fill="none" stroke="#7c5233" strokeWidth="3" strokeLinecap="round" />
    {Array.from({ length: 13 }, (_, i) => { const a = -1.3 + i * 0.43; return <path key={i} d={`M${59 + Math.cos(a) * 23.5} ${50 + Math.sin(a) * 23.5}L${59 + Math.cos(a + 0.1) * 30.5} ${50 + Math.sin(a + 0.1) * 30.5}`} stroke="#8d6040" strokeWidth="2.200" strokeLinecap="round" /> })}
  </>,
  compass: <>
    {sand}<circle cx="60" cy="16" r="7" fill="none" stroke="#c9922e" strokeWidth="4" /><circle cx="60" cy="53" r="31" fill="#d8a545" {...line} /><circle cx="60" cy="53" r="24.500" fill="#fdf8ea" {...line} />
    <path d="M60 32v4M60 70v4M39 53h4M77 53h4" stroke="#8a6b3a" strokeWidth="2.600" strokeLinecap="round" /><path d="M70 36L64.500 55.500L55.500 50.500Z" fill="#e0604f" {...line} /><path d="M50 70L64.500 55.500L55.500 50.500Z" fill="#6d94bd" {...line} /><circle cx="60" cy="53" r="2.600" fill="#3a322c" />
  </>,
  sunadokei: <>
    {sand}<path d="M42 20Q42 40 57 48Q42 56 42 78H78Q78 56 63 48Q78 40 78 20Z" fill="#e4f3f6" {...line} /><path d="M47 33Q51 42 60 46Q69 42 73 33Z" fill="#edc777" /><path d="M46 77Q48 63 60 61Q72 63 74 77Z" fill="#edc777" /><path d="M60 46v15" stroke="#edc777" strokeWidth="2.400" />
    <rect x="35" y="12" width="50" height="9" rx="3" fill="#a87448" {...line} /><rect x="35" y="77" width="50" height="9" rx="3" fill="#a87448" {...line} /><path d="M39 21v56M81 21v56" stroke="#8a5b36" strokeWidth="3.400" /><path d="M48 25q0 6 2 9" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
  </>,
  haniwa: <>
    {sand}<path d="M46 56Q46 84 43 86H77Q74 84 74 56Z" fill="#d1895a" {...line} /><path d="M73 60Q88 56 90 38Q91 31 85 32Q81 33 80 42Q78 50 71 50Z" fill="#d1895a" {...line} /><path d="M47 60Q36 60 32 72Q30 79 36 79Q40 78 41 72Q43 68 48 68Z" fill="#d1895a" {...line} />
    <path d="M42 34Q42 12 60 12Q78 12 78 34Q78 54 60 54Q42 54 42 34Z" fill="#dc9869" {...line} /><ellipse cx="52.500" cy="31" rx="3.400" ry="4.200" fill="#4a3022" /><ellipse cx="67.500" cy="31" rx="3.400" ry="4.200" fill="#4a3022" /><ellipse cx="60" cy="43" rx="3.800" ry="4.400" fill="#4a3022" />
    <path d="M46 68Q60 73 74 68" fill="none" stroke="#a8663f" strokeWidth="3.400" strokeLinecap="round" />
  </>,
  buriki: <>
    {sand}<path d="M14 52a6 6 0 1 1 0 12a6 6 0 1 1 0 -12M20 58h6" fill="none" stroke="#c9922e" strokeWidth="3.400" strokeLinecap="round" /><path d="M42 48L50 28Q51 26 54 26H76Q79 26 81 29L90 48Z" fill="#e8736a" {...line} /><path d="M50 46L55 33H64V46ZM68 33H75L82 46H68Z" fill="#d8eef3" {...line} />
    <path d="M26 50Q26 46 30 46H98Q106 47 107 58V68Q107 72 103 72H30Q26 72 26 68Z" fill="#d9534a" {...line} /><path d="M27 61H106" stroke="#fbf3df" strokeWidth="4" /><circle cx="102" cy="54" r="3.600" fill="#ffe08a" {...line} />
    {[44, 88].map((x) => <g key={x}><circle cx={x} cy="73" r="11.500" fill="#46403c" {...line} /><circle cx={x} cy="73" r="5" fill="#f2c14e" {...line} /></g>)}
  </>,
  takarabako: <>
    {sand}<path d="M60 40L18 8M60 40L46 4M60 40L74 4M60 40L102 8" stroke="#ffe9a8" strokeWidth="7" strokeLinecap="round" opacity="0.75" /><path d="M24 40Q24 20 42 18H78Q96 20 96 40Z" fill="#9a6b43" {...line} />
    <path d="M28 46Q34 34 44 42Q50 32 60 41Q70 32 78 42Q88 35 92 46Z" fill="#f2c14e" {...line} /><circle cx="50" cy="40" r="4" fill="#f6b7a1" {...line} /><circle cx="71" cy="40" r="4" fill="#9fd4c7" {...line} />
    <rect x="22" y="46" width="76" height="38" rx="3" fill="#a87448" {...line} /><path d="M22 58H98" {...thin} /><path d="M32 46v38M88 46v38" stroke="#f2c14e" strokeWidth="7" /><path d="M33 39Q34 26 45 19M87 39Q86 26 75 19" fill="none" stroke="#f2c14e" strokeWidth="6" />
    <rect x="52" y="44" width="16" height="18" rx="3" fill="#f2c14e" {...line} /><circle cx="60" cy="51" r="2.600" fill="#5e4636" /><path d="M60 52v5" stroke="#5e4636" strokeWidth="2.400" strokeLinecap="round" />{spark(100, 30, 6)}
  </>,
  oukan: <>
    {sand}<path d="M28 72L20 34L41 50L60 20L79 50L100 34L92 72Z" fill="#f2c14e" {...line} /><path d="M27 68H93V80Q60 86 27 80Z" fill="#e0a637" {...line} />
    {[[20, 32], [60, 17], [100, 32]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5.500" fill="#fdf3d8" {...line} />)}<circle cx="60" cy="58" r="6" fill="#e0604f" {...line} /><circle cx="42" cy="62" r="4.200" fill="#6d94bd" {...line} /><circle cx="78" cy="62" r="4.200" fill="#66b594" {...line} />
    <path d="M36 74.500h48" stroke="#fdf3d8" strokeWidth="3" strokeLinecap="round" strokeDasharray="0.1 7" />{spark(82, 27, 6)}
  </>,
  orgel: <>
    {sand}<path d="M30 50L24 18Q24 14 28 14H92Q96 14 96 18L90 50Z" fill="#8f5f70" {...line} /><path d="M36 46L31 21H89L84 46Z" fill="#d3eaf0" {...line} /><rect x="24" y="50" width="72" height="34" rx="4" fill="#a87085" {...line} /><path d="M28 50h64v8H28Z" fill="#f6c6ce" {...line} />
    <path d="M60 54Q44 46 45 36Q48 28 53 34Q56 24 60 30Q64 24 67 34Q72 28 75 36Q76 46 60 54Z" fill="#fdebdc" {...line} /><path d="M60 52V32M60 52L51 36M60 52L69 36" {...thin} />
    <path d="M96 68h8M106 63v10" stroke="#c9922e" strokeWidth="3.600" strokeLinecap="round" /><path d="M98 34q0 -9 8 -10v12" fill="none" stroke="#e08a6b" strokeWidth="2.600" strokeLinecap="round" /><ellipse cx="103" cy="37" rx="3.600" ry="2.800" fill="#e08a6b" />
    <circle cx="13" cy="30" r="3" fill="#7fb8a8" /><path d="M16 30V17q5 1 6 6" fill="none" stroke="#7fb8a8" strokeWidth="2.600" strokeLinecap="round" />
  </>,
  tamago: <>
    {sand}<path d="M60 12Q84 30 84 56Q84 84 60 84Q36 84 36 56Q36 30 60 12Z" fill="#f1e9d2" {...line} />
    {[[50, 36, 6, 5], [70, 46, 8, 7], [47, 58, 7, 8], [64, 69, 8, 6], [61, 24, 3.6, 3.2], [76, 64, 4.2, 5], [57, 48, 3, 3]].map(([x, y, a, b]) => <ellipse key={`${x}${y}`} cx={x} cy={y} rx={a} ry={b} fill="#93bd90" />)}
    <path d="M44 42q2 -9 8 -15" fill="none" stroke="#fffdf4" strokeWidth="4" strokeLinecap="round" /><path d="M24 44q-6 6 -2 14M96 44q6 6 2 14" fill="none" stroke="#e08a6b" strokeWidth="3" strokeLinecap="round" />
  </>,
}

export function IsleArt({ id, silhouette, className, style }: { id: RelicId; silhouette?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 120 96" className={className} aria-hidden style={{ ...style, ...(silhouette ? { filter: 'brightness(0)', opacity: 0.16 } : {}) }}>{ART[id]}</svg>
  )
}
