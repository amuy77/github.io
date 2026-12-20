import type { CSSProperties, ReactNode } from 'react'

/**
 * カタログの品の絵（features/home/shells.ts の ITEMS と同じ id）。枠は 120 × 96。
 * 品を足すとき: shells.ts の ITEMS と、並ぶ順（島とつりは CATALOG_ORDER、お店の中は ROOM_ORDER）に足して、ここに同じ id で絵を足す（無いと shopArt.test.ts が教えてくれる）。
 * 3D の姿は shop3d/shopScene.ts の buildDecor / FLOAT_LOOKS、お店の中のものは shop3d/roomPieces.ts
 */
const K = { mint: '#8fcdb8', mintD: '#5fa892', cream: '#f8f1e3', mustard: '#e8b548', coral: '#e2664f', tomato: '#d94a38', wood: '#b0844f', woodD: '#6a4630', sea: '#5a9d9a', seaL: '#a9d3d0', sand: '#e6cc9e', sandD: '#cfae78', white: '#ffffff', ink: '#3b2f2a', yellow: '#f3d24e', orange: '#ee8a3a', rock: '#8d8a84', night: '#2f4a5c', woodL: '#c99a62', leaf: '#2f7d5b', terra: '#c9714d', terraL: '#d98560', coralD: '#b94e3a', whale: '#6fa9d6', whaleD: '#5a93c2' }
const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const
/** 水面のさざ波（うきや舟の足元） */
const ripples = (y: number, x0 = 26, n = 4) => <path d={`M${x0} ${y}q8.5 -5 17 0${'t17 0'.repeat(n - 1)}`} stroke={K.sea} strokeWidth="3" {...line} />
/** うきの絵: 水面から出ているところ + 水の輪 */
const floatArt = (body: ReactNode) => (<>
  <ellipse cx="60" cy="74" rx="34" ry="7" fill={K.seaL} />
  {body}
  {ripples(80, 28, 4)}
</>)

