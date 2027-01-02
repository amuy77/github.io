import * as THREE from 'three'
import { COLORS, CUTS, PRINTS, encode, type Clothes, type CutId } from '../clothes'
import { BIB, PATTERNS, inkOf, paintCloth, paintMarks, radiusAt, type Pattern } from '../clothesPaint'

/**
 * おようふくづくりで作ったふくを、LaRa（LuRu）がきているところ（決まりは ../clothes.ts、絵の具は ../clothesPaint.ts）。
 * 体にそった輪の形（PATTERNS）に、ぬのの絵をぐるっとはって、おなかには、かいた絵を、前から見てゆがまないように、もう 1 まいはる。
 * 頭のフードは、いつもの三日月のまま。形は 4 つだけなので、はじめてきたときに作って、あとは絵だけを替える
 */
export interface WearKit {
  /** LuRu は、体のはばが少し広い */
  wide: number
  arms: readonly { tilt: THREE.Group }[]
  /** ふくの体まわりを入れる入れ物（寝ころぶと、奥行きがつぶれる） */
  dress: () => THREE.Group
  solid: (geo: THREE.BufferGeometry, color: number, parent: THREE.Object3D, o?: { line?: number; double?: boolean }) => THREE.Mesh
  hull: (m: THREE.Mesh, d: number) => THREE.Mesh
  geo: <T extends THREE.BufferGeometry>(g: T) => T
  toon: (color: number) => THREE.MeshToonMaterial
  /** 寝ころぶと、細くなる部品（morph の 0 番） */
  morph: (m: THREE.Mesh) => void
  /** 寝ころんだときの、半径（高さ y で）と、輪郭線のふくらませ方 */
  lieR: (y: number) => number
  inflated: (g: THREE.BufferGeometry, d: number) => THREE.BufferGeometry
}
type Sleeve = 'short' | 'puff' | null
const SLEEVE: Record<CutId, Sleeve> = { shirt: 'short', onepiece: 'puff', apron: null, overall: null }
/** ぬのの絵の大きさ（ぐるっと 1 周 × 高さ）・もようが 1 周に何こ */
const WRAP = { w: 1024, h: 256, n: 16 }, ART = 384, LINE = 0.0115
const sheet = (w: number, h: number) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return { c, t }
}
interface Suit { body: THREE.Group; sleeves: THREE.Mesh[]; art: THREE.Mesh }

