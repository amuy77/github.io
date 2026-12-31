/**
 * たこの絵の元（形ともよう）。2D の絵（KitesArt.tsx の SVG）と、3D のたこ（shop3d/kitePieces.ts の、はり紙）が、同じものを使う。
 * まん中が (0, 0)、上が −、はしは だいたい ±50。d は SVG の path（canvas の Path2D でも、そのまま読める）
 */
import { colorById, secretOf, type Kite, type ShapeId, type TailId } from './kites'

export interface Mark { d: string; fill?: string; line?: string; w?: number }
export interface Face {
  /** 紙の形 */
  outline: string
  /** 紙の中だけにかくもの（形からはみ出さない） */
  marks: Mark[]
  /** 形の外にも出るもの（みかんの葉・タコの口 など） */
  over: Mark[]
  fill: string
  /** ふちの色 */
  edge: string
}
const dot = (x: number, y: number, r: number, ry = r) => `M${x - r} ${y}a${r} ${ry} 0 1 0 ${2 * r} 0a${r} ${ry} 0 1 0 ${-2 * r} 0z`
const n1 = (v: number) => Math.round(v * 10) / 10
const starAt = (x: number, y: number, r: number, turn = 0) => 'M' + Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + turn + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; return `${n1(x + Math.cos(a) * q)} ${n1(y + Math.sin(a) * q)}` }).join('L') + 'z'

const OUTLINE: Record<ShapeId, string> = {
  hishi: 'M0 -48Q2 -48 4 -45L35 -11Q37 -8 35 -5L3 46Q0 50 -3 46L-35 -5Q-37 -8 -35 -11L-4 -45Q-2 -48 0 -48z',
  kaku: 'M-30 -45H30Q35 -45 35 -40V38Q35 43 30 43H-30Q-35 43 -35 38V-40Q-35 -45 -30 -45z',
  sankaku: 'M-8 -40Q0 -52 8 -40L46 28Q51 40 38 40H-38Q-51 40 -46 28z',
  maru: dot(0, 0, 43),
  // 横向きの魚（顔は左）。右に、しっぽのひれ
  sakana: 'M-48 2C-42 -26 -12 -36 16 -16C22 -12 26 -10 29 -12L44 -29Q50 -32 49 -24L45 0L49 25Q50 33 44 30L29 14C26 11 22 13 16 18C-12 36 -42 28 -48 2z',
}
/** しっぽ・糸のつくところ（よこ, たて） */
export const TAIL_AT: Record<ShapeId, readonly [number, number]> = { hishi: [0, 47], kaku: [0, 42], sankaku: [0, 39], maru: [0, 42], sakana: [6, 25] }
export const STRING_AT: Record<ShapeId, readonly [number, number]> = { hishi: [0, -8], kaku: [0, -4], sankaku: [0, 6], maru: [0, 0], sakana: [-6, 2] }

const INK = '#4a2d1e', CHEEK = '#f29a8a'
/** にこにこの顔（x・y: 目と目の間） */
const smile = (x: number, y: number, s = 1): Mark[] => [
  { d: dot(x - 13 * s, y, 3.6 * s, 4.6 * s) + dot(x + 13 * s, y, 3.6 * s, 4.6 * s), fill: INK },
  { d: dot(x - 21 * s, y + 9 * s, 4.6 * s, 3 * s) + dot(x + 21 * s, y + 9 * s, 4.6 * s, 3 * s), fill: CHEEK },
  { d: `M${x - 7 * s} ${y + 8 * s}q${7 * s} ${8 * s} ${14 * s} 0`, line: INK, w: 3.2 * s },
]
/** 魚の目 */
const fishEye = (): Mark[] => [{ d: dot(-29, -6, 6.4), fill: '#fffaf0' }, { d: dot(-30, -5.4, 3.5), fill: INK }]

