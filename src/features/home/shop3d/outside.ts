import type { LaraPose, LaraProp } from './laraFigure'
import type { LifePart } from './shopLayout'

/**
 * お店のまわりの島（庭・テラス・花壇・浜辺）の間取りと、LaRa が外で歩く道。
 * 座標はお店の中と同じ（x: 右、z: 手前＝正面の浜辺の方、y: 上。地面は y = 0）。お店の中と外はひとつながりで、
 * 玄関マット（shopLayout の door）からドアを出ると、そのまま庭に出る。
 * 外で歩く道は、地面を細かいマス目に区切って、建物・花壇・ヤシの木などを避ける最短の道を探す（A*）。
 * 絵（three.js のメッシュ）は shopScene.ts の buildOutside。ここは純粋なデータと計算だけなので、単体テストで確かめられる
 */

/** お店の建物の足元（床と土台）。壁の高さ wallH。正面（z1）と右（x1）は、中を見せるために壁を外してある */
export const ROOM = { x0: -3.4, x1: 4.6, z0: -2.8, z1: 5.5, wallH: 3.1 }
/** ドアの位置（正面の壁の右寄り。中の玄関マットの前） */
export const DOOR_X = 3.0
/** ドアを出たところ（外の道はここから始まり、ここへ帰ってくる） */
export const DOOR_SPOT: [number, number] = [DOOR_X, ROOM.z1 + 0.75]

/** 島: 草地の端・砂浜の端（角の丸い長方形）。草地と砂浜の境目（正面）/ 波打ちぎわ（正面。ここから先は海） */
export const SAND_Z = 8.7
export const SHORE_Z = 11.4
export const GRASS = { x0: -12.5, x1: 14.5, z0: -7.8, z1: SAND_Z }
export const SAND = { x0: -14.4, x1: 16.4, z0: -9.6, z1: SHORE_Z + 0.4 }
/** 歩ける範囲（この外は波打ちぎわと海） */
export const FIELD = { x0: -11.4, x1: 13.4, z0: -6.4, z1: SHORE_Z - 0.4 }

/** 外の郵便受け（ドアの左）・ドアの両脇の鉢植え・黒板の立て看板 */
export const MAILBOX: [number, number] = [1.9, ROOM.z1 + 0.55]
export const DOOR_POTS: [number, number][] = [[DOOR_X - 0.85, ROOM.z1 + 0.5], [DOOR_X + 0.85, ROOM.z1 + 0.5]]
export const SIGNBOARD: [number, number] = [4.4, ROOM.z1 + 1.2]
/** テラス（ウッドデッキ。お店の右どなり）と、テーブル・椅子 */
export const DECK = { x0: ROOM.x1 + 0.14, x1: 9.6, z0: -2.4, z1: 2.4, h: 0.1 }
export const TABLE: [number, number] = [7.2, -0.1]
export const CHAIR: [number, number] = [6.45, -0.1]
export const CHAIR2: [number, number] = [7.95, -0.1]
/** 椅子の座面の高さ（デッキの上） */
export const SEAT_TOP = DECK.h + 0.44
/**
 * テラスに増えていく家具（features/home/terrace.ts の順: ランタン → 鉢植え → ベンチ → 2 つ目のテーブル → ハンモック）の置き場所。
 * まだ届いていないうちも、LaRa はその場所をよけて歩く（届いた日に道が変わらないように。空いた床をよけても気づかれない）
 */
