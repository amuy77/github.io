import type { CSSProperties, ReactNode } from 'react'

/**
 * カタログの品の絵（features/home/shells.ts の ITEMS と同じ id）。枠は 120 × 96。
 * 品を足すとき: shells.ts の ITEMS と CATALOG_ORDER に足して、ここに同じ id で絵を足す（無いと shopArt.test.ts が教えてくれる）。
 * 3D の姿は shop3d/shopScene.ts の buildDecor / FLOAT_LOOKS
 */
const K = { mint: '#8fcdb8', mintD: '#5fa892', cream: '#f8f1e3', mustard: '#e8b548', coral: '#e2664f', tomato: '#d94a38', wood: '#b0844f', woodD: '#6a4630', sea: '#5a9d9a', seaL: '#a9d3d0', sand: '#e6cc9e', sandD: '#cfae78', white: '#ffffff', ink: '#3b2f2a', yellow: '#f3d24e', orange: '#ee8a3a', rock: '#8d8a84', night: '#2f4a5c' }
const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const
/** 水面のさざ波（うきや舟の足元） */
const ripples = (y: number, x0 = 26, n = 4) => <path d={`M${x0} ${y}q8.5 -5 17 0${'t17 0'.repeat(n - 1)}`} stroke={K.sea} strokeWidth="3" {...line} />
/** うきの絵: 水面から出ているところ + 水の輪 */
const floatArt = (body: ReactNode) => (<>
  <ellipse cx="60" cy="74" rx="34" ry="7" fill={K.seaL} />
  {body}
  {ripples(80, 28, 4)}
</>)

