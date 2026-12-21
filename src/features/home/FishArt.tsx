import { useId, type CSSProperties, type ReactNode } from 'react'

/**
 * 図鑑の絵。魚は「体の長さ・高さ・色・尾びれ・もよう」の数字から描く（FISH_LOOK）。形のちがう生きもの（イカ・エビ・ながぐつ など）は 1 つずつ描く（SPECIAL）。
 * どれも頭が左。影絵（まだ釣っていない）は、同じ絵をまっ黒にして薄く出す。
 * 魚を足すとき: fishing.ts の FISH に 1 行足して、ここの FISH_LOOK か SPECIAL に同じ id で絵を足す（無いと fishArt.test.ts が教えてくれる）
 */
type Tail = 'fork' | 'round' | 'moon'
type Dorsal = 'low' | 'two' | 'spiny' | 'long' | 'sail' | 'none'
type Marks =
  /** たてじま（n 本。slant で斜めに） */
  | { kind: 'bars'; color: string; n: number; w?: number; slant?: number }
  /** 背中の波もよう */
  | { kind: 'waves'; color: string }
  /** 点々（low: おなか側にも） */
  | { kind: 'spots'; color: string; n: number; r?: number; low?: boolean }
  /** 体の横の 1 本の線（y: 体の高さに対する位置。0 がまんなか） */
  | { kind: 'line'; color: string; y?: number; w?: number }
  /** よこじま（体の高さの from〜to の間に n 本。-0.5 が背、0.5 が腹） */
  | { kind: 'bands'; color: string; n: number; from: number; to: number; w?: number }
  /** ラテアートのうず */
  | { kind: 'swirl'; color: string }
interface Geo { x0: number; x1: number; xp: number; cy: number; L: number; H: number }
interface Look {
  /** 体の長さ（頭の先〜尾の付け根）と高さ（絵の枠は 120 × 72） */
  L: number; H: number
  /** いちばん高い所（頭からの割合）。小さいほど頭でっかち */
  peak?: number
  /** 頭の先のとがり具合（小さいほどとがる） */
  snout?: number
  back: string; belly: string; fin: string
  tail: Tail; tailH?: number
  dorsal?: Dorsal
  marks?: Marks[]
  /** 体の後ろに描くもの / 体の上に描くもの */
  under?: (g: Geo) => ReactNode
  over?: (g: Geo) => ReactNode
}

const INK = 'rgba(58,44,30,0.38)'
const EYE = '#2b2622'

