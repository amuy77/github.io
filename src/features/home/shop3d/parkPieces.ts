import * as THREE from 'three'
import { crescentShape, type RoomKit } from './roomPieces'
import { treeColors } from './seasonPieces'
import type { TreeLook } from '@/features/home/fourSeasons'
import { PARK_BENCH, PARK_FENCE, PARK_GATE, PARK_LAMP, PARK_SWING, PARK_TREES, SANDBOX, SAND_BUCKET, SAND_MOUND, SLIDE } from './outside'

/**
 * 公園（お店の右どなりの原っぱ）と、奥の森の 3D。場所の数字は outside.ts（歩く道と同じ数字を使う）。
 * ブランコ 2 つ・すべり台・砂場・ベンチ・あかり・丸い木・入口・さく・飛び石。島と同じ座標に、そのまま置く。
 * 動かすのは shopScene.ts（ブランコのゆれ = stepPark、すべり台をすべる = rideSlide）
 */
const P = {
  wood: 0xf1ebe0, oak: 0xdcbf95, oakD: 0xb08d63, dark: 0x5e4636, trunk: 0xa77b56, sand: 0xe6d2a8, sandD: 0xd8c08e, stone: 0xd9d2c4,
  mint: 0x9fd4c7, coral: 0xf08a6b, mustard: 0xe9b04f, cream: 0xfff4dd, rope: 0xe9dcc0, sea: 0x4fa3b8,
  leaf: 0x5aa469, leafD: 0x458a57, leafL: 0x86c07a, white: 0xffffff,
}
/**
 * お店の裏と左（LaRa が歩かない側）の森の木（x, z, 大きさ）。歩かない場所なので、よける道には入れない。
 * お店の中を見ているとき、壁の上に海が見えるように、数は少なく、島の奥のふちへ寄せる
 */
export const GROVE: [number, number, number][] = [[-9.2, -7.6, 1.1], [-4.8, -8.9, 1.2], [1.8, -9.4, 1.05], [-10.4, -2.9, 0.95]]

export interface Park {
  g: THREE.Group
  /** ブランコの、ゆれる部分（横木の高さが回転の軸）。PARK_SWING.seats の順 */
  swings: THREE.Group[]
  /** あかり（暗くなると灯る） */
  lamp: THREE.Mesh
}

