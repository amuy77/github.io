import type { LaraPose, LaraProp } from './laraFigure'
import type { LifePart } from './shopLayout'

/**
 * お店の外（テラス・花壇・浜辺）の間取りと、LaRa が外で歩く道。
 * 座標は外のエリアの中の座標（x: 右、z: 手前＝海の方、y: 上。地面は y = 0）。シーンでは OUT_ORIGIN だけずらして置く
 * （お店の中とは離れた場所に置き、ドアを出入りするときに画面を切り替える）。
 * 歩く道は、地面を細かいマス目に区切って、建物・花壇・ヤシの木などを避ける最短の道を探す（A*）。
 * 絵（three.js のメッシュ）は shopScene.ts の buildOutside。ここは純粋なデータと計算だけなので、単体テストで確かめられる
 */
export const OUT_ORIGIN: [number, number, number] = [60, 0, 0]

/** 歩ける範囲（この外は生け垣と海） */
export const FIELD = { x0: -8.6, x1: 8.6, z0: -6.2, z1: 5.2 }
/** 草地と砂浜の境目 / 波打ちぎわ（ここから先は海） */
export const SAND_Z = 1.8
export const SHORE_Z = 5.6

/** お店の外観（正面＝ドアのある面が z1） */
export const CAFE = { x0: -6.6, x1: -1.0, z0: -7.4, z1: -3.0, wallH: 2.6 }
export const DOOR_X = -3.8
/** 出入りする場所（ドアの前） */
export const DOOR_SPOT: [number, number] = [DOOR_X, CAFE.z1 + 0.6]
export const MAILBOX: [number, number] = [-2.2, -2.4]
/** 黒板の立て看板 */
export const SIGNBOARD: [number, number] = [-1.4, -1.6]
/** テラス（ウッドデッキ。お店の右側）と、テーブル・椅子 */
export const DECK = { x0: -1.0, x1: 3.8, z0: -6.0, z1: -1.8, h: 0.12 }
export const TABLE: [number, number] = [1.7, -3.9]
export const CHAIR: [number, number] = [0.95, -3.9]
export const CHAIR2: [number, number] = [2.45, -3.9]
/** 椅子の座面の高さ（デッキの上） */
export const SEAT_TOP = DECK.h + 0.44
/** 花壇（お店の左手前） */
export const BED = { x0: -8.0, x1: -5.2, z0: -1.6, z1: 0.8, h: 0.28 }
/** ヤシの木 / ビーチパラソル / タオル / 岩（x, z, 半径） */
export const PALMS: [number, number][] = [[5.6, -4.2], [7.2, 0.4], [-7.6, 3.2], [6.4, 3.9]]
export const UMBRELLA: [number, number] = [3.3, 3.3]
export const TOWEL: [number, number] = [2.4, 3.8]
export const ROCKS: [number, number, number][] = [[-6.0, 4.7, 0.5], [7.7, 4.7, 0.42], [-2.9, 5.0, 0.3]]

/** 歩けない場所（円 / 長方形）。LaRa の体の太さぶん広げて判定する */
type Obstacle = { kind: 'circle'; x: number; z: number; r: number } | { kind: 'rect'; x0: number; x1: number; z0: number; z1: number }
export const OBSTACLES: Obstacle[] = [
  { kind: 'rect', x0: CAFE.x0, x1: CAFE.x1, z0: CAFE.z0, z1: CAFE.z1 },
  { kind: 'rect', x0: BED.x0, x1: BED.x1, z0: BED.z0, z1: BED.z1 },
  { kind: 'circle', x: MAILBOX[0], z: MAILBOX[1], r: 0.18 },
  { kind: 'circle', x: SIGNBOARD[0], z: SIGNBOARD[1], r: 0.32 },
  { kind: 'circle', x: TABLE[0], z: TABLE[1], r: 0.45 },
  { kind: 'circle', x: CHAIR[0], z: CHAIR[1], r: 0.22 },
  { kind: 'circle', x: CHAIR2[0], z: CHAIR2[1], r: 0.22 },
  { kind: 'circle', x: UMBRELLA[0], z: UMBRELLA[1], r: 0.12 },
  ...PALMS.map(([x, z]) => ({ kind: 'circle' as const, x, z, r: 0.3 })),
  ...ROCKS.map(([x, z, r]) => ({ kind: 'circle' as const, x, z, r })),
]
/** LaRa の体の太さ（障害物からこれだけ離れて歩く） */
const BODY = 0.3

/** その場所の地面の高さ（デッキの上は少し高い） */
export const groundY = (x: number, z: number) => (x >= DECK.x0 && x <= DECK.x1 && z >= DECK.z0 && z <= DECK.z1 ? DECK.h : 0)