/** ランタン 2 つ（デッキの手前の左の角。x, z, 高さ） */
export const LANTERNS: [number, number, number][] = [[5.14, 2.08, 0.5], [5.52, 2.2, 0.34]]
/** 大きな鉢植え（デッキの奥の右の角） */
export const TERRACE_PLANT: [number, number] = [9.2, -1.95]
/** ベンチ（デッキの奥、ガーランドの下。x・z は真ん中、w は幅、d は奥行き、seat は座面の高さ＝デッキの上から） */
export const BENCH = { x: 8.0, z: -1.95, w: 1.7, d: 0.5, seat: 0.42 }
/** 2 つ目のテーブルと、丸い腰かけ 2 つ（デッキの手前の右） */
export const TABLE2: [number, number] = [8.6, 1.55]
export const STOOLS: [number, number][] = [[7.98, 1.55], [9.22, 1.55]]
/**
 * ハンモック（デッキの右どなりの草の上。柱と、右のヤシの木の間に吊るす）。
 * post: 柱の足元、span: 柱からヤシの木までの長さ（x の向き）、tie: 結ぶ高さ、sag: 布の真ん中が下がる深さ
 */
export const HAMMOCK = { post: [10.0, 1.6] as [number, number], span: 1.8, tie: 1.02, sag: 0.4 }
/** 届いた家具を見せるときに、LaRa が立つ場所（TERRACE_ITEMS の順。その家具のすぐそば） */
export const TERRACE_LOOK: [number, number][] = [[6.2, 1.5], [8.5, -0.95], [BENCH.x, BENCH.z + 0.68], [8.0, 0.62], [HAMMOCK.post[0] + HAMMOCK.span / 2, HAMMOCK.post[1] + 0.7]]
/** 花壇（お店の正面、飛び石の左どなり。育つのが楽しみな場所なので、スマホでお店の中を見ているときも全体が見える位置に） */
export const BED = { x0: -1.3, x1: 1.5, z0: 6.8, z1: 8.1, h: 0.28 }
/** ヤシの木（x, z, 高さ）。お店の裏のものは、壁の上から葉がのぞく */
export const PALMS: [number, number, number][] = [[-7.2, 9.6, 3.2], [10.8, 8.9, 3.4], [11.8, 1.6, 3.0], [-8.4, 6.4, 2.8], [-1.4, -5.2, 3.3], [3.4, -6.0, 3.8], [-6.2, -4.2, 3.4], [8.6, -5.9, 3.6]]
/** ビーチパラソル / タオル / 岩（x, z, 半径） */
export const UMBRELLA: [number, number] = [6.6, 9.7]
export const TOWEL: [number, number] = [5.7, 10.15]
export const ROCKS: [number, number, number][] = [[-5.2, 10.7, 0.5], [9.4, 10.8, 0.42], [-0.9, 10.95, 0.3]]

/**
 * 桟橋（砂浜のまんなかから海へのびる板の道。高さ h）。先っぽに置き竿があって、ここで釣りをする（features/home/fishing.ts）。
 * LaRa は桟橋の上も歩ける（海の上で歩けるのは、ここだけ）
 */
export const PIER = { x0: 0.65, x1: 1.75, z0: 10.9, z1: 14.9, h: 0.2 }
/** 置き竿の足元（桟橋の先の右の角）・うきが浮かぶ場所・釣りの間に LaRa が立って見ている場所 */
export const ROD_BASE: [number, number] = [PIER.x1 - 0.2, PIER.z1 - 0.22]
export const FLOAT_AT: [number, number] = [PIER.x1 + 0.05, PIER.z1 + 2.2]
export const PIER_WATCH: [number, number] = [PIER.x0 + 0.4, PIER.z1 - 1.15]
/** 桟橋の杭の場所（z。左右に 5 本ずつ。先っぽの 2 本は少し高い） */
export const PIER_POSTS = [0, 1, 2, 3, 4].map((i) => PIER.z0 + 0.5 + (i * (PIER.z1 - PIER.z0 - 0.6)) / 4)
/**
 * カタログで買える飾り（features/home/shells.ts の id）の置き場所。海のものは波打ちぎわの先、砂浜のものは LaRa がよけて歩く
 * （まだ買っていないうちも、よける。買った日に道が変わらないように）。桟橋のあかり（lights）は、桟橋の両わきの杭に沿って吊るす
 */
