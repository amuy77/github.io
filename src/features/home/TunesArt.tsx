import { cx } from '@/lib/cx'
import { MAX, REST, TINTS, TONES, type Score } from './tunes'

const W = 10, TOP = 7, STEP = 3.5, H = TOP + STEP * 7 + 7
const yOf = (n: number) => TOP + (7 - n) * STEP

/**
 * 歌の絵: 左から右へ、鳴る順に。高い音ほど上。色は、たたいた貝の色。やすみは、小さな点。
 * room: ますの数（作っている間は、いつも MAX。のこりのますも見せる）/ wide: よこの幅（音 何こ分か。みじかい歌は、まん中に）/ at: いま鳴っている音（大きくなる）/ hidden: まだ見つけていない（色を出さない）
 */
export function TunesArt({ score, room, wide = 8, at = -1, hidden, className }: { score: Score; room?: number; wide?: number; at?: number; hidden?: boolean; className?: string }) {
  const n = Math.min(MAX, room ?? Math.max(wide, score.length)), w = n * W + 6, pad = room ? 3 : 3 + ((n - score.length) * W) / 2
  const pts = [...score].map((c, i) => ({ c, i, x: pad + (i + 0.5) * W, y: c === REST ? TOP + STEP * 3.5 : yOf(Number(c)) }))
  const line = pts.filter((p) => p.c !== REST).map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join('')
  return (
    <svg viewBox={`0 0 ${w} ${H}`} className={cx('block w-full rounded-card', hidden ? 'bg-[#f0e9dc]' : 'bg-[#fdf3dd]', className)} aria-hidden="true">
      {/* 波の線（五線のかわり） */}
      {[1.5, 3.5, 5.5].map((k) => <path key={k} d={`M3 ${TOP + STEP * k}h${w - 6}`} stroke={hidden ? '#ddd2bf' : '#ecdcb9'} strokeWidth="0.7" strokeLinecap="round" />)}
      {room !== undefined && Array.from({ length: n - score.length }, (_, i) => <circle key={i} cx={pad + (score.length + i + 0.5) * W} cy={TOP + STEP * 3.5} r={i ? 0.9 : 1.6} fill={i ? '#d9c79f' : '#c08a2c'} />)}
      <path d={line} fill="none" stroke={hidden ? '#cbbfa9' : '#d9bf86'} strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map(({ c, i, x, y }) => c === REST
        ? <circle key={i} cx={x} cy={y} r={i === at ? 2 : 1.4} fill="#a8967a" />
        : <g key={i}>
            {i === at && <circle cx={x} cy={y} r="6.6" fill={TINTS[Number(c)]} opacity="0.3" />}
            <circle cx={x} cy={y} r={i === at ? 5 : 4} fill={hidden ? '#b9ad99' : TINTS[Number(c)]} stroke="#fffdf6" strokeWidth="1" />
          </g>)}
    </svg>
  )
}
/** 貝の名前の、色つきの丸（図かんの手がかりの「ドドソソ」に） */
export function ToneDots({ clue }: { clue: string }) {
  const parts = clue.split(' ').map((p) => p.match(/ファ|[ドレミソラシ]/g) ?? [])
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {parts.map((p, i) => (
        <span key={i} className="flex gap-1">
          {p.map((s, j) => <span key={j} className="inline-flex h-7 min-w-7 items-center justify-center rounded-full border-2 px-0.5 text-[14px] font-bold text-espresso-900" style={{ borderColor: TINTS[TONES.indexOf(s as (typeof TONES)[number])] }}>{s}</span>)}
        </span>
      ))}
    </span>
  )
}
