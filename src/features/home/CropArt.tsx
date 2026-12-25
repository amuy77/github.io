import type { CSSProperties, ReactNode } from 'react'
import type { CropId } from './farm'

/**
 * やさい図かんと、たねの棚の絵（枠は 120 × 96）。影絵（まだとっていない）は、同じ絵をまっ黒にして薄く出す。
 * 野菜を足すとき: farm.ts の CROPS に 1 行足して、ここの ART に同じ id で「ふつう」と「おもしろい形」を足す（無いと cropArt.test.ts が教えてくれる）
 */
const INK = 'rgba(58,44,30,0.4)'
const line = { stroke: INK, strokeWidth: 1.4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
const thin = { fill: 'none', stroke: INK, strokeWidth: 1.2, strokeLinecap: 'round' } as const
const shine = (d: string, w = 4) => <path d={d} fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth={w} strokeLinecap="round" />
const LEAF = '#6db06f', LEAF_D = '#4c9159'

/** にんじんの葉（根もとの点から、上へ） */
const fern = (x: number, y: number) => (
  <g fill="none" stroke={LEAF_D} strokeWidth="3.4" strokeLinecap="round">
    <path d={`M${x} ${y}Q${x - 3} ${y - 14} ${x - 14} ${y - 22}`} /><path d={`M${x} ${y}Q${x + 1} ${y - 16} ${x} ${y - 27}`} stroke={LEAF} /><path d={`M${x} ${y}Q${x + 4} ${y - 14} ${x + 14} ${y - 21}`} />
    <path d={`M${x - 7} ${y - 16}l-8 1M${x - 1} ${y - 17}l-6 -5M${x} ${y - 17}l6 -5M${x + 8} ${y - 15}l8 1`} strokeWidth="2.6" />
  </g>
)
/** へた（星の形の葉。トマト・いちご） */
const cap = (x: number, y: number, s = 1) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M0 -4Q3 -4 4 0Q12 -5 18 1Q11 3 8 5Q10 10 8 14Q3 11 0 6Q-3 11 -8 14Q-10 10 -8 5Q-11 3 -18 1Q-12 -5 -4 0Q-3 -4 0 -4Z" fill={LEAF_D} {...line} />
)
const seeds = (pts: readonly (readonly [number, number])[], color: string) => <g fill={color}>{pts.map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="1.5" ry="2.3" />)}</g>
/** とうもろこしのつぶ（行ごとの色） */
const kernels = (color: (row: number, col: number) => string) => (
  <g stroke="rgba(120,80,20,0.35)" strokeWidth="0.8">
    {Array.from({ length: 8 }, (_, r) => Array.from({ length: 5 }, (_, c) => {
      const w = 5.4 - Math.max(0, 2 - r) * 0.9
      return <rect key={`${r}-${c}`} x={60 + (c - 2.5) * w} y={14 + r * 7} width={w} height="7" rx="2.4" fill={color(r, c)} />
    }))}
  </g>
)
const husk = <>
  <path d="M60 90Q34 82 34 50Q34 42 38 36Q44 58 60 74Z" fill="#a9d088" {...line} />
  <path d="M60 90Q86 82 86 50Q86 42 82 36Q76 58 60 74Z" fill="#8fc06f" {...line} />
  <path d="M60 90Q50 80 52 62Q56 70 60 72Q64 70 68 62Q70 80 60 90Z" fill="#9cc97c" {...line} />
</>
/** だいこんの葉 */
const greens = (x: number, y: number) => (
  <g fill={LEAF} {...line}>
    <path d={`M${x} ${y}Q${x - 16} ${y - 6} ${x - 22} ${y - 22}Q${x - 6} ${y - 20} ${x} ${y}Z`} fill={LEAF_D} /><path d={`M${x} ${y}Q${x + 16} ${y - 6} ${x + 22} ${y - 22}Q${x + 6} ${y - 20} ${x} ${y}Z`} fill={LEAF_D} />
    <path d={`M${x} ${y}Q${x - 9} ${y - 14} ${x} ${y - 28}Q${x + 9} ${y - 14} ${x} ${y}Z`} />
  </g>
)