export const DECOR_AT = {
  ring: [PIER.x0 + 0.02, PIER_POSTS[0]],
  flag: [PIER.x1 - 0.02, PIER_POSTS[0]],
  castle: [-3.5, 10.5],
  deckchair: [-5.9, 9.75],
  campfire: [5.0, 9.05],
  buoy: [3.9, 15.6],
  boat: [2.85, 12.9],
  lighthouse: [-1.6, 15.2],
  // 来店ガチャ（features/home/gacha.ts）から出てくるもの: お店の前のはにわとしゃぼん玉・花壇のまわりのほたる・テラスの奥の柱の風りん
  haniwa: [5.35, 6.05],
  bubbles: [3.35, 8.95],
  fireflies: [(BED.x0 + BED.x1) / 2, (BED.z0 + BED.z1) / 2],
  furin: [DECK.x0 + 0.3, DECK.z0 + 0.2],
} as const satisfies Record<string, readonly [number, number]>
/** 風りんをつるす高さ（テラスの奥の柱。shopScene の buildOutside のガーランドと同じ柱） */
export const FURIN_Y = 1.86
/**
 * ガチャの機械（features/home/gacha.ts）。お店の正面と花壇の間（スマホでも、お店の中を見ているときに見える）。
 * 正面（face）は、いつものカメラの方。watch: 回している間、LaRa が立って見ている場所（機械の左どなり）
 */
export const GACHA = { at: [0.3, 6.08] as [number, number], face: 0.5, watch: [-0.55, 6.22] as [number, number] }
/**
 * LaRa の木（features/home/tree.ts。みんなの来店で育つ）。お店の左どなりの草地。種のうちから、LaRa とお客さんはこのまわりをよけて歩く。
 * at・face: 木の足元と正面の向き。ほかは木から見た場所（x は右、z は正面）で、treeAt で島の場所にする:
 * branch: ブランコの枝の高さ（木がいちばん大きいとき）/ swing: ブランコ / swingSeat: 座る板の高さ / bench・benchW・benchSeat: 木のベンチ / sign: 名札 / basket: 実のかご
 */
export const TREE = {
  at: [-5.7, 6.9] as [number, number], face: 0.5, branch: 2.05, swing: [1.12, 0.02] as [number, number], swingSeat: 0.42,
  bench: [-1.2, 0.5] as [number, number], benchW: 1.15, benchSeat: 0.36, sign: [0.42, 0, 0.72] as [number, number, number], basket: [-0.38, 0, 0.72] as [number, number, number],
}
/** 木から見た場所 → 島の場所 */
export const treeAt = (x: number, z: number): [number, number] => {
  const c = Math.cos(TREE.face), s = Math.sin(TREE.face)
  return [TREE.at[0] + x * c + z * s, TREE.at[1] - x * s + z * c]
}
/** 育った木を見せるときに、LaRa が立つ場所（木の正面） */
export const TREE_LOOK = treeAt(1.2, 1.15)
/** デッキチェアの大きさ（幅・奥行き）と、寝ころぶ高さ */
export const DECKCHAIR = { w: 0.62, d: 1.2, seat: 0.3 }
/**
 * 島のお客さん（features/home/guests.ts）が立つ場所の候補（お店の前の草地。x, z）。スマホの縦長では飛び石の右、パソコンの横長では花壇の左が
 * 見えているので、両方に用意して、画面に見えていてボタンの下にならない候補の最初のものを使う（useGuest）。LaRa は、ここをいつもよけて歩く
 */
export const GUEST_SPOTS: [number, number][] = [[3.95, 7.45], [-2.75, 7.3], [-3.3, 8.1]]
/** LaRa があいさつに行くときに立つ場所（お客さんの手前の、島の真ん中寄り） */
export function guestStand(at: [number, number]): [number, number] { return [at[0] + (at[0] < 0 ? 1 : -1), at[1] + 0.45] }
/** 桟橋の上で歩ける範囲（ふちから落ちないよう、体の太さぶん内側） */
const PIER_WALK = { x0: PIER.x0 + 0.24, x1: PIER.x1 - 0.24, z1: PIER.z1 - 0.28 }

