import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { RoomKit, RoomPlaceOpts } from './roomPieces'
import { CASTLE } from './outside'
import { COLS, EMPTY_CASTLE, HIGH, ROWS, type BlockId, type Castle, type CapId, type Cell, type DecoId } from '../castle'

/**
 * すなのお城の 3D（遊びの決まりは ../castle.ts、場所は outside.ts の CASTLE）: ぬれた砂の台・そのとなりのバケツとシャベル・お城。
 * ます 1 つの幅を 1 として組んで、CASTLE.cell をかけて置く。すなは、浜辺の砂より少し濃い色（ぬらしてかためた色）
 */
const P = {
  sand: 0xe2bd82, sandL: 0xefd09a, sandD: 0xc99f64, pad: 0xdfc394, padD: 0xd2b27e, water: 0x74c8d6, waterL: 0xc8ecf0, dot: 0xfff6e2,
  pole: 0x8a6a4a, kai: 0xf7b99c, kaiL: 0xfde0d0, hoshi: 0xf0805f, hoshiL: 0xffc3a6, kusa: 0x3f8f5e, kusaL: 0x63b076, hana: 0xf0607f, hanaC: 0xffd23f, glass: 0x5fc0ae, glassB: 0x6aa9dc, lamp: 0x6b4d35,
  bucket: 0xf0785c, bucketD: 0xd95f45, handle: 0xffffff, shovel: 0x4fa3b8, wood: 0xd9b487,
}
const FLAGS = [0xf0785c, 0x4fa3b8, 0xf2b63c, 0x7fb77e]
/** すな 1 段の高さと、やねなどの高さ（ますの幅を 1 として） */
const BH = 0.66
const CAP_H: Record<CapId, number> = { yane: 0.86, yama: 0.48, kaidan: BH }

// ---------- 形（同じものは、いちど作って使いまわす） ----------
const made = new Map<string, THREE.BufferGeometry>()
/** まとめて描くときに片づけられるので、写しをわたす */
const shape = (key: string, build: () => THREE.BufferGeometry) => { let g = made.get(key); if (!g) { g = build(); made.set(key, g) } return g.clone() }
const block = (w: number, h: number, d: number, r = 0.05) => shape(`b${w},${h},${d},${r}`, () => mergeVertices(new RoundedBoxGeometry(w, h, d, 2, r)))
const lathe = (key: string, pts: [number, number][], seg = 22) => shape(key, () => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), seg))
const slab = (key: string, s: () => THREE.Shape, depth: number, bevel = 0.015) => shape(key, () => mergeVertices(new THREE.ExtrudeGeometry(s(), { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 8 })))
const star = (R: number, r: number) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r : R; if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(0, q) } s.closePath(); return s }
/** もん: まん中に、丸い上のあなが、むこうまで通っている */
const gate = () => {
  const s = new THREE.Shape(), w = 0.47, h = BH - 0.03, a = 0.25
  s.moveTo(-w, 0); s.lineTo(-a, 0); s.lineTo(-a, 0.22); s.absarc(0, 0.22, a, Math.PI, 0, true); s.lineTo(a, 0); s.lineTo(w, 0); s.lineTo(w, h); s.lineTo(-w, h); s.closePath()
  return s
}

