/**
 * 指でお店と島を見まわすときの決まりごと（計算だけ。three.js には触らない）。
 *
 * - 1 本の指でなぞる: 見ている場所を動かす（つかんだ地面が、指についてくる）
 * - 2 本の指: つまんで寄る / 引く、ひねって回す（パソコンはホイールで寄る / 引く、右ボタンか Shift で引っぱって回す）
 * - 「まわす」のボタン: 押すと 8 分の 1 周。ボタンの上からなぞると、ぐるっと 360°（左右）・見下ろす角（上下）
 * - 「ぜんたい」のボタン: 島ぜんたいが入るところまで引く。遠くへ引くほど、真上から見下ろす（地図のように）
 * - お店の中を見ているときは、カメラの手前に来た壁だけが下がって、どの向きからでも中が見える
 * - 「向きを戻す」で、いつもの向きへ
 */
import { ISLET, PIER, ROOM, SAND } from './outside'

export const LOOK = {
  /** 見下ろす角（真上が 0、真横が π/2）の範囲: ほぼ真上から 〜 地面に近い低い目線まで */
  pitchMin: 0.42,
  pitchMax: 1.34,
  /**
   * 寄る / 引く の範囲（いつもの距離を 1 として）。
   * zoomMax は、遊びの画面（畑・小島 など）で引けるところまで。ふだん（お店の中・外の LaRa）は、島ぜんたいが入るところまで引ける（shopScene の fitAll）
   */
  zoomMin: 0.5,
  zoomMax: 1.7,
  /** 島ぜんたいを見るときの、見下ろす角（真上に近い）。zoomMax より引くほど、この角へ近づく（farPitch） */
  pitchAll: 0.5,
  /** 「まわす」のボタン 1 回分（8 分の 1 周） */
  turnStep: Math.PI / 4,
  /** 2 本の指のひねりで、回しはじめる角（つまむときの小さなぶれでは、回さない）と、ひねりを読む指の間（px。近すぎると角がぶれる） */
  twistStart: 0.14,
  twistDist: 40,
  /** 動かした場所を見たまま、さわらずにこの秒数たって、LaRa が画面にいなければ、LaRa のところへ戻る */
  idleBack: 10,
  /** 「ぜんたい」で、島の下のふちと、下のボタンの間にあけるすき間（px） */
  allGap: 20,
  /** ホイール 1 目盛り（deltaY = 100）でどれだけ寄るか（指数） */
  wheel: 0.0012,
  /** 「向きを戻す」を出すずれ: 回した角 / 見下ろす角 / 寄り具合（比）/ ずらした距離 */
  turnedYaw: 0.12,
  turnedPitch: 0.07,
  turnedZoom: 0.07,
  turnedPan: 0.5,
  /** なぞり終わってから LaRa がこっちを向き直すまで（秒）。なぞっている間は、横顔も後ろ姿も見られる */
  faceDelay: 0.9,
} as const

/** 角度を −π〜π にそろえる */
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** 指を横に 1px 動かしたときに回す角（画面の幅いっぱいになぞると、およそ半周。広い画面では回りすぎないように） */
export const yawPerPx = (width: number) => Math.PI / Math.min(900, Math.max(360, width))
/** 指を縦に 1px 動かしたときに変わる見下ろす角（画面の高さの半分ほどで、端から端まで） */
export const pitchPerPx = (height: number) => 2.2 / Math.max(360, height)

/** 指で動かした分: いつもの向きからの、見下ろす角のずれ・寄り具合（1 = いつも）・見ている場所のずれ（x, z） */
export interface Look { pitch: number; zoom: number; panX: number; panZ: number }
export const LOOK_HOME: Look = { pitch: 0, zoom: 1, panX: 0, panZ: 0 }

/** いつもの向きから動いているか（動いていれば「向きを戻す」を出す）。yaw は、いつもの向きからの回した角 */
export function lookTurned(yaw: number, look: Look): boolean {
  return Math.abs(wrapAngle(yaw)) > LOOK.turnedYaw || Math.abs(look.pitch) > LOOK.turnedPitch
    || Math.abs(Math.log(look.zoom)) > LOOK.turnedZoom || Math.hypot(look.panX, look.panZ) > LOOK.turnedPan
}

/** 見下ろす角のずれを、範囲に収める（base = ずらす前の角） */
export const clampPitch = (base: number, off: number) => Math.min(LOOK.pitchMax, Math.max(LOOK.pitchMin, base + off)) - base
export const clampZoom = (z: number, max: number = LOOK.zoomMax) => Math.min(Math.max(LOOK.zoomMax, max), Math.max(LOOK.zoomMin, z))

