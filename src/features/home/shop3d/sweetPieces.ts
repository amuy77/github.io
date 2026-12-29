import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { crescentShape, type RoomKit, type RoomPlaceOpts } from './roomPieces'
import { EMPTY_DRAFT, creamById, heightAt, type BaseId, type CreamId, type Draft, type Sweet, type Top, type TopId } from '../sweets'

/**
 * LaRa とおかしづくりの 3D（遊びの決まりは sweets.ts）:
 * カウンターの前がわのショーケース（SweetCase）・カウンターの上の、作っているおかしと台（SweetStand）。
 * おかしは「ふちまでの長さが 1」で組んで、置くところの大きさに合わせる（かたちの高さは sweets.ts の heightAt と同じ）
 */
const P = {
  sponge: 0xf2d5a0, wrap: 0xef9a80, wrapL: 0xfbd9c8, crust: 0xd9a05e, crustD: 0xc48a4c, dough: 0xe3b678, cookie: 0xdcab6c, pudding: 0xf7dc94,
  plate: 0xffffff, paper: 0xfffaf0, stand: 0xf6ead8, oak: 0xdcbf95, oakD: 0xb08d63, brass: 0xd8b36a, inner: 0xfff4dd, glass: 0xffffff,
}
const TOP_COLOR: Record<TopId, number> = { star: 0xffd23f, moon: 0xfff6de, sun: 0xf5913c, flower: 0xa98be6, heart: 0xf0607f, shell: 0xf7b99c, leaf: 0x4f9e57, gem: 0xdf3f58 }
/** おかしを組むときの色つや。lit: ショーケースの中は、屋根のかげになるので、少し明るく見せる */
type Paint = (color: number, o?: RoomPlaceOpts) => RoomPlaceOpts
const paintOf = (lit: number): Paint => (color, o = {}) => (lit ? { rough: 0.6, ...o, emissive: color, ei: lit } : { rough: 0.6, ...o })

// ---------- かたち ----------
const V = (r: number, y: number) => new THREE.Vector2(Math.max(0.0001, r), y)
/** たれるクリームのふち（向き a のところで、どれだけ下がるか） */
const drip = (a: number) => 0.1 + 0.07 * Math.sin(7 * a) + 0.05 * Math.sin(3 * a + 1)
/** ろくろで回した形。edge: ふちの点（番号）を、向きごとに下へたらす（out: 下がった分だけ、外へ） */
function lathe(pts: THREE.Vector2[], seg: number, edge: readonly number[] = [], out = 0) {
  const g = new THREE.LatheGeometry(pts, seg), p = g.attributes.position as THREE.BufferAttribute, n = pts.length
  for (const j of edge) for (let i = 0; i <= seg; i++) {
    const k = i * n + j, d = drip((i / seg) * Math.PI * 2), x = p.getX(k), z = p.getZ(k), r = Math.hypot(x, z) || 1, s = (r + d * out) / r
    p.setXYZ(k, x * s, p.getY(k) - d, z * s)
  }
  if (edge.length) g.computeVertexNormals()
  return g
}
/** 平たい板の形（まとめて描けるように、点をまとめておく） */
const slab = (s: THREE.Shape, d: number, bevel = 0.02) => { const g = mergeVertices(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 })); g.rotateX(-Math.PI / 2); return g }
const starShape = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.1 : 0.21; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r) } s.closePath(); return s })()
const heartShape = (() => { const s = new THREE.Shape(); s.moveTo(0, -0.18); s.bezierCurveTo(-0.3, 0.02, -0.19, 0.22, 0, 0.1); s.bezierCurveTo(0.19, 0.22, 0.3, 0.02, 0, -0.18); return s })()
const leafShape = (() => { const s = new THREE.Shape(); s.moveTo(0, -0.05); s.quadraticCurveTo(0.07, 0.1, 0, 0.3); s.quadraticCurveTo(-0.07, 0.1, 0, -0.05); return s })()