function prints(k: Kite, ink: string): Mark[] {
  const fish = k.shape === 'sakana'
  switch (k.print) {
    case 'muji': return fish ? [{ d: 'M-14 -24q10 25 0 50', line: ink, w: 3 }] : []
    case 'shima': return [{ d: (fish ? [-10, 6, 22, 38] : []).map((x) => `M${x} -40h7v80h-7z`).join('') || [-38, -16, 6, 28].map((y) => `M-52 ${y}h104v10h-104z`).join(''), fill: ink }]
    case 'tama': return [{ d: (fish ? [[-8, -14], [-6, 10], [10, -2], [40, -16], [40, 16]] : [[0, -27], [-17, -8], [17, -8], [0, 10], [-19, 27], [19, 27]]).map(([x, y]) => dot(x, y, 6)).join(''), fill: ink }]
    case 'hoshi': return [{ d: fish ? starAt(-2, 0, 15) + starAt(39, 0, 7, 0.3) : starAt(0, -4, 21) + starAt(-20, 27, 8, 0.3) + starAt(20, 27, 8, -0.3), fill: ink }]
    case 'nami': return (fish ? [-16, 0, 16] : [-24, -4, 16, 34]).map((y) => ({ d: `M${fish ? -14 : -56} ${y}q7 -9 14 0t14 0t14 0t14 0t14 0t14 0t14 0t14 0`, line: ink, w: 4.4 }))
    case 'kao': return fish ? [{ d: dot(-22, 8, 5, 3.4), fill: CHEEK }, { d: 'M-44 9q7 7 13 3', line: INK, w: 3 }] : smile(0, k.shape === 'sankaku' ? 8 : k.shape === 'hishi' ? -12 : -5, k.shape === 'hishi' ? 0.86 : 1.08)
  }
}
/** たこの絵。「ひみつのたこ」の組み合わせになると、それらしい絵に変わる */
export function faceOf(k: Kite): Face {
  const { hex, ink } = colorById(k.color), eye = k.shape === 'sakana' ? fishEye() : []
  const f: Face = { outline: OUTLINE[k.shape], marks: [...prints(k, ink), ...eye], over: [], fill: hex, edge: shade(hex, 0.78) }
  switch (secretOf(k)?.id) {
    case 'tako': return { ...f, marks: [...smile(0, -8, 1.1).slice(0, 2)], over: [{ d: dot(0, 11, 8.5, 7), fill: shade(hex, 0.8) }, { d: dot(0, 11.4, 4, 3.2), fill: INK }] }
    case 'tai': return { ...f, marks: [{ d: 'M-14 -26q9 26 0 52', line: '#ffd9c2', w: 3 }, { d: [[-2, -10], [10, -4], [-2, 8], [12, 8]].map(([x, y]) => `M${x - 5} ${y}a5 5 0 0 0 10 0`).join(''), line: '#ffd9c2', w: 2.6 }, { d: 'M52 -40L38 -22L38 22L52 40z', fill: '#f0a24a' }, ...eye] }
    case 'kujira': return { ...f, marks: [{ d: 'M-52 9Q-10 20 20 13L10 50H-60z', fill: '#e9f5ff' }, ...eye.slice(1), { d: 'M-45 10q9 6 17 1', line: INK, w: 2.6 }], over: [{ d: 'M-14 -31q-1 -9 -9 -10M-14 -31q1 -9 9 -10', line: '#8fd0ee', w: 4 }] }
    case 'koi': return { ...f, marks: [{ d: [-6, 6, 18].flatMap((x) => [-14, -4, 6, 16].map((y) => `M${x} ${y - 6}a6 6 0 0 1 0 12`)).join(''), line: ink, w: 3.4 }, { d: 'M-15 -40q9 40 0 80', line: ink, w: 5 }, ...eye] }
    case 'suika': return { ...f, marks: [{ d: 'M-60 26H60V50H-60z', fill: '#4f9a52' }, { d: 'M-60 22H60V28H-60z', fill: '#eef6cf' }, { d: [[0, -18], [-11, 0], [11, 0], [-21, 14], [0, 14], [21, 14]].map(([x, y]) => dot(x, y, 2.6, 4)).join(''), fill: INK }] }
    case 'onigiri': return { ...f, marks: [{ d: 'M-17 12H17V50H-17z', fill: '#33413a' }] }
    case 'mikan': return { ...f, marks: [{ d: [[-22, 14], [-6, 26], [15, 22], [26, 4], [-28, -8]].map(([x, y]) => dot(x, y, 1.7)).join(''), fill: '#c96f25' }], over: [{ d: 'M0 -41q3 -12 20 -11q-3 13 -20 11z', fill: '#5d9b4e' }, { d: dot(0, -40, 3.4), fill: '#476f3c' }] }
    case 'nagare': return { ...f, marks: [{ d: starAt(0, -8, 27), fill: '#fff6d8' }, ...smile(0, -9, 0.5)] }
    case 'hanabi': return { ...f, marks: [{ d: Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6, c = Math.cos(a), s = Math.sin(a); return `M${n1(c * 10)} ${n1(s * 10)}L${n1(c * 26)} ${n1(s * 26)}` }).join(''), line: '#ffd76b', w: 3.6 }, { d: Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6 + 0.26; return dot(n1(Math.cos(a) * 34), n1(Math.sin(a) * 34), 2.8) }).join(''), fill: '#ff9db8' }, { d: dot(0, 0, 5), fill: '#fffaf0' }] }
    case 'yakko': return { ...f, marks: [{ d: 'M-40 -50H40V-30Q0 -42 -40 -30z', fill: '#2c3b57' }, { d: dot(0, -8, 24, 22), fill: '#fff3dc' }, { d: 'M-16 -17l11 4M16 -17l-11 4', line: INK, w: 4 }, { d: dot(-9, -7, 3) + dot(9, -7, 3), fill: INK }, { d: 'M-7 4q7 5 14 0', line: INK, w: 3 }, { d: 'M-40 20L0 38L40 20V50H-40z', fill: '#e9f5ff' }, { d: starAt(0, 34, 0.1) + dot(-22, 36, 5) + dot(22, 36, 5), fill: '#dd5747' }] }
    case 'obake': return { ...f, marks: [{ d: dot(-11, -11, 4, 6.4) + dot(11, -11, 4, 6.4), fill: INK }, { d: dot(0, 4, 5, 7), fill: INK }, { d: dot(-19, 0, 4, 2.6) + dot(19, 0, 4, 2.6), fill: CHEEK }] }
    default: return f
  }
}
/** 色を、少し濃く（k < 1）・うすく（k > 1）する */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.round(Math.max(0, Math.min(255, k <= 1 ? v * k : v + (255 - v) * (k - 1))))
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('')
}
/** しっぽの、ふたつの色（白いたこは、もようの色も使う） */
export function tailColors(k: Kite): [string, string] {
  const { hex, ink } = colorById(k.color)
  return k.color === 'shiro' ? ['#e98a78', '#fbf6ea'] : [hex, k.color === 'ki' ? '#fff6d8' : ink]
}
/** しっぽの絵（(0, 0) から下へ。長さは 46 くらい・はばは ±24 まで） */
export function tailMarks(tail: TailId, [a, b]: [string, string]): Mark[] {
  const edge = shade(a, 0.78), at: [number, number][] = [[3.2, 9], [0, 19], [-3.2, 28], [0.4, 38]]
  if (tail === 'hira') return [a, b].map((c, i) => ({ d: `M${i * 5 - 5} 0q9 11 1 22t2 24h7q-9 -13 -2 -24t-1 -22z`, fill: c, line: edge, w: 0.8 }))
  if (tail === 'ashi') return [-17, -6, 6, 17].map((x, i) => ({ d: `M${x} -4q${i < 2 ? -7 : 7} 9 0 18t${i % 2 ? 3 : -3} 17`, line: i % 2 ? a : shade(a, 0.86), w: 6.4 }))
  return [{ d: 'M0 0q7 9 0 18t0 18q3 5 1 9', line: '#a98f6f', w: 1.6 }, ...at.map(([x, y], i): Mark => {
    const c = i % 2 ? b : a, s = i % 2 ? -13 : 13
    if (tail === 'wa') return { d: dot(x, y, 5.2), line: c === b ? shade(b, 0.94) : c, w: 3.2 }
    if (tail === 'hata') return { d: `M${x} ${y - 4.5}l${s} 4.5l${-s} 4.5z`, fill: c, line: edge, w: 0.8 }
    return { d: `M${x} ${y}l-9 -5v10zM${x} ${y}l9 -5v10z`, fill: c, line: edge, w: 0.8 }
  })]
}
