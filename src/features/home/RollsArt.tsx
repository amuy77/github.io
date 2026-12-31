import type { ReactNode } from 'react'
import { cx } from '@/lib/cx'
import { BALL_R, BARS, BELLS, LOOP, RAMP, RUN_H, RUN_W, TUNNEL, WHEEL, trackOf } from './rollPath'
import { PIECES, type BallId, type Course, type PieceId } from './rolls'

/**
 * ころころコースの絵（えらぶボタン・できあがり・図かん）。LaRa のために描いたもの。3D（shop3d/rollPieces.ts）と同じ通り道から描く。
 * 1 = 1cm。段の左上のすみから、よこに 136・たてに 37
 */
const W = RUN_W * 100, H = RUN_H * 100, R = BALL_R * 100
const C = { leaf: '#7fb069', sea: '#5fb0cf', coral: '#ee7d68', lemon: '#f2c14e', pink: '#f4a6bd', gold: '#f0bb45', water: '#5fb0cf', hill: '#8dbb6a', wood: '#a07e58', dark: '#4a3a2c' }
const BARS_TINT = ['#ee7d68', '#f2b04e', '#a8c95f', '#5fb0cf', '#b48bd0']
const EDGE: Record<PieceId, string> = { saka: C.leaf, nami: C.sea, kaidan: C.wood, kururi: C.coral, jump: C.lemon, suisha: C.water, kane: C.gold, tonneru: C.hill }
const at = ([u, d]: readonly [number, number]): [number, number] => [u * W, d * H]
const n = (v: number) => Number(v.toFixed(1))
/** レールの線（玉の、すぐ下） */
function rails(id: PieceId): string[] {
  return trackOf(id).rails.map((way) => {
    const p = way.map(at)
    return p.map(([x, y], i) => {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return `${i ? 'L' : 'M'}${n(x - ((b[1] - a[1]) / l) * (R + 2))} ${n(y + ((b[0] - a[0]) / l) * (R + 2))}`
    }).join('')
  })
}
const LINES = Object.fromEntries(PIECES.map((p) => [p.id, rails(p.id)])) as Record<PieceId, string[]>

function more(id: PieceId): ReactNode {
  if (id === 'kaidan') return BARS.map((b, i) => { const [x, y] = at(b); return <rect key={i} x={n(x - 9.5)} y={n(y + R)} width={19} height={5} rx={2} fill={BARS_TINT[i]} /> })
  if (id === 'suisha') {
    const [x, y] = at([WHEEL.u, WHEEL.d]), r = WHEEL.r * 100 + 2
    return <g stroke={C.wood} strokeWidth={3} fill="none"><circle cx={x} cy={y} r={r} fill="#e6f4fa" />{[0, 60, 120].map((a) => <path key={a} d={`M${n(x - r * Math.cos((a * Math.PI) / 180))} ${n(y - r * Math.sin((a * Math.PI) / 180))}L${n(x + r * Math.cos((a * Math.PI) / 180))} ${n(y + r * Math.sin((a * Math.PI) / 180))}`} />)}</g>
  }
  if (id === 'kane') return BELLS.map((u) => <path key={u} d={`M${n(u * W)} 0c4 0 5 4 5.500 8l2.500 5h-16l2.500 -5c.5 -4 1.500 -8 5.500 -8z`} fill={C.gold} stroke="#c98a1e" strokeWidth={1.2} strokeLinejoin="round" />)
  if (id === 'tonneru') {
    const [ax, ay] = at(TUNNEL.a), [bx, by] = at(TUNNEL.b)
    return <><path d={`M${n(ax - 2)} ${n(by + 12)}V${n(ay)}C${n(ax + 2)} ${n(ay - 15)} ${n((ax + bx) / 2)} ${n(ay - 15)} ${n((ax + bx) / 2 + 6)} ${n(ay - 9)}S${n(bx + 2)} ${n(by - 12)} ${n(bx + 2)} ${n(by + 12)}z`} fill={C.hill} stroke="#5b8c4c" strokeWidth={1.500} strokeLinejoin="round" /><path d={`M${n((ax + bx) / 2 - 8)} ${n(by + 11)}a8 9 0 0 1 16 0z`} fill={C.dark} /></>
  }
  if (id === 'jump') { const [x, y] = at(RAMP.lip); return <path d={`M${n(x + 6)} ${n(y - 6)}Q${n(x + 22)} ${n(y - 18)} ${n(x + 36)} ${n(y + 1)}`} fill="none" stroke={C.coral} strokeWidth={2.500} strokeLinecap="round" strokeDasharray="1 6" /> }
  if (id === 'kururi') { const [x, y] = at([LOOP.u, LOOP.d]), r = LOOP.ru * W; return <circle cx={x} cy={n(y - r)} r={n(r + R)} fill="#fdeae5" stroke={C.coral} strokeWidth={4} /> }
  return null
}
function Marks({ id }: { id: PieceId }) {
  const back = id === 'kururi' || id === 'jump'
  return (
    <>
      {back && more(id)}
      {(id === 'kururi' ? [LINES[id][0], LINES[id][2]] : LINES[id]).map((d, i) => <path key={i} d={d} fill="none" stroke={id === 'jump' && i ? C.pink : EDGE[id]} strokeWidth={4.500} strokeLinecap="round" strokeLinejoin="round" />)}
      {!back && more(id)}
    </>
  )
}
/** しかけ 1 つ */
export function PieceArt({ id, className }: { id: PieceId; className?: string }) {
  return <svg viewBox={`-2 -6 ${W + 4} ${H + 18}`} className={cx('block', className)} aria-hidden><Marks id={id} /></svg>
}