/** のせるものの大きさ（形は、ふちまでの長さを 1 として作ってある） */
const TOP_SIZE = 1.22
/** のせるもの 1 つ（足元が原点） */
function buildTop(k: RoomKit, id: TopId, paint: Paint): THREE.Group {
  const g = new THREE.Group(), c = TOP_COLOR[id], put = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, o: RoomPlaceOpts = {}) => { const q = paint(color, { rough: 0.4, ...o }); return k.place(g, new THREE.Mesh(geo, k.M(color, q)), x, y, z, q) }
  if (id === 'star') put(slab(starShape, 0.07), c, 0, 0.03, 0)
  else if (id === 'heart') put(slab(heartShape, 0.08, 0.03), c, 0, 0.03, 0)
  // 三日月は、にっこりの口の向き
  else if (id === 'moon') { const m = put(slab(crescentShape(0.2), 0.07), c, 0, 0.03, 0.05); m.rotation.y = Math.PI / 2 }
  else if (id === 'sun') {
    put(new THREE.CylinderGeometry(0.12, 0.13, 0.09, 14), c, 0, 0.05, 0)
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; put(new THREE.SphereGeometry(0.042, 6, 5), 0xffc04a, Math.sin(a) * 0.185, 0.04, Math.cos(a) * 0.185, { sy: 0.8 }) }
  } else if (id === 'flower') {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; put(new THREE.SphereGeometry(0.085, 8, 6), c, Math.sin(a) * 0.115, 0.05, Math.cos(a) * 0.115, { sy: 0.55 }) }
    put(new THREE.SphereGeometry(0.06, 8, 6), 0xffd23f, 0, 0.09, 0)
  } else if (id === 'shell') {
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.42; put(new THREE.SphereGeometry(0.06, 7, 5), i % 2 ? 0xfbd3bf : c, Math.sin(a) * 0.12, 0.05, -Math.cos(a) * 0.1 + 0.07, { sy: 0.8, sz: 2, ry: -a }) }
    put(new THREE.SphereGeometry(0.05, 6, 5), c, 0, 0.04, 0.13)
  } else if (id === 'leaf') {
    for (let i = 0; i < 5; i++) { const m = put(slab(leafShape, 0.02, 0), i % 2 ? 0x6cb866 : c, 0, 0.05 + i * 0.006, 0.08); m.rotation.set(0, (i - 2) * 0.62, 0); m.rotateX(-0.28) }
  } else {
    put(new THREE.CylinderGeometry(0.1, 0.17, 0.07, 6), c, 0, 0.13, 0, { flat: true, rough: 0.18 })
    put(new THREE.ConeGeometry(0.17, 0.13, 6), c, 0, 0.04, 0, { flat: true, rough: 0.18 }).rotation.x = Math.PI
  }
  return g
}
/** のせたものを、おかしの上の正しい場所・かたむきに。先にのっているものと重なるときは、その上に */
function setTop(g: THREE.Object3D, base: BaseId, tops: readonly Top[], i: number) {
  const t = tops[i], under = tops.slice(0, i).filter((o) => Math.hypot(o.u - t.u, o.v - t.v) < 0.22).length
  const r = Math.hypot(t.u, t.v)
  g.position.set(t.u, heightAt(base, t.u, t.v) - 0.015 + under * 0.1, t.v)
  // まるい上では、その面に合わせてかたむける。平らな上では、少しだけこっちへ
  const slope = r > 0.02 ? (heightAt(base, t.u * (1 - 0.02 / r), t.v * (1 - 0.02 / r)) - heightAt(base, t.u * (1 + 0.02 / r), t.v * (1 + 0.02 / r))) / 0.04 : 0
  const tilt = Math.atan(slope) * 0.75
  g.rotation.set(0, 0, 0)
  if (Math.abs(tilt) > 0.01) g.rotateOnAxis(new THREE.Vector3(t.v / r, 0, -t.u / r), tilt)
  g.rotateX(0.2); g.scale.setScalar(TOP_SIZE)
  // 葉っぱは、外がわへ。星と花は、ひとつずつ少しちがう向き
  if (t.id === 'leaf') g.rotateY(r > 0.15 ? Math.atan2(t.u, t.v) + Math.PI : 0)
  else if (t.id === 'star' || t.id === 'flower' || t.id === 'gem') g.rotateY(Math.sin(t.u * 23 + t.v * 41) * 0.5)
}
/** 土台（クリームをぬる前） */
function buildBase(k: RoomKit, base: BaseId, paint: Paint, seg: number): THREE.Group {
  const g = new THREE.Group(), put = (geo: THREE.BufferGeometry, color: number, y = 0, o: RoomPlaceOpts = {}, x = 0, z = 0) => { const q = paint(color, { rough: 0.85, ...o }); return k.place(g, new THREE.Mesh(geo, k.M(color, q)), x, y, z, q) }
  if (base === 'cake') { put(new THREE.CylinderGeometry(0.98, 1, 0.8, seg), P.sponge, 0.4); put(new THREE.CylinderGeometry(1.012, 1.016, 0.13, seg), P.paper, 0.36) }
  else if (base === 'cup') {
    put(new THREE.CylinderGeometry(0.9, 0.66, 0.74, seg), P.wrap, 0.37)
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; put(new THREE.BoxGeometry(0.1, 0.75, 0.03), P.wrapL, 0.37, { ry: a, rx: 0 }, Math.sin(a) * 0.785, Math.cos(a) * 0.785).rotateX(0.31) }
    put(lathe([V(0.88, 0.7), V(0.8, 0.86), V(0.4, 1), V(0, 1.03)], seg), P.sponge)
  } else if (base === 'tart') {
    put(lathe([V(0, 0.001), V(0.8, 0.001), V(1.02, 0.4), V(1, 0.47), V(0.9, 0.47), V(0.86, 0.34), V(0, 0.32)], seg), P.crust)
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; put(new THREE.SphereGeometry(0.1, 7, 5), i % 2 ? P.crust : P.crustD, 0.43, {}, Math.sin(a) * 0.99, Math.cos(a) * 0.99) }
  } else if (base === 'donut') { const m = put(new THREE.TorusGeometry(0.64, 0.36, 12, seg), P.dough, 0.36); m.rotation.x = Math.PI / 2 }
  else if (base === 'cookie') put(lathe([V(0, 0.001), V(1, 0.001), V(1.07, 0.08), V(1.05, 0.18), V(0.96, 0.24), V(0, 0.25)], seg), P.cookie)
  else put(lathe([V(0, 0.001), V(0.96, 0.001), V(0.98, 0.05), V(0.73, 0.82), V(0.66, 0.87), V(0, 0.87)], seg), P.pudding, 0, { rough: 0.35 })
  return g
}
/** クリーム（かたちごとに、ぬり方がちがう） */
function buildCream(k: RoomKit, base: BaseId, cream: CreamId, paint: Paint, seg: number): THREE.Group {
  const g = new THREE.Group(), color = new THREE.Color(creamById(cream).hex).getHex(), q = paint(color, { rough: 0.5, double: true })
  const put = (geo: THREE.BufferGeometry) => k.place(g, new THREE.Mesh(geo, k.M(color, q)), 0, 0, 0, q)
  if (base === 'cake') { put(lathe([V(0, 0.92), V(0.9, 0.92), V(1, 0.885), V(1.045, 0.8), V(1.05, 0.68)], seg, [4])); k.cyl(g, 1.022, 1.024, 0.07, color, 0, 0.36, 0, { ...q, seg }) }
  else if (base === 'cup') {
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 16; i++) { const a = (i / 16) * 1.36, r = 1.06 * Math.sin(a), ridge = 1 + 0.028 * Math.abs(Math.sin(a * 6.9)); pts.push(V(r * ridge, 0.74 + 0.78 * Math.cos(a) * ridge)) }
    pts.push(V(0.98, 0.78), V(0.86, 0.72)); put(lathe(pts, seg))
  } else if (base === 'tart') put(lathe([V(0, 0.42), V(0.8, 0.42), V(0.87, 0.4), V(0.9, 0.34)], seg))
  else if (base === 'donut') {
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 12; i++) { const a = (-4 + (i / 12) * 188) * (Math.PI / 180); pts.push(V(0.64 + 0.39 * Math.cos(a), 0.36 + 0.39 * Math.sin(a))) }
    put(lathe(pts, seg, [0, 12]))
  } else if (base === 'cookie') put(lathe([V(0, 0.32), V(0.8, 0.32), V(0.89, 0.29), V(0.93, 0.22)], seg))
  else put(lathe([V(0, 0.92), V(0.6, 0.92), V(0.7, 0.89), V(0.765, 0.78), V(0.83, 0.6)], seg, [4], 0.32))
  return g
}
/** できあがったおかし 1 つ（お皿つき）。大きさは、呼ぶ側で合わせる */
export function buildSweet(k: RoomKit, s: Sweet, o: { lit?: number; seg?: number } = {}): THREE.Group {
  const g = new THREE.Group(), paint = paintOf(o.lit ?? 0), seg = o.seg ?? 32
  g.add(buildBase(k, s.base, paint, seg), buildCream(k, s.base, s.cream, paint, seg))
  s.tops.forEach((t, i) => { const m = buildTop(k, t.id, paint); setTop(m, s.base, s.tops, i); g.add(m) })
  return g
}
const wipe = (g: THREE.Object3D) => { g.removeFromParent(); g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()) }
const quiet = (g: THREE.Object3D) => g.traverse((o) => { o.castShadow = false })