/** その点に LaRa が立てないか（範囲の外・海・障害物のそば） */
export function outsideBlocked(x: number, z: number): boolean {
  if (x < FIELD.x0 || x > FIELD.x1 || z < FIELD.z0 || z > FIELD.z1) return true
  for (const o of OBSTACLES) {
    if (o.kind === 'circle') { if (Math.hypot(x - o.x, z - o.z) < o.r + BODY) return true }
    else if (x > o.x0 - BODY && x < o.x1 + BODY && z > o.z0 - BODY && z < o.z1 + BODY) return true
  }
  return false
}

// ---------- マス目と A* ----------
const CELL = 0.25
const COLS = Math.ceil((FIELD.x1 - FIELD.x0) / CELL) + 1
const ROWS = Math.ceil((FIELD.z1 - FIELD.z0) / CELL) + 1
const cx = (i: number) => FIELD.x0 + (i % COLS) * CELL
const cz = (i: number) => FIELD.z0 + Math.floor(i / COLS) * CELL
const cellOf = (x: number, z: number) => {
  const c = Math.round((x - FIELD.x0) / CELL), r = Math.round((z - FIELD.z0) / CELL)
  return Math.min(ROWS - 1, Math.max(0, r)) * COLS + Math.min(COLS - 1, Math.max(0, c))
}
let blockedGrid: Uint8Array | null = null
const grid = () => {
  if (!blockedGrid) { blockedGrid = new Uint8Array(COLS * ROWS); for (let i = 0; i < COLS * ROWS; i++) blockedGrid[i] = outsideBlocked(cx(i), cz(i)) ? 1 : 0 }
  return blockedGrid
}

/** 立てない点なら、いちばん近い立てる点へずらす */
export function nearestFree(x: number, z: number): [number, number] {
  if (!outsideBlocked(x, z)) return [x, z]
  const g = grid()
  let best = -1, bestD = Infinity
  for (let i = 0; i < g.length; i++) {
    if (g[i]) continue
    const d = (cx(i) - x) ** 2 + (cz(i) - z) ** 2
    if (d < bestD) { bestD = d; best = i }
  }
  return [cx(best), cz(best)]
}

/** 2 点の間をまっすぐ歩けるか（細かく区切って、どこも障害物にかからないか） */
function clear(a: [number, number], b: [number, number]) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.08)
  for (let k = 1; k < n; k++) if (outsideBlocked(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n)) return false
  return true
}

/**
 * from から to までの道（曲がり角の点の並び。from は含まず、最後は to）。to に立てなければ近くの立てる点へ。
 * マス目の上で A*（8 方向）→ 見通せるところは曲がり角を省いて、まっすぐにする
 */
export function findOutsidePath(from: [number, number], to: [number, number]): [number, number][] {
  const goal = nearestFree(to[0], to[1])
  const start = outsideBlocked(from[0], from[1]) ? nearestFree(from[0], from[1]) : from
  if (clear(start, goal)) return [goal]
  const g = grid(), s = cellOf(start[0], start[1]), e = cellOf(goal[0], goal[1])
  const cost = new Float64Array(COLS * ROWS).fill(Infinity), prev = new Int32Array(COLS * ROWS).fill(-1), done = new Uint8Array(COLS * ROWS)
  const h = (i: number) => Math.hypot(cx(i) - cx(e), cz(i) - cz(e))
  // 小さな二分ヒープ（[f, セル]）
  const heap: [number, number][] = []
  const push = (f: number, i: number) => {
    heap.push([f, i]); let k = heap.length - 1
    while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p }
  }
  const pop = () => {
    const top = heap[0], last = heap.pop()!
    if (heap.length) {
      heap[0] = last; let k = 0
      for (;;) {
        const l = 2 * k + 1, r = l + 1; let m = k
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r
        if (m === k) break
        ;[heap[m], heap[k]] = [heap[k], heap[m]]; k = m
      }
    }
    return top
  }
  cost[s] = 0; push(h(s), s)
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
  while (heap.length) {
    const [, u] = pop()
    if (done[u]) continue
    done[u] = 1
    if (u === e) break
    const uc = u % COLS, ur = Math.floor(u / COLS)
    for (const [dc, dr] of steps) {
      const c = uc + dc, r = ur + dr
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue
      const v = r * COLS + c
      if (g[v] || done[v]) continue
      // 斜めは、角をかすめないように両隣も通れるときだけ
      if (dc && dr && (g[ur * COLS + c] || g[r * COLS + uc])) continue
      const nc = cost[u] + (dc && dr ? Math.SQRT2 : 1) * CELL
      if (nc < cost[v]) { cost[v] = nc; prev[v] = u; push(nc + h(v), v) }
    }
  }
  if (prev[e] < 0 && e !== s) return [goal]   // 行けないときは、まっすぐ（ほぼ起きない）
  const cells: number[] = []
  for (let i = e; i !== s && i >= 0; i = prev[i]) cells.unshift(i)
  const pts: [number, number][] = cells.map((i) => [cx(i), cz(i)])
  pts[pts.length - 1] = goal
  // 見通せるところは一気に進む（ひもを引っぱるように曲がり角を減らす）
  const out: [number, number][] = []
  let at = start, i = 0
  while (i < pts.length) {
    let j = pts.length - 1
    while (j > i && !clear(at, pts[j])) j--
    out.push(pts[j]); at = pts[j]; i = j + 1
  }
  return out
}