/** 数字から描く魚 */
const FISH_LOOK: Record<string, Look> = {
  aji: { L: 62, H: 22, back: '#6f8f9f', belly: '#f4f2e6', fin: '#cdb85c', tail: 'fork', dorsal: 'two', marks: [{ kind: 'line', color: '#d9c56a', y: 0.04, w: 1.6 }] },
  kusafugu: { L: 46, H: 30, peak: 0.42, snout: 0.5, back: '#6f8052', belly: '#fbfaf2', fin: '#c8c27a', tail: 'round', tailH: 13, dorsal: 'none', marks: [{ kind: 'spots', color: '#f6f6ea', n: 16, r: 1.3 }] },
  iwashi: { L: 60, H: 16, back: '#3f6f8f', belly: '#eff4f6', fin: '#8fa9b8', tail: 'fork', tailH: 14, dorsal: 'low', marks: [{ kind: 'spots', color: '#2a4a60', n: 7, r: 1.2, low: true }] },
  kisu: { L: 66, H: 14, snout: 0.22, back: '#e3d5b0', belly: '#fcf9ef', fin: '#eadfbd', tail: 'fork', tailH: 12, dorsal: 'two' },
  kasago: { L: 54, H: 30, peak: 0.3, snout: 0.5, back: '#b8573f', belly: '#eebfa6', fin: '#a3432f', tail: 'round', tailH: 20, dorsal: 'spiny', marks: [{ kind: 'spots', color: '#7c2f22', n: 9, r: 3 }, { kind: 'spots', color: '#f1cdb6', n: 10, r: 1.2, low: true }] },
  bora: { L: 68, H: 20, snout: 0.5, back: '#77838b', belly: '#f0f2f1', fin: '#9aa5ab', tail: 'fork', dorsal: 'two', marks: [{ kind: 'bands', color: 'rgba(60,70,78,0.28)', n: 4, from: -0.3, to: 0.12, w: 0.8 }] },
  haze: { L: 58, H: 15, peak: 0.2, snout: 0.55, back: '#b7a47a', belly: '#f3edda', fin: '#cdbd96', tail: 'round', tailH: 13, dorsal: 'two', marks: [{ kind: 'spots', color: '#6f5f3d', n: 8, r: 1.6, low: true }] },
  saba: { L: 66, H: 20, back: '#2f8494', belly: '#f2f5f3', fin: '#6f9aa3', tail: 'fork', dorsal: 'two', marks: [{ kind: 'waves', color: '#163f4c' }] },
  mejina: { L: 58, H: 30, peak: 0.4, snout: 0.5, back: '#36454f', belly: '#6f7f88', fin: '#2c3a43', tail: 'fork', tailH: 22, dorsal: 'long' },
  madai: { L: 56, H: 34, peak: 0.34, snout: 0.5, back: '#e4685c', belly: '#f8dcd2', fin: '#d6534a', tail: 'fork', tailH: 24, dorsal: 'spiny', marks: [{ kind: 'spots', color: '#74b8de', n: 9, r: 1.1 }] },
  katsuo: { L: 66, H: 27, peak: 0.38, snout: 0.3, back: '#2b3d68', belly: '#eaeef1', fin: '#3a4d78', tail: 'moon', tailH: 24, dorsal: 'two', marks: [{ kind: 'bands', color: '#33415f', n: 4, from: 0.12, to: 0.4, w: 1.1 }] },
  isaki: { L: 60, H: 22, back: '#7c8058', belly: '#e9e7d3', fin: '#8f9166', tail: 'fork', dorsal: 'long', marks: [{ kind: 'bands', color: '#c9b46a', n: 3, from: -0.34, to: -0.02, w: 1.4 }] },
  tobiuo: {
    L: 60, H: 14, snout: 0.3, back: '#2f5f9c', belly: '#f1f5f8', fin: '#7fa6cf', tail: 'fork', tailH: 20, dorsal: 'low',
    // 大きな胸びれ（つばさ）
    over: ({ x0, cy, L }) => <path d={`M${x0 + L * 0.26} ${cy - 1} Q${x0 + L * 0.5} ${cy - 30} ${x0 + L * 0.86} ${cy - 22} Q${x0 + L * 0.6} ${cy - 10} ${x0 + L * 0.34} ${cy + 2}Z`} fill="#9cc0e3" stroke={INK} strokeWidth="0.8" opacity="0.92" />,
  },
  shiira: { L: 78, H: 24, peak: 0.14, snout: 0.62, back: '#2f9c94', belly: '#f0d96c', fin: '#2f6fb0', tail: 'fork', tailH: 26, dorsal: 'long', marks: [{ kind: 'spots', color: '#2f6fb0', n: 14, r: 0.9, low: true }] },
  suzuki: { L: 72, H: 20, snout: 0.32, back: '#6e7e86', belly: '#f4f6f5', fin: '#8b999f', tail: 'fork', tailH: 18, dorsal: 'spiny' },
  kanpachi: {
    L: 68, H: 27, peak: 0.36, back: '#8c7a52', belly: '#f1ebd8', fin: '#a39263', tail: 'moon', tailH: 24, dorsal: 'two', marks: [{ kind: 'line', color: '#e3c64c', y: -0.02, w: 2 }],
    // 目の上の「八」の字
    over: ({ x0, cy, L, H }) => <path d={`M${x0 + L * 0.07} ${cy - H * 0.3} L${x0 + L * 0.2} ${cy - H * 0.02}`} stroke="#4a3d24" strokeWidth="2" strokeLinecap="round" opacity="0.7" />,
  },
  ishidai: { L: 52, H: 36, peak: 0.4, snout: 0.45, back: '#dfe4e4', belly: '#f4f6f6', fin: '#3a3f44', tail: 'fork', tailH: 22, dorsal: 'long', marks: [{ kind: 'bars', color: '#2b2f33', n: 6, w: 3.6 }] },
  kue: { L: 70, H: 30, peak: 0.3, snout: 0.55, back: '#6c5a3f', belly: '#a9926d', fin: '#57472f', tail: 'round', tailH: 24, dorsal: 'spiny', marks: [{ kind: 'bars', color: 'rgba(238,224,190,0.42)', n: 6, w: 3, slant: 5 }] },
  kajiki: {
    L: 70, H: 20, peak: 0.3, snout: 0.25, back: '#2a3f7c', belly: '#eaeff4', fin: '#33488a', tail: 'moon', tailH: 30, dorsal: 'sail', marks: [{ kind: 'bars', color: 'rgba(150,190,235,0.5)', n: 8, w: 1.4 }],
    // 長い口（角）
    under: ({ x0, cy }) => <path d={`M${x0 + 4} ${cy - 2} L${x0 - 20} ${cy + 0.5} L${x0 + 4} ${cy + 2}Z`} fill="#2a3f7c" stroke={INK} strokeWidth="0.7" strokeLinejoin="round" />,
  },
  latte: { L: 54, H: 28, peak: 0.4, snout: 0.5, back: '#b8895a', belly: '#f7ecdb', fin: '#8c5c36', tail: 'round', tailH: 20, dorsal: 'low', marks: [{ kind: 'swirl', color: '#fbf3e6' }] },
  soda: {
    L: 50, H: 28, peak: 0.42, snout: 0.5, back: '#7fd8b2', belly: '#dcf6e8', fin: '#4fb890', tail: 'round', tailH: 20, dorsal: 'none',
    // 背中にクリームとさくらんぼ、まわりに小さなあわ
    under: ({ xp, cy, H }) => <>
      <path d={`M${xp - 12} ${cy - H / 2 + 3} q2 -9 9 -7 q4 -7 10 -1 q7 -1 6 8Z`} fill="#fffaf0" stroke={INK} strokeWidth="0.8" />
      <path d={`M${xp + 2} ${cy - H / 2 - 8} q3 -7 8 -8`} fill="none" stroke="#7a4a2a" strokeWidth="1" strokeLinecap="round" />
      <circle cx={xp + 2} cy={cy - H / 2 - 7} r="3.2" fill="#d9443c" stroke={INK} strokeWidth="0.7" />
    </>,
    over: ({ x0, x1, cy, H }) => <g fill="none" stroke="#ffffff" strokeWidth="1" opacity="0.9">
      <circle cx={x0 + 16} cy={cy + 2} r="1.8" /><circle cx={x0 + 25} cy={cy - 4} r="1.2" /><circle cx={x1 - 14} cy={cy + 3} r="1.5" /><circle cx={x0 - 5} cy={cy - H * 0.5} r="2" stroke="#7fd8b2" /><circle cx={x0 - 9} cy={cy - H * 0.9} r="1.3" stroke="#7fd8b2" />
    </g>,
  },
}