// ---------- ショーケース ----------
/** カウンター（まん中が原点）の中の、ショーケースの場所: 横はば・たなの高さ・おくから手前まで */
export const CASE = { x: 1.1, floor: 0.2, shelf: 0.545, top: 0.9, back: 0.03, front: 0.392 }
const PER_ROW = 6, SHELF_R = 0.115
const slotAt = (i: number): [number, number, number] => [-0.88 + (i % PER_ROW) * 0.352, (i < PER_ROW ? CASE.shelf : CASE.floor) + 0.024, 0.2]

export class SweetCase {
  /** 並んでいるおかし（いちばんあたらしいもののほかは、まとめて 1 つに） */
  private rows = new THREE.Group()
  private last: THREE.Group | null = null
  private key = ''
  private k: RoomKit
  /** body: 動かないところ（まとめて描く）/ hot: 押すと、おかしづくりが始まるもの（原点は、カウンターと同じところ） */
  constructor(k: RoomKit, body: THREE.Group, hot: THREE.Group) {
    this.k = k
    const { box, cyl } = k, w = CASE.x * 2, mid = (CASE.back + CASE.front) / 2, deep = CASE.front - CASE.back, off = (m: THREE.Mesh) => { m.castShadow = false; return m }
    off(box(body, w, CASE.top - CASE.floor, 0.02, P.inner, 0, (CASE.top + CASE.floor) / 2, CASE.back, { emissive: P.inner, ei: 0.32 }))
    off(box(body, w, 0.02, deep, P.inner, 0, CASE.floor, mid, { emissive: P.inner, ei: 0.25 }))
    off(box(body, w, 0.02, deep - 0.06, P.oak, 0, CASE.shelf, mid - 0.03, { emissive: P.oak, ei: 0.2 }))
    off(box(body, w, 0.015, 0.03, 0xfff3d0, 0, CASE.top - 0.01, CASE.front - 0.03, { emissive: 0xffe6a8, ei: 1 }))   // 中を照らすあかり
    // 金いろのわく
    for (const s of [-1, 1]) box(body, 0.035, CASE.top - CASE.floor + 0.05, 0.035, P.brass, s * CASE.x, (CASE.top + CASE.floor) / 2, CASE.front, { rough: 0.35, metal: 0.4 })
    for (const y of [CASE.floor - 0.01, CASE.top]) box(body, w + 0.035, 0.035, 0.035, P.brass, 0, y, CASE.front, { rough: 0.35, metal: 0.4 })
    // まん中の三日月（LaRa のしるし）と、まだ何もないところの、レースの紙
    const moon = slab(crescentShape(0.055), 0.012, 0); moon.rotateX(Math.PI / 2)
    k.place(body, new THREE.Mesh(moon, k.M(0xe9b04f, { rough: 0.4 })), 0, 0.12, 0.404, {}).rotation.z = 0.5
    for (let i = 0; i < PER_ROW * 2; i++) {
      const [x, y, z] = slotAt(i)
      off(cyl(body, 0.142, 0.142, 0.006, P.plate, x, y - 0.011, z, { seg: 16, emissive: P.plate, ei: 0.12 }))
    }
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w, CASE.top - CASE.floor, 0.01), new THREE.MeshStandardMaterial({ color: P.glass, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.12, depthWrite: false }))
    glass.position.set(0, (CASE.top + CASE.floor) / 2, CASE.front); hot.add(glass, this.rows)
  }
  /** 並べる。pop: いちばんあたらしいもの（fresh）を、あとからぽんと出すので、それを返す */
  set(at: readonly (Sweet | null)[], fresh: number, pop: boolean): THREE.Group | null {
    const key = JSON.stringify(at) + fresh
    if (key === this.key) return null
    this.key = key
    for (const c of [...this.rows.children]) wipe(c)
    this.last = null
    const all = new THREE.Group()
    at.forEach((s, i) => {
      if (!s) return
      const g = buildSweet(this.k, s, { lit: 0.3, seg: 20 }), [x, y, z] = slotAt(i)
      g.position.set(x, y - 0.008, z); g.scale.setScalar(SHELF_R)
      if (i === fresh) { this.last = new THREE.Group(); this.last.position.copy(g.position); g.position.set(0, 0, 0); this.last.add(g) } else all.add(g)
    })
    this.rows.add(all); quiet(all); this.k.merge(all)
    if (this.last) { this.rows.add(this.last); quiet(this.last); this.k.merge(this.last) }
    return pop ? this.last : null
  }
}