/** 歩けない場所（円 / 長方形）。LaRa の体の太さぶん広げて判定する */
type Obstacle = { kind: 'circle'; x: number; z: number; r: number } | { kind: 'rect'; x0: number; x1: number; z0: number; z1: number }
export const OBSTACLES: Obstacle[] = [
  { kind: 'rect', x0: BED.x0, x1: BED.x1, z0: BED.z0, z1: BED.z1 },
  { kind: 'circle', x: MAILBOX[0], z: MAILBOX[1], r: 0.18 },
  ...DOOR_POTS.map(([x, z]) => ({ kind: 'circle' as const, x, z, r: 0.2 })),
  { kind: 'circle', x: SIGNBOARD[0], z: SIGNBOARD[1], r: 0.32 },
  { kind: 'circle', x: TABLE[0], z: TABLE[1], r: 0.45 },
  { kind: 'circle', x: CHAIR[0], z: CHAIR[1], r: 0.22 },
  { kind: 'circle', x: CHAIR2[0], z: CHAIR2[1], r: 0.22 },
  { kind: 'circle', x: UMBRELLA[0], z: UMBRELLA[1], r: 0.12 },
  // テラスに増えていく家具（届く前から、よけて歩く）
  { kind: 'circle', x: (LANTERNS[0][0] + LANTERNS[1][0]) / 2, z: (LANTERNS[0][1] + LANTERNS[1][1]) / 2, r: 0.28 },
  { kind: 'circle', x: TERRACE_PLANT[0], z: TERRACE_PLANT[1], r: 0.26 },
  { kind: 'rect', x0: BENCH.x - BENCH.w / 2, x1: BENCH.x + BENCH.w / 2, z0: BENCH.z - BENCH.d / 2, z1: BENCH.z + BENCH.d / 2 },
  { kind: 'circle', x: TABLE2[0], z: TABLE2[1], r: 0.36 },
  ...STOOLS.map(([x, z]) => ({ kind: 'circle' as const, x, z, r: 0.2 })),
  { kind: 'rect', x0: HAMMOCK.post[0] - 0.1, x1: HAMMOCK.post[0] + HAMMOCK.span, z0: HAMMOCK.post[1] - 0.22, z1: HAMMOCK.post[1] + 0.22 },
  ...PALMS.map(([x, z]) => ({ kind: 'circle' as const, x, z, r: 0.3 })),
  ...ROCKS.map(([x, z, r]) => ({ kind: 'circle' as const, x, z, r })),
  // 桟橋の先の置き竿
  { kind: 'circle', x: ROD_BASE[0], z: ROD_BASE[1], r: 0.06 },
  // カタログで買える砂浜の飾り（買う前から、よけて歩く）
  { kind: 'circle', x: DECOR_AT.castle[0], z: DECOR_AT.castle[1], r: 0.34 },
  { kind: 'rect', x0: DECOR_AT.deckchair[0] - DECKCHAIR.w / 2, x1: DECOR_AT.deckchair[0] + DECKCHAIR.w / 2, z0: DECOR_AT.deckchair[1] - DECKCHAIR.d / 2, z1: DECOR_AT.deckchair[1] + DECKCHAIR.d / 2 },
  { kind: 'circle', x: DECOR_AT.campfire[0], z: DECOR_AT.campfire[1], r: 0.3 },
  // 来店ガチャ: 機械と、出てくる飾り（はにわ・しゃぼん玉。もらう前から、よけて歩く）
  { kind: 'circle', x: GACHA.at[0], z: GACHA.at[1], r: 0.3 },
  { kind: 'circle', x: DECOR_AT.haniwa[0], z: DECOR_AT.haniwa[1], r: 0.18 },
  { kind: 'circle', x: DECOR_AT.bubbles[0], z: DECOR_AT.bubbles[1], r: 0.16 },
  // LaRa の木: 幹・ブランコ・ベンチ・名札・実のかご（まだ届いていないうちも、よけて歩く）
  { kind: 'circle', x: TREE.at[0], z: TREE.at[1], r: 0.46 },
  ...([[...TREE.swing, 0.34], [TREE.bench[0] - 0.3, TREE.bench[1], 0.26], [TREE.bench[0] + 0.3, TREE.bench[1], 0.26], [TREE.sign[0], TREE.sign[2], 0.16], [TREE.basket[0], TREE.basket[2], 0.2]] as const)
    .map(([x, z, r]) => { const [wx, wz] = treeAt(x, z); return { kind: 'circle' as const, x: wx, z: wz, r } }),
  // 島のお客さんが立つ場所（来ていない日も、よけて歩く）
  ...GUEST_SPOTS.map(([x, z]) => ({ kind: 'circle' as const, x, z, r: 0.45 })),
]
/** LaRa の体の太さ（障害物からこれだけ離れて歩く） */
const BODY = 0.3

