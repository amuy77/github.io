/**
 * ころころコースの、玉の通り道（決まりは rolls.ts）。3D（shop3d/rollPieces.ts）も、えらぶボタンの絵（RollsArt.tsx）も、音を鳴らすところも、ぜんぶここから作る。
 * - コースは 5 段。1 段は、入口（上の左）から出口（下の右）まで。つぎの段は、左右が逆になる
 * - 段の中の場所は、u（よこ。0 = 入口がわのかべ、1 = 出口がわのかべ）と d（下へ。0 = 段の上、1 = 段の下）
 * - 玉は、かならず下までとどく（とちゅうで止まらない・落ちない）。速さは、下るほど速い（ころがるところ）か、きまった秒数（はねる・水車・トンネル）
 */
import type { PieceId } from './rolls'

/** 1 段のよこ幅と高さ・玉の半径（m） */
export const RUN_W = 1.36, RUN_H = 0.37, BALL_R = 0.066
/** 段の数 */
export const RUNS = 5
/** ころがり始めの速さ（m/秒）と、下るときに速くなるぐあい */
const V0 = 0.5, G = 2.3
/** ころがるとき、この長さ（m）ごとに、ころ…と小さく鳴る */
const TICK = 0.12

type P = readonly [u: number, d: number]
/** とおるときに鳴る音・動くもの（i: その段の、何番目の木きん・かね か）。n: 音の高さ（ドからの半音） */
export interface Hit { t: number; kind: 'tick' | 'koro' | 'kai' | 'bell' | 'boing' | 'plop' | 'in' | 'out'; i: number; n?: number }
export interface Track {
  /** 通るのにかかる秒 */
  sec: number
  /** 通り道（時間の順） */
  pts: readonly { t: number; u: number; d: number; hide: boolean }[]
  hits: readonly Hit[]
  /** レール（玉のまん中が通る線。玉の半径だけ外がわに、板がある） */
  rails: readonly (readonly P[])[]
}

const line = (a: P, b: P) => (q: number): P => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]
/** 1 段分の通り道を、つなげて作る */
class Maker {
  pts: { t: number; u: number; d: number; hide: boolean }[] = [{ t: 0, u: 0, d: 0, hide: false }]
  hits: Hit[] = []
  rails: P[][] = []
  t = 0
  private v = V0
  private far = 0
  /** ころがる: 下るほど速く。rail = 下に板がある */
  roll(f: (q: number) => P, n = 24, rail = true) {
    const way: P[] = [f(0)]
    let [u0, d0] = f(0)
    for (let i = 1; i <= n; i++) {
      const [u, d] = f(i / n), len = Math.hypot((u - u0) * RUN_W, (d - d0) * RUN_H), next = Math.sqrt(Math.max(0.09, this.v * this.v + 2 * G * (d - d0) * RUN_H))
      this.t += len / ((this.v + next) / 2); this.v = next; this.far += len
      if (this.far >= TICK) { this.far -= TICK; this.hits.push({ t: this.t, kind: 'tick', i: 0 }) }
      this.pts.push({ t: this.t, u, d, hide: false }); way.push([u, d]); u0 = u; d0 = d
    }
    if (rail) this.rails.push(way)
    return this
  }
  /** はねる・とぶ: up だけ高く上がって、b へおりる */
  fly(a: P, b: P, up: number, sec: number, n = 12) {
    const f = line(a, b)
    for (let i = 1; i <= n; i++) { const q = i / n, [u, d] = f(q); this.pts.push({ t: this.t + sec * q, u, d: d - 4 * up * q * (1 - q), hide: false }) }
    this.t += sec; this.v = V0 + 0.15
    return this
  }
  /** きまった動き（水車・トンネルの中） */
  move(f: (q: number) => P, sec: number, hide = false, n = 16) {
    for (let i = 1; i <= n; i++) { const [u, d] = f(i / n); this.pts.push({ t: this.t + (sec * i) / n, u, d, hide: hide && i < n }) }
    this.t += sec; this.v = V0
    return this
  }
  hit(kind: Hit['kind'], i = 0, n?: number, back = 0) { this.hits.push({ t: Math.max(0, this.t - back), kind, i, n }); return this }
  /** 通り道が u に来た時間に */
  hitAt(u: number, kind: Hit['kind'], i: number, n?: number) { this.hits.push({ t: this.pts.find((p) => p.u >= u)?.t ?? this.t, kind, i, n }); return this }
  /** 出口: 板のはしから、下の段へ、ぽとん */
  drop(from: P): Track {
    this.fly(from, [1, 1], 0.02, 0.17, 6).hit('koro')
    return { sec: this.t, pts: this.pts, hits: this.hits.sort((a, b) => a.t - b.t), rails: this.rails }
  }
}