const ART: Record<CropId, { usual: ReactNode; odd: ReactNode }> = {
  ninjin: {
    usual: <>
      {fern(60, 34)}
      <path d="M46 36Q60 28 74 36Q77 44 70 62Q64 80 60 90Q56 80 50 62Q43 44 46 36Z" fill="#f08c4a" {...line} />
      <path d="M50 46h9M66 54h-8M53 63h7M62 72h-5" {...thin} />{shine('M52 42Q51 50 54 58')}
    </>,
    // ふたごのにんじん: 足が 2 本に分かれている
    odd: <>
      {fern(60, 32)}
      <path d="M42 36Q60 26 78 36Q82 46 78 60Q75 76 80 88Q68 84 64 66Q62 58 60 57Q58 58 56 66Q52 84 40 88Q45 76 42 60Q38 46 42 36Z" fill="#f08c4a" {...line} />
      <path d="M46 45h10M75 48h-9M47 62h6M73 64h-6" {...thin} />{shine('M48 41Q46 48 48 55')}
    </>,
  },
  piman: {
    usual: <>
      <path d="M58 24Q56 14 64 10" fill="none" stroke={LEAF_D} strokeWidth="6" strokeLinecap="round" />
      <path d="M60 24Q70 18 80 26Q90 38 84 58Q80 78 72 86Q66 88 60 83Q54 88 48 86Q40 78 36 58Q30 38 40 26Q50 18 60 24Z" fill="#4fa657" {...line} />
      <path d="M60 25Q56 50 60 82M46 26Q40 52 49 84M74 26Q80 52 71 84" {...thin} />{shine('M43 36Q39 48 42 62', 5)}
    </>,
    // まんまるピーマン
    odd: <>
      <path d="M60 24Q58 16 65 12" fill="none" stroke={LEAF_D} strokeWidth="6" strokeLinecap="round" />
      <circle cx="60" cy="55" r="33" fill="#4fa657" {...line} />
      <path d="M60 23Q55 54 60 87M44 27Q33 54 45 84M76 27Q87 54 75 84" {...thin} /><path d="M46 25Q60 33 74 25Q66 19 60 22Q54 19 46 25Z" fill={LEAF_D} {...line} />{shine('M39 40Q33 52 37 65', 5)}
    </>,
  },
  kyuri: {
    usual: <>
      <path d="M16 62Q14 50 26 46Q60 38 94 30Q106 29 107 39Q107 48 97 51Q62 62 30 72Q19 73 16 62Z" fill="#4f9a55" {...line} />
      <path d="M28 54Q62 45 98 36M30 64Q64 54 98 45" fill="none" stroke="#7fbd74" strokeWidth="2" strokeLinecap="round" />
      <g fill="#e6f2d8">{[[34, 50], [48, 60], [54, 46], [68, 54], [76, 40], [88, 47], [24, 60]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.7" />)}</g>
      <path d="M106 36l7 -4" stroke={LEAF_D} strokeWidth="4" strokeLinecap="round" /><path d="M15 61Q10 58 9 62Q8 67 15 66Z" fill="#f3cf55" {...line} />
    </>,
    // 三日月きゅうり
    odd: <>
      <path d="M78 10Q90 12 86 22Q58 30 58 52Q58 70 82 74Q91 80 82 87Q38 88 33 52Q32 16 78 10Z" fill="#4f9a55" {...line} />
      <path d="M76 17Q43 24 42 52Q43 76 78 81" fill="none" stroke="#7fbd74" strokeWidth="2.4" strokeLinecap="round" />
      <g fill="#e6f2d8">{[[60, 22], [46, 36], [52, 50], [38, 56], [50, 70], [64, 79]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.8" />)}</g>
      <path d="M85 13l7 -4" stroke={LEAF_D} strokeWidth="4" strokeLinecap="round" />
    </>,
  },
  tomato: {
    usual: <>
      <path d="M60 28Q80 20 92 38Q100 58 86 76Q74 88 60 87Q46 88 34 76Q20 58 28 38Q40 20 60 28Z" fill="#e4513f" {...line} />{shine('M35 42Q29 52 34 64', 6)}{cap(60, 27, 1.15)}
    </>,
    // ハートのトマト
    odd: <>
      <path d="M60 32Q70 15 87 21Q103 30 96 50Q87 72 60 89Q33 72 24 50Q17 30 33 21Q50 15 60 32Z" fill="#e4513f" {...line} />{shine('M33 33Q27 42 32 53', 6)}{cap(60, 30, 1)}
    </>,
  },
  ichigo: {
    usual: <>
      <path d="M60 26Q86 20 88 40Q87 64 60 89Q33 64 32 40Q34 20 60 26Z" fill="#e5484d" {...line} />
      {seeds([[46, 40], [60, 45], [74, 40], [42, 52], [53, 57], [67, 57], [78, 52], [52, 69], [60, 72], [68, 69]], '#fbe3a0')}{shine('M39 38Q37 46 41 54')}{cap(60, 25, 1.1)}
    </>,
    // まっ白いちご
    odd: <>
      <path d="M60 26Q86 20 88 40Q87 64 60 89Q33 64 32 40Q34 20 60 26Z" fill="#fff8f1" {...line} />
      {seeds([[46, 40], [60, 45], [74, 40], [42, 52], [53, 57], [67, 57], [78, 52], [52, 69], [60, 72], [68, 69]], '#e2686a')}<path d="M60 88Q50 79 43 68Q60 78 77 68Q70 79 60 88Z" fill="#fbd3cf" opacity="0.8" />{cap(60, 25, 1.1)}
    </>,
  },
  corn: {
    usual: <>
      <path d="M52 14Q48 4 40 6M58 12Q57 2 50 2M64 12Q66 2 73 4M69 15Q75 7 81 10" fill="none" stroke="#c98f4e" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M60 10Q74 12 76 38Q77 66 60 80Q43 66 44 38Q46 12 60 10Z" fill="#f0c747" {...line} />{kernels((r, c) => ((r + c) % 2 ? '#f7d862' : '#f3cd4c'))}{husk}
    </>,
    // にじいろとうもろこし
    odd: <>
      <path d="M52 14Q48 4 40 6M58 12Q57 2 50 2M64 12Q66 2 73 4M69 15Q75 7 81 10" fill="none" stroke="#c98f4e" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M60 10Q74 12 76 38Q77 66 60 80Q43 66 44 38Q46 12 60 10Z" fill="#f0c747" {...line} />{kernels((r, c) => ['#ef8a8a', '#f5b26b', '#f7de6d', '#9ed08a', '#86c5e4', '#a99be0'][(r + c) % 6])}{husk}
    </>,
  },
  imo: {
    usual: <>
      <path d="M12 54Q18 47 26 45Q42 24 68 28Q90 32 98 47Q106 48 110 54Q102 58 97 58Q86 78 58 78Q36 77 27 60Q20 58 12 54Z" fill="#96506f" {...line} />
      <path d="M40 40q7 -3 12 -2M70 40q8 1 12 5M46 66q8 3 14 2M78 62q6 -2 9 -6" {...thin} stroke="rgba(60,20,45,0.45)" />{shine('M36 50Q42 40 54 37')}
    </>,
    // ひょうたんいも: まん中がくびれている
    odd: <>
      <path d="M60 6Q64 10 63 15Q78 18 78 32Q78 42 70 47Q86 53 87 68Q86 90 60 90Q34 90 33 68Q34 53 50 47Q42 42 42 32Q42 18 57 15Q56 10 60 6Z" fill="#96506f" {...line} />
      <path d="M50 28q5 -4 9 -4M69 36q-4 5 -8 6M44 66q3 -8 9 -10M76 72q-4 8 -11 9" {...thin} stroke="rgba(60,20,45,0.45)" />{shine('M41 70Q41 78 48 82')}
    </>,
  },
  daikon: {
    usual: <>
      {greens(60, 32)}
      <path d="M43 34Q60 26 77 34Q82 52 76 68Q70 82 60 92Q50 82 44 68Q38 52 43 34Z" fill="#fdfaf2" {...line} /><path d="M43 34Q60 26 77 34Q78.500 39 79 44Q60 49 41 44Q41.500 39 43 34Z" fill="#d9ebc0" />
      <path d="M46 56h9M74 62h-8M52 74h6" {...thin} />
    </>,
    // 足のあるだいこん: 走りだしそうな 2 本の足
    odd: <>
      {greens(60, 28)}
      <path d="M42 30Q60 22 78 30Q82 42 78 52Q82 64 95 70Q101 75 94 79Q74 78 64 62Q58 72 46 84Q38 92 34 85Q34 78 42 66Q43 58 42 52Q38 42 42 30Z" fill="#fdfaf2" {...line} /><path d="M42 30Q60 22 78 30Q79.500 35 80 40Q60 45 40 40Q40.500 35 42 30Z" fill="#d9ebc0" />
      <path d="M47 50h7M73 48h-6" {...thin} />
    </>,
  },
}

/** やさいの絵。odd: おもしろい形。silhouette: 影絵。名前はとなりに文字で出す（ここでは aria-hidden） */
export function CropArt({ id, odd = false, silhouette = false, className, style }: { id: CropId; odd?: boolean; silhouette?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 120 96" aria-hidden className={className} data-crop={id} data-odd={odd || undefined} data-silhouette={silhouette || undefined}
      style={{ ...(silhouette ? { filter: 'brightness(0)', opacity: 0.22 } : null), ...style }}>
      {ART[id]?.[odd ? 'odd' : 'usual'] ?? null}
    </svg>
  )
}