/** その点が桟橋の板の上か */
export const onPier = (x: number, z: number) => x >= PIER.x0 && x <= PIER.x1 && z >= PIER.z0 && z <= PIER.z1
/** その場所の地面の高さ（デッキと桟橋の上は少し高い） */
export const groundY = (x: number, z: number) => (x >= DECK.x0 && x <= DECK.x1 && z >= DECK.z0 && z <= DECK.z1 ? DECK.h : onPier(x, z) ? PIER.h : 0)

/** その点がお店の建物の足元か（外の地面のタップと区別するのに使う） */
export const inRoom = (x: number, z: number) => x > ROOM.x0 && x < ROOM.x1 && z > ROOM.z0 && z < ROOM.z1

/**
 * その点に LaRa が立てないか（範囲の外・海・障害物のそば）。
 * お店の建物と、その裏・左（壁の陰でカメラから見えない側）にも行かない。外で歩けるのは、正面の庭と浜辺、右のテラスのまわり
 */
export function outsideBlocked(x: number, z: number): boolean {
  // 波打ちぎわから先は海。桟橋の上だけは歩ける
  const pier = z > FIELD.z1 && z <= PIER_WALK.z1 && x >= PIER_WALK.x0 && x <= PIER_WALK.x1
  if (!pier && (x < FIELD.x0 || x > FIELD.x1 || z < FIELD.z0 || z > FIELD.z1)) return true
  if (x < ROOM.x1 + 0.14 + BODY && z < ROOM.z1 + 0.14 + BODY) return true
  for (const o of OBSTACLES) {
    if (o.kind === 'circle') { if (Math.hypot(x - o.x, z - o.z) < o.r + BODY) return true }
    else if (x > o.x0 - BODY && x < o.x1 + BODY && z > o.z0 - BODY && z < o.z1 + BODY) return true
  }
  return false
}