const ART: Record<string, () => ReactNode> = {
  'float-hyuganatsu': () => floatArt(<>
    <path d="M60 22v-9" stroke={K.woodD} strokeWidth="3" {...line} />
    <path d="M61 15c6-7 15-6 17-3-5 6-12 6-17 3z" fill={K.mintD} />
    <circle cx="60" cy="47" r="26" fill={K.yellow} />
    <path d="M36.5 58a26 26 0 0 0 47 0z" fill={K.white} />
    <path d="M45 34c4-5 9-7 14-7" stroke={K.white} strokeWidth="3.5" opacity="0.7" {...line} />
    {[[52, 44], [66, 38], [70, 50], [56, 54]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.3" fill="#d9b632" />)}
  </>),
  'float-duck': () => floatArt(<>
    <ellipse cx="62" cy="58" rx="30" ry="18" fill={K.yellow} />
    <path d="M84 50c8-4 12-10 12-15-7 1-13 5-16 10z" fill={K.yellow} />
    <circle cx="42" cy="36" r="16" fill={K.yellow} />
    <path d="M28 36c-7-1-11 2-12 5 5 2 10 1 13-1z" fill={K.orange} />
    <circle cx="38" cy="32" r="2.6" fill={K.ink} />
    <path d="M56 58c6 6 16 6 22 0" stroke="#d9b632" strokeWidth="3" {...line} />
  </>),
  'float-star': () => floatArt(<>
    <path d="M60 14l9.4 19 21 3-15.200 14.8 3.600 20.900-18.800-9.900-18.800 9.900 3.600-20.900-15.200-14.800 21-3z" fill={K.yellow} stroke="#d9b632" strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M52 34l4-8" stroke={K.white} strokeWidth="3.5" opacity="0.8" {...line} />
    <circle cx="53" cy="46" r="2.4" fill={K.ink} /><circle cx="67" cy="46" r="2.4" fill={K.ink} />
    <path d="M55 54q5 4 10 0" stroke={K.ink} strokeWidth="2.4" {...line} />
  </>),
  'float-moon': () => floatArt(<>
    <path d="M72 12a31 31 0 1 0 0 60 25 25 0 0 1 0-60z" fill={K.mustard} stroke="#cf9a2c" strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M48 26c-4 4-6 9-6 15" stroke={K.white} strokeWidth="3.5" opacity="0.75" {...line} />
  </>),
  ring: () => (<>
    <ellipse cx="60" cy="84" rx="34" ry="5" fill={K.sandD} opacity="0.5" />
    <circle cx="60" cy="46" r="27" fill="none" stroke={K.white} strokeWidth="17" />
    <circle cx="60" cy="46" r="27" fill="none" stroke={K.coral} strokeWidth="17" strokeDasharray="28.3 28.3" transform="rotate(-20 60 46)" />
    <circle cx="60" cy="46" r="35.5" fill="none" stroke={K.ink} strokeWidth="1.5" opacity="0.25" />
    <circle cx="60" cy="46" r="18.5" fill="none" stroke={K.ink} strokeWidth="1.5" opacity="0.25" />
  </>),
  castle: () => (<>
    <ellipse cx="60" cy="84" rx="46" ry="7" fill={K.sandD} opacity="0.55" />
    <path d="M18 84l8-34h68l8 34z" fill={K.sand} />
    <path d="M30 50V32h6v5h5v-5h6v18zM73 50V32h6v5h5v-5h6v18z" fill={K.sand} />
    <path d="M47 50V20h7v6h6v-6h6v6h7v24z" fill="#efd9af" />
    <path d="M53 84V66a7 7 0 0 1 14 0v18z" fill={K.sandD} />
    <path d="M60 20V6" stroke={K.woodD} strokeWidth="2.5" {...line} />
    <path d="M61 6l14 5-14 5z" fill={K.coral} />
    <rect x="35" y="40" width="5" height="6" rx="1" fill={K.sandD} /><rect x="80" y="40" width="5" height="6" rx="1" fill={K.sandD} />
    <rect x="57" y="34" width="6" height="8" rx="2" fill={K.sandD} />
  </>),
  buoy: () => (<>
    <ellipse cx="60" cy="74" rx="36" ry="7" fill={K.seaL} />
    <path d="M44 72l8-36h16l8 36z" fill={K.tomato} />
    <path d="M47.600 56h24.800l2.700 12H44.900z" fill={K.white} />
    <rect x="55" y="24" width="10" height="12" rx="2" fill={K.ink} opacity="0.8" />
    <circle cx="60" cy="18" r="7" fill={K.yellow} stroke="#d9b632" strokeWidth="2" />
    <path d="M60 5v-3M47 10l-2.500-2M73 10l2.500-2" stroke={K.yellow} strokeWidth="2.5" {...line} />
    {ripples(80, 28, 4)}
  </>),
  deckchair: () => (<>
    <ellipse cx="60" cy="86" rx="44" ry="5" fill={K.sandD} opacity="0.5" />
    <path d="M22 84l62-56M40 84L98 40M30 30l62 54" stroke={K.wood} strokeWidth="5" {...line} />
    <path d="M35 28L74 62q9 7 21 3" stroke={K.cream} strokeWidth="12" {...line} />
    <path d="M35 28L74 62q9 7 21 3" stroke={K.mint} strokeWidth="12" strokeDasharray="8 10" fill="none" strokeLinejoin="round" />
  </>),
  flag: () => (<>
    <ellipse cx="38" cy="88" rx="16" ry="4" fill={K.woodD} opacity="0.25" />
    <path d="M38 88V8" stroke={K.woodD} strokeWidth="4.5" {...line} />
    <circle cx="38" cy="7" r="4" fill={K.mustard} />
    <path d="M40 14h58l-14 16 14 16H40z" fill={K.mint} stroke={K.mintD} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M66 20a10.500 10.500 0 1 0 0 20 8.500 8.500 0 0 1 0-20z" fill={K.mustard} />
  </>),
  campfire: () => (<>
    <ellipse cx="60" cy="82" rx="40" ry="8" fill={K.sandD} opacity="0.55" />
    <path d="M60 12c14 16 22 26 22 40a22 22 0 0 1-44 0c0-9 5-15 9-22 2 6 4 8 7 9-2-10 1-18 6-27z" fill={K.orange} />
    <path d="M60 36c8 9 12 14 12 21a12 12 0 0 1-24 0c0-5 3-9 6-12 1 3 2 4 4 5-1-5 0-10 2-14z" fill={K.yellow} />
    <path d="M30 80l56-14M34 66l56 14" stroke={K.woodD} strokeWidth="8" {...line} />
    <path d="M30 80l56-14M34 66l56 14" stroke={K.wood} strokeWidth="4" {...line} />
    {[[24, 84], [42, 88], [62, 89], [82, 87], [97, 82]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx="7" ry="4.500" fill={K.rock} />)}
  </>),
  lights: () => (<>
    <path d="M16 90V22M104 90V22" stroke={K.woodD} strokeWidth="5" {...line} />
    <path d="M16 26q44 34 88 0" stroke={K.ink} strokeWidth="1.800" {...line} />
    {[[28, 35.500], [44, 41.800], [60, 43.800], [76, 41.800], [92, 35.500]].map(([x, y], i) => (<g key={x}>
      <circle cx={x} cy={y + 7} r="9" fill={K.yellow} opacity="0.3" />
      <rect x={x - 2} y={y} width="4" height="4" fill={K.ink} />
      <circle cx={x} cy={y + 7.500} r="5" fill={i % 2 ? K.cream : K.yellow} stroke="#d9b632" strokeWidth="1.2" />
    </g>))}
    <path d="M8 90h104" stroke={K.wood} strokeWidth="6" {...line} />
  </>),
  boat: () => (<>
    <ellipse cx="60" cy="74" rx="50" ry="8" fill={K.seaL} />
    <path d="M10 48h100c-3 16-12 26-26 26H34C21 74 13 64 10 48z" fill={K.mint} />
    <path d="M11.500 54h97c-.6 2.700-1.500 5.300-2.600 7.700H14c-1-2.400-1.900-5-2.500-7.700z" fill={K.white} />
    <path d="M10 48h100" stroke={K.woodD} strokeWidth="4" {...line} />
    <path d="M40 48v-8h40v8" fill="none" stroke={K.wood} strokeWidth="4" strokeLinejoin="round" />
    <path d="M86 44L104 20" stroke={K.wood} strokeWidth="3.500" {...line} />
    <ellipse cx="106" cy="17" rx="4" ry="7" fill={K.wood} transform="rotate(38 106 17)" />
    {ripples(82, 20, 5)}
  </>),
  lighthouse: () => (<>
    <path d="M60 22L4 8v28z" fill={K.yellow} opacity="0.28" /><path d="M60 22l56-14v28z" fill={K.yellow} opacity="0.28" />
    <path d="M22 90c4-10 14-14 24-13 4-5 12-6 17-3 8-2 18 0 23 6 6 1 10 5 12 10z" fill={K.rock} />
    <path d="M48 80l5-46h14l5 46z" fill={K.white} />
    <path d="M51.200 50h17.600l1.300 12H49.900z" fill={K.coral} />
    <path d="M52.500 38h15l.400 4H52.100z" fill={K.coral} />
    <rect x="46" y="30" width="28" height="5" rx="1.500" fill={K.ink} opacity="0.85" />
    <rect x="52" y="15" width="16" height="15" fill={K.yellow} stroke={K.ink} strokeWidth="2" />
    <path d="M49 15l11-10 11 10z" fill={K.coral} />
    <rect x="57" y="68" width="6" height="12" rx="3" fill={K.ink} opacity="0.7" />
  </>),
}

/** カタログの品の絵。知らない id は、からっぽの枠 */
export function ItemArt({ id, className, style }: { id: string; className?: string; style?: CSSProperties }) {
  return <svg viewBox="0 0 120 96" aria-hidden className={className} style={style} data-item={id}>{ART[id]?.()}</svg>
}