// ---------- 作っているところ ----------
/** おかしの大きさ（ふちまでの長さ）・台の高さ */
export const STAND_R = 0.27, STAND_H = 0.105
const back = (x: number) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2

export class SweetStand {
  readonly root = new THREE.Group()
  private cake = new THREE.Group()
  private base: THREE.Group | null = null
  private cream: THREE.Group | null = null
  private tops: THREE.Group[] = []
  private now: Draft = EMPTY_DRAFT
  private moves: { g: THREE.Group; t: number; how: 'grow' | 'drop'; y: number }[] = []
  private k: RoomKit
  constructor(k: RoomKit) {
    this.k = k
    const { cyl } = k, r = this.root
    cyl(r, 0.35, 0.34, 0.018, P.stand, 0, STAND_H - 0.009, 0, { seg: 36, rough: 0.35 })
    cyl(r, 0.035, 0.05, STAND_H - 0.02, P.stand, 0, STAND_H / 2 - 0.01, 0, { seg: 16, rough: 0.35 })
    cyl(r, 0.15, 0.16, 0.014, P.stand, 0, 0.007, 0, { seg: 28, rough: 0.35 })
    this.cake.position.y = STAND_H; this.cake.scale.setScalar(STAND_R); r.add(this.cake)
  }
  /** いまのおかしに合わせる。変わったところだけ、ぽんと出てくる（still: 動かさない） */
  set(d: Draft, still: boolean) {
    const paint = paintOf(0), was = this.now
    this.now = d
    // 細かい影のしま模様が出るので、クリームには影を落とさない
    const pop = (g: THREE.Group, how: 'grow' | 'drop') => { g.traverse((o) => { o.receiveShadow = false }); this.cake.add(g); if (!still) { this.moves.push({ g, t: 0, how, y: g.position.y }); this.pose(this.moves[this.moves.length - 1]) } }
    const drop = (g: THREE.Group | null) => { if (g) { this.moves = this.moves.filter((m) => m.g !== g); wipe(g) } }
    const newBase = d.base !== was.base
    if (newBase) { drop(this.base); this.base = null; if (d.base) { this.base = buildBase(this.k, d.base, paint, 40); pop(this.base, 'grow') } }
    if (newBase || d.cream !== was.cream) { drop(this.cream); this.cream = null; if (d.base && d.cream) { this.cream = buildCream(this.k, d.base, d.cream, paint, 40); pop(this.cream, 'grow') } }
    // のせたもの: 前と同じところまでは、そのまま
    let same = 0
    if (!newBase) while (same < d.tops.length && same < was.tops.length && d.tops[same] === was.tops[same]) same++
    this.tops.splice(same).forEach(drop)
    if (d.base) for (let i = same; i < d.tops.length; i++) { const g = buildTop(this.k, d.tops[i].id, paint); setTop(g, d.base, d.tops, i); this.tops.push(g); pop(g, 'drop') }
  }
  private pose(m: (typeof this.moves)[number]) {
    if (m.how === 'grow') { const s = m.t >= 1 ? 1 : 0.3 + 0.7 * back(m.t); m.g.scale.set(s, s, s); return }
    // 上からぽとん → 少しつぶれて、もどる
    const fall = Math.min(1, m.t / 0.55), land = Math.max(0, (m.t - 0.55) / 0.45), sq = m.t >= 1 ? 0 : Math.sin(land * Math.PI) * 0.22
    m.g.position.y = m.y + (1 - fall * fall) * 1.1; m.g.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6).multiplyScalar(TOP_SIZE)
  }
  /** 動いていたら true */
  step(dt: number): boolean {
    if (!this.moves.length) return false
    for (const m of this.moves) { m.t = Math.min(1, m.t + dt * 2.6); this.pose(m) }
    this.moves = this.moves.filter((m) => m.t < 1)
    return true
  }
  /** おかし（か台）のどこを押したか（上から見た場所）。当たっていなければ null */
  hit(ray: THREE.Raycaster): [number, number] | null {
    this.root.updateWorldMatrix(true, true)   // かえたばかりの形は、次に描くまで場所が決まっていない
    const h = ray.intersectObject(this.root, true)[0]
    if (!h) return null
    const p = this.cake.worldToLocal(h.point.clone())
    return [p.x, p.z]
  }
  /** のっているところの、世界の中の場所（確認用） */
  worldAt(u: number, v: number) { return this.cake.localToWorld(new THREE.Vector3(u, this.now.base ? heightAt(this.now.base, u, v) : 0, v)) }
  get count() { return this.tops.length }
}