/** look: 木の様子（桜・若葉・紅葉。features/home/fourSeasons.ts） */
export function buildPark(k: RoomKit, look: TreeLook): Park {
  const { box, cyl, sph, M, place } = k
  const g = new THREE.Group()
  const off = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; return m }
  const up = new THREE.Vector3(0, 1, 0)
  /** 2 点をむすぶ棒 */
  const rod = (p: THREE.Object3D, a: [number, number, number], b: [number, number, number], r: number, color: number) => {
    const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), len = d.length()
    const m = cyl(p, r, r, len, color, va.x + d.x / 2, va.y + d.y / 2, va.z + d.z / 2, { seg: 8 })
    m.quaternion.setFromUnitVectors(up, d.normalize())
    return m
  }
  /** 丸い木: 幹と、葉のかたまり 3 つ（色は季節で変わる） */
  const tree = (x: number, z: number, s: number, i: number) => {
    cyl(g, 0.1 * s, 0.14 * s, 1.1 * s, P.trunk, x, 0.55 * s, z, { seg: 8 })
    const [main, top, front] = treeColors(look, i)
    sph(g, 0.78 * s, main, x, 1.6 * s, z, { seg: 9, sy: 0.9 })
    sph(g, 0.55 * s, top, x + 0.42 * s, 1.95 * s, z + 0.2 * s, { seg: 8, sy: 0.85 })
    sph(g, 0.5 * s, front, x - 0.45 * s, 1.4 * s, z + 0.3 * s, { seg: 8, sy: 0.85 })
    // 散った花びら・落ち葉: 木のまわりの草の上に
    if (look === 'blossom' || look === 'red') for (let n = 0; n < 13; n++) {
      const a = n * 2.4 + i, r = (0.35 + ((n * 7) % 13) * 0.09) * s
      off(cyl(g, 0.085, 0.085, 0.008, n % 2 ? main : front, x + Math.cos(a) * r, 0.012, z + Math.sin(a) * r, { seg: 6, sx: 1.3, ry: a }))
    }
  }

  // ---------- ブランコ（白い木の柱に、ミントの横木。板はコーラルとからし色） ----------
  const S = PARK_SWING, swings: THREE.Group[] = []
  for (const sx of [-1, 1]) {
    const x = S.x + (sx * S.w) / 2
    for (const sz of [-1, 1]) rod(g, [x, 0, S.z + sz * 0.55], [x, S.h, S.z], 0.055, P.wood)
    box(g, 0.05, 0.05, 0.62, P.wood, x, S.h * 0.44, S.z)
  }
  rod(g, [S.x - S.w / 2 - 0.14, S.h, S.z], [S.x + S.w / 2 + 0.14, S.h, S.z], 0.06, P.mint)
  S.seats.forEach((dx, i) => {
    const sw = new THREE.Group(); sw.position.set(S.x + dx, S.h, S.z); g.add(sw); swings.push(sw)
    const L = S.h - S.seat
    for (const rx of [-0.18, 0.18]) off(cyl(sw, 0.012, 0.012, L, P.rope, rx, -L / 2, 0, { seg: 5 }))
    box(sw, 0.46, 0.04, 0.2, i ? P.mustard : P.coral, 0, -L - 0.02, 0)
  })

  // ---------- すべり台（からし色のすべる面・ミントの手すり・木の台とはしご） ----------
  const D = SLIDE, hw = D.w / 2, tz = (D.top0 + D.top1) / 2
  box(g, D.w, 0.06, D.top1 - D.top0, P.oak, D.x, D.h - 0.03, tz)
  for (const sx of [-1, 1]) for (const z of [D.top0 + 0.04, D.top1 - 0.04]) cyl(g, 0.045, 0.05, D.h + 0.6, P.wood, D.x + sx * (hw - 0.02), (D.h + 0.6) / 2, z, { seg: 8 })
  for (const sx of [-1, 1]) rod(g, [D.x + sx * (hw - 0.02), D.h + 0.56, D.top0], [D.x + sx * (hw - 0.02), D.h + 0.56, D.top1], 0.035, P.mint)
  // はしご（奥から上る）
  for (const sx of [-1, 1]) rod(g, [D.x + sx * 0.22, 0, D.ladder], [D.x + sx * 0.22, D.h, D.top0], 0.035, P.wood)
  for (let i = 1; i <= 4; i++) { const f = i / 5; box(g, 0.44, 0.035, 0.07, P.oak, D.x, D.h * f, D.ladder + (D.top0 - D.ladder) * f) }
  // すべる面: 台の手前から、ななめに下りて、最後は平らに
  const run = 0.5, z1 = D.end - run, dz = z1 - D.top1, dy = D.h - D.endH, len = Math.hypot(dz, dy), tilt = Math.atan2(dy, dz)
  const cy = (D.h + D.endH) / 2, cz = (D.top1 + z1) / 2
  box(g, D.w - 0.1, 0.04, len + 0.04, P.mustard, D.x, cy - 0.02, cz, { rx: tilt })
  for (const sx of [-1, 1]) box(g, 0.05, 0.14, len + 0.04, P.mint, D.x + sx * (hw - 0.03), cy + 0.04, cz, { rx: tilt })
  box(g, D.w - 0.1, 0.04, run + 0.04, P.mustard, D.x, D.endH - 0.02, D.end - run / 2)
  for (const sx of [-1, 1]) box(g, 0.05, 0.12, run + 0.04, P.mint, D.x + sx * (hw - 0.03), D.endH + 0.03, D.end - run / 2)
  for (const sx of [-1, 1]) cyl(g, 0.035, 0.04, D.endH, P.wood, D.x + sx * (hw - 0.08), D.endH / 2, D.end - 0.12, { seg: 6 })
  cyl(g, 0.04, 0.045, (D.h + D.endH) / 2, P.wood, D.x, (D.h + D.endH) / 4, cz, { seg: 6 })

  // ---------- 砂場（低い丸太でかこむ。砂の山に小さな旗・バケツ・スコップ） ----------
  const B = SANDBOX, bw = B.x1 - B.x0, bd = B.z1 - B.z0, bx = (B.x0 + B.x1) / 2, bz = (B.z0 + B.z1) / 2
  off(box(g, bw, 0.03, bd, P.sand, bx, 0.016, bz, { rough: 1 }))
  for (const z of [B.z0, B.z1]) cyl(g, 0.085, 0.085, bw + 0.17, P.oak, bx, 0.07, z, { seg: 8, rz: Math.PI / 2 })
  for (const x of [B.x0, B.x1]) cyl(g, 0.085, 0.085, bd + 0.17, P.oak, x, 0.07, bz, { seg: 8, rx: Math.PI / 2 })
  sph(g, 0.3, P.sandD, SAND_MOUND[0], 0.03, SAND_MOUND[1], { seg: 9, sy: 0.72 })
  sph(g, 0.16, P.sandD, SAND_MOUND[0] - 0.36, 0.03, SAND_MOUND[1] + 0.3, { seg: 8, sy: 0.7 })
  off(cyl(g, 0.008, 0.008, 0.26, P.dark, SAND_MOUND[0], 0.33, SAND_MOUND[1], { seg: 5 }))
  off(box(g, 0.12, 0.08, 0.008, P.coral, SAND_MOUND[0] + 0.06, 0.42, SAND_MOUND[1]))
  cyl(g, 0.12, 0.09, 0.18, P.mint, SAND_BUCKET[0], 0.12, SAND_BUCKET[1], { seg: 10 })
  off(cyl(g, 0.012, 0.012, 0.3, P.coral, SAND_BUCKET[0] - 0.34, 0.05, SAND_BUCKET[1] + 0.2, { seg: 5, rz: Math.PI / 2, ry: 0.5 }))
  off(box(g, 0.1, 0.015, 0.09, P.coral, SAND_BUCKET[0] - 0.5, 0.045, SAND_BUCKET[1] + 0.28, { ry: 0.5 }))

  // ---------- ベンチ（遊び場の方を向く）・あかり ----------
  const N = PARK_BENCH
  box(g, 0.42, 0.05, N.d, P.oak, N.x - 0.03, 0.4, N.z)
  box(g, 0.05, 0.36, N.d, P.oak, N.x + 0.2, 0.66, N.z)
  for (const sz of [-1, 1]) { box(g, 0.4, 0.38, 0.06, P.wood, N.x - 0.02, 0.19, N.z + sz * (N.d / 2 - 0.12)); box(g, 0.05, 0.48, 0.06, P.wood, N.x + 0.2, 0.62, N.z + sz * (N.d / 2 - 0.12)) }
  cyl(g, 0.035, 0.05, 2.2, P.dark, PARK_LAMP[0], 1.1, PARK_LAMP[1], { seg: 8 })
  for (const y of [2.2, 2.46]) box(g, 0.26, 0.03, 0.26, P.dark, PARK_LAMP[0], y, PARK_LAMP[1])
  const lamp = off(place(g, new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.23, 0.19), k.glow), PARK_LAMP[0], 2.33, PARK_LAMP[1], {}))

  // ---------- 入口（2 本の柱に横木、まん中に三日月の札、小さな旗）----------
  const [ga, gb] = PARK_GATE, gz = (ga[1] + gb[1]) / 2
  for (const [x, z] of PARK_GATE) cyl(g, 0.07, 0.08, 2.15, P.wood, x, 1.075, z, { seg: 8 })
  box(g, 0.1, 0.11, gb[1] - ga[1] + 0.5, P.mint, ga[0], 2.12, gz)
  off(cyl(g, 0.24, 0.24, 0.035, P.cream, ga[0], 1.76, gz, { seg: 18, rz: Math.PI / 2 }))
  const moonGeo = new THREE.ExtrudeGeometry(crescentShape(0.16), { depth: 0.02, bevelEnabled: false }); moonGeo.translate(0, 0, -0.01)
  for (const sx of [-1, 1]) { const m = off(place(g, new THREE.Mesh(moonGeo, M(P.mustard)), ga[0] + sx * 0.03, 1.76, gz, { ry: (sx * Math.PI) / 2 })); m.receiveShadow = false }
  for (let i = 0; i < 6; i++) {
    const z = ga[1] + 0.22 + (i * (gb[1] - ga[1] - 0.44)) / 5
    if (Math.abs(z - gz) < 0.3) continue
    off(box(g, 0.012, 0.13, 0.13, [P.coral, P.mustard, P.sea][i % 3], ga[0], 1.98, z, { rx: Math.PI / 4 }))
  }

  // ---------- さく（低い白い木。足元に小さな花）・丸い木・森 ----------
  for (const f of PARK_FENCE) {
    const alongX = f.x1 - f.x0 > f.z1 - f.z0, a = alongX ? f.x0 : f.z0, b = alongX ? f.x1 : f.z1, c = alongX ? (f.z0 + f.z1) / 2 : (f.x0 + f.x1) / 2
    const n = Math.round((b - a) / 1.0)
    for (let i = 0; i <= n; i++) { const v = a + ((b - a) * i) / n; cyl(g, 0.045, 0.05, 0.62, P.wood, alongX ? v : c, 0.31, alongX ? c : v, { seg: 6 }) }
    for (const y of [0.28, 0.5]) box(g, alongX ? b - a : 0.04, 0.06, alongX ? 0.04 : b - a, P.wood, alongX ? (a + b) / 2 : c, y, alongX ? c : (a + b) / 2)
    for (let i = 0; i < n * 2; i++) {
      const v = a + 0.3 + ((b - a - 0.6) * i) / (n * 2 - 1), d = i % 2 ? 0.2 : -0.18
      off(sph(g, 0.05, [P.white, P.mustard, P.coral][i % 3], alongX ? v : c + d, 0.07, alongX ? c + d : v, { seg: 5 }))
    }
  }
  PARK_TREES.forEach(([x, z, s], i) => tree(x, z, s, i))
  GROVE.forEach(([x, z, s], i) => tree(x, z, s, i + 1))

  // ---------- 飛び石: テラスの前から入口をくぐって、遊び場のまん中へ ----------
  const stones: [number, number][] = [[10.7, 5.75], [11.7, 5.35], [12.7, 5.0], [13.65, 4.65], [14.6, 4.45], [15.5, 4.0], [16.2, 3.3], [16.7, 2.4], [17.1, 1.4]]
  stones.forEach(([x, z], i) => off(cyl(g, 0.27, 0.29, 0.04, P.stone, x, 0.02, z, { seg: 9, sx: 1.15, ry: i * 0.7 })))

  k.merge(g, (o) => swings.includes(o as THREE.Group) || o === lamp)
  return { g, swings, lamp }
}