/**
 * 遠くへ引くほど、真上から見下ろす角へ（島ぜんたいが、地図のように見える）。
 * base = いつもの角、zoom = 寄り具合、max = いちばん引いたところ。zoomMax までは、いつもの角のまま
 */
export function farPitch(base: number, zoom: number, max: number): number {
  if (zoom <= LOOK.zoomMax || max <= LOOK.zoomMax || base <= LOOK.pitchAll) return base
  const t = Math.min(1, Math.log(zoom / LOOK.zoomMax) / Math.log(max / LOOK.zoomMax)), s = t * t * (3 - 2 * t)
  return base + (LOOK.pitchAll - base) * s
}

/**
 * 2 本の指のひねり（d = 今回ひねった角）を、回す角にする: はじめの小さなぶれ（twistStart まで）では回さない。
 * こえたら、そこからは指についてくる（st は、指を置いてからの覚え書き）
 */
export function twistStep(st: { sum: number; on: boolean }, d: number): number {
  if (st.on) return d
  st.sum += d
  if (Math.abs(st.sum) < LOOK.twistStart) return 0
  st.on = true
  return st.sum - Math.sign(st.sum) * LOOK.twistStart
}

/** 島ぜんたい（西の小島から東の原っぱ、奥の木立から桟橋の先まで）。「ぜんたい」で、これが画面に入る */
export const ISLAND_BOX = { x0: ISLET.x - ISLET.rx, x1: SAND.x1, z0: SAND.z0, z1: PIER.z1 }
/**
 * 島ぜんたいを見るときの向き（カメラがどちらに回りこむか）: 島は東西に長いので、
 * たて長の画面では東から西を見て、長い向きを画面のたてに。よこ長の画面では、手前からまっすぐ奥へ
 */
export const allYaw = (aspect: number) => (aspect < 1 ? Math.PI / 2 : 0)

/** 見ている場所（注視点）は島の上まで: 砂浜のふちの少し内側で止める */
export const PAN_BOX = { x0: SAND.x0 + 3, x1: SAND.x1 - 3, z0: SAND.z0 + 3, z1: SAND.z1 - 1 }
/** 西の浜より先は、小島へ向かって、だんだんせまくなる（海ばかりのところへは、行かないように） */
export function clampTarget(x: number, z: number): [number, number] {
  const cx = Math.min(PAN_BOX.x1, Math.max(ISLET.x, x)), k = Math.max(0, (PAN_BOX.x0 - cx) / (PAN_BOX.x0 - ISLET.x))
  const z0 = PAN_BOX.z0 + (ISLET.z - 1 - PAN_BOX.z0) * k, z1 = PAN_BOX.z1 + (ISLET.z + 2 - PAN_BOX.z1) * k
  return [cx, Math.min(z1, Math.max(z0, z))]
}
/**
 * いつもの場所 (bx, bz) から (px, pz) だけずらしたときに、見るところ。島の上（clampTarget）まで。
 * ただし、いつもの場所のほうが島のふちより外なら（たこ・ころころコース・桟橋の上の LaRa）、そこまでは行ける:
 * ずらしていなければ、かならず、いつもの場所そのまま（でないと、「向きを戻す」が、いつまでも戻りきらない）
 */
export function panTarget(bx: number, bz: number, px: number, pz: number): [number, number] {
  const x = bx + px, z = bz + pz, [cx, cz] = clampTarget(x, z)
  const upTo = (v: number, edge: number, base: number) => Math.min(Math.max(edge, base), Math.max(Math.min(edge, base), v))
  return [upTo(x, cx, bx), upTo(z, cz, bz)]
}

/** お店の中を見るときに回す中心: 部屋の真ん中。ここを軸に回すので、どの向きでも部屋が画面の同じ所に残る */
export const ROOM_PIVOT = { x: (ROOM.x0 + ROOM.x1) / 2, z: (ROOM.z0 + ROOM.z1) / 2 }
/** 地面の上の向き (dx, dz) を、真上から見て a だけ回す（カメラの向き yaw が増えるのと同じ回り方: +z → +x） */
export function turnAbout(dx: number, dz: number, a: number): [number, number] {
  const c = Math.cos(a), s = Math.sin(a)
  return [dx * c + dz * s, -dx * s + dz * c]
}

