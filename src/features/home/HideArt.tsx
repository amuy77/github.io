import type { ReactNode } from 'react'
import type { HideId } from './hide'

/**
 * 「かくれんぼ図かん」の絵（枠は 120 × 96）: かくれる場所と、見つけたあとは、そこから出ている LaRa の三日月の耳と顔。
 * 足すとき: hide.ts の SPOTS に 1 行・ここの ART・shop3d/hideSpots.ts の HIDE_SPOTS に、同じ id で足す（無いと hide.test.ts が教えてくれる）
 */
const INK = 'rgba(58,44,30,0.42)'
const line = { stroke: INK, strokeWidth: 1.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
const thin = { fill: 'none', stroke: INK, strokeWidth: 1.3, strokeLinecap: 'round' } as const
const sand = <path d="M0 78Q30 72 60 76Q92 72 120 78V96H0Z" fill="#ecd9ae" />
const grass = <path d="M0 76Q30 70 60 74Q92 70 120 76V96H0Z" fill="#b9d694" />

/** LaRa の顔（x, y = 顔のまん中）。三日月の耳と、にっこり */
const peek = (x: number, y: number, s = 1, r = 0) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M-25 -2Q-29 -26 -16 -40Q-13 -17 0 -17Q13 -17 16 -40Q29 -26 25 -2Q18 18 0 18Q-18 18 -25 -2Z" fill="#faeee0" {...line} stroke="#5b3a26" />
    <ellipse cx="0" cy="1" rx="19" ry="15.500" fill="#fdf4e8" stroke="#5b3a26" strokeWidth="1.300" />
    <circle cx="-7.500" cy="-1" r="2.300" fill="#4a2c1c" /><circle cx="7.500" cy="-1" r="2.300" fill="#4a2c1c" /><path d="M-6 6Q0 11 6 6" fill="none" stroke="#4a2c1c" strokeWidth="1.500" strokeLinecap="round" />
    <circle cx="-13" cy="5" r="3" fill="#f7cfae" /><circle cx="13" cy="5" r="3" fill="#f7cfae" />
  </g>
)