/** 床に落ちる影（家具の足元） */
const floorShade = (cx: number, rx: number) => <ellipse cx={cx} cy="88" rx={rx} ry="5" fill={K.sandD} opacity="0.5" />
/** かべ紙の絵: かべの見本（板の線）と、下に巾木と床 */
const wallArt = (bg: string, seam: string, body: ReactNode) => (<>
  <rect x="12" y="8" width="96" height="64" fill={bg} />
  {body}
  {[28, 44, 60, 76, 92].map((x) => <path key={x} d={`M${x} 8v64`} stroke={seam} strokeWidth="1.500" />)}
  <rect x="12" y="72" width="96" height="6" fill={K.wood} />
  <rect x="12" y="78" width="96" height="10" fill={K.sand} />
  <rect x="12" y="8" width="96" height="80" rx="4" fill="none" stroke={K.ink} strokeWidth="1.500" opacity="0.25" />
</>)
/** ゆかの絵: 80 × 80 の柄を、ななめ上から見たひし形に */
const floorArt = (body: ReactNode) => (<>
  <g transform="translate(60 12) scale(0.9 0.52) rotate(45)">{body}<rect x="0" y="0" width="80" height="80" fill="none" stroke={K.ink} strokeWidth="2" opacity="0.3" /></g>
</>)
/** ラグの絵: 上から見た、まるいラグ（少しつぶして、床に敷いてあるように） */
const rugArt = (body: ReactNode) => (<>
  <ellipse cx="60" cy="54" rx="48" ry="37" fill={K.sandD} opacity="0.4" />
  {body}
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

  // ---------- お店の中: 家具 ----------
  sidetable: () => (<>
    {floorShade(60, 30)}
    <path d="M44 56l-6 31M76 56l6 31M60 58v29" stroke={K.woodD} strokeWidth="4" {...line} />
    <ellipse cx="60" cy="55" rx="31" ry="8" fill={K.wood} />
    <ellipse cx="60" cy="52" rx="31" ry="8" fill={K.woodL} />
    <path d="M53 51V38h14v13a7 3 0 0 1-14 0z" fill={K.mint} />
    <path d="M60 38V24" stroke={K.mintD} strokeWidth="2.5" {...line} />
    <path d="M60 32c5-5 10-5 13-3-3 5-8 5-13 3z" fill={K.mintD} />
    {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="60" cy="11" rx="4.5" ry="7" fill={K.coral} transform={`rotate(${a} 60 18)`} />)}
    <circle cx="60" cy="18" r="3" fill={K.yellow} />
  </>),
  plant: () => (<>
    {floorShade(60, 24)}
    <path d="M60 60V18" stroke={K.woodD} strokeWidth="3.5" {...line} />
    {[[45, 46, -48], [75, 42, 46], [47, 27, -30], [73, 23, 32], [60, 12, 0]].map(([x, y, r]) => (
      <g key={`${x}${y}`} transform={`rotate(${r} ${x} ${y})`}><ellipse cx={x} cy={y} rx="7.5" ry="13" fill={K.leaf} /><path d={`M${x} ${y - 9}v18`} stroke={K.mintD} strokeWidth="1.5" {...line} /></g>
    ))}
    <path d="M45 64h30l-4 24H49z" fill={K.terra} />
    <rect x="42" y="58" width="36" height="8" rx="2.5" fill={K.terraL} />
  </>),
  cushion: () => (<>
    {floorShade(60, 42)}
    <path d="M20 70c0-20 16-38 40-38s40 18 40 38c0 11-17 16-40 16s-40-5-40-16z" fill={K.coral} />
    <path d="M36 54c6-10 16-14 26-13" stroke={K.white} strokeWidth="3.5" opacity="0.5" {...line} />
    <path d="M46 40c5 5 23 5 28 0" stroke={K.coralD} strokeWidth="2.5" {...line} />
    <path d="M28 76c10 5 54 5 64 0" stroke={K.coralD} strokeWidth="2.5" opacity="0.6" {...line} />
  </>),
  lamp: () => (<>
    <circle cx="60" cy="30" r="28" fill={K.yellow} opacity="0.22" />
    <ellipse cx="60" cy="88" rx="17" ry="4.5" fill={K.ink} opacity="0.85" />
    <path d="M60 88V42" stroke={K.ink} strokeWidth="3" {...line} />
    <path d="M42 44l8-30h20l8 30z" fill={K.sand} />
    <path d="M48.500 22h23M46.200 30h27.600M44 38h32" stroke={K.sandD} strokeWidth="2" {...line} />
    <path d="M42 44h36" stroke={K.wood} strokeWidth="3" {...line} />
  </>),
  plush: () => (<>
    {floorShade(58, 38)}
    <path d="M18 62c0-18 16-30 38-30 18 0 32 9 37 24 4-3 7-9 7-15 7 5 9 15 3 23-4 5-9 7-13 7-6 9-18 13-34 13-24 0-38-8-38-22z" fill={K.whale} />
    <path d="M21 70c8 10 22 14 35 14 13 0 25-4 31-10-10 4-20 5-32 5s-23-3-34-9z" fill={K.white} />
    <circle cx="37" cy="58" r="3" fill={K.ink} />
    <path d="M28 67q5 4 10 0" stroke={K.ink} strokeWidth="2" {...line} />
    <path d="M56 30c-2-9-8-11-13-10M56 30c2-9 8-11 13-10" stroke={K.sea} strokeWidth="3" {...line} />
    <ellipse cx="66" cy="68" rx="9" ry="5" fill={K.whaleD} transform="rotate(20 66 68)" />
  </>),
  record: () => (<>
    {floorShade(60, 40)}
    <rect x="22" y="48" width="76" height="38" rx="3" fill={K.wood} />
    <rect x="27" y="60" width="66" height="22" rx="2" fill={K.woodD} />
    {[30, 37, 44, 51, 58, 65, 72, 79, 86].map((x, i) => <rect key={x} x={x} y={i % 3 === 1 ? 64 : 62} width="5" height={i % 3 === 1 ? 18 : 20} fill={[K.coral, K.mint, K.mustard, K.cream, K.sea][i % 5]} />)}
    <rect x="26" y="36" width="68" height="14" rx="3" fill={K.cream} stroke={K.sandD} strokeWidth="1.5" />
    <ellipse cx="52" cy="35" rx="21" ry="7.5" fill={K.ink} />
    <ellipse cx="52" cy="35" rx="13" ry="4.600" fill="none" stroke={K.rock} strokeWidth="1" />
    <ellipse cx="52" cy="35" rx="6" ry="2.200" fill={K.coral} />
    <path d="M84 29l-15 7" stroke={K.rock} strokeWidth="3" {...line} /><circle cx="85" cy="29" r="3.5" fill={K.mintD} />
  </>),
  aquarium: () => (<>
    {floorShade(60, 40)}
    <rect x="24" y="60" width="72" height="28" rx="3" fill={K.wood} />
    <path d="M60 63v22" stroke={K.woodD} strokeWidth="2" {...line} /><circle cx="54" cy="74" r="2" fill={K.woodD} /><circle cx="66" cy="74" r="2" fill={K.woodD} />
    <rect x="26" y="18" width="68" height="42" rx="3" fill={K.seaL} stroke={K.white} strokeWidth="3" />
    <path d="M28.500 51h63v6.500h-63z" fill={K.sand} />
    <path d="M40 51c-3-8 3-12 0-20M47 51c2-6-2-9 1-14" stroke={K.mintD} strokeWidth="3" {...line} />
    <path d="M57 33c5-5 13-5 17 0-4 5-12 5-17 0zM58 33l-7-4.500v9z" fill={K.orange} /><circle cx="69" cy="32" r="1.3" fill={K.ink} />
    <path d="M84 44c-4-4-10-4-13 0 3 4 9 4 13 0zM83 44l5.500-3.500v7z" fill={K.coral} /><circle cx="75" cy="43" r="1.2" fill={K.ink} />
    <circle cx="34" cy="28" r="2" fill={K.white} opacity="0.8" /><circle cx="37" cy="36" r="1.4" fill={K.white} opacity="0.8" />
    <rect x="24" y="13" width="72" height="7" rx="2" fill={K.cream} />
  </>),
  stove: () => (<>
    {floorShade(62, 36)}
    <rect x="54" y="4" width="10" height="40" fill={K.ink} />
    <rect x="34" y="42" width="50" height="38" rx="4" fill={K.ink} />
    <rect x="30" y="39" width="58" height="6" rx="2" fill="#4d403a" />
    <rect x="43" y="52" width="32" height="21" rx="3" fill={K.orange} />
    <path d="M51 73c-2-8 4-10 4-16 4 3 6 6 5 10 3-1 4-4 4-6 3 4 4 8 2 12z" fill={K.yellow} />
    <path d="M39 80v8M79 80v8" stroke={K.ink} strokeWidth="4" {...line} />
    <rect x="90" y="78" width="21" height="8" rx="4" fill={K.wood} /><rect x="93" y="70" width="19" height="8" rx="4" fill={K.woodL} />
    <circle cx="109" cy="82" r="2.2" fill={K.cream} /><circle cx="110" cy="74" r="2.2" fill={K.cream} />
  </>),
  telescope: () => (<>
    {floorShade(62, 30)}
    <path d="M62 50L44 88M62 50l18 38M62 50v38" stroke={K.wood} strokeWidth="3.500" {...line} />
    <g transform="rotate(-28 62 46)">
      <rect x="28" y="39" width="60" height="14" rx="4" fill={K.cream} stroke={K.ink} strokeWidth="2" />
      <rect x="20" y="35" width="13" height="22" rx="3" fill={K.night} />
      <rect x="86" y="42" width="12" height="8" rx="2" fill={K.night} />
      <rect x="54" y="39" width="6" height="14" fill={K.mustard} />
    </g>
    <path d="M18 10l1.800 4.200 4.200 1.800-4.200 1.800-1.800 4.200-1.800-4.200-4.200-1.800 4.200-1.800z" fill={K.mustard} />
    <circle cx="100" cy="16" r="2.2" fill={K.mustard} /><circle cx="40" cy="6" r="1.6" fill={K.mustard} /><circle cx="104" cy="40" r="1.6" fill={K.mustard} />
  </>),

  // ---------- お店の中: かべ飾り ----------
  'art-sea': () => (<>
    <rect x="16" y="12" width="88" height="70" rx="3" fill={K.wood} />
    <rect x="24" y="20" width="72" height="54" fill="#cfe9f2" />
    <circle cx="78" cy="34" r="8" fill={K.yellow} />
    <path d="M30 32h14a5 5 0 0 0 0-10 7 7 0 0 0-13 2 4 4 0 0 0-1 8z" fill={K.white} />
    <path d="M24 46h72v16H24z" fill={K.sea} />
    <path d="M30 52q6-3 12 0t12 0M62 55q6-3 12 0t12 0" stroke={K.white} strokeWidth="2" opacity="0.8" {...line} />
    <path d="M24 62c12-5 24 3 36-1s24-3 36 1v12H24z" fill={K.sand} />
  </>),
  wreath: () => (<>
    <path d="M60 18V6" stroke={K.woodD} strokeWidth="2.5" {...line} />
    <circle cx="60" cy="50" r="28" fill="none" stroke={K.sand} strokeWidth="11" />
    <circle cx="60" cy="50" r="28" fill="none" stroke={K.sandD} strokeWidth="2" strokeDasharray="4 5" />
    {[[60, 22], [84, 36], [84, 64], [60, 78], [36, 64], [36, 36]].map(([x, y], i) => (i % 2
      ? <g key={`${x}${y}`}><circle cx={x} cy={y} r="7" fill={K.white} stroke={K.sandD} strokeWidth="1.5" /><path d={`M${x} ${y + 6}V${y - 5}M${x} ${y + 6}l-4-9M${x} ${y + 6}l4-9`} stroke={K.sandD} strokeWidth="1.200" {...line} /></g>
      : <circle key={`${x}${y}`} cx={x} cy={y} r="6" fill={i === 0 ? K.coral : i === 2 ? K.mint : K.mustard} />))}
  </>),
  clock: () => (<>
    <circle cx="60" cy="48" r="39" fill={K.wood} /><circle cx="60" cy="48" r="32" fill={K.cream} />
    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => <circle key={i} cx="60" cy="22" r={i % 3 === 0 ? 2.4 : 1.3} fill={K.ink} transform={`rotate(${i * 30} 60 48)`} />)}
    <path d="M60 48V29M60 48l14 8" stroke={K.ink} strokeWidth="3.500" {...line} />
    <circle cx="60" cy="48" r="3.2" fill={K.coral} />
  </>),
  gyotaku: () => (<>
    <rect x="14" y="16" width="92" height="62" fill={K.cream} stroke={K.sandD} strokeWidth="2" />
    <rect x="11" y="11" width="98" height="7" rx="2" fill={K.woodD} /><rect x="11" y="76" width="98" height="7" rx="2" fill={K.woodD} />
    <path d="M26 47c10-14 34-16 50-4l13-10v28l-13-10c-16 12-40 10-50-4z" fill={K.ink} opacity="0.85" />
    <circle cx="38" cy="44" r="2.6" fill={K.cream} />
    <path d="M50 39c4 5 4 11 0 16M60 38c4 6 4 12 0 18M70 41c3 4 3 8 0 12" stroke={K.cream} strokeWidth="1.800" opacity="0.7" {...line} />
    <rect x="92" y="63" width="9" height="9" rx="1.500" fill={K.tomato} />
  </>),
  neon: () => (<>
    <rect x="18" y="10" width="84" height="74" rx="6" fill={K.night} />
    <rect x="18" y="10" width="84" height="74" rx="6" fill="none" stroke={K.mint} strokeWidth="2.5" />
    <path d="M70 24a24 24 0 1 0 0 46 19 19 0 0 1 0-46z" fill="none" stroke={K.yellow} strokeWidth="9" opacity="0.3" strokeLinejoin="round" />
    <path d="M70 24a24 24 0 1 0 0 46 19 19 0 0 1 0-46z" fill="none" stroke={K.yellow} strokeWidth="4.500" strokeLinejoin="round" />
    <path d="M86 28l1.700 3.800 3.800 1.700-3.800 1.700-1.700 3.800-1.700-3.800-3.800-1.700 3.800-1.700z" fill={K.yellow} />
    <circle cx="90" cy="60" r="2.2" fill={K.yellow} /><circle cx="30" cy="22" r="1.7" fill={K.yellow} />
  </>),

  // ---------- お店の中: かべ紙（かべの見本と、下に巾木） ----------
  'wall-mint': () => wallArt('#cfe9df', '#b2d7ca', null),
  'wall-sunset': () => wallArt('#fbd0a4', 'rgba(255,255,255,0.4)', <>
    <rect x="12" y="8" width="96" height="22" fill="#fdeccb" /><rect x="12" y="52" width="96" height="20" fill="#f2a183" />
  </>),
  'wall-wave': () => wallArt('#f6f1e7', '#e6ddce', <>
    {[['#8cc3d0', 46], ['#6fb1c4', 53], ['#8cc3d0', 60], ['#4fa3b8', 67]].map(([c, y]) => <path key={y} d={`M12 ${y}q6-5 12 0t12 0 12 0 12 0 12 0 12 0 12 0`} stroke={c as string} strokeWidth="2.800" {...line} />)}
  </>),
  'wall-star': () => wallArt('#2b3d61', 'rgba(255,255,255,0.08)', <>
    <path d="M40 18a11 11 0 1 0 0 21 8.500 8.500 0 0 1 0-21z" fill={K.mustard} />
    {[[62, 20, 2], [80, 34, 1.4], [96, 18, 1.8], [72, 52, 1.6], [24, 52, 1.8], [92, 58, 1.3], [52, 62, 1.2], [20, 22, 1.2]].map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill="#fff4d6" />)}
    <path d="M84 44l1.500 3.500 3.500 1.500-3.500 1.500-1.500 3.500-1.500-3.500-3.500-1.500 3.500-1.500z" fill={K.mustard} />
  </>),

  // ---------- お店の中: ゆか（ななめ上から見た、ゆかの見本） ----------
  'floor-white': () => floorArt(<>
    <rect x="0" y="0" width="80" height="80" fill="#efe9dd" />
    {[20, 40, 60].map((x) => <path key={x} d={`M${x} 0v80`} stroke="#d6cdbc" strokeWidth="1.500" />)}
    {[[0, 30], [20, 58], [40, 18], [60, 46]].map(([x, y]) => <path key={x} d={`M${x} ${y}h20`} stroke="#d6cdbc" strokeWidth="1.500" />)}
  </>),
  'floor-check': () => floorArt(<>
    <rect x="0" y="0" width="80" height="80" fill="#f6f2ea" />
    {[0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].filter((j) => (i + j) % 2).map((j) => <rect key={`${i}${j}`} x={i * 20} y={j * 20} width="20" height="20" fill="#a9d9cc" />))}
  </>),
  'floor-herring': () => floorArt(<>
    <clipPath id="art-floor-herring"><rect x="0" y="0" width="80" height="80" /></clipPath>
    <rect x="0" y="0" width="80" height="80" fill="#dcbf95" />
    <g clipPath="url(#art-floor-herring)">
      {[0, 1, 2, 3].flatMap((i) => [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map((j) => (
        <path key={`${i}${j}`} d={i % 2 ? `M${i * 20} ${j * 10 + 10}l20-10v10l-20 10z` : `M${i * 20} ${j * 10}l20 10v10l-20-10z`} fill={['#d2b386', '#e3c9a2', '#c9a877', '#dcbf95'][(((i * 3 + j) % 4) + 4) % 4]} stroke="#a9845a" strokeWidth="0.800" strokeLinejoin="round" />)))}
    </g>
  </>),

  // ---------- お店の中: ラグ（上から見た、まるいラグ） ----------
  'rug-wave': () => rugArt(<>
    <ellipse cx="60" cy="48" rx="46" ry="36" fill="#f4eee1" stroke="#4fa3b8" strokeWidth="4" />
    {[[34, 26.500, '#6fb1c4'], [24, 18.700, '#8cc3d0'], [14, 11, '#6fb1c4']].map(([rx, ry, c]) => <ellipse key={rx} cx="60" cy="48" rx={rx} ry={ry} fill="none" stroke={c as string} strokeWidth="3" strokeDasharray="7 3" />)}
    <ellipse cx="60" cy="48" rx="4.500" ry="3.500" fill="#4fa3b8" />
  </>),
  'rug-hyuganatsu': () => rugArt(<>
    <ellipse cx="60" cy="48" rx="46" ry="36" fill="#f0c93f" />
    <ellipse cx="60" cy="48" rx="40" ry="31" fill="#fcf7df" />
    <g transform="translate(60 48) scale(1 0.780)">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={i} d="M0 -4L-11 -36A38 38 0 0 1 11 -36z" fill="#f7e06c" transform={`rotate(${i * 45})`} />)}
      <circle r="4" fill="#fcf7df" />
    </g>
  </>),
  'rug-moon': () => rugArt(<>
    <ellipse cx="60" cy="48" rx="46" ry="36" fill="#263653" stroke={K.mustard} strokeWidth="3" />
    <ellipse cx="55" cy="48" rx="21" ry="17" fill={K.mustard} /><ellipse cx="63" cy="45" rx="18" ry="14.500" fill="#263653" />
    {[[84, 34], [90, 52], [78, 62], [30, 34], [34, 60]].map(([x, y]) => <path key={`${x}${y}`} d={`M${x} ${y - 4}l1.200 2.800 2.800 1.200-2.800 1.200-1.200 2.800-1.200-2.800-2.800-1.200 2.800-1.200z`} fill="#fff4d6" />)}
  </>),

  // ---------- 島のお客さんからのお礼 ----------
  'turtle-stool': () => (<>
    {floorShade(60, 38)}
    {[[38, 70], [82, 70], [46, 76], [74, 76]].map(([x, y]) => <rect key={`${x}${y}`} x={x - 5} y={y - 14} width="10" height="18" rx="4" fill="#d9a24f" />)}
    <ellipse cx="60" cy="58" rx="38" ry="10" fill="#ead3a0" />
    <path d="M22 57c0-20 17-34 38-34s38 14 38 34c-10 4-24 6-38 6s-28-2-38-6z" fill="#b8693d" />
    <path d="M60 30l9 6v10l-9 6-9-6V36z" fill="#96512c" />
    {[[40, 44], [80, 44], [60, 56], [44, 54], [76, 54]].map(([x, y]) => <ellipse key={`${x}${y}`} cx={x} cy={y} rx="7" ry="4.500" fill="#96512c" />)}
    <ellipse cx="98" cy="58" rx="9" ry="7" fill="#d9a24f" /><circle cx="101" cy="56" r="1.600" fill={K.ink} />
  </>),
  'imo-basket': () => (<>
    {floorShade(60, 36)}
    <ellipse cx="60" cy="48" rx="32" ry="9" fill="#6a2a40" />
    {[[42, 44, -15], [78, 44, 15], [60, 38, 5], [50, 47, 8], [70, 47, -8]].map(([x, y, r]) => <g key={`${x}${y}`} transform={`rotate(${r} ${x} ${y})`}><ellipse cx={x} cy={y} rx="14" ry="7.500" fill="#a8456a" stroke="#7a2c48" strokeWidth="1.500" /><path d={`M${x - 6} ${y - 2}q6-3 12 0`} stroke="#c9668a" strokeWidth="1.500" {...line} /></g>)}
    <path d="M28 50h64l-7 36H35z" fill={K.woodL} />
    {[58, 66, 74].map((y) => <path key={y} d={`M${30 + (y - 50) / 5} ${y}h${60 - (y - 50) / 2.5}`} stroke={K.wood} strokeWidth="2.500" {...line} />)}
    <path d="M26 50h68" stroke={K.wood} strokeWidth="5" {...line} />
    <path d="M32 50c0-30 56-30 56 0" stroke={K.wood} strokeWidth="3.500" {...line} />
  </>),
  'cape-art': () => (<>
    <rect x="16" y="12" width="88" height="70" rx="3" fill={K.wood} />
    <rect x="24" y="20" width="72" height="54" fill="#f6c27a" />
    <rect x="24" y="36" width="72" height="14" fill="#f29a6b" />
    <rect x="24" y="48" width="72" height="12" fill="#d9766b" />
    <circle cx="44" cy="50" r="8" fill="#ffe2a0" />
    <rect x="24" y="58" width="72" height="16" fill="#6a7fa8" />
    <path d="M50 74c10-18 26-22 46-22v22z" fill="#5f8f5a" />
    <path d="M74 50h12l3 3-2 1-2-2h-11z" fill="#3f2b1f" /><path d="M76 52v5M84 52v5" stroke="#3f2b1f" strokeWidth="1.800" {...line} />
  </>),
}