// ---------- 外ですること ----------
export type OutActivity = 'garden' | 'flowers' | 'shells' | 'sea' | 'terrace' | 'sunbathe' | 'dance' | 'stretch' | 'stroll'
export interface OutSpot {
  id: OutActivity
  /** 立つ場所（座るときは座る前に立つ場所） */
  at: [number, number]
  /** 向き（rotation.y。0 = 海の方＝手前、π = お店の方） */
  face: number
  pose: LaraPose; prop?: LaraProp; emote?: string
  stay: [number, number]
  /** 座る場所（x, 足元の高さ, z）。着いたら最後にここへ上がる */
  seat?: [number, number, number]
}
export const OUT_SPOTS: Record<OutActivity, OutSpot> = {
  // 花壇に水やり / しゃがんでお花に話しかける
  garden: { id: 'garden', at: [BED.x1 + 0.55, -0.4], face: -Math.PI / 2, pose: 'water', prop: 'watering', emote: '♡', stay: [8, 12] },
  flowers: { id: 'flowers', at: [-6.6, BED.z1 + 0.55], face: Math.PI, pose: 'crouch', emote: '♡', stay: [7, 10] },
  // 波打ちぎわで貝がら探し / 海を眺める
  shells: { id: 'shells', at: [-1.3, 4.6], face: 0.3, pose: 'crouch', emote: '!', stay: [6, 9] },
  sea: { id: 'sea', at: [0.8, 5.0], face: 0, pose: 'gaze', emote: '♪', stay: [10, 15] },
  // テラスの椅子でコーヒー
  terrace: { id: 'terrace', at: [CHAIR[0] - 0.62, CHAIR[1]], face: Math.PI / 2, pose: 'rest', prop: 'cup', emote: '♡', stay: [16, 26], seat: [CHAIR[0], SEAT_TOP - 0.14, CHAIR[1]] },
  // タオルの上でごろごろ / 砂浜で踊る / 伸び / ふらふら散歩
  sunbathe: { id: 'sunbathe', at: [TOWEL[0], TOWEL[1]], face: Math.PI / 2, pose: 'lie', emote: '♪', stay: [10, 14] },
  dance: { id: 'dance', at: [4.8, 2.4], face: 0, pose: 'dance', emote: '♪', stay: [8, 11] },
  stretch: { id: 'stretch', at: [0.4, 3.4], face: 0, pose: 'stretch', stay: [4, 6] },
  stroll: { id: 'stroll', at: [0, 0], face: 0, pose: 'lookaround', stay: [3, 6] },
}
/** 外にいるときの、時間帯ごとの選ばれやすさ（朝は花壇、夕方は海） */
export const OUT_PLAN: Record<LifePart, [OutActivity, number][]> = {
  morning: [['garden', 3], ['flowers', 2], ['stretch', 2], ['sea', 1], ['stroll', 1]],
  day: [['sea', 2], ['shells', 2], ['terrace', 2], ['sunbathe', 1], ['dance', 1], ['garden', 1], ['flowers', 1], ['stroll', 2]],
  evening: [['sea', 3], ['terrace', 2], ['shells', 1], ['stroll', 1]],
  late: [['sea', 2], ['terrace', 1], ['stroll', 1]],
  sleep: [['stroll', 1]],
}
/** ふらふら散歩の行き先の候補（草地と砂浜のあちこち） */
export const STROLL_POINTS: [number, number][] = [[-3.6, 0.6], [-0.6, 1.2], [2.4, 0.4], [4.6, -1.2], [-4.6, 3.0], [0.2, 2.6], [4.6, 4.4], [-3.6, 4.2], [6.0, 2.0]]