/** 木きんの、板の場所と音 */
export const BARS: readonly P[] = [0, 1, 2, 3, 4].map((i) => [0.13 + i * 0.17, 0.14 + i * 0.13])
const BAR_NOTES = [0, 4, 7, 9, 12]
/** くるりんの、わの、いちばん下と半径（よこ・たて） */
export const LOOP = { u: 0.46, d: 0.86, ru: 0.135 / RUN_W, rd: 0.135 / RUN_H }
/** 水車の、まん中・玉がのるところの半径（m）・のる角と、おりる角（真上から右まわり） */
export const WHEEL = { u: 0.5, d: 0.5, r: 0.125, from: -0.6, to: 2.2, sec: 0.95 }
/** かねの場所 */
export const BELLS: readonly number[] = [0.33, 0.54, 0.75]
/** トンネルの、入口と出口 */
export const TUNNEL = { a: [0.27, 0.24] as P, b: [0.68, 0.46] as P, sec: 0.85 }
/** ジャンプ台の、はし・おりるところ */
export const RAMP = { lip: [0.36, 0.52] as P, land: [0.7, 0.72] as P }

const MAKE: Record<PieceId, () => Track> = {
  saka: () => new Maker().roll(line([0, 0], [0.88, 0.72])).drop([0.88, 0.72]),
  nami: () => {
    const f = (q: number): P => [0.88 * q, 0.74 * q + 0.13 * Math.sin(q * Math.PI * 6)]
    const m = new Maker().roll(f, 60)
    ;[0.1, 0.42, 0.75].forEach((q, i) => m.hitAt(0.88 * q, 'kai', i, [0, 2, 4][i]))
    return m.drop([0.88, 0.74])
  },
  kaidan: () => {
    const m = new Maker().fly([0, 0], BARS[0], 0, 0.16, 6)
    BARS.forEach((b, i) => { m.hit('kai', i, BAR_NOTES[i]); if (BARS[i + 1]) m.fly(b, BARS[i + 1], 0.2, 0.25) })
    m.fly(BARS[4], [1, 1], 0.12, 0.3).hit('koro')
    return { sec: m.t, pts: m.pts, hits: m.hits, rails: [] }
  },
  kururi: () => {
    const { u, d, ru, rd } = LOOP, m = new Maker().roll((q) => [u * q, d * Math.sin((q * Math.PI) / 2)]).hit('kai', 0, 0)
    m.roll((q) => [u + ru * Math.sin(q * Math.PI * 2), d - rd * (1 - Math.cos(q * Math.PI * 2))], 40).hit('kai', 2, 12)
    const [a, b] = m.hits.filter((h) => h.kind === 'kai')
    m.hits.push({ t: (a.t + b.t) / 2, kind: 'kai', i: 1, n: 7 })
    return m.roll(line([u, d], [0.88, 0.92]), 12).drop([0.88, 0.92])
  },
  jump: () => {
    const { lip, land } = RAMP, m = new Maker()
    // 下って、はしで、くいっと上がる
    m.roll((q) => [lip[0] * q, 0.78 * Math.sin(Math.min(1, q / 0.72) * (Math.PI / 2)) - (0.78 - lip[1]) * Math.max(0, (q - 0.72) / 0.28) ** 1.6], 30).hit('boing')
    m.fly(lip, land, 0.36, 0.5).hit('koro', 1)
    return m.roll(line(land, [0.88, 0.84]), 8).drop([0.88, 0.84])
  },
  suisha: () => {
    const { u, d, r, from, to, sec } = WHEEL, at = (a: number): P => [u + (r * Math.sin(a)) / RUN_W, d - (r * Math.cos(a)) / RUN_H], off = at(to)
    const m = new Maker().roll(line([0, 0], at(from)), 14).hit('plop', 0)
    m.move((q) => at(from + (to - from) * q), sec).hit('plop', 1)
    return m.roll(line(off, [0.88, 0.88]), 10).drop([0.88, 0.88])
  },
  kane: () => {
    // はじめに、すとんと下りて、かねの下を、くぐっていく
    const m = new Maker().roll((q) => [0.89 * q, 0.9 * Math.min(1, q / 0.24) ** 0.7 * (0.86 + 0.14 * q)], 40)
    BELLS.forEach((u, i) => m.hitAt(u, 'bell', i, [0, 4, 7][i]))
    return m.drop([0.89, 0.9])
  },
  tonneru: () => {
    const { a, b, sec } = TUNNEL, m = new Maker().roll(line([0, 0], a), 10).hit('in')
    m.move(line(a, b), sec, true).hit('out')
    return m.fly(b, [0.84, 0.76], 0.22, 0.34).hit('koro', 1).roll(line([0.84, 0.76], [0.89, 0.8]), 3).drop([0.89, 0.8])
  },
}
const made = new Map<PieceId, Track>()
export function trackOf(p: PieceId): Track {
  const t = made.get(p) ?? MAKE[p]()
  made.set(p, t)
  return t
}
function find(tr: Track, t: number): { u: number; d: number; hide: boolean } {
  const p = tr.pts
  if (t >= tr.sec) return p[p.length - 1]
  let lo = 0, hi = p.length - 1
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].t <= t) lo = m; else hi = m }
  const a = p[lo], b = p[hi], q = b.t > a.t ? Math.max(0, (t - a.t) / (b.t - a.t)) : 0
  return { u: a.u + (b.u - a.u) * q, d: a.d + (b.d - a.d) * q, hide: a.hide || (b.hide && q > 0) }
}