const BALLS: Record<BallId, ReactNode> = {
  donguri: <><path d="M20 38c-9 -3 -14 -10 -13.500 -21h27c.5 11 -4.500 18 -13.500 21z" fill="#b5763a" /><path d="M11 21c.5 6 3 10 6 12" stroke="#d9a066" strokeWidth="2.200" fill="none" strokeLinecap="round" /><path d="M5 18c0 -7 6 -11 15 -11s15 4 15 11c-9 2.500 -21 2.500 -30 0z" fill="#7a5434" /><path d="M20 7V3" stroke="#5d3f27" strokeWidth="2.600" strokeLinecap="round" /></>,
  ki: <><circle cx="20" cy="20" r="16" fill="#e0b981" /><path d="M9 12c7 4 15 4 22 0M5 20c9 5 21 5 30 0M9 29c7 4 15 4 22 0" stroke="#b98a58" strokeWidth="2.400" fill="none" strokeLinecap="round" /></>,
  garasu: <><circle cx="20" cy="20" r="16" fill="#7fd0e6" /><path d="M20 5c-9 6 -9 12 0 15s9 9 0 15" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" /><path d="M27 8c-6 5 -6 9 1 13" stroke="#2f86b8" strokeWidth="3.400" fill="none" strokeLinecap="round" /></>,
  hyuga: <><circle cx="20" cy="21" r="15.500" fill="#ffd84a" /><path d="M12 15c2 -3 5 -4.500 8 -4.500" stroke="#fff3b8" strokeWidth="2.600" fill="none" strokeLinecap="round" /><path d="M20 6c3 -4 8 -4 10 -2c-2 4 -7 5 -10 2z" fill="#6fa352" /></>,
  shima: <><circle cx="20" cy="20" r="16" fill="#fff8ec" /><path d="M20 20L20 4A16 16 0 0 1 33.900 12z" fill="#ee6a5b" /><path d="M20 20L33.900 28A16 16 0 0 1 20 36z" fill="#4f9fc4" /><path d="M20 20L6.100 28A16 16 0 0 1 6.100 12z" fill="#f3c04c" /><circle cx="20" cy="20" r="16" fill="none" stroke="#e6d3b3" strokeWidth="1.400" /></>,
  yuki: <><circle cx="20" cy="20" r="16" fill="#fff" stroke="#bcd5e4" strokeWidth="1.800" /><path d="M20 12v16M13 16l14 8M27 16l-14 8" stroke="#9cc6dd" strokeWidth="2.200" strokeLinecap="round" /></>,
}
/** 玉 */
export function BallArt({ id, className }: { id: BallId; className?: string }) { return <svg viewBox="0 0 40 40" className={cx('block', className)} aria-hidden>{BALLS[id]}</svg> }

/** コースぜんぶ（板と、しかけ 5 段・玉） */
export function CourseArt({ course, className }: { course: Course; className?: string }) {
  return (
    <svg viewBox="-14 -40 164 246" className={cx('block', className)} aria-hidden>
      <path d="M-10 200V-14C-10 -32 30 -37 68 -37S146 -32 146 -14V200z" fill="#fdf3dd" stroke="#caa67d" strokeWidth="6" strokeLinejoin="round" />
      <svg x="-9" y="-32" width="24" height="24" viewBox="0 0 40 40">{BALLS[course.ball]}</svg>
      {course.rows.map((id, i) => <g key={i} transform={`translate(${i % 2 ? W : 0} ${n(i * H)})${i % 2 ? ' scale(-1 1)' : ''}`}><Marks id={id} /></g>)}
      <path d="M-7 197H143" stroke="#caa67d" strokeWidth="6" strokeLinecap="round" />
    </svg>
  )
}
