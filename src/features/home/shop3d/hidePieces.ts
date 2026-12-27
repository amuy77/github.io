import * as THREE from 'three'
import type { RoomKit } from './roomPieces'
import type { HideId } from '../hide'
import { HIDE_PROPS, HIDE_SPOTS } from './hideSpots'
import { HIDE_STUMP } from './outside'

/**
 * かくれんぼの 3D（決まりは features/home/hide.ts、場所は hideSpots.ts）:
 * 遊びの入口の切りかぶと立て札（いつも、玄関のすぐ前に）・この遊びの間だけ出る物（たる・しげみ・はこ・シーツ・かさ・砂の山・テント）・押したときに飛びちるもの
 */
const P = {
  wood: 0xb58a5e, woodD: 0x8a6242, woodDD: 0x5e4636, plank: 0xe0c39a, cut: 0xe8cfa4, ring: 0xc49c6b, white: 0xffffff, cream: 0xfff4dd,
  mint: 0x9fd4c7, mustard: 0xe9b04f, coral: 0xf08a6b, iron: 0x6d675f, card: 0xd9b27c, cardD: 0xc09660, tape: 0xf1e2c0, cardIn: 0x9c7748,
  leaf: 0x5f9e5a, leafL: 0x79b56a, leafD: 0x4d8a4c, sand: 0xe6d2a8, sandD: 0xd8c08e, rope: 0xd8c29a, inside: 0x4f6f68, skin: 0xfaeee0, ink: 0x4a3426,
}
const off = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; return m }
/** 決まった、でたらめな数 */
const dice = (n: number) => { let v = n; return () => { v = (v * 16807) % 2147483647; return (v - 1) / 2147483646 } }
const BITS = 16
const PUFF: Record<'leaf' | 'sand' | 'dust', number> = { leaf: 0x6fae5f, sand: 0xdcc48f, dust: 0xf4ecdf }
type PropId = keyof typeof HIDE_PROPS

export class HideSet {
  /** 入口の切りかぶ（押すと始まる）。原点は切りかぶの足元 */
  readonly stump = new THREE.Group()
  /** この遊びの間だけ出る物 */
  readonly props = new THREE.Group()
  private byId = new Map<HideId, THREE.Group>()
  private cloths: THREE.Group[] = []
  private bits: THREE.InstancedMesh
  private puffAt: { x: number; y: number; z: number; t: number; color: number } | null = null
  private wiggle: { g: THREE.Group; t: number; big: boolean } | null = null
  private popAt = -1
  private readonly k: RoomKit

