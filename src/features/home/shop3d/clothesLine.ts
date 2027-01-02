import * as THREE from 'three'
import { CUTS, PAINTS, encode, type Clothes } from '../clothes'
import { PATTERNS, PEGS, SHEET, paintClothes, type ClothesPad } from '../clothesPaint'
import { CLOTHES } from './outside'
import type { RoomKit } from './roomPieces'

/**
 * おようふくづくりの、物干し（遊びの決まりは ../clothes.ts、絵の具は ../clothesPaint.ts）:
 * 2 本の柱とロープ・せんたくかご。ロープには、いちばんあたらしいふくが 3 まい（LaRa が着る大きさのまま）。
 * 遊びの間は、かわりに、大きなふくが 1 まい。うしろに LaRa が立つ台が出て、ふくの上から顔を出す。
 * もとの点は、ロープのまん中の下（地面）
 */
const P = { wood: 0xb98a5c, woodL: 0xd8b98c, rope: 0xe9dcc0, peg: 0xe3bd7e, pegD: 0xc79757, basket: 0xd9b27c, basketD: 0xb98b54, white: 0xfffaf0, mint: 0xa9d8c0, coral: 0xf3a58c, mark: 0x2f5d50, paper: 0xfff6e6 }
/** ロープのたるみ・大きなふくの倍率・ほしてあるふくの倍率と、間 */
const SAG = 0.05, BIG = 2.7, SMALL = 1.12, GAP = 0.76
/** 絵の細かさ（1m が何 px か） */
const BIG_PX = 1500, SMALL_PX = 420
/** かくところの、外がわ。これより外の指では、かかない（1 = はし） */
const REACH = 1.16
/** 夜の、ほしてあるふくの色（月あかり）・遊びの間（あかりをつけているので、ほとんどそのまま） */
const MOONLIT = new THREE.Color(0x7d88bd), LAMPLIT = new THREE.Color(0xf1ecf4), DAY = new THREE.Color(0xffffff)

const ropeY = (x: number) => CLOTHES.h - SAG * (1 - (x / (CLOTHES.w / 2)) ** 2)
const sheet = (k: number) => {
  const c = document.createElement('canvas'); c.width = Math.round(SHEET.w * k); c.height = Math.round(SHEET.h * k)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return { c, t }
}
type Flat = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
const flat = (w: number, h: number, map: THREE.Texture | null, seg = 1): Flat => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, seg, seg), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, toneMapped: false }))
  m.raycast = () => {}
  return m
}
/** ほしてある 1 まい: pin の原点が、せんたくばさみでとめたところ */
interface Hung { pin: THREE.Group; cloth: Flat; c: HTMLCanvasElement; t: THREE.Texture; code: string; base: Float32Array }