function GenericFish({ s, uid }: { s: Look; uid: string }) {
  const T = s.tail === 'round' ? 10 : 13
  const L = s.L, H = s.H, cy = 36
  const x0 = (120 - (L + T)) / 2, x1 = x0 + L, xp = x0 + L * (s.peak ?? 0.36)
  const th = Math.max(3, H * 0.16), k = s.snout ?? 0.42, tH = s.tailH ?? Math.max(14, H * 0.8)
  const g: Geo = { x0, x1, xp, cy, L, H }
  const body = `M${x0} ${cy}C${x0} ${cy - H * k} ${xp - L * 0.22} ${cy - H / 2} ${xp} ${cy - H / 2}C${xp + L * 0.32} ${cy - H / 2} ${x1 - L * 0.16} ${cy - th} ${x1} ${cy - th / 2}L${x1} ${cy + th / 2}C${x1 - L * 0.16} ${cy + th} ${xp + L * 0.32} ${cy + H / 2} ${xp} ${cy + H / 2}C${xp - L * 0.22} ${cy + H / 2} ${x0} ${cy + H * k} ${x0} ${cy}Z`
  const tail = s.tail === 'fork' ? `M${x1 - 4} ${cy}L${x1 + T} ${cy - tH / 2}Q${x1 + T * 0.4} ${cy} ${x1 + T} ${cy + tH / 2}Z`
    : s.tail === 'moon' ? `M${x1 - 4} ${cy}Q${x1 + T * 0.45} ${cy - tH * 0.16} ${x1 + T} ${cy - tH / 2}Q${x1 + T * 0.3} ${cy} ${x1 + T} ${cy + tH / 2}Q${x1 + T * 0.45} ${cy + tH * 0.16} ${x1 - 4} ${cy}Z`
    : `M${x1 - 4} ${cy - th / 2}Q${x1 + T * 1.25} ${cy - tH / 2} ${x1 + T} ${cy}Q${x1 + T * 1.25} ${cy + tH / 2} ${x1 - 4} ${cy + th / 2}Z`
  // ひれの付け根は体の内側に入れておく（体をあとから描くので、はみ出した所だけが見える）
  const by = cy - H * 0.15, top = cy - H / 2
  const d = s.dorsal ?? 'low'
  const dorsal = d === 'none' ? null
    : d === 'low' ? `M${xp + L * 0.02} ${by}L${xp + L * 0.1} ${top - H * 0.24}L${xp + L * 0.3} ${by}Z`
    : d === 'two' ? `M${xp - L * 0.1} ${by}L${xp - L * 0.02} ${top - H * 0.3}L${xp + L * 0.14} ${by}ZM${xp + L * 0.18} ${by}L${xp + L * 0.24} ${top - H * 0.12}L${xp + L * 0.5} ${by}Z`
    : d === 'long' ? `M${xp - L * 0.14} ${by}Q${xp} ${top - H * 0.3} ${xp + L * 0.2} ${top - H * 0.16}T${x1 - L * 0.1} ${by}Z`
    : d === 'sail' ? `M${x0 + L * 0.16} ${by}Q${x0 + L * 0.2} ${top - H * 1.25} ${xp + L * 0.1} ${top - H * 1.05}Q${xp + L * 0.26} ${top - H * 0.5} ${xp + L * 0.34} ${by}Z`
    : (() => {   // spiny: とげとげ
      let p = `M${xp - L * 0.14} ${by}`
      const n = 6, a = xp - L * 0.12, b = xp + L * 0.26
      for (let i = 0; i < n; i++) { const x = a + ((b - a) * i) / (n - 1); p += `L${x} ${top - H * (0.3 - i * 0.02)}L${x + (b - a) / (n - 1) / 2} ${top - H * 0.08}` }
      return `${p}L${xp + L * 0.34} ${top - H * 0.2}L${xp + L * 0.46} ${by}Z`
    })()
  const lower = `M${xp - L * 0.02} ${cy + H * 0.15}L${xp + L * 0.06} ${cy + H / 2 + H * 0.2}L${xp + L * 0.14} ${cy + H * 0.15}ZM${xp + L * 0.26} ${cy + H * 0.12}L${xp + L * 0.34} ${cy + H / 2 + H * 0.1}L${xp + L * 0.46} ${cy + H * 0.1}Z`
  const ex = x0 + L * 0.14, ey = cy - H * 0.12, er = Math.min(3.4, Math.max(2, H * 0.09))
  const gx = x0 + L * 0.25
  const clip = `${uid}c`, grad = `${uid}g`
  // もようは、決まった並びの乱数で置く（描くたびに変わらないように）
  let seed = 7
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  return (
    <>
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.back} /><stop offset="0.44" stopColor={s.back} /><stop offset="0.7" stopColor={s.belly} /><stop offset="1" stopColor={s.belly} /></linearGradient>
        <clipPath id={clip}><path d={body} /></clipPath>
      </defs>
      {s.under?.(g)}
      <g fill={s.fin} stroke={INK} strokeWidth="0.8" strokeLinejoin="round">
        {dorsal && <path d={dorsal} />}
        <path d={lower} />
        <path d={tail} />
      </g>
      <path d={body} fill={`url(#${grad})`} />
      <g clipPath={`url(#${clip})`}>
        {s.marks?.map((m, i) => {
          if (m.kind === 'bars') return <g key={i} stroke={m.color} strokeWidth={m.w ?? 3}>{Array.from({ length: m.n }, (_, j) => { const x = x0 + L * 0.2 + ((L * 0.72) * j) / Math.max(1, m.n - 1); return <line key={j} x1={x + (m.slant ?? 0)} y1={cy - H} x2={x - (m.slant ?? 0)} y2={cy + H} /> })}</g>
          if (m.kind === 'waves') return <g key={i} fill="none" stroke={m.color} strokeWidth="1.3" strokeLinecap="round">{Array.from({ length: 9 }, (_, j) => { const x = x0 + L * 0.2 + j * L * 0.085; return <path key={j} d={`M${x} ${cy - H * 0.46}q3 ${H * 0.14} -1 ${H * 0.24}q-3 ${H * 0.08} 1 ${H * 0.16}`} /> })}</g>
          if (m.kind === 'spots') return <g key={i} fill={m.color}>{Array.from({ length: m.n }, (_, j) => <circle key={j} cx={x0 + L * (0.24 + 0.7 * (m.low ? j / Math.max(1, m.n - 1) : rnd()))} cy={m.low ? cy + H * (0.02 + 0.06 * Math.sin(j * 2.1)) : cy - H * (0.08 + 0.36 * rnd())} r={(m.r ?? 1.4) * (0.75 + 0.5 * rnd())} />)}</g>
          if (m.kind === 'line') return <path key={i} d={`M${x0 + L * 0.26} ${cy + H * (m.y ?? 0)}Q${xp + L * 0.2} ${cy + H * (m.y ?? 0) - 1.5} ${x1} ${cy}`} fill="none" stroke={m.color} strokeWidth={m.w ?? 1.5} strokeLinecap="round" />
          if (m.kind === 'bands') return <g key={i} fill="none" stroke={m.color} strokeWidth={m.w ?? 1.2} strokeLinecap="round">{Array.from({ length: m.n }, (_, j) => { const y = cy + H * (m.from + ((m.to - m.from) * j) / Math.max(1, m.n - 1)); return <path key={j} d={`M${x0 + L * 0.28} ${y}Q${xp + L * 0.22} ${y - 1.2} ${x1 - L * 0.04} ${cy + (y - cy) * 0.25}`} /> })}</g>
          return <path key={i} d={`M${xp + 15} ${cy - 1}c-3 -9 -15 -9 -17 -1c-2 7 7 11 11 6c3 -4 -2 -8 -5 -5`} fill="none" stroke={m.color} strokeWidth="2.2" strokeLinecap="round" />
        })}
        {/* 背中のてかり */}
        <path d={`M${x0 + L * 0.16} ${cy - H * 0.34}Q${xp} ${cy - H * 0.5} ${xp + L * 0.34} ${cy - H * 0.3}`} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth={Math.max(1.2, H * 0.07)} strokeLinecap="round" />
      </g>
      <path d={body} fill="none" stroke={INK} strokeWidth="1" />
      {/* えら・胸びれ・口・目 */}
      <path d={`M${gx} ${cy - H * 0.27}Q${gx + L * 0.05} ${cy} ${gx} ${cy + H * 0.25}`} fill="none" stroke="rgba(40,30,20,0.22)" strokeWidth="0.9" strokeLinecap="round" />
      <path d={`M${gx + L * 0.04} ${cy + H * 0.04}q${L * 0.1} ${H * 0.04} ${L * 0.13} ${H * 0.2}q-${L * 0.09} -${H * 0.02} -${L * 0.13} -${H * 0.2}Z`} fill={s.fin} stroke={INK} strokeWidth="0.7" strokeLinejoin="round" />
      <path d={`M${x0 + 0.6} ${cy + H * 0.06}l${Math.max(2.4, L * 0.05)} ${H * 0.03}`} stroke="rgba(40,30,20,0.5)" strokeWidth="0.9" strokeLinecap="round" />
      <circle cx={ex} cy={ey} r={er + 0.9} fill="#ffffff" stroke={INK} strokeWidth="0.6" /><circle cx={ex} cy={ey} r={er * 0.62} fill={EYE} /><circle cx={ex - er * 0.25} cy={ey - er * 0.25} r={er * 0.2} fill="#ffffff" />
      {s.over?.(g)}
    </>
  )
}