/** カタログの品の絵。知らない id は、からっぽの枠 */
/**
 * 島のお客さん（features/home/guests.ts）の顔の絵。枠は 120 × 96。3D の姿は shop3d/guestFigures.ts
 */
const GUEST_ART: Record<string, () => ReactNode> = {
  // ナギ: アカウミガメのおばあちゃん。うしろに甲羅、まるいめがね
  nagi: () => (<>
    <ellipse cx="60" cy="74" rx="50" ry="18" fill="#b8693d" />
    {[[30, 72], [60, 66], [90, 72], [45, 82], [75, 82]].map(([x, y]) => <ellipse key={`${x}${y}`} cx={x} cy={y} rx="11" ry="6" fill="#96512c" />)}
    <path d="M44 74c0-8 7-12 16-12s16 4 16 12z" fill="#d9a24f" />
    <ellipse cx="60" cy="44" rx="27" ry="24" fill="#d9a24f" />
    <ellipse cx="44" cy="52" rx="5" ry="3" fill="#f2a08c" /><ellipse cx="76" cy="52" rx="5" ry="3" fill="#f2a08c" />
    <circle cx="50" cy="42" r="3" fill={K.ink} /><circle cx="70" cy="42" r="3" fill={K.ink} />
    <circle cx="50" cy="42" r="8" fill="none" stroke="#5a4636" strokeWidth="2.200" /><circle cx="70" cy="42" r="8" fill="none" stroke="#5a4636" strokeWidth="2.200" />
    <path d="M58 42h4" stroke="#5a4636" strokeWidth="2.200" {...line} />
    <path d="M54 56q6 4 12 0" stroke={K.ink} strokeWidth="2" {...line} />
  </>),
  // コウ: 幸島のおサル。赤い顔、ミントのはちまき、手におイモ
  kou: () => (<>
    <circle cx="31" cy="46" r="9" fill="#ee9a84" /><circle cx="89" cy="46" r="9" fill="#ee9a84" />
    <circle cx="60" cy="44" r="30" fill="#a38466" />
    <path d="M30 34q30-14 60 0" stroke="#8fcdb8" strokeWidth="7" {...line} />
    <path d="M84 30l10-6M86 34l11 1" stroke="#8fcdb8" strokeWidth="4" {...line} />
    <path d="M60 36c-10-8-24-4-24 10 0 12 10 22 24 22s24-10 24-22c0-14-14-18-24-10z" fill="#ee9a84" />
    <circle cx="51" cy="47" r="3" fill={K.ink} /><circle cx="69" cy="47" r="3" fill={K.ink} />
    <path d="M57 55h6M54 61q6 3 12 0" stroke={K.ink} strokeWidth="2" {...line} />
    <g transform="rotate(-18 60 84)"><ellipse cx="60" cy="84" rx="20" ry="8" fill="#9b3b5e" /><ellipse cx="78" cy="84" rx="3.500" ry="6" fill="#f3d27a" /></g>
    <circle cx="44" cy="84" r="6" fill="#ee9a84" /><circle cx="76" cy="80" r="6" fill="#ee9a84" />
  </>),
  // ミサキ: 都井岬の子馬。たてがみ、前髪、耳もとの花
  misaki: () => (<>
    <path d="M44 22l-4-14 10 9zM76 22l4-14-10 9z" fill="#9c6a43" />
    <path d="M40 30c0-14 9-20 20-20s20 6 20 20v26c0 16-9 30-20 30s-20-14-20-30z" fill="#9c6a43" />
    <path d="M48 16c4 6 12 8 20 4-2 8-14 12-24 6z" fill="#3f2b1f" />
    <ellipse cx="60" cy="72" rx="15" ry="13" fill="#d8bc9c" />
    <circle cx="54" cy="72" r="2" fill={K.ink} /><circle cx="66" cy="72" r="2" fill={K.ink} />
    <circle cx="48" cy="42" r="3.200" fill={K.ink} /><circle cx="72" cy="42" r="3.200" fill={K.ink} />
    <path d="M55 80q5 3 10 0" stroke={K.ink} strokeWidth="1.800" {...line} />
    {[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={82 + Math.cos((i / 5) * Math.PI * 2) * 5} cy={20 + Math.sin((i / 5) * Math.PI * 2) * 5} r="4" fill="#f5754f" />)}
    <circle cx="82" cy="20" r="3" fill={K.mustard} />
  </>),
}
/** お客さんの顔の絵 */
export function GuestArt({ id, className, style }: { id: string; className?: string; style?: CSSProperties }) {
  return <svg viewBox="0 0 120 96" aria-hidden className={className} style={style} data-guest={id}>{GUEST_ART[id]?.()}</svg>
}

export function ItemArt({ id, className, style }: { id: string; className?: string; style?: CSSProperties }) {
  return <svg viewBox="0 0 120 96" aria-hidden className={className} style={style} data-item={id}>{ART[id]?.()}</svg>
}
