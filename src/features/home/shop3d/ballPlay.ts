import { BALL_R } from './laraFigure'
import { BALL_X, BALL_Z, NODES, SPOTS } from './shopLayout'

/**
 * LaRa とボールで遊ぶ: お店のバランスボールをつつくと、かけてきた LaRa の足もとへころがって、LaRa がこっち（画面の手前）へけってくれる。
 * 手前に来たボールをまたつつくと、LaRa に返る。続けるとラリーになる。
 * ここは道すじと動きだけ（絵に当てはめるのは shopScene）。つつかれなければ何も起きないし、途中でやめても何も減らない。
 *
 * ボールの道は、置き場所（窓辺）→ LaRa の足もと → 手前 の折れ線。ボールはいつもこの線の上にいて、s はその道のり。
 */
const [cx, , cz] = NODES[SPOTS.ballCatch.node]
/** LaRa の足もとからボールの中心まで */
const REACH = 0.5
const HOME = [BALL_X, BALL_Z] as const
/** 手前で止まる所（客席 2 つの間の、広い床） */
export const YOU = [1.7, 2.9] as const
const reach = REACH / Math.hypot(YOU[0] - cx, YOU[1] - cz)
/** LaRa の足もと（LaRa から見て、手前の方向へ REACH） */
export const FOOT = [cx + (YOU[0] - cx) * reach, cz + (YOU[1] - cz) * reach] as const
const leg = (a: readonly [number, number], b: readonly [number, number]) => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  return { a, len, x: (b[0] - a[0]) / len, z: (b[1] - a[1]) / len }
}
export const LEGS = [leg(HOME, FOOT), leg(FOOT, YOU)] as const
/** 道のり: 0 = 置き場所・AT_FOOT = LaRa の足もと・AT_YOU = 手前 */
export const AT_FOOT = LEGS[0].len, AT_YOU = LEGS[0].len + LEGS[1].len

/** 道のり s の場所と、そこまでにころがった角度（区間ごと） */
export function ballAt(s: number) {
  const first = Math.min(s, AT_FOOT), second = Math.max(0, s - AT_FOOT), [p, q] = LEGS
  return {
    x: second ? q.a[0] + q.x * second : p.a[0] + p.x * first,
    z: second ? q.a[1] + q.z * second : p.a[1] + p.z * first,
    turns: [first / BALL_R, second / BALL_R] as const,
  }
}

/** けりはじめてから足がボールに当たるまでの秒数・けるポーズの秒数 */
export const KICK_AT = 0.24, KICK_SEC = 0.6
/** けったあと、LaRa がその場でつぎを待っている秒数 */
export const WAIT_SEC = 9
/** つつかれてその場ではずむ 1 回の秒数と高さ */
export const HOP_SEC = 0.42
export const hopAt = (t: number) => Math.sin(((t % HOP_SEC) / HOP_SEC) * Math.PI) * 0.2
/** ころがる: u（0〜1）のときの、進み具合と、床から浮いている高さ（はじめは速くて高くはずみ、だんだん静かに止まる） */
export function rollAt(u: number): { k: number; up: number } {
  const v = Math.min(1, Math.max(0, u)), rest = 1 - v
  return { k: 1 - rest ** 1.9, up: Math.abs(Math.sin(v * Math.PI * 3)) * rest ** 1.6 * 0.34 }
}
/** ころがる秒数（ひとりでに置き場所へ戻るときは、はずまずにゆっくり） */
export const ROLL_SEC = 1.1, HOME_SPEED = 2.8
/** 手前の側にいる LaRa は、ボールの通る所を横切ってやってくる。奥へ入るまで、ボールは置き場所ではずんで待つ */
export const inTheWay = (z: number) => z > cz + 0.2

/** いままででいちばん続いた回数を、この端末に覚える（key ごと）。前の記録（4 回から）を抜いた、その 1 回だけ true */
let before = 0
export function noteRally(key: string, n: number): boolean {
  try {
    const best = Number(localStorage.getItem(key)) || 0
    if (n === 1) before = best   // ラリーの始まり
    if (n > best) { localStorage.setItem(key, String(n)); window.dispatchEvent(new Event('lara-ball')) }
  } catch { return false }
  return before >= 4 && n === before + 1
}