type Put = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, o?: RoomPlaceOpts) => THREE.Mesh
/** すな 1 段（足元が y）。bare = この上に何も無い（かべのでこぼこや、とうのふちを付ける） */
function addBlock(put: Put, id: BlockId, y: number, bare: boolean) {
  const o = { rough: 0.95 }
  if (id === 'tou') {
    put(lathe('tou', [[0, 0], [0.45, 0], [0.42, 0.1], [0.4, BH - 0.16], [0.47, BH - 0.12], [0.48, BH - 0.01], [0.36, BH], [0, BH]]), P.sand, 0, y, 0, o)
    if (bare) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; put(block(0.2, 0.16, 0.13, 0.03), P.sandL, Math.sin(a) * 0.4, y + BH + 0.06, Math.cos(a) * 0.4, { ...o, ry: a }) }
    return
  }
  if (id === 'mon') {
    put(slab('mon', gate, 0.9, 0.03), P.sand, 0, y, -0.45, o)
    put(slab('monR', () => { const s = new THREE.Shape(); s.absarc(0, 0.22, 0.34, Math.PI, 0, true); s.lineTo(0.25, 0.22); s.absarc(0, 0.22, 0.25, 0, Math.PI, false); s.closePath(); return s }, 0.03, 0.01), P.sandD, 0, y, 0.475, o)
  } else {
    put(block(1, BH, 1), P.sand, 0, y + BH / 2, 0, o)
    // 1 段ごとの、うすいすじ（つみかさねたのが分かるように）
    put(block(1.02, 0.05, 1.02, 0.02), P.sandD, 0, y + 0.03, 0, o)
  }
  if (bare) for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(block(0.26, 0.18, 0.26, 0.04), P.sandL, sx * 0.355, y + BH + 0.07, sz * 0.355, o)
}
function addCap(put: Put, id: CapId, y: number) {
  const o = { rough: 0.95 }
  if (id === 'yane') { put(lathe('yane', [[0.02, 0], [0.55, 0.02], [0.54, 0.08], [0.3, 0.4], [0.05, 0.84], [0, 0.86]]), P.sandD, 0, y, 0, o); return }
  if (id === 'yama') { put(lathe('yama', [[0, 0], [0.49, 0], [0.47, 0.16], [0.39, 0.32], [0.24, 0.44], [0, 0.49]]), P.sandL, 0, y, 0, o); return }
  for (let i = 0; i < 3; i++) put(block(0.92, (BH / 3) * (3 - i), 0.33, 0.035), i % 2 ? P.sand : P.sandL, 0, y + (BH / 6) * (3 - i), -0.32 + i * 0.31, o)
}
/** かざり（足元が原点）。k = ますの番号（はたの色をかえる） */
function addDeco(put: Put, kit: RoomKit, g: THREE.Object3D, id: DecoId, y: number, k: number) {
  if (id === 'hata') {
    put(shape('pole', () => new THREE.CylinderGeometry(0.022, 0.028, 0.8, 6)), P.pole, 0, y + 0.38, 0, { rough: 0.8 })
    put(slab('pen', () => { const s = new THREE.Shape(); s.moveTo(0, 0.17); s.quadraticCurveTo(0.24, 0.2, 0.46, 0); s.quadraticCurveTo(0.24, -0.1, 0, -0.17); s.closePath(); return s }, 0.02, 0), FLAGS[k % FLAGS.length], 0.02, y + 0.6, -0.01, { rough: 0.7 })
    put(shape('knob', () => new THREE.SphereGeometry(0.05, 8, 6)), P.hanaC, 0, y + 0.8, 0, { rough: 0.4 })
  } else if (id === 'akari') {
    for (const [r, h, dy] of [[0.17, 0.05, 0.03], [0.16, 0.04, 0.35]]) put(shape(`lamp${r}`, () => new THREE.CylinderGeometry(r, r, h, 10)), P.lamp, 0, y + dy, 0, { rough: 0.7 })
    const ball = new THREE.Mesh(shape('ball', () => new THREE.SphereGeometry(0.135, 12, 9)), kit.glow); ball.position.set(0, y + 0.19, 0); g.add(ball)
    put(shape('lampTop', () => new THREE.ConeGeometry(0.1, 0.1, 8)), P.lamp, 0, y + 0.41, 0, { rough: 0.7 })
  } else if (id === 'hoshi') {
    const m = put(slab('hoshi', () => star(0.29, 0.13), 0.05, 0.03), P.hoshi, 0, y + 0.17, 0.05, { rough: 0.7 }); m.rotation.set(-0.75, 0, 0.2)
    const c = put(shape('hoshiC', () => new THREE.SphereGeometry(0.06, 8, 6)), P.hoshiL, 0, y + 0.225, 0.11, { rough: 0.7, sy: 0.7 }); c.rotation.x = -0.75
  } else if (id === 'kai') {
    // おうぎの形の貝がら。みぞを、うすい色で
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.4; const m = put(shape('rib', () => new THREE.SphereGeometry(0.075, 8, 6)), i % 2 ? P.kaiL : P.kai, Math.sin(a) * 0.15, y + 0.13 + Math.cos(a) * 0.11, 0.02, { rough: 0.45, sy: 2.1, sz: 0.75 }); m.rotation.set(-0.35, 0, -a) }
    put(block(0.2, 0.08, 0.1, 0.03), P.kai, 0, y + 0.05, 0.05, { rough: 0.45 })
  } else if (id === 'kusa') {
    for (let i = 0; i < 5; i++) {
      const m = put(slab('blade', () => { const s = new THREE.Shape(); s.moveTo(-0.05, 0); s.bezierCurveTo(-0.16, 0.2, 0.06, 0.34, -0.03, 0.56); s.bezierCurveTo(0.14, 0.38, -0.03, 0.22, 0.06, 0); s.closePath(); return s }, 0.025, 0), i % 2 ? P.kusaL : P.kusa, (i - 2) * 0.13, y, (i % 2) * 0.14 - 0.05, { rough: 0.75, sy: 1 - Math.abs(i - 2) * 0.14 })
      m.rotation.set(0, (i - 2) * 0.35, -(i - 2) * 0.2)
    }
  } else if (id === 'glass') {
    for (const [x, z, s, c] of [[-0.14, 0.02, 1, P.glass], [0.15, 0.06, 0.85, P.glassB], [0.02, -0.12, 0.7, P.waterL], [0.03, 0.17, 0.6, P.hanaC]] as const) put(shape('gem', () => mergeVertices(new THREE.IcosahedronGeometry(0.15, 1))), c, x, y + 0.08 * s, z, { rough: 0.15, metal: 0.05, emissive: c, ei: 0.16, sx: s * 1.15, sy: s * 0.75, sz: s })
  } else {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const m = put(shape('petal', () => new THREE.SphereGeometry(0.13, 9, 7)), P.hana, Math.sin(a) * 0.155, y + 0.16 + Math.cos(a) * 0.115, 0.04 - Math.cos(a) * 0.1, { rough: 0.6, sz: 0.55 }); m.rotation.x = -0.75 }
    put(shape('pistil', () => new THREE.SphereGeometry(0.07, 8, 6)), P.hanaC, 0, y + 0.2, 0.09, { rough: 0.5 })
    put(shape('leafb', () => new THREE.SphereGeometry(0.1, 8, 6)), P.kusa, 0.17, y + 0.05, 0.1, { rough: 0.7, sy: 0.4, sx: 1.3 })
  }
}