/** 上から入るときの、落ちてくる秒・下の受け皿を、ころがる秒 */
const FALL = 0.24, TRAY = 0.75
/** 1 回に、いっしょにころがせる玉の数（受け皿に、ちょうどならぶ） */
export const MAX_BALLS = 10
export interface Spot {
  /** コースのまん中の、いちばん上から（右が +、下が −。m） */
  x: number
  y: number
  /** いる段（-1 = 入るところ、RUNS = 受け皿） */
  row: number
  hide: boolean
  /** 通ったトンネルの数（通るたびに、玉がかわる） */
  tunnels: number
}
export interface Run {
  /** 受け皿に入るまでの秒（とまるまでは end） */
  goal: number
  end: number
  hits: readonly (Hit & { row: number })[]
  /** t 秒のときの場所。k: 何番目の玉か（受け皿の、とまる場所がかわる） */
  at: (t: number, k?: number) => Spot
  /** 段 i の、まん中あたりにいるときの秒（動きを減らす設定では、ここで見せる） */
  rowAt: (i: number) => number
}
/** 受け皿で、k 番目の玉がとまるところ（左から） */
export const restX = (k: number) => -RUN_W / 2 + BALL_R + 0.02 + k * BALL_R * 2
/** 5 段をつなげた、玉の通り道 */
export function runOf(rows: readonly PieceId[]): Run {
  const tracks = rows.map(trackOf), starts: number[] = []
  let t = FALL
  for (const tr of tracks) { starts.push(t); t += tr.sec }
  const goal = t, side = (row: number) => (row % 2 ? -1 : 1), bottom = -rows.length * RUN_H
  const hits = tracks.flatMap((tr, row) => tr.hits.map((h) => ({ ...h, t: h.t + starts[row], row })))
  return {
    goal, end: goal + TRAY, hits,
    rowAt: (i) => starts[i] + tracks[i].sec * 0.45,
    at(time, k = 0) {
      if (time < FALL) { const q = Math.max(0, time) / FALL; return { x: -RUN_W / 2, y: 0.3 * (1 - q * q), row: -1, hide: false, tunnels: 0 } }
      if (time >= goal) {
        const q = Math.min(1, (time - goal) / TRAY), from = (side(rows.length - 1) * RUN_W) / 2
        return { x: from + (restX(k) - from) * (1 - (1 - q) ** 2), y: bottom, row: rows.length, hide: false, tunnels: rows.filter((p) => p === 'tonneru').length }
      }
      let row = rows.length - 1
      while (row > 0 && starts[row] > time) row--
      const s = find(tracks[row], time - starts[row])
      const gone = rows.slice(0, row).filter((p) => p === 'tonneru').length + (rows[row] === 'tonneru' && s.u > (TUNNEL.a[0] + TUNNEL.b[0]) / 2 ? 1 : 0)
      return { x: side(row) * (s.u - 0.5) * RUN_W, y: -(row + s.d) * RUN_H, row, hide: s.hide, tunnels: gone }
    },
  }
}
