import * as THREE from 'three'
import { FIRST_LATTE, SAUCES, drinkById, type DrinkId, type Latte } from '../latte'
import { paintLatte } from '../lattePaint'
import type { LattePad } from '../lattePad'
import type { RoomKit } from './roomPieces'

/**
 * お絵かきラテの 3D（遊びの決まりは latte.ts、絵の具は lattePaint.ts）:
 * カウンターの上の、大きなカップ（LatteCup。遊びの間だけ。泡の面に、かいている絵をはる）と、マシンのとなりの小さなカップ（LatteMini。いちばんあたらしい絵）
 */
const P = { cup: 0xfffdf8, coral: 0xf08a6b, wood: 0xc99a62, steel: 0xd6dade, cap: 0xfff6e6, mark: 0x2f5d50 }
/** 絵がかける、泡の面の半径と高さ */
export const FOAM_R = 0.325
const FOAM_Y = 0.205
/** 指がカップから、これより外なら、かかない。1 = ふち */
const REACH = 1.3
const V = (r: number, y: number) => new THREE.Vector2(Math.max(0.0001, r), y)
const lathe = (pts: [number, number][], seg: number) => new THREE.LatheGeometry(pts.map(([r, y]) => V(r, y)), seg)
/** 泡の面: 色は、絵のまま（部屋の明るさで、色がかわらない） */
const foamMat = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, toneMapped: false })
const foamTex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
const NIGHT = 0.9

/** カップ（足元が原点）と、受け皿。size: 1 = 遊びの大きさ */
function buildCup(k: RoomKit, g: THREE.Object3D, seg: number) {
  const o = { rough: 0.32 }, put = (geo: THREE.BufferGeometry, color: number, y = 0, more = {}) => k.place(g, new THREE.Mesh(geo, k.M(color, { ...o, double: true, ...more })), 0, y, 0, { ...o, ...more })
  // 受け皿と、サンゴ色の線
  put(lathe([[0, 0.012], [0.2, 0.012], [0.3, 0.02], [0.45, 0.052], [0.458, 0.046], [0.3, 0.004], [0, 0.002]], seg), P.cup)
  put(new THREE.TorusGeometry(0.425, 0.006, 6, seg).rotateX(Math.PI / 2), P.coral, 0.049)
  put(lathe([[0, 0.02], [0.15, 0.02], [0.16, 0.036], [0.27, 0.09], [0.342, 0.17], [0.36, 0.232], [0.354, 0.241], [0.343, 0.234], [FOAM_R, 0.17], [0.25, 0.09], [0, 0.05]], seg), P.cup)
  // 持つところは、右のうしろ
  const h = put(new THREE.TorusGeometry(0.075, 0.021, 10, 20), P.cup)
  h.position.set(0.36, 0.15, -0.12); h.rotation.y = 0.32
}