export type WallName = 'front' | 'right' | 'back' | 'left'
export type Walls = Record<WallName, boolean>
export const WALL_NAMES: WallName[] = ['front', 'right', 'back', 'left']
/** いつもの向き（手前の右から）で見たとき: 手前（玄関側）と右の壁を外して、奥と左の壁を立てておく */
export const WALLS_HOME: Walls = { front: false, right: false, back: true, left: true }
export const WALLS_ALL: Walls = { front: true, right: true, back: true, left: true }

/** 壁を下げはじめる / 立てなおす、カメラと壁の距離（壁の内側を正）。間は今のまま（境目でぱたぱたしない） */
const HIDE_WITHIN = 1.5, SHOW_BEYOND = 2.4

/**
 * お店の中を見ているとき、どの壁を立てておくか。
 * カメラ（の真下の点）が壁より外にある・壁のすぐ内側まで来ている → その壁は下げる（中が見えるように）。
 * 壁から十分に内側なら立てる（カメラは壁を内側から見ている）。
 */
export function wallsFor(cam: { x: number; z: number }, prev: Walls): Walls {
  // それぞれの壁から内側へ、カメラがどれだけ入っているか
  const inside: Record<WallName, number> = {
    front: ROOM.z1 - cam.z, right: ROOM.x1 - cam.x, back: cam.z - ROOM.z0, left: cam.x - ROOM.x0,
  }
  const next = { ...prev }
  for (const w of WALL_NAMES) {
    if (inside[w] < HIDE_WITHIN) next[w] = false
    else if (inside[w] > SHOW_BEYOND) next[w] = true
  }
  return next
}

// ---------- 外から見ているとき: お店が LaRa を隠す向きになったら、屋根と壁を外して見せる ----------
type P3 = { x: number; y: number; z: number }
/** 外から見たお店の大きさ（壁の外側の面・壁の高さ・屋根のてっぺんまでの高さ・軒の出）。shopScene の buildShell と同じ */
export const SHOP = { x0: ROOM.x0, x1: ROOM.x1 + 0.14, z0: ROOM.z0, z1: ROOM.z1 + 0.14, wallH: ROOM.wallH, roofH: 2.0, eave: 0.5 }

/** 点が、閉じたお店（壁の箱 + 三角屋根。棟は手前から奥へ走る）の中にあるか */
export function inShop(p: P3): boolean {
  const { x0, x1, z0, z1, wallH, roofH, eave } = SHOP
  if (p.y < 0) return false
  if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y < wallH) return true
  // 屋根: 棟（x の真ん中）がいちばん高く、軒へ向かって下がる
  if (p.z < z0 - eave || p.z > z1 + eave) return false
  const half = (x1 - x0) / 2, off = Math.abs(p.x - (x0 + x1) / 2)
  if (off > half + eave) return false
  const top = wallH + roofH * (1 - off / half)
  return p.y < top + 0.1 && p.y > Math.min(wallH, top) - 0.15
}
/** a（カメラ）から b（LaRa の胸・郵便受けのバッジ など）を見る線が、閉じたお店にさえぎられるか */
export function shopHides(a: P3, b: P3): boolean {
  // 細かく刻んで確かめる（屋根のふちをかすめる線も拾えるように）
  const n = Math.max(24, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.15))
  for (let i = 0; i < n; i++) {
    const t = i / n
    if (inShop({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t })) return true
  }
  return false
}
/** a から b を見る線が横切る壁（壁の高さより下で横切るものだけ）。屋根を外したあと、これらの壁も下げれば b が見える */
export function wallsCrossed(a: P3, b: P3): WallName[] {
  const { x0, x1, z0, z1, wallH } = SHOP
  const hit: WallName[] = []
  const cross = (w: WallName, axis: 'x' | 'z', at: number, lo: number, hi: number) => {
    const d = b[axis] - a[axis]
    if (Math.abs(d) < 1e-6) return
    const t = (at - a[axis]) / d
    if (t <= 0 || t >= 1) return
    const other = axis === 'x' ? a.z + (b.z - a.z) * t : a.x + (b.x - a.x) * t
    const y = a.y + (b.y - a.y) * t
    if (other > lo - 0.1 && other < hi + 0.1 && y > -0.1 && y < wallH + 0.25) hit.push(w)
  }
  cross('front', 'z', z1 - 0.07, x0, x1); cross('back', 'z', z0 + 0.13, x0, x1)
  cross('right', 'x', x1 - 0.07, z0, z1); cross('left', 'x', x0 + 0.13, z0, z1)
  return hit
}