export class MadeWear {
  private suits = new Map<CutId, Suit>()
  private wrap = sheet(WRAP.w, WRAP.h)
  private arm = sheet(256, 96)
  private art = sheet(ART, ART)
  /** ぬの・そで・むじのところ（ひも・つなぎの足）・もようの色（えり）・しろいえり */
  private cloth: THREE.MeshToonMaterial
  private sleeve: THREE.MeshToonMaterial
  private plain: THREE.MeshToonMaterial
  private trim: THREE.MeshToonMaterial
  private picture: THREE.MeshToonMaterial
  private code = ''
  on: Clothes | null = null
  constructor(private k: WearKit) {
    const mat = (map: THREE.Texture | null, more: Partial<THREE.MeshToonMaterial> = {}) => Object.assign(k.toon(0xffffff), { map, side: THREE.DoubleSide, ...more })
    this.cloth = mat(this.wrap.t); this.sleeve = mat(this.arm.t); this.plain = mat(null); this.trim = mat(null)
    this.picture = mat(this.art.t, { transparent: true, depthWrite: false, side: THREE.FrontSide })
  }
  /** つなぎの日は、足も同じぬの。ほかは null（体の色のまま） */
  get legs(): number | null { return this.on && CUTS[this.on.cut].id === 'overall' ? new THREE.Color(COLORS[this.on.color].color).getHex() : null }
  /** このふくをきる（null: ぬぐ） */
  set(c: Clothes | null) {
    this.on = c
    const id = c && CUTS[c.cut].id
    if (id && !this.suits.has(id)) this.suits.set(id, this.build(id))
    for (const [k, s] of this.suits) { s.body.visible = k === id; for (const m of s.sleeves) m.visible = k === id }
    if (!c || !id || encode(c) === this.code) return
    this.code = encode(c)
    const s = this.suits.get(id)!, { p } = PATTERNS[id], h = p[0][1] - p[p.length - 1][1]
    const put = (c2: HTMLCanvasElement, w: number, hh: number, n: number) => { const x = c2.getContext('2d'); if (!x) return; x.setTransform(c2.width / w, 0, 0, c2.height / hh, 0, 0); paintCloth(x, c.color, c.print, 0, 0, w, hh, n) }
    put(this.wrap.c, 1.344, h, WRAP.n); put(this.arm.c, 0.5, 0.18, 6)
    const a = this.art.c.getContext('2d'); if (a) paintMarks(a, ART, c.ops)
    s.art.visible = c.ops.length > 0
    for (const t of [this.wrap.t, this.arm.t, this.art.t]) t.needsUpdate = true
    this.plain.color.set(COLORS[c.color].color)
    this.trim.color.set(id === 'onepiece' ? (COLORS[c.color].id === 'shiro' ? '#ffdfe7' : '#fffaf0') : COLORS[c.color].id === 'shiro' ? inkOf('shiro', PRINTS[c.print].id === 'muji' ? 'shima' : PRINTS[c.print].id) : '#fffaf0')
  }
  private build(id: CutId): Suit {
    const k = this.k, { p, half, draw } = PATTERNS[id], body = k.dress(), top = p[0][1], low = p[p.length - 1][1], sleeves: THREE.Mesh[] = []
    body.scale.x = k.wide
    const lathe = (pr: Pattern['p'], h: number) => {
      const g = new THREE.LatheGeometry(pr.map(([r, y]) => new THREE.Vector2(r, y)), h < 3 ? 26 : 44, -h, h * 2), uv = g.attributes.uv as THREE.BufferAttribute, pos = g.attributes.position
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + ((uv.getX(i) - 0.5) * h) / Math.PI, (pos.getY(i) - low) / (top - low))
      g.computeVertexNormals()
      return g
    }
    /** ぬのの 1 まい。寝ころぶと、脚にそって細くなる */
    const wrap = (pr: Pattern['p'], h: number) => {
      const g = lathe(pr, h), m = k.solid(g, 0xffffff, body, { line: LINE, double: true }); m.material = this.cloth
      const lie = lathe(pr.map(([r, y]) => [Math.min(r, k.lieR(y) + 0.008), y] as const), h), line = m.children[0] as THREE.Mesh
      g.morphAttributes.position = [lie.attributes.position]; g.morphAttributes.normal = [lie.attributes.normal]; line.geometry.morphAttributes.position = [k.inflated(lie, LINE).attributes.position]
      for (const x of [m, line]) { x.updateMorphTargets(); k.morph(x) }
      m.raycast = () => {}
      return m
    }
    const tube = (pts: readonly (readonly [number, number, number])[], r: number, mat: THREE.Material, loop = false) => {
      const m = new THREE.Mesh(k.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([a, y, d]) => new THREE.Vector3(Math.sin(a) * d, y, Math.cos(a) * d)), loop), 32, r, 6, loop)), mat)
      m.castShadow = true; m.raycast = () => {}; body.add(m); k.hull(m, 0.006)
      return m
    }
    const button = (a: number, y: number, r: number, color: number) => { const b = k.solid(new THREE.SphereGeometry(0.0165, 12, 8), color, body, { line: 0.006 }); b.scale.z = 0.5; b.position.set(Math.sin(a) * r, y, Math.cos(a) * r); b.lookAt(b.position.x * 2, y, b.position.z * 2); b.raycast = () => {} }
    if (id === 'overall') {
      wrap(p.slice(BIB.to), half); wrap(p.slice(0, BIB.to + 1), BIB.half)
      for (const s of [-1, 1]) { tube([[0.6, 0.38, 0.172], [0.72, 0.418, 0.14], [1.4, 0.437, 0.122], [2.1, 0.42, 0.134], [2.5, 0.36, 0.174], [2.65, 0.295, 0.198]].map(([a, y, r]) => [a * s, y, r] as const), 0.0155, this.plain); button(0.58 * s, 0.368, 0.182, 0xf2c14e) }
    } else wrap(p, half)
    if (id === 'apron') {
      tube([[1.15, 0.27, 0.206], [1.9, 0.275, 0.2], [Math.PI, 0.28, 0.198], [-1.9, 0.275, 0.2], [-1.15, 0.27, 0.206]], 0.012, this.plain)
      tube([[0.95, 0.408, 0.154], [1.6, 0.438, 0.126], [Math.PI, 0.445, 0.116], [-1.6, 0.438, 0.126], [-0.95, 0.408, 0.154]], 0.012, this.plain)
      for (const s of [-1, 1]) { const l = k.solid(new THREE.SphereGeometry(0.046, 14, 10), 0xffffff, body, { line: 0.008 }); l.material = this.plain; l.scale.set(1.15, 0.72, 0.4); l.position.set(s * 0.052, 0.28, -0.214); l.rotation.z = s * 0.3; l.raycast = () => {} }
    }
    // えり: シャツは、もようの色のふち。ワンピースは、しろいまるえり
    if (id === 'shirt') tube(Array.from({ length: 12 }, (_, i) => [(i / 12) * Math.PI * 2, 0.418 + 0.008 * Math.cos((i / 12) * Math.PI * 2 + Math.PI), 0.146] as const), 0.0125, this.trim, true)
    if (id === 'onepiece') {
      for (const s of [-1, 1]) { const c = k.solid(new THREE.SphereGeometry(0.058, 16, 10), 0xffffff, body, { line: 0.007 }); c.material = this.trim; c.scale.set(1.25, 0.62, 0.3); c.position.set(s * 0.066, 0.392, 0.158); c.rotation.set(-0.5, s * 0.42, s * 0.36); c.raycast = () => {} }
      button(0, 0.392, 0.184, 0xf08a6b)
    }
    const kind = SLEEVE[id]
    if (kind) for (const a of k.arms) {
      const g = k.geo(kind === 'puff' ? new THREE.SphereGeometry(0.092, 20, 12) : new THREE.LatheGeometry([[0.05, 0.052], [0.078, 0.02], [0.087, -0.03], [0.092, -0.08], [0.094, -0.115]].map(([r, y]) => new THREE.Vector2(r, y)), 22))
      if (kind === 'short') g.computeVertexNormals()
      const m = new THREE.Mesh(g, this.sleeve); m.castShadow = true; m.raycast = () => {}; a.tilt.add(m); k.hull(m, 0.01)
      if (kind === 'puff') { m.position.y = -0.035; m.scale.y = 0.92 }
      sleeves.push(m)
    }
    return { body, sleeves, art: this.patch(body, p, draw) }
  }
  /** おなかの絵: 前から見て四角になるように、体の丸みにそわせた面 */
  private patch(body: THREE.Group, p: Pattern['p'], draw: Pattern['draw']): THREE.Mesh {
    const k = this.k, N = 14, g = k.geo(new THREE.PlaneGeometry(2, 2, N, N)), pos = g.attributes.position as THREE.BufferAttribute, lie = g.clone(), lp = lie.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) * draw.r, y = draw.y + pos.getY(i) * draw.r, r = radiusAt(p, y) + 0.0035, low = Math.min(r, k.lieR(y) + 0.0115), x2 = Math.min(1, low / r) * x
      pos.setXYZ(i, x, y, Math.sqrt(Math.max(0.0004, r * r - x * x))); lp.setXYZ(i, x2, y, Math.sqrt(Math.max(0.0004, low * low - x2 * x2)))
    }
    g.computeVertexNormals(); lie.computeVertexNormals()
    g.morphAttributes.position = [lp]; g.morphAttributes.normal = [lie.attributes.normal]
    const m = new THREE.Mesh(g, this.picture); m.updateMorphTargets(); k.morph(m); m.raycast = () => {}; m.renderOrder = 1; body.add(m)
    return m
  }
  dispose() { for (const s of [this.wrap, this.arm, this.art]) s.t.dispose() }
}
