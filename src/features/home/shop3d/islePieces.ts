import * as THREE from 'three'
import { crescentShape, type RoomKit } from './roomPieces'
import { BRIDGE, DIG, ISLET, ISLET_PALMS, ISLET_SIGN, SHIP, bridgeY, onBridge } from './outside'
import { SHIP_PARTS, type RelicId, type ShipPartId } from '../isle'
import { buildRelic } from './relicPieces'

/**
 * もうひとつの小島の 3D（場所は outside.ts の ISLET・BRIDGE・SHIP・DIG、遊びの決まりは isle.ts）:
 * 砂の島と、まわりの洗たく板みたいな岩・たいこ橋・立て札・ヤシの木・こわれた船（見つけた数で、少しずつなおる）・
 * ほったあなと目じるし・出てきた宝もの・飛びちる砂
 */
const P = {
  wood: 0xb58a5e, woodD: 0x8a6242, woodDD: 0x5e4636, plank: 0xe0c39a, oak: 0xdcbf95, oakD: 0xb08d63, white: 0xffffff, cream: 0xfff4dd, sail: 0xfdf6e6,
  mint: 0x9fd4c7, mustard: 0xe9b04f, gold: 0xf2c14e, coral: 0xf08a6b, iron: 0x4a4744, hole: 0x2f231c, stone: 0x8f8a80, stoneD: 0x77736b,
  sand: 0xe6d2a8, sandD: 0xc9ae7c, sandL: 0xf1e2c0, grass: 0xa5cf7f, grassD: 0x8bbd68, trunk: 0x9b7653, trunkD: 0xb89b7a, leaf: 0x5f9e5a, leafL: 0x79b56a,
  rope: 0xd8c29a, cold: 0x7fb8dc, warm: 0xf2c14e, hot: 0xee6b4a, shell: 0xf6e7da,
}
/** 小さなでこぼこ（自然な岸に見えるように、だ円のふちを少しゆらす） */
const wobble = (a: number) => 1 + 0.022 * Math.sin(3 * a + 1) + 0.018 * Math.sin(5 * a + 2.4)
/** 小島の形（grow だけ大きくした、だ円）。原点は小島のまん中・shape の y は、奥が正 */
function isletShape(grow: number): THREE.Shape {
  const s = new THREE.Shape(), N = 72
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, w = wobble(a), x = Math.cos(a) * (ISLET.rx * w + grow), y = Math.sin(a) * (ISLET.rz * w + grow)
    if (i) s.lineTo(x, y); else s.moveTo(x, y)
  }
  return s
}
/** 決まった、でたらめな数 */
const dice = (n: number) => { let v = n; return () => { v = (v * 16807) % 2147483647; return (v - 1) / 2147483646 } }
const off = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; return m }
const easeOut = (x: number) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2

/** ほったところの目じるし。near は isle.ts の Near（0 = 宝が出たあと。あなだけ） */
export interface DigMark { x: number; z: number; near: 0 | 1 | 2 | 3 }
const MARKS = 40
/** 一度に見えている、飛びちる砂のつぶ */
const GRAINS = 18

export class Islet {
  readonly root = new THREE.Group()
  /** タップして歩いてくる地面（手前から: 橋・砂・浅い海） */
  readonly ground: THREE.Mesh[]
  /** 押すと、たからさがしが始まるもの（船・立て札）。原点は島と同じ */
  readonly touch = new THREE.Group()
  /** 寄せては返す泡（shopScene の animateOutside が動かす） */
  readonly foam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = []
  /** 船の体（こわれている間は、かたむいている） */
  private ship = new THREE.Group()
  private parts = new Map<ShipPartId, THREE.Group>()
  private stump: THREE.Group
  /** 船についているぶひんの数（-1 = まだ知らない） */
  private n = -1
  private grow: { g: THREE.Group; t: number }[] = []
  private lean = 0
  private bell: THREE.Group
  private bellAt = -9
  // 目じるし（まとめて描く）
  private marks: DigMark[] = []
  private pits: THREE.InstancedMesh
  private heaps: THREE.InstancedMesh
  private posts: THREE.InstancedMesh
  private balls: THREE.InstancedMesh
  private markAt = -9
  // 砂つぶ
  private grains: THREE.InstancedMesh
  private spray: { x: number; z: number; t: number } | null = null
  // 出てきた宝もの
  private relic: { g: THREE.Group; t: number; x: number; z: number; gone: number } | null = null
  private relics = new Map<RelicId, THREE.Group>()
  private k: RoomKit