export class LatteCup {
  readonly root = new THREE.Group()
  private foam: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>
  private pad: LattePad | null = null
  /** 注いでいる間（0 → 1）・注がれる線 */
  private pour = 1
  private stream: THREE.Mesh
  /** 注ぐポット（注ぎ口が原点） */
  private jug = new THREE.Group()
  /** 指の先の道具（ソースのボトル・つまようじ）と、キーボードの目印 */
  private bottle = new THREE.Group()
  private sauce: THREE.MeshStandardMaterial
  private pick = new THREE.Group()
  private mark: THREE.Mesh
  constructor(k: RoomKit) {
    const r = this.root, body = new THREE.Group()
    buildCup(k, body, 56); r.add(body)
    // スプーン
    const spoon = new THREE.Group(); k.cyl(spoon, 0.009, 0.012, 0.3, P.steel, 0, 0, 0, { rz: Math.PI / 2, seg: 8, rough: 0.3, metal: 0.5 }); k.sph(spoon, 0.034, P.steel, -0.17, 0, 0, { sx: 1.3, sy: 0.35, seg: 12, rough: 0.3, metal: 0.5 })
    spoon.position.set(0.1, 0.062, 0.4); spoon.rotation.y = 0.12; body.add(spoon)
    k.merge(body)
    this.foam = new THREE.Mesh(new THREE.CircleGeometry(FOAM_R, 64), foamMat(foamTex(document.createElement('canvas')))); this.foam.rotation.x = -Math.PI / 2; this.foam.position.y = FOAM_Y
    r.add(this.foam)
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.018, 1, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); this.stream.visible = false; r.add(this.stream)
    k.cyl(this.jug, 0.088, 0.108, 0.2, P.steel, 0.1, -0.1, 0, { seg: 24, rough: 0.3, metal: 0.45 }); k.cyl(this.jug, 0.03, 0.012, 0.05, P.steel, 0.012, -0.022, 0, { rz: 0.7, seg: 10, rough: 0.3, metal: 0.45 })
    const grip = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.013, 8, 18, Math.PI), k.M(P.steel, { rough: 0.3, metal: 0.45 })); grip.position.set(0.2, -0.1, 0); grip.rotation.z = -Math.PI / 2; this.jug.add(grip)
    this.jug.visible = false; r.add(this.jug)
    // ソースのボトル: 先が原点。指でかくれないように、右のむこうへかたむける
    this.sauce = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 })
    const own = (geo: THREE.BufferGeometry, y: number) => { const m = new THREE.Mesh(geo, this.sauce); m.position.y = y; this.bottle.add(m) }
    own(new THREE.CylinderGeometry(0.052, 0.056, 0.19, 18), 0.18)
    k.cyl(this.bottle, 0.034, 0.05, 0.03, P.cap, 0, 0.076, 0, { seg: 16 }); k.cyl(this.bottle, 0.034, 0.008, 0.06, P.cap, 0, 0.034, 0, { seg: 12 }); k.cyl(this.bottle, 0.044, 0.05, 0.02, P.cap, 0, 0.283, 0, { seg: 16 })
    k.cyl(this.pick, 0.011, 0.002, 0.34, P.wood, 0, 0.17, 0, { seg: 8 })
    for (const g of [this.bottle, this.pick]) { g.rotation.set(-0.42, 0, -0.62); g.visible = false; r.add(g) }
    this.mark = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 8, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: P.mark, toneMapped: false })); this.mark.visible = false; r.add(this.mark)
    // 指の判定は、面で見る（tapの光線には当てない）
    r.traverse((o) => { o.raycast = () => {} })
  }
  setPad(pad: LattePad) {
    if (this.pad === pad) return
    this.pad = pad
    this.foam.material.map?.dispose()
    this.foam.material.map = foamTex(pad.canvas)
    this.foam.material.needsUpdate = true
  }
  /** 絵が変わった */
  refresh() { if (this.foam.material.map) this.foam.material.map.needsUpdate = true }
  setNight(on: boolean) { this.foam.material.color.setScalar(on ? NIGHT : 1) }
  /** のみものを注ぐ（still: 動かさない） */
  fill(drink: DrinkId, still: boolean) {
    const m = this.stream.material as THREE.MeshBasicMaterial; m.color.set(drinkById(drink).foam)
    this.pour = still ? 1 : 0; this.pose()
  }
  private pose() {
    const t = this.pour, up = t >= 1 ? 1 : 1 - (1 - t) ** 2, y = 0.075 + (FOAM_Y - 0.075) * up
    this.foam.position.y = y; this.foam.scale.setScalar(0.74 + 0.26 * up)
    const on = t < 0.82
    // ポットが右から来て、かたむいて注いで、もどっていく
    const top = 0.5, ease = (k: number) => k * k * (3 - 2 * k), near = ease(Math.min(1, t / 0.16)) * ease(Math.min(1, Math.max(0, 1 - t) / 0.18))
    this.jug.visible = t < 1
    this.jug.position.set(0.02 + (1 - near) * 0.55, top + (1 - near) * 0.12, -0.02); this.jug.rotation.z = 0.25 + near * 0.95
    this.stream.visible = on && t > 0.12
    if (this.stream.visible) { const from = t < 0.22 ? top - (top - y) * ((t - 0.12) / 0.1) : y; this.stream.scale.y = Math.max(0.01, top - from); this.stream.position.set(0.012, (top + from) / 2, -0.02) }
  }
  /** 動いていたら true */
  step(dt: number): boolean {
    if (this.pour >= 1) return false
    this.pour = Math.min(1, this.pour + dt * 1.15); this.pose()
    return true
  }
  get pouring() { return this.pour < 1 }
  /** 泡の面の、どこか（まん中が 0、ふちが 1。右が +、手前が +）。カップから遠ければ null。far: どこでも答える（かいている途中） */
  at(ray: THREE.Ray, far = false): [number, number] | null {
    const c = this.root.position, y = c.y + FOAM_Y
    if (ray.direction.y >= 0) return null
    const k = (y - ray.origin.y) / ray.direction.y, u = (ray.origin.x + ray.direction.x * k - c.x) / FOAM_R, v = (ray.origin.z + ray.direction.z * k - c.z) / FOAM_R
    return far || Math.hypot(u, v) <= REACH ? [u, v] : null
  }
  worldAt(u: number, v: number, out = new THREE.Vector3()) { const c = this.root.position; return out.set(c.x + u * FOAM_R, c.y + FOAM_Y, c.z + v * FOAM_R) }
  /** 道具を、泡の上のその場所に（null: しまう）。pen: 'line' ならソースのボトル（色は sauce）、'pull' ならつまようじ */
  hold(at: readonly [number, number] | null, pen: 'line' | 'pull' | 'stamp' = 'line', sauce = 0) {
    this.bottle.visible = !!at && pen === 'line'; this.pick.visible = !!at && pen === 'pull'
    if (!at) return
    const g = pen === 'line' ? this.bottle : this.pick
    this.sauce.color.set(SAUCES[sauce].color); g.position.set(at[0] * FOAM_R, FOAM_Y + 0.006, at[1] * FOAM_R)
  }
  /** キーボードでかくときの、目印 */
  cursor(at: readonly [number, number] | null) { this.mark.visible = !!at; if (at) this.mark.position.set(at[0] * FOAM_R, FOAM_Y + 0.004, at[1] * FOAM_R) }
}

/** カウンターの小さなカップ: いちばんあたらしい絵。いつもの眺め（斜め上から）で、泡の絵が見える */
export class LatteMini {
  readonly root = new THREE.Group()
  private canvas = document.createElement('canvas')
  private foam: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>
  constructor(k: RoomKit) {
    const body = new THREE.Group(); buildCup(k, body, 28); this.root.add(body); k.merge(body)
    this.canvas.width = this.canvas.height = 192
    this.foam = new THREE.Mesh(new THREE.CircleGeometry(FOAM_R, 32), foamMat(foamTex(this.canvas))); this.foam.rotation.x = -Math.PI / 2; this.foam.position.y = FOAM_Y
    this.root.add(this.foam); this.root.scale.setScalar(0.42)
    this.set(FIRST_LATTE)   // 記録を読む前の 1 コマに、まっ黒な泡が映らないように
  }
  set(l: Latte) { const c = this.canvas.getContext('2d'); if (c) { paintLatte(c, this.canvas.width, l); this.foam.material.map!.needsUpdate = true } }
  setNight(on: boolean) { this.foam.material.color.setScalar(on ? NIGHT * 0.9 : 1) }
}