/** back: 顔より後ろ / face: 顔 / front: 顔をかくす物 */
const ART: Record<HideId, { back?: ReactNode; face: ReactNode; front: ReactNode }> = {
  kanban: {
    back: grass, face: peek(60, 38, 1),
    front: <><path d="M38 84L44 38H76L82 84" fill="none" stroke="#8a6242" strokeWidth="4" strokeLinejoin="round" /><rect x="42" y="42" width="36" height="34" rx="3" fill="#33564a" {...line} /><path d="M49 52h22M49 60h16M49 68h20" stroke="#f3ead8" strokeWidth="2.400" strokeLinecap="round" /></>,
  },
  gacha: {
    back: grass, face: peek(84, 40, 0.9, 12),
    front: <><rect x="34" y="48" width="40" height="36" rx="5" fill="#ef8a6b" {...line} /><circle cx="54" cy="34" r="20" fill="#d8eef2" {...line} />{[[46, 40, '#f2c14e'], [57, 43, '#7fb8dc'], [65, 36, '#9ac77f'], [52, 32, '#ef8a6b']].map(([x, y, c]) => <circle key={`${x}`} cx={x} cy={y} r="5" fill={String(c)} {...line} />)}<circle cx="54" cy="62" r="6.500" fill="#fbf3df" {...line} /><path d="M50 62h8" stroke="#8a6242" strokeWidth="2.400" strokeLinecap="round" /><rect x="46" y="73" width="16" height="8" rx="2" fill="#5e4636" /></>,
  },
  taru: {
    back: sand, face: peek(62, 36, 1),
    front: <><path d="M42 46Q34 66 42 86H80Q88 66 80 46Z" fill="#b98d60" {...line} /><path d="M52 46Q47 66 52 86M70 46Q75 66 70 86M61 46V86" {...thin} /><path d="M39 55Q61 60 83 55M39 77Q61 82 83 77" fill="none" stroke="#7a736a" strokeWidth="4" strokeLinecap="round" /><ellipse cx="61" cy="46" rx="19" ry="4" fill="#e0c39a" {...line} /></>,
  },
  shigemi: {
    back: grass, face: peek(58, 36, 1),
    front: <><path d="M14 84Q8 68 22 62Q24 46 42 50Q54 40 68 50Q88 44 92 60Q110 64 106 84Z" fill="#74b06a" {...line} /><path d="M30 70q5 -6 10 0M58 62q5 -6 10 0M80 74q5 -6 10 0M48 78q5 -6 10 0" {...thin} />{[[36, 60], [74, 58], [92, 72], [62, 74], [26, 76]].map(([x, y]) => <g key={x}><circle cx={x} cy={y} r="4" fill="#ef8a6b" /><circle cx={x} cy={y} r="1.500" fill="#fff4dd" /></g>)}</>,
  },
  hako: {
    back: sand, face: peek(34, 38, 0.95, -10),
    front: <><rect x="34" y="52" width="46" height="32" rx="2" fill="#d9b27c" {...line} /><path d="M53 52h8v12h-8Z" fill="#f1e2c0" /><path d="M46 52V34H76V52" fill="#cfa46c" {...line} /><path d="M46 34L38 27M76 34L84 27" stroke="#c09660" strokeWidth="4" strokeLinecap="round" /><rect x="80" y="64" width="24" height="20" rx="2" fill="#e0bd8a" {...line} /><path d="M92 79l-6 -6a5.500 5.500 0 0 1 12 0Z" fill="#ef8a6b" {...line} /></>,
  },
  fune: {
    back: <><path d="M0 74Q30 70 60 73Q92 70 120 74V96H0Z" fill="#a8d4e0" /><path d="M66 54V10" stroke="#8a6242" strokeWidth="4" strokeLinecap="round" /><path d="M69 14Q92 24 88 44H69Z" fill="#fdf6e6" {...line} /></>, face: peek(42, 40, 0.9),
    front: <><path d="M12 52Q14 80 34 84H86Q106 78 110 50Q84 58 60 58Q34 58 12 52Z" fill="#b58a5e" {...line} /><path d="M17 64Q60 74 105 62M24 74Q60 82 97 73" {...thin} /><path d="M78 66l9 -2l2 9l-9 2Z" fill="#8a6242" {...line} /></>,
  },
  sheets: {
    back: grass, face: <g>{peek(96, 44, 0.9, 10)}<path d="M52 78v8M64 78v8" stroke="#5b3a26" strokeWidth="6" strokeLinecap="round" /><path d="M52 78v8M64 78v8" stroke="#faeee0" strokeWidth="3.400" strokeLinecap="round" /></g>,
    front: <><path d="M12 86V20M108 86V20" stroke="#8a6242" strokeWidth="4" strokeLinecap="round" /><path d="M12 24H108" stroke="#c9ae7c" strokeWidth="2" /><path d="M20 24H54V76Q46 72 37 76T20 76Z" fill="#ffffff" {...line} /><path d="M58 24H88V76Q80 72 73 76T58 76Z" fill="#fff4dd" {...line} /><path d="M58 34h30M58 48h30M58 62h30" stroke="#9fd4c7" strokeWidth="6" /><circle cx="30" cy="38" r="3.400" fill="#e9b04f" /><circle cx="44" cy="46" r="3.400" fill="#e9b04f" /><circle cx="31" cy="58" r="3.400" fill="#e9b04f" /></>,
  },
  kasa: {
    back: sand, face: peek(30, 42, 0.95, -14),
    front: <><path d="M36 84Q22 50 52 32Q88 20 100 52Q106 74 96 84Z" fill="#ef8a6b" {...line} /><path d="M66 58L52 32Q62 26 73 27Z" fill="#fff4dd" {...line} /><path d="M66 58L92 38Q100 48 102 62Z" fill="#fff4dd" {...line} /><path d="M66 58L84 84H60Z" fill="#fff4dd" {...line} /><path d="M66 58L31 62Q30 50 36 43Z" fill="#fff4dd" {...line} /><circle cx="66" cy="58" r="3.400" fill="#8a6242" /></>,
  },
  tento: {
    back: <>{grass}<path d="M60 14L104 84H16Z" fill="#4f6f68" {...line} /></>, face: peek(60, 62, 0.8),
    front: <><path d="M60 14L16 84H40Q46 64 60 14Z" fill="#fff4dd" {...line} /><path d="M60 14L104 84H80Q74 64 60 14Z" fill="#9fd4c7" {...line} /><path d="M27 66.500L46 66.500M93 66.500L74 66.500" {...thin} /><circle cx="47" cy="60" r="3" fill="#e9b04f" /><circle cx="73" cy="60" r="3" fill="#e9b04f" /><path d="M60 14V3l11 4l-11 4" fill="#ef8a6b" {...line} /></>,
  },
  suberidai: {
    back: grass, face: peek(30, 44, 0.9, -8),
    front: <><path d="M46 86V34M66 86V34" stroke="#b08d63" strokeWidth="4" strokeLinecap="round" /><path d="M46 46H66M46 58H66M46 70H66" stroke="#dcbf95" strokeWidth="3.400" strokeLinecap="round" /><rect x="42" y="30" width="30" height="6" rx="2" fill="#dcbf95" {...line} /><path d="M70 32Q84 66 108 80L104 86Q76 74 62 36Z" fill="#e9b04f" {...line} /><path d="M46 30V16H70V30" fill="none" stroke="#9fd4c7" strokeWidth="4" strokeLinejoin="round" /></>,
  },
  sunayama: {
    back: sand, face: peek(58, 44, 0.95),
    front: <><path d="M10 86Q26 78 32 62Q44 48 58 50Q74 48 84 62Q92 80 110 86Z" fill="#e2cb97" {...line} /><path d="M40 72q4 3 8 0M66 66q4 3 8 0M56 80q4 3 8 0" {...thin} /><path d="M92 74L100 50" stroke="#b58a5e" strokeWidth="3.400" strokeLinecap="round" /><path d="M88 72l9 3l-4 11l-8 -3Z" fill="#ef8a6b" {...line} /></>,
  },
  oka: {
    back: <><circle cx="98" cy="22" r="9" fill="#fbe3a8" /></>, face: peek(74, 38, 0.8, 6),
    front: <><path d="M0 86Q18 78 34 58Q52 42 74 50Q98 60 120 82V96H0Z" fill="#a5cf7f" {...line} /><path d="M22 80q5 -5 9 0M54 66q5 -5 9 0M84 78q5 -5 9 0" {...thin} /><path d="M46 50V34M46 34h12" stroke="#8a6242" strokeWidth="3" strokeLinecap="round" /><rect x="50" y="29" width="16" height="8" rx="3" fill="#e9b04f" {...line} transform="rotate(-12 58 33)" /></>,
  },
}

/** found: 見つけた（LaRa がのぞいている）。まだなら、物だけを、うすく */
export function HideArt({ id, found, className }: { id: HideId; found: boolean; className?: string }) {
  const a = ART[id]
  return (
    <svg viewBox="0 0 120 96" className={className} aria-hidden="true" focusable="false">
      <g opacity={found ? 1 : 0.38}>{a.back}</g>
      {found && a.face}
      <g opacity={found ? 1 : 0.38}>{a.front}</g>
    </svg>
  )
}