/** ます i の足元のまん中（台のまん中から。幅 1） */
const cellAt = (i: number): [number, number] => [(i % COLS) - (COLS - 1) / 2, Math.floor(i / COLS) - (ROWS - 1) / 2]
/** ますの形が同じかを見くらべるための字。お水は、となりもお水かどうかで、ふちが変わる */
function keyOf(c: Castle, i: number) {
  const x = c[i]
  if (!x) return ''
  const near = x.wet ? [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dx, dz]) => { const u = (i % COLS) + dx, v = Math.floor(i / COLS) + dz; return u >= 0 && u < COLS && v >= 0 && v < ROWS && c[v * COLS + u]?.wet ? 1 : 0 }).join('') : ''
  return `${x.blocks.join()}|${x.cap ?? ''}|${x.deco ?? ''}|${near}`
}
/** ます 1 つ */
function buildCell(k: RoomKit, x: Cell, i: number, key: string): THREE.Group {
  const g = new THREE.Group(), put: Put = (geo, color, px, py, pz, o = {}) => k.place(g, new THREE.Mesh(geo, k.M(color, o)), px, py, pz, o)
  if (x.wet) {
    const near = key.split('|')[3]
    put(block(1, 0.05, 1, 0.005), P.water, 0, 0.035, 0, { rough: 0.2, emissive: P.water, ei: 0.22 }).castShadow = false
    for (const [ex, ez, r] of [[-0.18, 0.12, 0.16], [0.22, -0.2, 0.11]]) put(shape(`w${r}`, () => new THREE.CylinderGeometry(r, r, 0.006, 14)), P.waterL, ex, 0.063, ez, { rough: 0.2, sz: 0.45 }).castShadow = false
    // 岸（となりもお水なら、つながる）
    ;[[-0.46, 0], [0.46, 0], [0, -0.46], [0, 0.46]].forEach(([bx, bz], n) => { if (near[n] !== '1') put(bx ? block(0.13, 0.16, 1.05, 0.05) : block(1.05, 0.16, 0.13, 0.05), P.sandL, bx, 0.07, bz, { rough: 0.95 }) })
  }
  x.blocks.forEach((b, l) => addBlock(put, b, l * BH, l === x.blocks.length - 1 && x.cap !== 'yane'))
  const top = x.blocks.length * BH
  if (x.cap) addCap(put, x.cap, top)
  if (x.deco) addDeco(put, k, g, x.deco, x.wet ? 0.05 : top + (x.cap === 'yane' ? CAP_H.yane - 0.06 : x.cap === 'yama' ? CAP_H.yama - 0.03 : x.cap === 'kaidan' ? CAP_H.kaidan : 0), i)
  const [cx, cz] = cellAt(i)
  g.position.set(cx, 0, cz)
  return g
}
const wipe = (g: THREE.Object3D) => { g.removeFromParent(); g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()) }