const eye = (x: number, y: number, r = 2.4) => <><circle cx={x} cy={y} r={r + 0.8} fill="#ffffff" stroke={INK} strokeWidth="0.6" /><circle cx={x} cy={y} r={r * 0.62} fill={EYE} /><circle cx={x - r * 0.25} cy={y - r * 0.25} r={r * 0.2} fill="#ffffff" /></>

/** 形のちがう生きもの（1 つずつ描く） */
const SPECIAL: Record<string, () => ReactNode> = {
  // タチウオ: 銀色の長い刀。背びれが頭から尾まで続く
  tachiuo: () => <>
    <path d="M12 33Q40 22 70 30T112 37" fill="none" stroke="#e2c98a" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
    <path d="M6 37Q10 31 20 31Q50 27 78 33Q98 37 114 38Q96 42 76 42Q46 45 20 43Q10 43 6 37Z" fill="#e3e9ed" stroke={INK} strokeWidth="1" strokeLinejoin="round" />
    <path d="M14 40Q48 43 78 40Q98 39 112 38.4" fill="none" stroke="#b6c3cc" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M18 34Q48 31 76 35" fill="none" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" opacity="0.9" />
    <path d="M6.5 38l6 1.6" stroke="rgba(40,30,20,0.55)" strokeWidth="0.9" strokeLinecap="round" /><path d="M8 38.4l1 2.2l1 -1.8" fill="#ffffff" stroke={INK} strokeWidth="0.4" />
    {eye(15, 35.6, 2)}
  </>,
  // ウナギ: くねくねの長い体
  unagi: () => <>
    <path d="M12 30C30 18 40 50 58 40S84 22 100 36S110 46 113 42" fill="none" stroke="#3f4034" strokeWidth="10" strokeLinecap="round" />
    <path d="M14 33C31 22 40 53 58 43S84 26 100 39" fill="none" stroke="#d6d0ae" strokeWidth="3" strokeLinecap="round" />
    <path d="M12 30C30 18 40 50 58 40S84 22 100 36S110 46 113 42" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="2.5" strokeLinecap="round" transform="translate(0 -2.6)" />
    <path d="M24 27q5 3 6 9q-6 -1 -8 -6Z" fill="#55564a" stroke={INK} strokeWidth="0.7" />
    <path d="M8.5 31.5l4 0.8" stroke="rgba(230,225,200,0.7)" strokeWidth="0.9" strokeLinecap="round" />
    {eye(14.5, 27.6, 1.5)}
  </>,
  // ヒラメ: 上から見たぺったんこの体。目が左によっている
  hirame: () => <>
    <path d="M94 36L112 24Q108 36 112 48Z" fill="#b9a377" stroke={INK} strokeWidth="0.9" strokeLinejoin="round" />
    <ellipse cx="54" cy="36" rx="45" ry="24" fill="#cdb98f" stroke={INK} strokeWidth="0.9" />
    <g stroke="rgba(110,90,55,0.35)" strokeWidth="0.8">{Array.from({ length: 15 }, (_, i) => { const a = (i / 15) * Math.PI * 2 + 0.2; return <line key={i} x1={54 + Math.cos(a) * 36} y1={36 + Math.sin(a) * 15.5} x2={54 + Math.cos(a) * 44} y2={36 + Math.sin(a) * 23} /> })}</g>
    <ellipse cx="54" cy="36" rx="38" ry="16.5" fill="#a48d64" stroke={INK} strokeWidth="1" />
    <g fill="#7d6a48">{[[40, 30, 3], [58, 41, 3.4], [70, 31, 2.6], [50, 37, 2], [78, 39, 2.2], [32, 40, 2.2]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
    <g fill="#f0e6c9">{[[46, 27, 1], [64, 35, 1.1], [36, 35, 0.9], [72, 42, 1], [56, 46, 0.9], [82, 33, 0.9]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
    <path d="M17 39q4 3 8 1" fill="none" stroke="rgba(40,30,20,0.55)" strokeWidth="1" strokeLinecap="round" />
    {eye(25, 29.5, 2.1)}{eye(31, 34.5, 2.1)}
  </>,
  // アオリイカ: 胴の両わきに広いひれ。足は左へ
  aoriika: () => <>
    <ellipse cx="76" cy="36" rx="34" ry="20" fill="#f3e7dc" stroke={INK} strokeWidth="0.9" />
    <path d="M44 36C46 22 70 20 108 36C70 52 46 50 44 36Z" fill="#e8cfc0" stroke={INK} strokeWidth="1" strokeLinejoin="round" />
    <g fill="#b9856f" opacity="0.6">{[[60, 31, 1.4], [70, 39, 1.6], [80, 32, 1.3], [90, 37, 1.2], [66, 35, 1], [76, 43, 1.1], [86, 41, 1], [54, 38, 1.2]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
    <g fill="none" stroke="#e3c6b5" strokeLinecap="round">
      <path d="M40 30Q24 24 10 28" strokeWidth="3.4" /><path d="M39 34Q22 32 8 36" strokeWidth="3.6" /><path d="M39 38Q22 40 9 44" strokeWidth="3.4" /><path d="M40 42Q26 48 14 50" strokeWidth="3" />
      <path d="M40 36Q20 52 4 54" strokeWidth="1.8" /><path d="M40 35Q18 20 4 18" strokeWidth="1.8" />
    </g>
    <g fill="none" stroke={INK} strokeWidth="0.7" strokeLinecap="round"><path d="M40 28.4Q24 22.4 10 26.4" /><path d="M40 43.6Q26 49.6 14 51.6" /></g>
    <ellipse cx="42" cy="36" rx="7" ry="8.5" fill="#e8cfc0" stroke={INK} strokeWidth="1" />
    {eye(41, 32, 2.6)}
  </>,
  // イセエビ: 赤い甲ら、長いひげ、節のある尾
  iseebi: () => <>
    <g fill="none" stroke="#8f2f2a" strokeLinecap="round"><path d="M22 30Q40 2 92 10" strokeWidth="2" /><path d="M20 33Q34 8 80 6" strokeWidth="1.6" /></g>
    <g stroke="#7d2a26" strokeWidth="2" strokeLinecap="round">{[30, 37, 44, 51, 58].map((x, i) => <path key={i} d={`M${x} 44l${-3 + i} 12`} />)}</g>
    <g fill="#a8342e" stroke={INK} strokeWidth="0.9" strokeLinejoin="round">
      <path d="M100 46L113 40Q111 48 114 54Z" /><path d="M100 46L112 50L106 58Z" />
      {[[68, 36, 10, 9.5], [78, 38, 9, 9], [87, 41, 8, 8.2], [95, 44, 7, 7.2]].map(([x, y, rx, ry], i) => <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} />)}
      <path d="M18 34Q20 22 40 22Q62 22 66 36Q62 48 40 48Q22 48 18 34Z" />
    </g>
    <g fill="none" stroke="rgba(255,220,200,0.45)" strokeWidth="1.2" strokeLinecap="round"><path d="M26 28Q40 24 56 29" /><path d="M72 30l4 12" /><path d="M82 33l3 11" /><path d="M90 37l2 9" /></g>
    <g fill="#7d2a26">{[[30, 26], [38, 24], [46, 24], [54, 27]].map(([x, y], i) => <path key={i} d={`M${x} ${y}l1.5 -4l1.5 4Z`} />)}</g>
    {eye(23, 29, 2)}
  </>,
  // マンボウ: 大きな丸い体と、上下の長いひれ
  mambo: () => <>
    <g fill="#8597a3" stroke={INK} strokeWidth="0.9" strokeLinejoin="round"><path d="M70 20L84 0Q90 12 86 26Z" /><path d="M70 52L84 72Q90 60 86 46Z" /></g>
    <path d="M86 16Q98 20 100 36Q98 52 86 56Q78 36 86 16Z" fill="#c2cfd6" stroke={INK} strokeWidth="0.9" />
    <path d="M14 38Q16 14 52 12Q84 12 90 36Q84 60 52 60Q18 60 14 38Z" fill="#a3b4be" stroke={INK} strokeWidth="1" />
    <path d="M22 44Q26 56 52 57Q78 56 86 44Q70 52 52 52Q32 52 22 44Z" fill="#d7e0e5" opacity="0.8" />
    <g fill="#d7e0e5" opacity="0.7">{[[40, 26, 1.6], [56, 22, 1.3], [66, 32, 1.5], [48, 36, 1.2], [72, 44, 1.2], [34, 40, 1.1]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
    <path d="M46 34q10 0 12 8q-9 2 -12 -8Z" fill="#8597a3" stroke={INK} strokeWidth="0.7" />
    <ellipse cx="15.5" cy="39" rx="2" ry="2.6" fill="#6f808b" stroke={INK} strokeWidth="0.6" />
    {eye(27, 32, 2.8)}
  </>,
  // リュウグウノツカイ: 銀色の長い体に、赤いたてがみ
  ryugu: () => <>
    <g fill="none" stroke="#d9453c" strokeLinecap="round"><path d="M14 30Q10 12 22 2" strokeWidth="1.6" /><path d="M17 29Q18 12 32 6" strokeWidth="1.4" /><path d="M20 29Q26 16 40 14" strokeWidth="1.2" /><path d="M22 40Q30 56 20 68" strokeWidth="1.1" /></g>
    <path d="M22 30Q44 20 66 27T116 30" fill="none" stroke="#e0554b" strokeWidth="4.5" strokeLinecap="round" />
    <path d="M8 36Q12 28 24 29Q46 24 68 31Q94 38 117 32Q96 44 68 40Q44 34 24 42Q12 43 8 36Z" fill="#e4eaee" stroke={INK} strokeWidth="1" strokeLinejoin="round" />
    <g fill="#9fb0bb" opacity="0.7">{[[36, 33, 1.2], [50, 31, 1.2], [64, 34, 1.2], [78, 37, 1.1], [92, 38, 1]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
    <path d="M9 38l5 0.6" stroke="rgba(40,30,20,0.55)" strokeWidth="0.9" strokeLinecap="round" />
    {eye(17, 34, 2.3)}
  </>,
  // アカウミガメ: 甲らと 4 つのひれ足
  umigame: () => <>
    <g fill="#caa56e" stroke={INK} strokeWidth="0.9" strokeLinejoin="round">
      <path d="M44 26Q30 6 14 10Q24 22 40 34Z" /><path d="M46 46Q36 62 22 62Q28 50 42 42Z" /><path d="M88 28Q98 16 106 18Q102 28 92 34Z" /><path d="M88 46Q98 58 106 56Q102 46 92 40Z" />
      <path d="M100 36l10 1l-9 3Z" />
      <path d="M36 30Q20 24 12 34Q16 44 34 42Z" />
    </g>
    <ellipse cx="66" cy="36" rx="34" ry="21" fill="#a9683a" stroke={INK} strokeWidth="1" />
    <g fill="none" stroke="#7a4424" strokeWidth="1.1" strokeLinejoin="round"><path d="M52 24L66 20L80 24L84 36L80 48L66 52L52 48L46 36Z" /><path d="M66 20V52M52 24L46 36M80 24L84 36M52 48L46 36M80 48L84 36M46 36H34M84 36H98" opacity="0.8" /></g>
    <path d="M40 24Q66 12 92 24" fill="none" stroke="rgba(255,235,200,0.35)" strokeWidth="2" strokeLinecap="round" />
    <g fill="#a9824e">{[[20, 30, 1.6], [26, 36, 1.4], [18, 37, 1.2]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
    {eye(20, 32.5, 1.9)}
  </>,
  // ワカメ
  wakame: () => <>
    <g fill="#4f7f3f" stroke={INK} strokeWidth="0.9" strokeLinejoin="round">
      <path d="M58 68Q40 54 46 40Q52 28 40 14Q36 8 42 4Q56 14 56 30Q56 44 62 54Z" />
      <path d="M60 68Q58 48 68 38Q78 28 74 12Q74 6 80 6Q88 22 80 38Q72 50 66 66Z" fill="#5f9148" />
      <path d="M62 68Q78 60 86 48Q94 38 104 36Q106 42 98 48Q88 56 70 70Z" fill="#477538" />
      <path d="M56 68Q40 64 30 54Q22 46 14 46Q12 52 20 58Q34 68 54 70Z" fill="#477538" />
    </g>
    <g fill="none" stroke="rgba(230,245,200,0.4)" strokeWidth="1.2" strokeLinecap="round"><path d="M52 62Q46 44 50 34Q52 24 44 12" /><path d="M64 62Q64 46 72 36Q78 26 78 14" /></g>
    <ellipse cx="60" cy="68" rx="10" ry="3" fill="#3d632f" stroke={INK} strokeWidth="0.8" />
  </>,
  // ながぐつ
  nagagutsu: () => <>
    <path d="M46 8H72V40Q72 46 80 48L96 52Q104 54 104 60V64H44Q42 44 46 8Z" fill="#e0b22e" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M44 62H104V66Q104 68 100 68H46Q43 68 44 62Z" fill="#7a5a1e" stroke={INK} strokeWidth="0.9" />
    <path d="M46 8H72V15H45.4Z" fill="#c99a20" stroke={INK} strokeWidth="0.9" />
    <path d="M52 20V44Q52 54 62 56" fill="none" stroke="rgba(255,250,220,0.6)" strokeWidth="3" strokeLinecap="round" />
    <path d="M30 30q-5 8 0 12q5 -4 0 -12Z" fill="#8fc7e6" stroke={INK} strokeWidth="0.7" /><path d="M22 46q-3 5 0 8q3 -3 0 -8Z" fill="#8fc7e6" stroke={INK} strokeWidth="0.6" />
  </>,
  // てがみのびん
  bottle: () => <g transform="rotate(-14 60 36)">
    <rect x="30" y="20" width="56" height="32" rx="12" fill="#cfeaf0" stroke={INK} strokeWidth="1.1" opacity="0.92" />
    <path d="M84 28Q94 28 96 31H104V41H96Q94 44 84 44Z" fill="#cfeaf0" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" opacity="0.92" />
    <rect x="103" y="30" width="9" height="12" rx="2" fill="#b98a5a" stroke={INK} strokeWidth="0.9" />
    <rect x="40" y="29" width="34" height="14" rx="2" fill="#fbf3dc" stroke={INK} strokeWidth="0.8" />
    <g stroke="rgba(90,70,40,0.4)" strokeWidth="0.8"><path d="M44 33h20M44 36h24M44 39h14" /></g>
    <rect x="55" y="28" width="4" height="16" fill="#d9453c" opacity="0.85" />
    <path d="M36 26Q52 22 70 24" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
  </g>,
  // プリンクラゲ: プリンの形のかさに、短い足
  purin: () => <>
    <g fill="none" stroke="#f3dfa8" strokeWidth="3" strokeLinecap="round">{[40, 50, 60, 70, 80].map((x, i) => <path key={i} d={`M${x} 44q${i % 2 ? 4 : -4} 8 0 14q${i % 2 ? -3 : 3} 5 0 9`} />)}</g>
    <path d="M34 46Q30 46 32 40L42 14Q44 10 60 10Q76 10 78 14L88 40Q90 46 86 46Q60 52 34 46Z" fill="#f4cf6a" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M42 14Q44 10 60 10Q76 10 78 14L80.5 20Q70 26 60 22Q50 18 39.6 20.6Z" fill="#8a4b1f" stroke={INK} strokeWidth="0.9" strokeLinejoin="round" />
    <path d="M40 26L36 40" fill="none" stroke="rgba(255,250,225,0.7)" strokeWidth="3" strokeLinecap="round" />
    {eye(52, 34, 2.2)}{eye(68, 34, 2.2)}
    <path d="M57 39q3 3 6 0" fill="none" stroke="rgba(60,40,20,0.6)" strokeWidth="1" strokeLinecap="round" />
    <g fill="#f08f8a" opacity="0.6"><ellipse cx="46.5" cy="38.5" rx="2.6" ry="1.6" /><ellipse cx="73.5" cy="38.5" rx="2.6" ry="1.6" /></g>
  </>,
}

/**
 * 図鑑の絵。silhouette: 影絵（まだ釣っていない）。
 * 絵だけでは何か分からないので、名前はとなりに文字で出す（ここでは aria-hidden）
 */
export function FishArt({ id, silhouette = false, className, style }: { id: string; silhouette?: boolean; className?: string; style?: CSSProperties }) {
  // 色の塗り方（グラデーション）の名前。魚の id も入れておく（別々に描かれた絵が同じページに並んでも、色が混ざらないように）
  const uid = `fish-${id}-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const look = FISH_LOOK[id], special = SPECIAL[id]
  return (
    <svg viewBox="0 0 120 72" aria-hidden className={className} data-fish={id} data-silhouette={silhouette || undefined}
      style={{ ...(silhouette ? { filter: 'brightness(0)', opacity: 0.22 } : null), ...style }}>
      {look ? <GenericFish s={look} uid={uid} /> : special ? special() : null}
    </svg>
  )
}