  constructor(k: RoomKit) {
    this.k = k
    this.stump.position.set(HIDE_STUMP[0], 0, HIDE_STUMP[1]); this.buildStump(); k.merge(this.stump)
    this.props.visible = false
    const make: Record<PropId, (g: THREE.Group) => void> = {
      taru: (g) => this.barrel(g), shigemi: (g) => this.bush(g), hako: (g) => this.boxes(g), sheets: (g) => this.sheets(g), kasa: (g) => this.parasol(g), sunayama: (g) => this.pile(g), tento: (g) => this.tent(g),
    }
    for (const id of Object.keys(make) as PropId[]) {
      const g = new THREE.Group(); g.position.set(HIDE_PROPS[id][0], 0, HIDE_PROPS[id][1])
      make[id](g); k.merge(g, (o) => this.cloths.includes(o as THREE.Group))
      for (const c of this.cloths) if (c.parent === g) k.merge(c)
      this.props.add(g); this.byId.set(id, g)
    }
    this.bits = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 5, 4), new THREE.MeshStandardMaterial({ roughness: 1 }), BITS)
    this.bits.count = 0; this.bits.frustumCulled = false; this.props.add(this.bits)
  }

  /** 切りかぶと「目をかくした LaRa」の立て札 */
  private buildStump() {
    const { k } = this, g = this.stump
    k.cyl(g, 0.27, 0.33, 0.34, P.wood, 0, 0.17, 0, { seg: 14 }); off(k.cyl(g, 0.275, 0.275, 0.02, P.cut, 0, 0.345, 0, { seg: 14 }))
    for (const r of [0.2, 0.12, 0.05]) off(k.place(g, new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 4, 22), k.M(P.ring, { rough: 1 })), 0.01, 0.357, 0, { rx: -Math.PI / 2 }))
    for (const [a, l] of [[0.5, 0.2], [2.3, 0.17], [4.2, 0.22]]) k.sph(g, 0.1, P.wood, Math.cos(a) * 0.32, 0.03, Math.sin(a) * 0.32, { seg: 7, sy: 0.55, sx: 1 + l, ry: -a })
    off(k.sph(g, 0.055, P.leafL, 0.25, 0.3, 0.16, { seg: 6, sy: 0.5, ry: 0.6 })); off(k.sph(g, 0.045, P.leaf, 0.31, 0.27, 0.11, { seg: 6, sy: 0.5 }))
    // 立て札: 板に、両手で目をかくした顔（三日月の耳）
    const b = new THREE.Group(); b.position.set(0.52, 0, -0.06); b.rotation.y = -0.1; g.add(b)
    k.cyl(b, 0.035, 0.04, 0.86, P.woodDD, 0, 0.43, 0, { seg: 7 }); k.box(b, 0.56, 0.5, 0.05, P.plank, 0, 0.78, 0.03, { rz: 0.03 }); k.box(b, 0.62, 0.05, 0.08, P.woodD, 0, 1.045, 0.03, { rz: 0.03 })
    const face = (m: THREE.Mesh) => off(m)
    for (const s of [-1, 1]) face(k.place(b, new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.18, 10), k.M(P.skin)), s * 0.115, 0.9, 0.062, { rz: -s * 0.32, sz: 0.2 }))
    face(k.sph(b, 0.15, P.skin, 0, 0.77, 0.06, { seg: 16, sz: 0.2, sy: 0.9 }))
    for (const s of [-1, 1]) face(k.sph(b, 0.058, P.white, s * 0.06, 0.785, 0.09, { seg: 10, sz: 0.4 }))
    face(k.place(b, new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 5, 12, Math.PI), k.M(P.ink)), 0, 0.713, 0.092, { rz: Math.PI }))
  }
  private barrel(g: THREE.Group) {
    const { k } = this
    // 胴のふくらんだ、たる
    const pts = [[0.33, 0], [0.4, 0.2], [0.43, 0.45], [0.4, 0.7], [0.34, 0.9]].map(([x, y]) => new THREE.Vector2(x, y))
    k.place(g, new THREE.Mesh(new THREE.LatheGeometry(pts, 16), k.M(P.wood, { rough: 0.9 })), 0, 0, 0, {})
    off(k.cyl(g, 0.325, 0.325, 0.02, P.plank, 0, 0.87, 0, { seg: 16 }))
    for (const [y, r] of [[0.1, 0.375], [0.3, 0.425], [0.6, 0.425], [0.8, 0.378]]) k.place(g, new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 6, 24), k.M(P.iron, { rough: 0.6 })), 0, y, 0, { rx: Math.PI / 2 })
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; off(k.box(g, 0.012, 0.74, 0.012, P.woodD, Math.cos(a) * 0.418, 0.45, Math.sin(a) * 0.418, { ry: -a })) }
  }
  private bush(g: THREE.Group) {
    const { k } = this
    for (const [x, y, z, r, c] of [[0, 0.42, 0, 0.62, P.leaf], [-0.58, 0.3, 0.1, 0.46, P.leafL], [0.56, 0.32, 0.08, 0.48, P.leafD], [-0.2, 0.62, 0.12, 0.38, P.leafL], [0.24, 0.24, 0.36, 0.36, P.leafL]] as const) k.sph(g, r, c, x, y, z, { seg: 9, sy: 0.85 })
    for (const [x, y, z] of [[-0.62, 0.52, 0.42], [0.05, 0.72, 0.52], [0.5, 0.5, 0.48], [0.2, 0.32, 0.7], [-0.3, 0.3, 0.5]]) { off(k.sph(g, 0.055, P.coral, x, y, z, { seg: 7, sy: 0.7 })); off(k.sph(g, 0.024, P.cream, x, y + 0.02, z + 0.045, { seg: 6 })) }
  }
  private boxes(g: THREE.Group) {
    const { k } = this
    const card = (w: number, h: number, d: number, x: number, y: number, z: number, ry: number) => {
      const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = ry; g.add(b)
      k.box(b, w, h, d, P.card, 0, h / 2, 0, { rough: 1 })
      off(k.box(b, 0.1, h * 0.36, 0.006, P.tape, 0, h * 0.82, d / 2 + 0.003)); off(k.box(b, 0.1, 0.006, d, P.tape, 0, h + 0.003, 0))
      return b
    }
    card(0.92, 0.62, 0.66, -0.24, 0, 0, 0.1)
    // 貝がらの絵の、小さい箱
    const s = card(0.52, 0.42, 0.44, 0.5, 0, 0.12, -0.22); off(k.sph(s, 0.085, P.coral, 0, 0.2, 0.225, { seg: 10, sz: 0.16, sy: 0.85 }))
    // 上の箱は、ふたが開いている
    const t = card(0.6, 0.4, 0.5, -0.2, 0.62, -0.02, -0.12); off(k.box(t, 0.5, 0.012, 0.4, P.cardIn, 0, 0.4, 0))
    for (const x of [-1, 1]) k.box(t, 0.24, 0.016, 0.5, P.cardD, x * 0.39, 0.45, 0, { rz: x * 0.5 })
  }
  private sheets(g: THREE.Group) {
    const { k } = this
    for (const s of [-1, 1]) { k.cyl(g, 0.045, 0.055, 1.72, P.woodD, s * 1.25, 0.86, 0, { seg: 8 }); k.sph(g, 0.07, P.wood, s * 1.25, 1.74, 0, { seg: 8 }) }
    off(k.cyl(g, 0.012, 0.012, 2.5, P.rope, 0, 1.62, 0, { seg: 5, rz: Math.PI / 2 }))
    // 白いシーツと、しまのシーツ（ロープのところを軸に、風でゆれる。間はあけない: うしろの LaRa が見えてしまうので）
    const cloth = (x: number, w: number, h: number, base: number, stripe: number | null) => {
      const c = new THREE.Group(); c.position.set(x, 1.62, 0); g.add(c); this.cloths.push(c)
      k.box(c, w, h, 0.02, base, 0, -h / 2, 0, { rough: 1 })
      if (stripe !== null) for (let i = 0; i < 4; i++) off(k.box(c, w + 0.002, 0.1, 0.024, stripe, 0, -0.16 - i * 0.26, 0, { rough: 1 }))
      else for (let i = 0; i < 7; i++) off(k.sph(c, 0.05, P.mustard, ((i % 3) - 1) * w * 0.28 + (i > 2 && i < 5 ? 0.1 : 0), -0.22 - Math.floor(i / 3) * 0.36, 0.011, { seg: 10, sz: 0.1 }))
      for (const s of [-1, 1]) k.box(c, 0.035, 0.12, 0.05, P.wood, s * w * 0.4, 0.01, 0)
    }
    cloth(-0.57, 1.12, 1.18, P.white, null); cloth(0.57, 1.12, 1.22, P.cream, P.mint)
  }
  /** 開いて、横にねかせたビーチパラソル（丸いほうが、こっち） */
  private parasol(g: THREE.Group) {
    // 横にたおれているので、傘のてっぺんがこっちを向く。まん丸だとボールに見えるので、8 つの面を平らにして、ふちにひらひらと、うしろに柄
    const { k } = this, b = new THREE.Group(); b.position.set(0, 0.62, 0); b.rotation.set(1.02, -0.62, 0, 'YXZ'); g.add(b)
    const N = 8, R = 1.04, H = 0.42, at = (i: number, r: number, y: number) => { const a = (i / N) * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r] }
    for (let i = 0; i < N; i++) {
      const [top, l, r] = [[0, 0.3, 0], at(i, R, 0.3 - H), at(i + 1, R, 0.3 - H)], drop = 0.13, low = (q: number[]) => [q[0] * 1.03, q[1] - drop, q[2] * 1.03]
      const mid = [(l[0] + r[0]) / 2, l[1] - drop * 1.7, (l[2] + r[2]) / 2], geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute([top, l, r, l, low(l), mid, l, mid, r, r, mid, low(r)].flat(), 3)); geo.computeVertexNormals()
      k.place(b, new THREE.Mesh(geo, k.M(i % 2 ? P.cream : P.coral, { rough: 0.95, double: true })), 0, 0, 0, {})
      // 骨のすじ
      const rib = k.cyl(b, 0.012, 0.012, Math.hypot(R, H), P.woodD, l[0] / 2, 0.3 - H / 2 + 0.008, l[2] / 2, { seg: 5 }); rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(l[0], -H, l[2]).normalize())
    }
    k.cyl(b, 0.02, 0.035, 0.16, P.woodD, 0, 0.37, 0, { seg: 8 }); k.cyl(b, 0.03, 0.03, 1.9, P.woodD, 0, -0.65, 0, { seg: 7 })
  }
  private pile(g: THREE.Group) {
    const { k } = this
    k.sph(g, 0.92, P.sand, 0, -0.04, 0, { seg: 14, sy: 0.72, rough: 1 }); k.sph(g, 0.5, P.sandD, -0.72, -0.05, 0.28, { seg: 10, sy: 0.55, rough: 1 }); k.sph(g, 0.42, P.sandD, 0.76, -0.05, 0.3, { seg: 10, sy: 0.5, rough: 1 })
    // さしてある赤いスコップと、小さい旗
    const s = new THREE.Group(); s.position.set(0.62, 0.36, 0.42); s.rotation.set(0.5, 0, -0.5); g.add(s)
    k.cyl(s, 0.022, 0.022, 0.4, P.wood, 0, 0.12, 0, { seg: 7 }); k.box(s, 0.14, 0.03, 0.03, P.wood, 0, 0.32, 0); k.box(s, 0.13, 0.12, 0.03, P.coral, 0, -0.08, 0)
    off(k.sph(g, 0.06, P.cream, -0.5, 0.34, 0.62, { seg: 7, sy: 0.5 })); off(k.sph(g, 0.05, P.coral, 0.1, 0.42, 0.72, { seg: 7, sy: 0.5 }))
  }

  /** 三角のテント。前の布が少し開いていて、中は暗い */
  private tent(g: THREE.Group) {
    const { k } = this, H = 1.42, W = 0.95, D = 1.3, slope = Math.atan2(W, H), len = Math.hypot(W, H)
    const tri = (pts: [number, number][], z: number, color: number, ei = 0) => {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))), k.M(color, { rough: 1, double: true, ei })); m.position.z = z; g.add(m); return m
    }
    for (const s of [-1, 1]) {
      k.box(g, 0.03, len, D, s < 0 ? P.cream : P.mint, s * W / 2, H / 2, 0, { rz: s * slope, rough: 1 })
      off(k.box(g, 0.034, len * 0.22, D + 0.004, s < 0 ? P.mint : P.cream, s * W * 0.72, H * 0.28, 0, { rz: s * slope, rough: 1 }))
      // 前の布: まん中から、左右へめくれている
      tri([[s * W, 0], [s * 0.4, 0], [s * 0.3, H * 0.4], [0, H]], D / 2, s < 0 ? P.cream : P.mint); off(k.sph(g, 0.04, P.mustard, s * 0.35, H * 0.36, D / 2 + 0.02, { seg: 7 }))
      k.cyl(g, 0.022, 0.022, 0.2, P.woodD, s * (W + 0.12), 0.08, D / 2 + 0.1, { seg: 6, rz: s * 0.5 })
    }
    off(tri([[-W, 0], [W, 0], [0, H]], -D / 2 + 0.02, P.inside)); off(k.box(g, W * 1.9, 0.02, D, P.inside, 0, 0.011, 0))
    k.cyl(g, 0.026, 0.026, D + 0.16, P.woodD, 0, H, 0, { seg: 7, rx: Math.PI / 2 })
    // てっぺんの小さい旗
    k.cyl(g, 0.014, 0.014, 0.34, P.woodD, 0, H + 0.16, D / 2, { seg: 6 }); off(tri([[0, 0], [0.24, 0.07], [0, 0.14]], D / 2, P.coral)).position.set(0.014, H + 0.18, D / 2)
  }

  /** この遊びの物を出す / しまう（pop: ぽんと出す） */
  show(on: boolean, pop: boolean, t: number) {
    this.props.visible = on
    this.popAt = on && pop ? t : -1
    for (const g of this.byId.values()) { g.scale.setScalar(1); g.rotation.set(0, 0, 0) }
    this.wiggle = null; this.puffAt = null; this.bits.count = 0
  }
  /** そこを押した・そこで何か動いた: 物なら、ゆれる（big: 押したとき。葉っぱや砂もとぶ） */
  shake(id: HideId, t: number, big: boolean) {
    const g = this.byId.get(id), s = HIDE_SPOTS[id]
    if (g) { this.wiggle?.g.rotation.set(0, 0, 0); this.wiggle = { g, t, big } }
    if (big) this.puff(s.at[0], s.at[1], s.at[2] + 0.4, PUFF[s.puff], t)
  }
  puff(x: number, y: number, z: number, color: number, t: number) { this.puffAt = { x, y, z, t, color } }
  /** 毎フレーム。動いていたら true */
  step(t: number, still: boolean): boolean {
    if (!this.props.visible) return false
    if (still) return false
    // シーツは、いつも風でゆれている（だから、この遊びの間はずっと動いている）
    this.cloths.forEach((c, i) => { c.rotation.x = Math.sin(t * 1.3 + i * 0.8) * 0.07 + 0.04 })
    if (this.popAt >= 0) {
      const u = (t - this.popAt) / 0.4
      if (u >= 1) this.popAt = -1
      const s = u >= 1 ? 1 : Math.max(0.01, 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2)
      for (const g of this.byId.values()) g.scale.setScalar(s)
    }
    const w = this.wiggle
    if (w) {
      const u = (t - w.t) / (w.big ? 0.6 : 0.5)
      w.g.rotation.z = u >= 1 ? 0 : Math.sin(u * Math.PI * (w.big ? 6 : 4)) * (1 - u) * (w.big ? 0.11 : 0.045)
      if (u >= 1) this.wiggle = null
    }
    const p = this.puffAt
    if (p) {
      const u = t - p.t
      if (u > 0.8) { this.puffAt = null; this.bits.count = 0 } else {
        const r = dice(Math.floor(p.t * 1000) + 7), m = new THREE.Matrix4()
        ;(this.bits.material as THREE.MeshStandardMaterial).color.setHex(p.color)
        for (let i = 0; i < BITS; i++) {
          const a = r() * Math.PI * 2, v = 0.6 + r() * 1.1, h = 1.5 + r() * 1.6, s = (0.7 + r() * 0.9) * (1 - u / 0.9)
          m.makeScale(s, s * 0.6, s).setPosition(p.x + Math.cos(a) * v * u, Math.max(0.03, p.y + h * u - 4.4 * u * u), p.z + Math.sin(a) * v * u * 0.7)
          this.bits.setMatrixAt(i, m)
        }
        this.bits.count = BITS; this.bits.instanceMatrix.needsUpdate = true
      }
    }
    return true
  }
}