// ---------- マス目と A* ----------
const CELL = 0.25
const COLS = Math.ceil((FIELD.x1 - FIELD.x0) / CELL) + 1
const ROWS = Math.ceil((PIER.z1 - FIELD.z0) / CELL) + 1   // 桟橋の先まで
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
export type OutActivity = 'garden' | 'flowers' | 'shells' | 'sea' | 'terrace' | 'sunbathe' | 'dance' | 'stretch' | 'stroll' | 'bench' | 'hammock' | 'pier' | 'deckchair' | 'campfire' | 'gacha' | 'swing' | 'treebench'
export interface OutSpot {
  id: OutActivity
  /** 立つ場所（座るときは座る前に立つ場所） */
  at: [number, number]
  /** 向き（rotation.y。0 = 正面の海の方、π = お店の方） */
  face: number
  pose: LaraPose; prop?: LaraProp; emote?: string
  stay: [number, number]
  /** 座る場所（x, 足元の高さ, z）。着いたら最後にここへ上がる */
  seat?: [number, number, number]
}
export const OUT_SPOTS: Record<OutActivity, OutSpot> = {
  // 花壇に水やり / しゃがんでお花に話しかける
  garden: { id: 'garden', at: [BED.x1 + 0.55, (BED.z0 + BED.z1) / 2], face: -Math.PI / 2, pose: 'water', prop: 'watering', emote: '♡', stay: [8, 12] },
  flowers: { id: 'flowers', at: [(BED.x0 + BED.x1) / 2, BED.z1 + 0.55], face: Math.PI, pose: 'crouch', emote: '♡', stay: [7, 10] },
  // 波打ちぎわで貝がら探し / 海を眺める
  shells: { id: 'shells', at: [0.4, SHORE_Z - 0.95], face: 0.3, pose: 'crouch', emote: '!', stay: [6, 9] },
  sea: { id: 'sea', at: [2.6, SHORE_Z - 0.55], face: 0, pose: 'gaze', emote: '♪', stay: [10, 15] },
  // テラスの椅子でコーヒー
  terrace: { id: 'terrace', at: [CHAIR[0] - 0.62, CHAIR[1]], face: Math.PI / 2, pose: 'rest', prop: 'cup', emote: '♡', stay: [16, 26], seat: [CHAIR[0], SEAT_TOP - 0.14, CHAIR[1]] },
  // タオルの上でごろごろ / 砂浜で踊る / 伸び / ふらふら散歩
  sunbathe: { id: 'sunbathe', at: [TOWEL[0], TOWEL[1]], face: Math.PI / 2, pose: 'lie', emote: '♪', stay: [10, 14] },
  dance: { id: 'dance', at: [-3.9, 9.6], face: 0, pose: 'dance', emote: '♪', stay: [8, 11] },
  stretch: { id: 'stretch', at: [1.4, 9.3], face: 0, pose: 'stretch', stay: [4, 6] },
  stroll: { id: 'stroll', at: [0, 0], face: 0, pose: 'lookaround', stay: [3, 6] },
  // テラスに届いた家具で: ベンチでウクレレ / ハンモックで昼寝（届くまでは、しない。OUT_NEEDS）
  bench: { id: 'bench', at: TERRACE_LOOK[2], face: 0, pose: 'strum', prop: 'ukulele', emote: '♪', stay: [14, 22], seat: [BENCH.x, DECK.h + BENCH.seat - 0.14, BENCH.z + 0.04] },
  // （寝ころぶと、体は足元から頭の方へ後ろに伸びる。布の真ん中に体が来るよう、足元はヤシの木の側へ寄せる）
  hammock: { id: 'hammock', at: TERRACE_LOOK[4], face: Math.PI / 2, pose: 'lie', emote: '♪', stay: [16, 26], seat: [HAMMOCK.post[0] + HAMMOCK.span / 2 + 0.45, HAMMOCK.tie - HAMMOCK.sag + 0.03, HAMMOCK.post[1]] },
  // 桟橋の先で、置き竿のうきを眺める（釣りの間は、ここでずっと見ている）
  pier: { id: 'pier', at: PIER_WATCH, face: 0, pose: 'gaze', emote: '♪', stay: [9, 14] },
  // カタログで買った飾りで（持っていて、置いてあるときだけ。OUT_DECOR）: デッキチェアで寝ころぶ / たき火にあたる
  deckchair: { id: 'deckchair', at: [DECOR_AT.deckchair[0] + DECKCHAIR.w / 2 + 0.42, DECOR_AT.deckchair[1] + 0.1], face: 0, pose: 'lie', emote: '♪', stay: [14, 22], seat: [DECOR_AT.deckchair[0], DECKCHAIR.seat, DECOR_AT.deckchair[1] + 0.42] },
  campfire: { id: 'campfire', at: [DECOR_AT.campfire[0] - 0.55, DECOR_AT.campfire[1] - 0.55], face: Math.PI / 4, pose: 'crouch', emote: '♡', stay: [10, 16] },
  // ガチャの機械のとなりで、何が出るか見ている（回している間だけ。自分からは来ない）
  gacha: { id: 'gacha', at: GACHA.watch, face: Math.PI / 2 - 0.35, pose: 'gaze', emote: '!', stay: [6, 9] },
  // LaRa の木に届いたもので（届くまでは、しない。OUT_TREE）: ブランコ（ゆれる動きは shopScene の stepTree）/ 木かげのベンチで本を読む
  swing: { id: 'swing', at: treeAt(TREE.swing[0], TREE.swing[1] + 0.72), face: TREE.face, pose: 'swing', emote: '♪', stay: [14, 22], seat: [treeAt(...TREE.swing)[0], TREE.swingSeat - 0.14, treeAt(...TREE.swing)[1]] },
  treebench: { id: 'treebench', at: treeAt(TREE.bench[0], TREE.bench[1] + 0.68), face: TREE.face, pose: 'read', prop: 'book', emote: '♪', stay: [14, 22], seat: [treeAt(...TREE.bench)[0], TREE.benchSeat - 0.14, treeAt(...TREE.bench)[1]] },
}
/** テラスの家具がいくつ届いていると、できるようになるか（features/home/terrace.ts の数。書いていない行動は、はじめからできる） */
export const OUT_NEEDS: Partial<Record<OutActivity, number>> = { bench: 3, hammock: 5 }
/** LaRa の木がどこまで育っていると、できるようになるか（features/home/tree.ts の段。2 = 葉でベンチ・3 = 花でブランコ） */
export const OUT_TREE: Partial<Record<OutActivity, number>> = { treebench: 2, swing: 3 }
/** カタログの飾り（features/home/shells.ts の id）が島に置いてあると、できるようになること */
export const OUT_DECOR: Partial<Record<OutActivity, keyof typeof DECOR_AT>> = { deckchair: 'deckchair', campfire: 'campfire' }
/** 外にいるときの、時間帯ごとの選ばれやすさ（朝は花壇、夕方は海） */
export const OUT_PLAN: Record<LifePart, [OutActivity, number][]> = {
  morning: [['garden', 3], ['flowers', 2], ['stretch', 2], ['sea', 1], ['stroll', 1], ['swing', 1]],
  day: [['sea', 2], ['shells', 2], ['terrace', 2], ['sunbathe', 1], ['dance', 1], ['garden', 1], ['flowers', 1], ['stroll', 2], ['hammock', 2], ['bench', 1], ['pier', 2], ['deckchair', 2], ['swing', 3], ['treebench', 2]],
  evening: [['sea', 3], ['terrace', 2], ['shells', 1], ['stroll', 1], ['bench', 2], ['hammock', 1], ['pier', 2], ['deckchair', 1], ['campfire', 3], ['swing', 2]],
  late: [['sea', 2], ['terrace', 1], ['stroll', 1], ['bench', 1], ['pier', 1], ['campfire', 2]],
  sleep: [['stroll', 1]],
}
/** 雨の日に外ですること（傘をさしたまま立っていられることだけ）: 海を眺める・ふらふら散歩・桟橋の先で海を見る */
export const OUT_PLAN_RAIN: [OutActivity, number][] = [['sea', 2], ['stroll', 3], ['pier', 1]]
/** 雪の日に外ですること: 眺める・散歩・うれしくて踊る */
export const OUT_PLAN_SNOW: [OutActivity, number][] = [['sea', 2], ['stroll', 3], ['dance', 2]]
/** ふらふら散歩の行き先の候補（庭・浜辺・テラスのまわり） */
export const STROLL_POINTS: [number, number][] = [[-4.9, 8.1], [-4.4, 9.2], [0.6, 9.9], [4.6, 7.9], [7.8, 7.4], [9.8, 4.6], [6.4, 3.8], [10.6, -0.8], [7.4, -4.2], [8.6, 10.0]]