  constructor(k: RoomKit, water: { shallow: THREE.Material }) {
    this.k = k
    const { root } = this, S = new THREE.Group(); root.add(S)
    const layer = (grow: number, mat: THREE.Material, y: number) => {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(isletShape(grow)), mat)
      m.rotation.x = -Math.PI / 2; m.position.set(ISLET.x, y, ISLET.z); m.receiveShadow = true; root.add(m)
      return m
    }
    // 海より、ほんの少し上。大きい島の浅い海（-0.036）とは重ならないように、ずらす
    const shallow = layer(1.9, water.shallow, -0.034)
    layer(0.4, k.M(0xd3bd90, { rough: 1 }), -0.02)
    const sand = layer(0, k.M(P.sand, { rough: 1 }), -0.009)
    for (let i = 0; i < 2; i++) {
      const a = 0.62 + i * 0.6, band = isletShape(a); band.holes.push(isletShape(a - 0.15))
      const f = new THREE.Mesh(new THREE.ShapeGeometry(band), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, roughness: 0.6 }))
      f.rotation.x = -Math.PI / 2; f.position.set(ISLET.x, -0.014 - i * 0.01, ISLET.z); f.userData.ph = 1.1 + i * 2; root.add(f); this.foam.push(f)
    }
    const deck = this.bridge(S)
    this.ground = [deck, sand, shallow]
    this.scenery(S)
    k.merge(S)

    const sign = new THREE.Group(); this.touch.add(sign); this.sign(sign); k.merge(sign)
    this.ship.position.set(SHIP.x, 0, SHIP.z); this.ship.rotation.set(0, SHIP.ry, 0, 'YXZ'); this.touch.add(this.ship)
    this.stump = this.hull()
    this.bell = this.buildParts()
    this.setLean(0)

    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const x = new THREE.InstancedMesh(g, m, n); x.count = 0; x.frustumCulled = false; root.add(x); return x }
    const pit = new THREE.CircleGeometry(0.21, 14); pit.rotateX(-Math.PI / 2)
    const heap = new THREE.TorusGeometry(0.235, 0.062, 6, 14); heap.rotateX(Math.PI / 2); heap.scale(1, 0.8, 1)
    this.pits = inst(pit, k.M(0x7d6340, { rough: 1 }), MARKS)
    this.heaps = inst(heap, k.M(P.sandL, { rough: 1 }), MARKS)
    this.posts = inst(new THREE.CylinderGeometry(0.016, 0.02, 1, 6), k.M(P.woodDD), MARKS)
    this.balls = inst(new THREE.SphereGeometry(0.078, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }), MARKS * 3)
    this.posts.castShadow = this.balls.castShadow = true
    this.balls.setColorAt(0, new THREE.Color(P.hot))
    this.grains = inst(new THREE.SphereGeometry(0.036, 5, 4), k.M(P.sandD, { rough: 1 }), GRAINS)
  }

  // ---------- けしき ----------
  /** たいこ橋。歩く板（タップする地面）を返す。ほかの動かない部分は S へ */
  private bridge(S: THREE.Group): THREE.Mesh {
    const { k } = this, N = 20, len = BRIDGE.x1 - BRIDGE.x0, hw = BRIDGE.w / 2, pos: number[] = [], idx: number[] = []
    for (let i = 0; i <= N; i++) { const x = BRIDGE.x0 + (len * i) / N, y = bridgeY(x); pos.push(x, y, BRIDGE.z - hw, x, y, BRIDGE.z + hw) }
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
    const deck = new THREE.Mesh(g, k.M(P.oak, { double: true })); deck.receiveShadow = true; deck.castShadow = true; this.root.add(deck)
    const tilt = (x: number) => Math.atan2(bridgeY(x + 0.05) - bridgeY(x - 0.05), 0.1)
    // 板の継ぎ目と、両わきの桁
    for (let i = 1; i < 18; i++) { const x = BRIDGE.x0 + (len * i) / 18; off(k.box(S, 0.02, 0.01, BRIDGE.w, P.oakD, x, bridgeY(x) + 0.003, BRIDGE.z, { rz: tilt(x) })) }
    for (let i = 0; i < 9; i++) {
      const x = BRIDGE.x0 + (len * (i + 0.5)) / 9, w = len / 9 + 0.03
      for (const s of [-1, 1]) k.box(S, w, 0.1, 0.07, P.woodD, x, bridgeY(x) - 0.03, BRIDGE.z + s * (hw - 0.01), { rz: tilt(x) })
    }
    // 柱と、ロープの手すり
    const xs = [0.06, 0.29, 0.5, 0.71, 0.94].map((u) => BRIDGE.x0 + len * u)
    for (const s of [-1, 1]) {
      const z = BRIDGE.z + s * (hw + 0.02)
      for (const x of xs) {
        const y = bridgeY(x)
        k.cyl(S, 0.05, 0.06, y + 1.1, P.woodDD, x, y + 0.55 - (y + 1.1) / 2, z, { seg: 7 })
        k.sph(S, 0.07, P.mustard, x, y + 0.57, z, { seg: 8 })
      }
      for (let i = 0; i + 1 < xs.length; i++) {
        const a = new THREE.Vector3(xs[i], bridgeY(xs[i]) + 0.48, z), b = new THREE.Vector3(xs[i + 1], bridgeY(xs[i + 1]) + 0.48, z), m = a.clone().lerp(b, 0.5); m.y -= 0.22
        off(k.place(S, new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 10, 0.022, 5, false), k.M(P.rope)), 0, 0, 0, {}))
      }
    }
    return deck
  }
  private scenery(S: THREE.Group) {
    const { k } = this, r = dice(11)
    // 洗たく板みたいな岩: 同じ向きにならんだ、細長くて低い岩が、島のまわりの浅い海に
    const dir = 0.32, ux = Math.cos(dir), uz = Math.sin(dir)
    for (let line = -9; line <= 9; line++) {
      const cx = ISLET.x - uz * line * 0.62, cz = ISLET.z + ux * line * 0.62
      for (let s = -7.4; s < 7.4;) {
        const len = 0.6 + r() * 0.9, x = cx + ux * (s + len / 2), z = cz + uz * (s + len / 2)
        s += len + 0.08 + r() * 0.2
        const d = Math.hypot((x - ISLET.x) / ISLET.rx, (z - ISLET.z) / ISLET.rz)
        if (d < 1.13 || d > 1.42 + r() * 0.12 || onBridge(x, z) || (x > ISLET.x && Math.abs(z - BRIDGE.z) < 1.2) || (z > ISLET.z + 3.6 && r() < 0.3)) continue
        k.box(S, len, 0.2 + r() * 0.08, 0.2, r() < 0.5 ? P.stone : P.stoneD, x, -0.02, z, { ry: -dir, rx: 0.42, flat: true })
      }
    }
    // 奥の草と、砂のもよう・貝がら
    const patch = (x: number, z: number, rx: number, rz: number, color: number, y: number) => off(k.cyl(S, 1, 1, 0.012, color, x, y, z, { seg: 22, sx: rx, sz: rz }))
    patch(-24.9, 3.15, 1.35, 0.95, P.grass, 0.0); patch(-24.4, 2.5, 1.0, 0.6, P.grassD, 0.003); patch(-19.35, 3.2, 0.95, 0.65, P.grass, 0.0); patch(-21.9, 1.75, 2.1, 0.42, P.grass, 0.0)
    for (let i = 0; i < 26; i++) {
      const [x, z] = i < 14 ? [-24.9 + (r() - 0.5) * 2.2, 3.0 + (r() - 0.5) * 1.5] : i < 20 ? [-19.35 + (r() - 0.5) * 1.5, 3.2 + (r() - 0.5) * 1.0] : [-21.9 + (r() - 0.5) * 3.6, 1.75 + (r() - 0.5) * 0.5]
      k.place(S, new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 4), k.M(i % 3 ? P.grassD : P.leafL)), x, 0.09, z, { ry: r() * 3 })
    }
    for (let i = 0; i < 9; i++) off(k.sph(S, 0.04 + r() * 0.02, [P.shell, P.coral, P.white][i % 3], ISLET.x + Math.cos(i * 0.72 + 0.3) * 4.05, 0.012, ISLET.z + Math.sin(i * 0.72 + 0.3) * 3.75, { seg: 6, sy: 0.45 }))
    // ハマヒルガオみたいな、うすいピンクの花
    for (let i = 0; i < 7; i++) off(k.sph(S, 0.05, i % 2 ? 0xf6b7c1 : P.white, -25.3 + r() * 1.1, 0.07, 3.7 + r() * 0.5, { seg: 6, sy: 0.6 }))
    // ヤシ（ビロウみたいに、丸くひらいた葉）
    for (const [x, z, h] of ISLET_PALMS) this.fanPalm(S, x, z, h, r)
  }
  /** うちわみたいな葉の、背の高い木 */
  private fanPalm(S: THREE.Group, x: number, z: number, h: number, r: () => number) {
    const { k } = this, n = 7, lean = (r() - 0.5) * 0.5
    let px = x, py = 0
    for (let i = 0; i < n; i++) {
      const nx = px + lean * 0.05 * (i + 1), ny = py + h / n
      k.cyl(S, 0.075 - i * 0.004, 0.09 - i * 0.004, h / n + 0.02, i % 2 ? P.trunk : P.trunkD, (px + nx) / 2, (py + ny) / 2, z, { seg: 7, rz: -lean * 0.12 }); px = nx; py = ny
    }
    // うちわ: 細い葉を、扇にならべた形（両面）
    const fan = new THREE.Shape(); fan.moveTo(0, 0)
    const RAYS = 9
    for (let i = 0; i <= RAYS; i++) {
      const a = Math.PI * (0.08 + (0.84 * i) / RAYS), b = Math.PI * (0.08 + (0.84 * (i + 0.5)) / RAYS)
      fan.lineTo(Math.cos(a) * 0.72, Math.sin(a) * 0.72)
      if (i < RAYS) fan.lineTo(Math.cos(b) * 0.5, Math.sin(b) * 0.5)
    }
    fan.closePath()
    const geo = new THREE.ShapeGeometry(fan)
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + r() * 0.3, up = 0.1 + (i % 3) * 0.36, g = new THREE.Group()
      g.position.set(px, py, z); g.rotation.set(0, a, 0); S.add(g)
      k.cyl(g, 0.014, 0.018, 0.5, P.leaf, 0, Math.sin(up) * 0.25, Math.cos(up) * 0.25, { seg: 5, rx: Math.PI / 2 - up })
      k.place(g, new THREE.Mesh(geo, k.M(i % 2 ? P.leaf : P.leafL, { double: true })), 0, Math.sin(up) * 0.46, Math.cos(up) * 0.46, { rx: Math.PI / 2 - up + 0.55 })
    }
    for (let i = 0; i < 3; i++) k.sph(S, 0.06, 0x3f6f86, px + Math.cos(i * 2.1) * 0.1, py - 0.1, z + Math.sin(i * 2.1) * 0.1, { seg: 6 })
  }
  /** 橋をわたったところの、立て札（スコップの絵） */
  private sign(g: THREE.Group) {
    const { k } = this, b = new THREE.Group(); b.position.set(ISLET_SIGN[0], 0, ISLET_SIGN[1]); b.rotation.y = 0.12; g.add(b)
    for (const s of [-1, 1]) k.cyl(b, 0.035, 0.04, 0.8, P.woodDD, s * 0.24, 0.4, 0, { seg: 7 })
    k.box(b, 0.74, 0.44, 0.05, P.plank, 0, 0.72, 0.03, { rz: -0.03 })
    k.box(b, 0.8, 0.05, 0.08, P.woodD, 0, 0.96, 0.03, { rz: -0.03 })
    // スコップ: 赤い先と、木の柄
    off(k.box(b, 0.03, 0.2, 0.012, P.woodDD, 0.05, 0.79, 0.062, { rz: -0.7 })); off(k.box(b, 0.1, 0.03, 0.012, P.woodDD, 0.117, 0.87, 0.062, { rz: -0.7 }))
    off(k.cyl(b, 0.075, 0.055, 0.014, P.coral, -0.055, 0.665, 0.062, { seg: 10, rx: Math.PI / 2, sz: 1.25 }))
    off(k.sph(b, 0.03, P.gold, -0.2, 0.63, 0.062, { seg: 8, sz: 0.4 })); off(k.sph(b, 0.022, P.gold, 0.23, 0.68, 0.062, { seg: 8, sz: 0.4 }))
    // 足元に、本物のスコップとバケツ
    k.cyl(b, 0.11, 0.085, 0.18, P.mint, 0.5, 0.09, 0.12, { seg: 12 })
    k.cyl(b, 0.016, 0.016, 0.44, P.wood, -0.46, 0.24, 0.1, { seg: 6, rz: 0.24 }); k.box(b, 0.12, 0.16, 0.03, P.coral, -0.4, 0.05, 0.1, { rz: 0.24 })
  }

  // ---------- 船 ----------
  /** 船の体・甲板・あな・折れたマスト。こわれている間だけ見える部分（折れたマスト）を返す */
  private hull(): THREE.Group {
    const { k, ship } = this, L = SHIP.len / 2, W = SHIP.w / 2, N = 22, g = new THREE.Group(); ship.add(g)
    /** 左（へさき）はとがって高く、右（とも）は少し丸い */
    const at = (u: number) => {
      const w = u < 0 ? Math.cos((-u) ** 1.5 * (Math.PI / 2)) : 1 - 0.42 * u ** 3
      return { x: u * L, w: Math.max(0.02, W * w), top: 0.72 + 0.42 * Math.max(0, -u) ** 2.2 + 0.2 * Math.max(0, u) ** 2 }
    }
    /** 舷側の帯（y の割合 a〜b。下ほど細い） */
    const strip = (a: number, b: number, color: number, out = 0) => {
      for (const s of [-1, 1]) {
        const pos: number[] = [], idx: number[] = []
        for (let i = 0; i <= N; i++) {
          const p = at(-1 + (2 * i) / N)
          for (const v of [a, b]) { const y = -0.25 + (p.top + 0.25) * v, narrow = 0.62 + 0.38 * Math.min(1, (y + 0.25) / 0.85); pos.push(p.x * (0.93 + 0.07 * v), y, s * (p.w * narrow + out)) }
        }
        for (let i = 0; i < N; i++) { const q = i * 2; if (s > 0) idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); else idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2) }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals()
        k.place(g, new THREE.Mesh(geo, k.M(color, { double: true, rough: 0.95 })), 0, 0, 0, {})
      }
    }
    strip(0, 0.52, P.woodD); strip(0.52, 0.8, P.wood); strip(0.8, 1, P.mint)
    strip(0.965, 1.02, P.cream, 0.025); strip(0.5, 0.54, P.woodDD, 0.012)
    // 甲板と、ともの壁
    const deck = new THREE.Shape()
    for (let i = 0; i <= N; i++) { const p = at(-1 + (2 * i) / N); if (i) deck.lineTo(p.x * 0.97, p.w * 0.94); else deck.moveTo(p.x * 0.97, p.w * 0.94) }
    for (let i = N; i >= 0; i--) { const p = at(-1 + (2 * i) / N); deck.lineTo(p.x * 0.97, -p.w * 0.94) }
    k.place(g, new THREE.Mesh(new THREE.ShapeGeometry(deck), k.M(P.plank, { rough: 0.95 })), 0, SHIP.deck - 0.1, 0, { rx: -Math.PI / 2 })
    for (let i = -3; i <= 3; i++) off(k.box(g, SHIP.len * 0.8, 0.006, 0.012, P.oakD, 0.12, SHIP.deck - 0.094, i * 0.16))
    const stern = at(1)
    k.box(g, 0.05, stern.top + 0.2, stern.w * 1.9, P.wood, L * 0.985, (stern.top - 0.2) / 2, 0); k.box(g, 0.07, 0.05, stern.w * 2 + 0.06, P.cream, L * 0.99, stern.top + 0.01, 0)
    k.box(g, 0.1, 0.5, 0.07, P.woodDD, -L * 0.97, 0.8, 0, { rz: 0.32 })
    // ともの丸い窓（2 つ）
    for (const x of [0.62, 1.12]) { off(k.cyl(g, 0.1, 0.1, 0.03, P.mustard, x, 0.42, at(x / L).w * 0.93 + 0.012, { seg: 14, rx: Math.PI / 2 })); off(k.cyl(g, 0.068, 0.068, 0.034, 0x9fd0e0, x, 0.42, at(x / L).w * 0.93 + 0.014, { seg: 14, rx: Math.PI / 2 })) }
    // 船のまわりに、もりあがった砂（うまっているように）
    for (const [x, z, a, b] of [[-1.2, 0.5, 0.6, 0.3], [0.2, 0.72, 0.8, 0.24], [1.5, 0.45, 0.55, 0.36], [0, -0.7, 1.4, 0.26], [1.72, -0.2, 0.4, 0.5]]) off(k.sph(g, 1, P.sand, x, -0.02, z, { seg: 14, sx: a, sy: 0.13, sz: b }))
    k.merge(g)
    // こわれている間だけ: 折れたマスト・われ目
    const broken = new THREE.Group(); ship.add(broken)
    k.cyl(broken, 0.055, 0.07, 0.42, P.woodDD, -0.15, SHIP.deck + 0.1, 0, { seg: 8 }); k.place(broken, new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 5), k.M(P.wood)), -0.13, SHIP.deck + 0.36, 0, { rz: -0.3 })
    k.merge(broken)
    const hole = new THREE.Group(); ship.add(hole); hole.userData.hole = true
    const gap = new THREE.Shape(); [[-0.34, 0.02], [-0.2, 0.17], [-0.05, 0.1], [0.08, 0.2], [0.3, 0.13], [0.36, -0.03], [0.18, -0.09], [0.06, -0.2], [-0.12, -0.12], [-0.27, -0.16]].forEach(([x, y], i) => { if (i) gap.lineTo(x, y); else gap.moveTo(x, y) })
    off(k.place(hole, new THREE.Mesh(new THREE.ShapeGeometry(gap), k.M(P.hole)), -0.42, 0.33, W * 0.955, { rx: -0.2, ry: 0.02 }))
    return broken
  }
  /** 船のぶひん（isle.ts の SHIP_PARTS の順）。鐘を返す */
  private buildParts(): THREE.Group {
    const { k, ship } = this, L = SHIP.len / 2, W = SHIP.w / 2, D = SHIP.deck - 0.1, MAST = 2.55
    const part = (id: ShipPartId, x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); g.visible = false; ship.add(g); this.parts.set(id, g); return g }
    const ita = part('ita', -0.42, 0.33, W * 0.97)
    for (let i = 0; i < 3; i++) { const p = new THREE.Group(); p.position.set((i - 1) * 0.03, 0.15 - i * 0.15, -i * 0.045); p.rotation.set(-0.2, 0.02, [0.05, -0.07, 0.03][i]); ita.add(p); k.box(p, 0.86 - i * 0.06, 0.13, 0.03, i === 1 ? P.plank : 0xe9d0a8, 0, 0, 0); for (const s of [-1, 1]) k.cyl(p, 0.013, 0.013, 0.04, P.iron, s * 0.34, 0, 0.004, { seg: 6, rx: Math.PI / 2 }) }
    const mast = part('mast', -0.15, D, 0)
    k.cyl(mast, 0.045, 0.07, MAST, P.wood, 0, MAST / 2, 0, { seg: 9 }); k.sph(mast, 0.06, P.mustard, 0, MAST + 0.02, 0, { seg: 8 })
    k.cyl(mast, 0.03, 0.03, 1.5, P.woodD, 0, MAST - 0.32, 0.05, { seg: 7, rz: Math.PI / 2 }); k.cyl(mast, 0.028, 0.028, 1.3, P.woodD, 0, 0.72, 0.05, { seg: 7, rz: Math.PI / 2 })
    // 白いほ: 風をはらんで、手前へふくらむ。まん中に三日月
    const ho = part('ho', -0.15, D, 0.07), SW = 1.36, SH = MAST - 0.32 - 0.72, geo = new THREE.PlaneGeometry(SW, SH, 10, 10), v = geo.attributes.position
    for (let i = 0; i < v.count; i++) { const x = v.getX(i) / (SW / 2), y = v.getY(i) / (SH / 2); v.setZ(i, 0.3 * (1 - x * x) * (1 - y * y) + 0.02); v.setX(i, v.getX(i) * (1 - 0.06 * (y + 1) * 0.5)) }
    geo.computeVertexNormals()
    k.place(ho, new THREE.Mesh(geo, k.M(P.sail, { double: true, rough: 0.95 })), 0, 0.72 + SH / 2, 0, {})
    off(k.place(ho, new THREE.Mesh(new THREE.ShapeGeometry(crescentShape(0.25)), k.M(P.mustard, { double: true })), 0, 0.74 + SH / 2, 0.335, {}))
    const kaji = part('kaji', 1.12, D, 0.06)
    k.box(kaji, 0.08, 0.5, 0.08, P.woodD, 0, 0.25, -0.04); k.place(kaji, new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.026, 7, 20), k.M(P.mustard)), 0, 0.56, 0.05, {}); k.sph(kaji, 0.045, P.woodDD, 0, 0.56, 0.05, { seg: 8 })
    for (let i = 0; i < 3; i++) k.cyl(kaji, 0.014, 0.014, 0.56, P.woodDD, 0, 0.56, 0.05, { seg: 5, rz: (i * Math.PI) / 3 })
    const ikari = part('ikari', -1.42, 0, 0.62); ikari.rotation.set(0.24, 0.3, 0.12)
    k.cyl(ikari, 0.032, 0.032, 0.6, P.iron, 0, 0.42, 0, { seg: 7 }); k.cyl(ikari, 0.026, 0.026, 0.34, P.iron, 0, 0.6, 0, { seg: 7, rz: Math.PI / 2 }); k.place(ikari, new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.02, 6, 14), k.M(P.iron)), 0, 0.78, 0, {})
    k.place(ikari, new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 7, 18, Math.PI), k.M(P.iron)), 0, 0.33, 0, { rz: Math.PI }); for (const s of [-1, 1]) k.place(ikari, new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.13, 6), k.M(P.iron)), s * 0.24, 0.37, 0, { rz: s * -0.3 })
    const lamp = part('lamp', L * 0.9, at0(1) + 0.05, W * 0.42)
    k.cyl(lamp, 0.022, 0.026, 0.5, P.woodDD, 0, 0.25, 0, { seg: 7 }); for (const y of [0.5, 0.72]) k.box(lamp, 0.17, 0.03, 0.17, P.mustard, 0, y, 0); off(k.place(lamp, new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.12), k.glow), 0, 0.61, 0, {})); k.sph(lamp, 0.035, P.mustard, 0, 0.76, 0, { seg: 8 })
    // 鐘: ふる部分だけ、ゆれる
    const kane = part('kane', 0.5, D, -0.02), bell = new THREE.Group()
    for (const s of [-1, 1]) k.box(kane, 0.05, 0.56, 0.05, P.woodD, s * 0.17, 0.28, 0); k.box(kane, 0.44, 0.06, 0.08, P.woodD, 0, 0.58, 0)
    bell.position.set(0, 0.55, 0); kane.add(bell)
    k.cyl(bell, 0.045, 0.105, 0.17, P.gold, 0, -0.12, 0, { seg: 14, metal: 0.35, rough: 0.35 }); k.cyl(bell, 0.115, 0.118, 0.025, P.gold, 0, -0.21, 0, { seg: 14, metal: 0.35, rough: 0.35 }); k.sph(bell, 0.03, P.iron, 0, -0.235, 0, { seg: 6 })
    k.merge(bell)
    const hata = part('hata', -0.15, D + MAST, 0), cloth = new THREE.Shape(); cloth.moveTo(0, 0.18); cloth.lineTo(0.6, 0); cloth.lineTo(0, -0.18); cloth.closePath()
    k.cyl(hata, 0.015, 0.015, 0.5, P.woodDD, 0, 0.24, 0, { seg: 5 }); off(k.place(hata, new THREE.Mesh(new THREE.ShapeGeometry(cloth), k.M(P.coral, { double: true })), 0.01, 0.3, 0, {})); off(k.place(hata, new THREE.Mesh(new THREE.ShapeGeometry(crescentShape(0.075)), k.M(P.cream, { double: true })), 0.16, 0.3, 0.012, {}))
    // 豆電球: マストの上から、へさきと、ともへ
    const gar = part('garland', 0, 0, 0), top = new THREE.Vector3(-0.15, D + MAST - 0.06, 0.02)
    for (const end of [new THREE.Vector3(-L * 1.0, at0(-1) + 0.02, 0), new THREE.Vector3(L * 0.96, at0(1) + 0.05, 0)]) {
      const mid = top.clone().lerp(end, 0.5); mid.y -= 0.34
      const c = new THREE.QuadraticBezierCurve3(top, mid, end); off(k.place(gar, new THREE.Mesh(new THREE.TubeGeometry(c, 14, 0.008, 4, false), k.M(P.woodDD)), 0, 0, 0, {}))
      for (let i = 1; i < 8; i++) { const q = c.getPoint(i / 8); off(k.place(gar, new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), k.glow), q.x, q.y - 0.05, q.z, {})) }
    }
    // へさきの、金の三日月
    const tsuki = part('tsuki', -L * 1.02, at0(-1) + 0.24, 0), moon = new THREE.ExtrudeGeometry(crescentShape(0.27), { depth: 0.07, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 16 })
    k.place(tsuki, new THREE.Mesh(moon, k.M(P.gold, { metal: 0.4, rough: 0.3 })), 0, 0, -0.035, { rz: 0.25 })
    for (const [id, g] of this.parts) k.merge(g, (o) => id === 'kane' && o === bell)
    return bell
  }
  /** 船のかたむき（0 = こわれたまま・1 = なおった） */
  private setLean(k: number) { this.lean = k; this.ship.rotation.x = -0.1 * (1 - k); this.ship.rotation.z = 0.075 * (1 - k); this.ship.position.y = -0.05 * (1 - k) }
  /** 船についているぶひんの数を映す。pop なら、新しい分はぽんと出る。変わったら true */
  setParts(n: number, pop: boolean, t: number): boolean {
    if (n === this.n) return false
    SHIP_PARTS.forEach((p, i) => {
      const g = this.parts.get(p.id)!, show = i < n
      if (show && !g.visible) { g.scale.setScalar(pop ? 0.001 : 1); if (pop) this.grow.push({ g, t }) }
      g.visible = show
    })
    this.stump.visible = n < 2
    this.ship.children.forEach((o) => { if (o.userData.hole) o.visible = n < 1 })
    this.n = n
    if (!pop) this.setLean(n / SHIP_PARTS.length)
    return true
  }
  get partCount() { return Math.max(0, this.n) }
  /** 鐘を鳴らす（ついていれば true） */
  ring(t: number): boolean { if (!this.parts.get('kane')!.visible) return false; this.bellAt = t; return true }

  // ---------- ほる ----------
  setMarks(list: readonly DigMark[], t: number) {
    const old = this.marks; this.marks = list.slice(-MARKS)
    if (this.marks.length > old.length) this.markAt = t
    this.drawMarks(1)
  }
  private drawMarks(lastGrow: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color()
    let posts = 0, balls = 0
    this.marks.forEach((d, i) => {
      const g = i === this.marks.length - 1 ? Math.max(0.001, lastGrow) : 1
      m.compose(p.set(d.x, 0.004, d.z), q, s.set(1, 1, 1)); this.pits.setMatrixAt(i, m)
      m.compose(p.set(d.x, 0.008, d.z), q, s.set(1, 1, 1)); this.heaps.setMatrixAt(i, m)
      if (!d.near) return
      const h = (0.2 + d.near * 0.15) * g
      m.compose(p.set(d.x, h / 2, d.z - 0.2), q, s.set(1, h, 1)); this.posts.setMatrixAt(posts++, m)
      c.setHex([P.cold, P.warm, P.hot][d.near - 1])
      for (let b = 0; b < d.near; b++) { m.compose(p.set(d.x, h - b * 0.15 * g, d.z - 0.2), q, s.setScalar(g)); this.balls.setMatrixAt(balls, m); this.balls.setColorAt(balls++, c) }
    })
    this.pits.count = this.heaps.count = this.marks.length; this.posts.count = posts; this.balls.count = balls
    for (const x of [this.pits, this.heaps, this.posts, this.balls]) x.instanceMatrix.needsUpdate = true
    if (this.balls.instanceColor) this.balls.instanceColor.needsUpdate = true
  }
  /** 砂が飛びちる */
  dust(x: number, z: number, t: number) { this.spray = { x, z, t } }
  /** 宝ものが、あなから飛び出す（still: 動かさない設定では、はじめから上に） */
  show(id: RelicId, x: number, z: number, t: number, still: boolean) {
    this.hide()
    let g = this.relics.get(id)
    if (!g) { g = buildRelic(this.k, id); this.relics.set(id, g); this.root.add(g) }
    g.visible = true
    this.relic = { g, t: still ? t - 9 : t, x, z, gone: 0 }
    this.poseRelic(t)
  }
  /** 宝ものをしまう */
  hide() { if (this.relic) { this.relic.g.visible = false; this.relic = null } }
  get relicUp() { return !!this.relic }
  private poseRelic(t: number) {
    const r = this.relic
    if (!r) return
    const u = Math.min(1, (t - r.t) / 0.7), up = 1 - (1 - u) ** 3
    r.g.position.set(r.x, 0.05 + up * 0.62 + (u >= 1 ? Math.sin((t - r.t) * 2.2) * 0.03 : 0), r.z)
    r.g.rotation.y = (1 - up) * -4 + Math.sin((t - r.t) * 1.1) * 0.35
    r.g.scale.setScalar(Math.max(0.05, 1.15 * Math.min(1, up * 1.2)))
  }
  /** 毎フレーム: 動いていれば true（描き直す） */
  step(t: number, dt: number, still: boolean): boolean {
    let moving = false
    for (const f of this.grow) { const u = Math.min(1, (t - f.t) / 0.6); f.g.scale.setScalar(still ? 1 : Math.max(0.001, easeOut(Math.max(0, u)))); moving = true; if (u >= 1 || still) f.t = -99 }
    if (this.grow.some((f) => f.t === -99)) this.grow = this.grow.filter((f) => f.t !== -99)
    const lean = Math.max(0, this.n) / SHIP_PARTS.length
    if (Math.abs(lean - this.lean) > 1e-3) { this.setLean(still ? lean : this.lean + (lean - this.lean) * Math.min(1, dt * 1.8)); moving = true } else if (lean !== this.lean) this.setLean(lean)
    if (t - this.bellAt < 2.6) { this.bell.rotation.x = still ? 0 : Math.sin((t - this.bellAt) * 9) * 0.6 * Math.exp(-(t - this.bellAt) * 1.5); moving = true } else if (this.bell.rotation.x) { this.bell.rotation.x = 0; moving = true }
    if (this.markAt > 0 && !still) { const u = Math.min(1, (t - this.markAt) / 0.35); this.drawMarks(easeOut(u)); moving = true; if (u >= 1) this.markAt = -9 }
    if (this.spray) {
      const u = t - this.spray.t, r = dice(97), m = new THREE.Matrix4()
      if (u > 0.75 || still) { this.spray = null; this.grains.count = 0 }
      else {
        for (let i = 0; i < GRAINS; i++) { const a = r() * Math.PI * 2, v = 0.5 + r() * 0.9, w = 1.7 + r() * 1.4; m.makeTranslation(this.spray.x + Math.cos(a) * v * u, Math.max(0, w * u - 4.6 * u * u), this.spray.z + Math.sin(a) * v * u); this.grains.setMatrixAt(i, m) }
        this.grains.count = GRAINS; this.grains.instanceMatrix.needsUpdate = true
      }
      moving = true
    }
    if (this.relic) { this.poseRelic(t); if (!still) moving = true }
    return moving
  }
}
/** へさき（-1）・とも（1）の、船べりの高さ */
function at0(u: -1 | 1) { return u < 0 ? 1.14 : 0.92 }
/** 砂の上のまん中（カメラを合わせる） */
export const DIG_CENTER = new THREE.Vector3(DIG.x, 0, DIG.z)