export class ClothesLine {
  readonly root = new THREE.Group()
  private hung: Hung[] = []
  /** 雨・雪の間は、しまってある */
  private out = true
  private list: readonly Clothes[] = []
  /** 大きなふく: pin の原点が、ロープのまん中。art は、かいた絵（かくところと、同じ canvas） */
  private pin = new THREE.Group()
  private big = sheet(BIG_PX)
  private cloth: Flat
  private art: Flat
  private pegs: THREE.Group[] = []
  private bigCut = 0
  private stool = new THREE.Group()
  private pop = 1
  /** LaRa がきるところ: 0 → 1 で、ちぢんでいく */
  private shrink = 0
  private crayon = new THREE.Group()
  private tip: THREE.MeshStandardMaterial
  private mark: THREE.Mesh
  private on = false
  private night = false
  constructor(k: RoomKit) {
    const r = this.root, S = new THREE.Group(); r.add(S)
    const half = CLOTHES.w / 2
    for (const s of [-1, 1]) {
      k.cyl(S, 0.04, 0.052, CLOTHES.h + 0.2, P.wood, s * half, (CLOTHES.h + 0.2) / 2, 0, { seg: 10 }); k.sph(S, 0.062, P.woodL, s * half, CLOTHES.h + 0.22, 0, { seg: 12 })
      k.cyl(S, 0.02, 0.02, 0.42, P.woodL, s * half, CLOTHES.h + 0.06, 0, { seg: 8, rx: Math.PI / 2 })
      k.cyl(S, 0.1, 0.13, 0.06, P.woodL, s * half, 0.03, 0, { seg: 12 })
    }
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const x = (i / 4 - 1) * half; return new THREE.Vector3(x, ropeY(x), 0) }))
    k.place(S, new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.009, 6), k.M(P.rope)), 0, 0, 0, {})
    // せんたくかご（右の柱の手前）と、中の布
    const b = new THREE.Group(); b.position.set(CLOTHES.basket[0] - CLOTHES.x, 0, CLOTHES.basket[1] - CLOTHES.z); S.add(b)
    k.cyl(b, 0.235, 0.18, 0.22, P.basket, 0, 0.11, 0, { seg: 20 })
    for (const y of [0.06, 0.13]) k.cyl(b, 0.2 + y * 0.24, 0.2 + y * 0.24, 0.016, P.basketD, 0, y, 0, { seg: 20 })
    k.place(b, new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.02, 8, 24).rotateX(Math.PI / 2), k.M(P.basketD)), 0, 0.22, 0, {})
    k.sph(b, 0.13, P.white, -0.06, 0.22, 0.03, { sy: 0.62, seg: 14 }); k.sph(b, 0.11, P.mint, 0.09, 0.23, -0.05, { sy: 0.62, seg: 14 }); k.sph(b, 0.09, P.coral, 0.05, 0.235, 0.1, { sy: 0.6, seg: 14 })
    k.merge(S)
    // ほしてあるふく
    for (let i = 0; i < 3; i++) {
      const { c, t } = sheet(SMALL_PX), pin = new THREE.Group(), cloth = flat(SHEET.w * SMALL, SHEET.h * SMALL, t, 6)
      pin.add(cloth); r.add(pin); pin.visible = false
      this.hung.push({ pin, cloth, c, t, code: '', base: Float32Array.from((cloth.geometry.getAttribute('position') as THREE.BufferAttribute).array) })
      for (const s of [-1, 1]) { const p = new THREE.Group(); this.peg(k, p, 0.72); p.position.x = s; pin.add(p); k.merge(p) }
    }
    // 大きなふくと、せんたくばさみ
    this.cloth = flat(SHEET.w * BIG, SHEET.h * BIG, this.big.t); this.art = flat(1, 1, null); this.art.renderOrder = 1; this.art.material.alphaTest = 0; this.art.material.depthWrite = false
    this.pin.add(this.cloth, this.art); this.pin.visible = false; r.add(this.pin)
    for (let i = 0; i < 2; i++) { const p = new THREE.Group(); this.peg(k, p, 1.5); this.pin.add(p); k.merge(p); this.pegs.push(p) }
    this.pin.position.set(0, ropeY(0), 0)
    // LaRa が立つ台（木の箱）
    const st = this.stool; st.position.set(CLOTHES.seat[0] - CLOTHES.x, 0, CLOTHES.seat[2] - CLOTHES.z); st.visible = false; r.add(st)
    k.box(st, 0.6, CLOTHES.seat[1], 0.46, P.woodL, 0, CLOTHES.seat[1] / 2, 0, {}); k.box(st, 0.66, 0.05, 0.52, P.wood, 0, CLOTHES.seat[1] - 0.025, 0, {}); k.merge(st)
    // クレヨン: 先が原点。指でかくれないように、右の上へかたむける
    this.tip = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })
    const own = (geo: THREE.BufferGeometry, y: number) => { const m = new THREE.Mesh(geo, this.tip); m.position.y = y; this.crayon.add(m) }
    own(new THREE.CylinderGeometry(0.034, 0.008, 0.07, 14), 0.035); own(new THREE.CylinderGeometry(0.034, 0.034, 0.04, 14), 0.09); own(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 14), 0.325)
    k.cyl(this.crayon, 0.039, 0.039, 0.2, P.paper, 0, 0.21, 0, { seg: 14 }); k.cyl(this.crayon, 0.0395, 0.0395, 0.02, P.coral, 0, 0.14, 0, { seg: 14 }); k.cyl(this.crayon, 0.0395, 0.0395, 0.02, P.coral, 0, 0.28, 0, { seg: 14 })
    this.crayon.rotation.set(0.5, 0, -0.62); this.crayon.visible = false; r.add(this.crayon)
    this.mark = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0065, 8, 24), new THREE.MeshBasicMaterial({ color: P.mark, toneMapped: false })); this.mark.visible = false; r.add(this.mark)
    for (const o of [this.crayon, this.mark, st]) o.traverse((m) => { m.raycast = () => {} })
  }
  private peg(k: RoomKit, g: THREE.Group, s: number) { for (const x of [-1, 1]) k.box(g, 0.013 * s, 0.062 * s, 0.02 * s, x < 0 ? P.peg : P.pegD, x * 0.0085 * s, -0.008 * s, 0.006, { rz: x * 0.1 }) }

  /** ほしておくふく（あたらしい順。まん中・左・右） */
  setHung(list: readonly Clothes[]) {
    this.list = list
    const mid = list.length === 2 ? [-0.5, 0.5] : [0, -1, 1]
    this.hung.forEach((h, i) => {
      const c = list[i], code = c ? encode(c) : ''
      if (!c) { h.code = ''; h.pin.visible = false; return }
      const x = mid[i] * GAP, cut = CUTS[c.cut].id, peg = PEGS[cut]
      h.pin.position.set(x, ropeY(x), 0.012)
      h.cloth.position.y = (SHEET.top - SHEET.h / 2 - peg.y) * SMALL
      for (const [n, p] of h.pin.children.slice(1).entries()) p.position.x = (n ? 1 : -1) * peg.x * SMALL
      if (h.code !== code) { const x2 = h.c.getContext('2d'); if (x2) paintClothes(x2, SMALL_PX, c); h.t.needsUpdate = true; h.code = code }
    })
    this.show()
  }
  /** ほしてあるふくの文字（確認用） */
  get codes() { return this.hung.filter((h) => h.pin.visible).map((h) => h.code) }
  private show() {
    this.hung.forEach((h, i) => { h.pin.visible = !this.on && this.out && i < this.list.length })
    this.pin.visible = this.on && this.shrink < 1; this.stool.visible = this.on
  }
  /** 雨や雪の間は、しまう */
  setOut(out: boolean) { if (this.out === out) return false; this.out = out; this.show(); return true }
  setNight(on: boolean) { this.night = on; this.tint() }
  private tint() {
    for (const h of this.hung) h.cloth.material.color.copy(this.night ? MOONLIT : DAY)
    for (const m of [this.cloth, this.art]) m.material.color.copy(this.night ? LAMPLIT : DAY)
  }

  // ---------- 遊びの間 ----------
  setOn(on: boolean) { this.on = on; this.shrink = 0; this.pop = 1; this.hold(null); this.cursor(null); this.pose(); this.show() }
  setPad(pad: ClothesPad) {
    this.art.material.map?.dispose()
    const t = new THREE.CanvasTexture(pad.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    this.art.material.map = t; this.art.material.needsUpdate = true
  }
  /** 絵が変わった */
  refresh() { if (this.art.material.map) this.art.material.map.needsUpdate = true }
  /** 大きなふくを、このふくに（絵は、かくところの canvas のまま）。guide: かくところの点線 */
  setBig(c: Clothes, guide: boolean, pop: boolean) {
    const id = CUTS[c.cut].id, { draw } = PATTERNS[id], peg = PEGS[id], x = this.big.c.getContext('2d')
    this.bigCut = c.cut
    if (x) paintClothes(x, BIG_PX, { ...c, ops: [] }, { guide })
    this.big.t.needsUpdate = true
    this.cloth.position.y = (SHEET.top - SHEET.h / 2 - peg.y) * BIG
    this.art.position.set(0, (draw.y - peg.y) * BIG, 0.004); this.art.scale.setScalar(draw.r * 2 * BIG)
    this.pegs.forEach((p, i) => p.position.set((i ? 1 : -1) * peg.x * BIG, 0, 0.012))
    if (pop) this.pop = 0
    this.pose()
  }
  /** かくところの、まん中と、はしまでの長さ（もとの点から） */
  get area() { const id = CUTS[this.bigCut].id; return { x: 0, y: this.pin.position.y + this.art.position.y, r: PATTERNS[id].draw.r * BIG } }
  /** 大きなふくの、四角（もとの点から）: 横の半分・上・下 */
  get box() { const p = PATTERNS[CUTS[this.bigCut].id].p, peg = PEGS[CUTS[this.bigCut].id]; return { w: 0.33 * BIG, top: this.pin.position.y + 0.04, low: this.pin.position.y + (Math.min(p[p.length - 1][1], 0.1) - peg.y) * BIG } }
  /** ふくの面の、どこか（かくところのまん中が 0、はしが 1。右が +、下が +）。遠ければ null。far: どこでも答える（かいている途中） */
  at(ray: THREE.Ray, far = false): [number, number] | null {
    const o = this.root.getWorldPosition(new THREE.Vector3()), z = o.z + 0.004, { x, y, r } = this.area
    if (Math.abs(ray.direction.z) < 1e-5) return null
    const k = (z - ray.origin.z) / ray.direction.z
    if (k <= 0) return null
    const u = (ray.origin.x + ray.direction.x * k - o.x - x) / r, v = -(ray.origin.y + ray.direction.y * k - o.y - y) / r
    return far || Math.max(Math.abs(u), Math.abs(v)) <= REACH ? [u, v] : null
  }
  worldAt(u: number, v: number, out = new THREE.Vector3()) { const a = this.area; return this.root.getWorldPosition(out).add(new THREE.Vector3(a.x + u * a.r, a.y - v * a.r, 0.004)) }
  /** クレヨンを、その場所に（null: しまう） */
  hold(at: readonly [number, number] | null, paint = 0) {
    this.crayon.visible = !!at
    if (!at) return
    const a = this.area
    this.tip.color.set(PAINTS[paint].color); this.crayon.position.set(a.x + at[0] * a.r, a.y - at[1] * a.r, 0.016)
  }
  /** キーボードでかくときの、目印 */
  cursor(at: readonly [number, number] | null) { this.mark.visible = !!at; if (at) { const a = this.area; this.mark.position.set(a.x + at[0] * a.r, a.y - at[1] * a.r, 0.02) } }
  /** LaRa がきる: 大きなふくが、LaRa の体の大きさまで、ちぢんでいく（k: 0 → 1。1 で消える） */
  setShrink(k: number) { if (this.shrink === k) return; this.shrink = k; this.pose(); this.show() }
  private pose() {
    const e = this.shrink * this.shrink * (3 - 2 * this.shrink), peg = PEGS[CUTS[this.bigCut].id], up = 1 + Math.sin(Math.min(1, this.pop) * Math.PI) * 0.07
    const s = (1 + (1 / BIG - 1) * e) * up, y = ropeY(0)
    this.pin.position.set(0, y + (CLOTHES.seat[1] + peg.y - y) * e, (CLOTHES.seat[2] - CLOTHES.z + 0.24) * e)
    this.pin.scale.setScalar(s)
    for (const p of this.pegs) p.visible = this.shrink === 0
  }
  /** t・dt は秒。wind: ゆれ方（0 で動かない）。動いたら true */
  step(t: number, dt: number, wind: number): boolean {
    let moved = false
    if (this.pop < 1) { this.pop = Math.min(1, this.pop + dt / 0.32); this.pose(); moved = true }
    if (this.on || !this.out) return moved
    for (const [i, h] of this.hung.entries()) {
      if (!h.pin.visible || (!wind && !h.cloth.userData.bent)) continue
      // すそのほうほど、ふわっと。上は、せんたくばさみでとまったまま
      const p = h.cloth.geometry.getAttribute('position') as THREE.BufferAttribute, b = h.base, H = SHEET.h * SMALL
      for (let j = 0; j < p.count; j++) { const d = (H / 2 - b[j * 3 + 1]) / H; p.setZ(j, wind * d * d * (0.07 + Math.sin(t * 2.1 + i * 1.7 + b[j * 3] * 5) * 0.085 + Math.sin(t * 3.7 + i * 2.9 - b[j * 3] * 8) * 0.03)) }
      p.needsUpdate = true; h.cloth.userData.bent = wind > 0; h.pin.rotation.z = Math.sin(t * 1.4 + i * 2.1) * 0.02 * wind; moved = true
    }
    return moved
  }
  /** 大きなふくは、もう LaRa がきた */
  get gone() { return this.on && this.shrink >= 1 }
  /** うごいているところか（確認用） */
  get popping() { return this.pop < 1 }
}