const PUFF = 9
export class SandCastle {
  /** 押すと始まるもの: 台・バケツ・お城 */
  readonly root = new THREE.Group()
  private body = new THREE.Group()
  private dots = new THREE.Group()
  private k: RoomKit
  private now: Castle = EMPTY_CASTLE
  private keys: string[] = Array(COLS * ROWS).fill('')
  private cells: (THREE.Group | null)[] = Array(COLS * ROWS).fill(null)
  /** ぽすん、と動いているます */
  private moves: { i: number; t: number }[] = []
  private puff: THREE.InstancedMesh
  private puffAt: { x: number; y: number; z: number; t: number } | null = null
  private m = new THREE.Matrix4()
  constructor(k: RoomKit) {
    this.k = k
    const { root, body, dots } = this, S = new THREE.Group(), o = { rough: 1 }
    root.add(S, body, dots); root.scale.setScalar(CASTLE.cell)
    // ぬれた砂の台（まわりを、手でならしたように）
    const plate = (grow: number, color: number, y: number) => { const m = k.place(S, new THREE.Mesh(block(COLS + grow, 0.06, ROWS + grow, 0.028), k.M(color, o)), 0, y, 0, o); m.castShadow = false }
    plate(0.62, P.padD, -0.012); plate(0.3, P.pad, 0.0)
    // バケツとシャベル（右の手前）
    const B = new THREE.Group(); S.add(B); B.position.set(COLS / 2 + 0.85, 0, ROWS / 2 - 0.55); B.rotation.set(0, -0.4, 0)
    const put: Put = (geo, color, x, y, z, q = {}) => k.place(B, new THREE.Mesh(geo, k.M(color, q)), x, y, z, q)
    put(lathe('bucket', [[0, 0], [0.33, 0], [0.45, 0.68], [0.49, 0.68], [0.49, 0.76], [0.42, 0.76], [0.4, 0.62], [0, 0.6]]), P.bucket, 0, 0, 0, { rough: 0.5, double: true })
    put(lathe('heap', [[0.41, 0.6], [0.3, 0.76], [0.12, 0.84], [0, 0.86]]), P.sand, 0, 0, 0, o)
    const ring = put(shape('ring', () => new THREE.TorusGeometry(0.47, 0.03, 6, 18, Math.PI)), P.handle, 0, 0.72, 0, { rough: 0.5 }); ring.rotation.set(1.15, 0, 0)
    put(slab('bstar', () => star(0.17, 0.08), 0.02, 0.01), P.hanaC, 0, 0.36, 0.385, { rough: 0.5 }).rotation.x = 0.17
    const V = new THREE.Group(); B.add(V); V.position.set(-0.12, 0.7, -0.05); V.rotation.set(0.16, 0.3, 0.3)
    const sv: Put = (geo, color, x, y, z, q = {}) => k.place(V, new THREE.Mesh(geo, k.M(color, q)), x, y, z, q)
    sv(shape('grip', () => new THREE.CylinderGeometry(0.045, 0.045, 0.62, 8)), P.wood, 0, 0.3, 0, { rough: 0.7 }); sv(block(0.3, 0.09, 0.09, 0.04), P.shovel, 0, 0.62, 0, { rough: 0.5 })
    // 台のすみの貝がら
    for (const [x, z, r] of [[-COLS / 2 - 0.2, ROWS / 2 + 0.16, 0.4], [COLS / 2 + 0.2, -ROWS / 2 - 0.12, -0.5]]) { const g = new THREE.Group(); S.add(g); g.position.set(x, -0.02, z); g.rotation.y = r; addDeco((geo, c, px, py, pz, q = {}) => k.place(g, new THREE.Mesh(geo, k.M(c, q)), px, py, pz, q), k, g, 'kai', 0, 0) }
    k.merge(S)
    // ますの目じるし（作っている間だけ）
    for (let c = 0; c <= COLS; c++) for (let r = 0; r <= ROWS; r++) k.cyl(dots, 0.045, 0.045, 0.012, P.dot, c - COLS / 2, 0.038, r - ROWS / 2, { seg: 8 }).castShadow = false
    k.merge(dots); dots.visible = false
    this.puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.07, 0), k.M(P.sandL, { rough: 1 }), PUFF)
    this.puff.visible = false; this.puff.frustumCulled = false; root.add(this.puff)
    this.puff.raycast = () => {}   // とんでいる砂つぶ（見えなくなったあとも）が、指をさえぎらないように
  }
  get castle() { return this.now }
  /** いまのお城に合わせる。変わったますだけ作り直す。変わっていれば true */
  set(c: Castle): boolean {
    this.now = c
    let changed = false
    for (let i = 0; i < COLS * ROWS; i++) {
      const key = keyOf(c, i)
      if (key === this.keys[i]) continue
      this.keys[i] = key; changed = true
      if (this.cells[i]) wipe(this.cells[i]!)
      this.cells[i] = null
      const x = c[i]
      if (!x) continue
      const g = buildCell(this.k, x, i, key); this.k.merge(g); g.userData.cell = i
      this.body.add(g); this.cells[i] = g
    }
    return changed
  }
  /** 作っている間は、ますの目じるしを出す */
  setOn(on: boolean) { this.dots.visible = on }
  /** ます i を、ぽすんと動かす（砂も、少しとぶ） */
  hit(i: number) {
    this.moves = this.moves.filter((m) => m.i !== i); this.moves.push({ i, t: 0 })
    const [x, z] = cellAt(i)
    this.puffAt = { x, y: (this.now[i]?.blocks.length ?? 0) * BH, z, t: 0 }
  }
  /** 動いていたら true */
  step(dt: number): boolean {
    if (!this.moves.length && !this.puffAt) return false
    for (const m of this.moves) {
      m.t = Math.min(1, m.t + dt * 2.8)
      const g = this.cells[m.i]
      if (g) { const s = m.t >= 1 ? 0 : Math.sin(m.t * Math.PI * 3) * 0.16 * (1 - m.t); g.scale.set(1 + s * 0.45, 1 - s, 1 + s * 0.45) }
    }
    this.moves = this.moves.filter((m) => m.t < 1)
    const p = this.puffAt
    if (p) {
      p.t += dt * 1.9
      this.puff.visible = p.t < 1
      for (let n = 0; n < PUFF; n++) {
        const a = (n / PUFF) * Math.PI * 2 + 0.4, d = 0.42 + p.t * (0.42 + (n % 3) * 0.12), s = Math.max(0.01, 1 - p.t)
        this.m.makeScale(s, s, s).setPosition(p.x + Math.sin(a) * d, p.y + 0.1 + Math.sin(Math.min(1, p.t) * Math.PI) * (0.3 + (n % 2) * 0.16), p.z + Math.cos(a) * d)
        this.puff.setMatrixAt(n, this.m)
      }
      this.puff.instanceMatrix.needsUpdate = true
      if (p.t >= 1) this.puffAt = null
    }
    return true
  }
  /** どのますを押したか（つんであるものか、台）。当たっていなければ null */
  pick(ray: THREE.Raycaster): number | null {
    // つんだばかりのすなは、次に描くまで、場所が決まっていない。先に合わせる（つづけてすばやくタップしても、すりぬけないように）
    this.root.updateWorldMatrix(true, true)
    for (const h of ray.intersectObjects([this.body, this.root], true)) {
      for (let o: THREE.Object3D | null = h.object; o && o !== this.root; o = o.parent) if (typeof o.userData.cell === 'number') return o.userData.cell
      const p = this.root.worldToLocal(h.point.clone()), c = Math.floor(p.x + COLS / 2), r = Math.floor(p.z + ROWS / 2)
      // 台のふちは、いちばん近います（指が少しずれても）
      if (p.y < 0.2 && c >= -1 && c <= COLS && r >= -1 && r <= ROWS && p.x < COLS / 2 + 0.4) return Math.min(ROWS - 1, Math.max(0, r)) * COLS + Math.min(COLS - 1, Math.max(0, c))
      return null
    }
    return null
  }
  /** ます i の上の、世界の中の場所（確認用） */
  worldAt(i: number) { const [x, z] = cellAt(i), n = this.now[i]?.blocks.length ?? 0; return this.root.localToWorld(new THREE.Vector3(x, n ? n * BH - BH / 2 : 0.05, z + (n ? 0.45 : 0))) }
}
/** いちばん高くつんで、やねをのせたときの高さ（世界の中で） */
export const CASTLE_TOP = (HIGH * BH + CAP_H.yane) * CASTLE.cell
