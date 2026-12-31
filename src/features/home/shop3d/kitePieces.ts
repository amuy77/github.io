import * as THREE from 'three'
import type { RoomKit } from './roomPieces'
import { KITE } from './outside'
import { TAIL_AT, faceOf, tailColors, tailMarks, type Mark } from '../kiteFace'
import type { Kite, MeetId } from '../kites'

/**
 * たこあげの 3D（決まりは ../kites.ts、絵の元は ../kiteFace.ts、とばす動きは kiteFlight.ts）:
 * たこ 1 つ（KiteModel）・糸（Thread）・浜辺のたこの台と、島の空に浮かんでいるたこ（KiteStand）・空で会うもの（meetModel）・雲（cloud）
 */
const P = {
  wood: 0xc2a27c, woodL: 0xd8bd98, woodD: 0x9c7f5d, sign: 0xe3c79a, cream: 0xfff6e2, red: 0xdd5747, blue: 0x5fb0cf, blueD: 0x3d86a6, mustard: 0xe5b04a,
  white: 0xffffff, pink: 0xfbc9dc, pinkD: 0xf3a9c6, mint: 0x8ec7dd, coral: 0xe4705a, straw: 0xecc887, strawL: 0xf3d59b, leaf: 0xe0633a, leafD: 0xb8482a, ice: 0xa9def2,
  drop: 0x8fcbe6, star: 0xf7cf57, lilac: 0xd6d8f2, ink: 0x4a2d1e, stem: 0xb79b72, seed: 0x8f7146, paper: 0xf6fafc, paperD: 0xd3dfe6,
}
/** 絵の 1 目もり（kiteFace の 1）が、3D では何 m か（大きさ 1 のとき） */
const U = 0.01

// ---------- たこ 1 つ ----------
const paint = (x: CanvasRenderingContext2D, m: Mark) => {
  const d = new Path2D(m.d)
  if (m.fill) { x.fillStyle = m.fill; x.fill(d) }
  if (m.line) { x.strokeStyle = m.line; x.lineWidth = m.w ?? 1; x.lineCap = x.lineJoin = 'round'; x.stroke(d) }
}
function sheet(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return { c, t }
}
/** あかりの、まわりのぼんやり（夜だけ） */
let haloTex: THREE.Texture | null = null
function halo() {
  if (haloTex) return haloTex
  const { c, t } = sheet(64, 64), x = c.getContext('2d')
  if (x) { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,226,150,0.95)'); g.addColorStop(0.3, 'rgba(255,206,110,0.42)'); g.addColorStop(1, 'rgba(255,190,90,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64) }
  return (haloTex = t)
}
const FACE_PX = 320, FACE = 116, TAIL_W = 56, TAIL_H = 58, TAIL_LONG = 1.55
export class KiteModel {
  readonly root = new THREE.Group()
  private face = sheet(FACE_PX, FACE_PX)
  private cloth = sheet(140, 145)
  private paper: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private tail: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private base: Float32Array
  private lamp: THREE.Mesh
  private spin = 1
  kite: Kite | null = null
  constructor(lampMat: THREE.Material) {
    const g = new THREE.PlaneGeometry(FACE * U, FACE * U, 8, 8), p = g.getAttribute('position') as THREE.BufferAttribute
    // 風をうけて、まん中が少しふくらむ
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.075 * (1 - (p.getX(i) / 0.58) ** 2) - 0.02)
    const mat = (t: THREE.Texture) => new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, toneMapped: false, fog: false })
    this.paper = new THREE.Mesh(g, mat(this.face.t))
    const q = new THREE.PlaneGeometry(TAIL_W * U, TAIL_H * U, 2, 14); q.translate(0, -(TAIL_H / 2 - 8) * U, 0)
    this.tail = new THREE.Mesh(q, mat(this.cloth.t)); this.tail.scale.set(1.15, TAIL_LONG, 1)
    this.base = Float32Array.from((q.getAttribute('position') as THREE.BufferAttribute).array)
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), lampMat); this.lamp.visible = false
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }))
    glow.scale.setScalar(0.62); glow.raycast = () => {}; this.lamp.add(glow)
    this.root.add(this.tail, this.paper, this.lamp)
    for (const m of [this.paper, this.tail, this.lamp]) m.raycast = () => {}
  }
  set(k: Kite) {
    this.kite = k
    const f = faceOf(k), x = this.face.c.getContext('2d'), y = this.cloth.c.getContext('2d')
    if (x) {
      const s = FACE_PX / FACE
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, FACE_PX, FACE_PX); x.setTransform(s, 0, 0, s, FACE_PX / 2, FACE_PX / 2)
      const o = new Path2D(f.outline)
      x.fillStyle = f.fill; x.fill(o)
      x.save(); x.clip(o); for (const m of f.marks) paint(x, m); x.restore()
      paint(x, { d: f.outline, line: f.edge, w: 2.8 })
      for (const m of f.over) paint(x, m)
    }
    if (y) {
      const s = this.cloth.c.width / TAIL_W
      y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, 999, 999); y.setTransform(s, 0, 0, s, this.cloth.c.width / 2, 8 * s)
      for (const m of tailMarks(k.tail, tailColors(k))) paint(y, m)
    }
    this.face.t.needsUpdate = this.cloth.t.needsUpdate = true
    const [tx, ty] = TAIL_AT[k.shape]
    this.tail.position.set(tx * U, -(ty - 2) * U, -0.03)
  }
  /** 夜: しっぽの先に、あかり。紙も、あかりの色に、ほんのり明るい */
  setNight(on: boolean) { this.lamp.visible = on; for (const m of [this.paper, this.tail]) m.material.color.set(on ? 0xfff0d6 : 0xffffff) }
  /** くるっと、宙がえり */
  flip() { if (this.spin >= 1) this.spin = 0 }
  /** t・dt は秒。sway: ゆれ方（0 で動かない） */
  step(t: number, dt: number, sway: number, seed = 0) {
    const p = this.tail.geometry.getAttribute('position') as THREE.BufferAttribute, b = this.base
    for (let i = 0; i < p.count; i++) {
      const y = b[i * 3 + 1], far = Math.max(0, -y) / 0.5
      p.setX(i, b[i * 3] + Math.sin(t * 3.1 + seed + y * 9) * 0.075 * far * sway); p.setZ(i, Math.cos(t * 2.3 + seed + y * 7) * 0.05 * far * sway)
    }
    p.needsUpdate = true
    this.lamp.position.set(this.tail.position.x + Math.sin(t * 3.1 + seed - 4.6) * 0.075 * sway, this.tail.position.y - 0.42 * TAIL_LONG, 0.02)
    if (this.spin < 1) this.spin = Math.min(1, this.spin + dt / 0.8)
    const e = 1 - (1 - this.spin) ** 3
    this.root.rotation.z = Math.sin(t * 1.3 + seed) * 0.09 * sway + e * Math.PI * 2
  }
  get flipping() { return this.spin < 1 }
}

// ---------- 糸 ----------
const SEG = 18
/** 糸: どこから見ても、画面では同じくらいの細さ（遠くても消えない・近くても太くならない） */
export class Thread {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private side = new THREE.Vector3(); private eye = new THREE.Vector3()
  constructor() {
    const g = new THREE.BufferGeometry(), idx: number[] = []
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 6), 3))
    for (let i = 0; i < SEG; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3) }
    g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfffaf0, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false }))
    this.mesh.frustumCulled = false; this.mesh.raycast = () => {}
  }
  /** from から to へ（親の座標で）。sag: たるみ（m） */
  draw(from: THREE.Vector3, to: THREE.Vector3, eye: THREE.Vector3, sag: number) {
    const p = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const at = (k: number, o: THREE.Vector3) => { o.lerpVectors(from, to, k); o.y -= Math.sin(k * Math.PI) * sag; return o }
    for (let i = 0; i <= SEG; i++) {
      const k = i / SEG, { a, b, side } = this
      at(k, a); at(Math.min(1, k + 0.02), b); if (k >= 1) { b.copy(a); at(0.98, a); b.sub(a); at(1, a) } else b.sub(a)
      this.eye.copy(eye).sub(a)
      const w = Math.max(0.006, this.eye.length() * 0.0011)
      side.crossVectors(b, this.eye).normalize().multiplyScalar(w)
      p.setXYZ(i * 2, a.x + side.x, a.y + side.y, a.z + side.z); p.setXYZ(i * 2 + 1, a.x - side.x, a.y - side.y, a.z - side.z)
    }
    p.needsUpdate = true
  }
}

// ---------- 浜辺の、たこの台と、浮かんでいるたこ ----------
/** 糸をむすぶくいの場所（台から）と、浮かぶところ（台から: よこ・高さ・おく）。あたらしい順 */
const PEGS: readonly [number, number][] = [[-0.55, 0.72], [0.62, 0.78], [0.1, -0.72]]
const FLOAT: readonly [number, number, number][] = [[-2.9, 7.6, 1.1], [2.7, 6.5, 1.5], [-0.2, 9.6, 0.5]]
/** 島の空のたこの大きさ。島ぜんたいを見わたすときは、小さくなりすぎないように、少し大きく見せる */
const FLOAT_SIZE = 1.55
export class KiteStand {
  readonly root = new THREE.Group()
  /** 浮かんでいるたこ（台の下には入れない: さわっても、台をおしたことにならないように） */
  readonly sky = new THREE.Group()
  /** 台にのっているたこ（作っているあいだは、えらんだとおりに変わる） */
  readonly model: KiteModel
  private fly: { m: KiteModel; thread: Thread }[] = []
  private pop = 1
  private at = new THREE.Vector3(); private from = new THREE.Vector3(); private eye = new THREE.Vector3()
  private n = 0
  /** 糸の見え方（たこを作っているあいだは、台の前を横切らないように、消える） */
  quiet = false
  private thin = 1
  constructor(k: RoomKit) {
    const S = new THREE.Group(), { root } = this
    root.add(S)
    // イーゼルみたいな台: 足 2 本とつっかえ棒、たこをのせる横木
    for (const s of [-1, 1]) { k.cyl(S, 0.026, 0.034, 1.72, P.woodL, s * 0.3, 0.83, 0.02, { seg: 8, rz: s * 0.17, rx: -0.14, rough: 0.95 }); k.sph(S, 0.04, P.woodD, s * 0.155, 1.66, -0.1, { seg: 8 }) }
    k.cyl(S, 0.024, 0.03, 1.6, P.wood, 0, 0.78, -0.36, { seg: 8, rx: 0.3, rough: 0.95 })
    k.box(S, 0.86, 0.05, 0.09, P.wood, 0, 0.62, 0.14, { rough: 0.95 }); k.box(S, 0.5, 0.045, 0.05, P.woodL, 0, 1.52, -0.05, { rough: 0.95 })
    // 糸まき（左）と、リボンの入ったかご（右）
    k.cyl(S, 0.1, 0.1, 0.03, P.wood, -0.62, 0.3, 0.12, { seg: 14, rx: Math.PI / 2 }); k.cyl(S, 0.075, 0.075, 0.12, P.cream, -0.62, 0.3, 0.05, { seg: 14, rx: Math.PI / 2 }); k.cyl(S, 0.1, 0.1, 0.03, P.wood, -0.62, 0.3, -0.02, { seg: 14, rx: Math.PI / 2 })
    k.cyl(S, 0.02, 0.026, 0.32, P.woodD, -0.62, 0.15, 0.05, { seg: 7 })
    k.cyl(S, 0.15, 0.115, 0.2, P.woodL, 0.64, 0.1, 0.1, { seg: 14, rough: 1 }); k.cyl(S, 0.16, 0.16, 0.03, P.wood, 0.64, 0.2, 0.1, { seg: 14 })
    ;([[P.red, 0.58, 0.05], [P.mustard, 0.7, 0.09], [P.mint, 0.63, 0.17]] as const).forEach(([c, x, z]) => k.sph(S, 0.062, c, x, 0.23, z, { seg: 9 }))
    for (const [x, z] of PEGS) { k.cyl(S, 0.022, 0.03, 0.24, P.woodD, x, 0.1, z, { seg: 7, rz: 0.12 }); k.cyl(S, 0.036, 0.036, 0.02, P.cream, x - 0.008, 0.17, z, { seg: 9 }) }
    k.merge(S)
    this.model = new KiteModel(k.glow)
    this.model.root.position.set(0, 1.18, 0.2); this.model.root.rotation.x = -0.14
    root.add(this.model.root)
    for (let i = 0; i < FLOAT.length; i++) {
      const m = new KiteModel(k.glow), thread = new Thread(); m.root.rotation.order = 'YXZ'; m.root.visible = thread.mesh.visible = false
      this.sky.add(m.root, thread.mesh); this.fly.push({ m, thread })
    }
  }
  /** 台のたこ。pop: えらんだときに、ぽんとはねる */
  show(k: Kite, pop = false) { this.model.set(k); if (pop) this.pop = 0 }
  /** 浮かんでいるたこ（あたらしい順） */
  setFlying(list: readonly Kite[]) {
    this.n = Math.min(list.length, this.fly.length)
    this.fly.forEach((f, i) => { const k = list[i]; f.m.root.visible = f.thread.mesh.visible = !!k; if (k) f.m.set(k) })
  }
  setNight(on: boolean) { this.model.setNight(false); for (const f of this.fly) f.m.setNight(on) }
  get flying() { return this.n }
  /** たこ i の、世界の中の場所 */
  flyAt(i: number, out = new THREE.Vector3()) { return this.fly[i].m.root.getWorldPosition(out) }
  /** sway: 本物の風から決めた、ゆれ方。描き直しがいれば true */
  step(t: number, dt: number, cam: THREE.Camera, sway: number, still: boolean, near: boolean): boolean {
    let moved = false
    if (this.pop < 1) { this.pop = Math.min(1, this.pop + dt / 0.36); this.model.root.scale.setScalar(1 + (still ? 0 : Math.sin(this.pop * Math.PI) * 0.13)); moved = true }
    const goal = this.quiet ? 0 : 1
    if (this.thin !== goal) {
      const v = still ? goal : this.thin + (goal - this.thin) * (1 - Math.exp(-dt * 5)); this.thin = Math.abs(v - goal) < 0.02 ? goal : v; moved = true
      for (const f of this.fly) f.thread.mesh.material.opacity = 0.85 * this.thin
    }
    if (near || this.pop < 1) { this.model.step(t, dt, still ? 0 : 0.45); moved = moved || !still }
    for (let i = 0; i < this.n; i++) {
      const { m, thread } = this.fly[i], [x, y, z] = FLOAT[i], w = still ? 0 : sway, s = i * 2.1, [px, pz] = PEGS[i]
      this.at.set(x + Math.sin(t * 0.5 + s) * 0.42 * w + Math.sin(t * 1.17 + s) * 0.13 * w, y + Math.sin(t * 0.73 + s * 1.7) * 0.3 * w, z + Math.cos(t * 0.41 + s) * 0.3 * w)
      m.root.position.copy(this.at)
      this.eye.copy(cam.position); this.sky.worldToLocal(this.eye)
      const size = FLOAT_SIZE * THREE.MathUtils.clamp(this.eye.distanceTo(this.at) / 34, 1, 2.3)
      // どこから見ても、絵がこっちを向く（真上から島を見わたしても、だれのたこか、わかるように）
      m.root.scale.setScalar(size); m.root.quaternion.copy(cam.quaternion)
      m.step(t + s, dt, w, s); m.root.rotateX(-0.16)
      this.from.set(px, 0.2, pz); this.at.z -= 0.02
      thread.draw(this.from, this.at, this.eye, 0.5)
      moved = moved || !still
    }
    return moved
  }
}

// ---------- 雲 ----------
const SOFT = { emissive: 0xffffff, ei: 0.42, rough: 1 }
const puffs = (g: THREE.Object3D, k: RoomKit, color: number, list: readonly (readonly [number, number, number, number?])[], o: object = SOFT) => { for (const [x, y, r, z] of list) k.sph(g, r, color, x, y, z ?? 0, { ...o, seg: 14, sy: 0.86, sz: 0.8 }) }
const CLOUDS: readonly (readonly [number, number, number, number?])[][] = [
  [[-1.5, 0, 0.7], [-0.6, 0.35, 0.95], [0.5, 0.3, 1.05], [1.5, 0, 0.75], [0, -0.25, 0.9, 0.2], [2.2, -0.2, 0.42], [-2.2, -0.18, 0.45]],
  [[-0.9, 0, 0.6], [0, 0.28, 0.85], [0.95, 0.02, 0.62], [0.1, -0.22, 0.7, 0.2]],
  [[-2.4, -0.1, 0.55], [-1.4, 0.1, 0.8], [-0.3, 0.42, 1], [0.8, 0.2, 0.85], [1.8, 0.05, 0.7], [2.7, -0.15, 0.45], [0.2, -0.3, 0.8, 0.3]],
]
/** 背景の雲。色は mat で（昼は白く、夜は青っぽく。昼と夜で、いっしょに変わる） */
export function cloud(k: RoomKit, kind: number, mat: THREE.Material): THREE.Group { const g = new THREE.Group(); puffs(g, k, P.white, CLOUDS[kind % CLOUDS.length]); k.merge(g); g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = mat }); return g }

// ---------- 空で会うもの（だいたい 1.3 m。正面は手前 +z） ----------
const flat = (g: THREE.Object3D, k: RoomKit, pts: readonly (readonly [number, number])[], color: number, depth: number, o: object = {}, z = 0) => {
  const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath()
  const e = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 })
  e.setIndex(Array.from({ length: e.getAttribute('position').count }, (_, i) => i))
  return k.place(g, new THREE.Mesh(e, k.M(color, o)), 0, 0, z - depth / 2, {})
}
const tri3 = (g: THREE.Object3D, k: RoomKit, color: number, a: number[], b: number[], c: number[]) => {
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); q.setIndex([0, 1, 2]); q.computeVertexNormals()
  k.place(g, new THREE.Mesh(q, k.M(color, { double: true, emissive: color, ei: 0.25 })), 0, 0, 0, {})
}
/** 目と口（にっこり・ねむそう） */
const face = (g: THREE.Object3D, k: RoomKit, y: number, z: number, asleep: boolean) => {
  const arc = (x: number, yy: number, r: number, up: boolean) => k.place(g, new THREE.Mesh(new THREE.TorusGeometry(r, 0.016, 6, 12, Math.PI), k.M(P.ink)), x, yy, z, { rz: up ? 0 : Math.PI })
  if (asleep) { arc(-0.2, y, 0.075, false); arc(0.2, y, 0.075, false) } else { k.sph(g, 0.035, P.ink, -0.13, y, z, { seg: 8, sy: 1.3 }); k.sph(g, 0.035, P.ink, 0.13, y, z, { seg: 8, sy: 1.3 }) }
  arc(0, y - 0.1, 0.055, false)
}
const MEET: Record<MeetId, (g: THREE.Group, k: RoomKit) => void> = {
  wata: (g, k) => { k.cyl(g, 0.035, 0.028, 0.75, P.woodL, 0, -0.62, 0, { seg: 8 }); const o = { emissive: P.pinkD, ei: 0.22, rough: 1 }; puffs(g, k, P.pink, [[0, 0.1, 0.42], [-0.32, 0.02, 0.3], [0.33, 0.04, 0.3], [-0.2, 0.36, 0.3], [0.2, 0.38, 0.32], [0, 0.5, 0.22], [0, -0.12, 0.32, 0.12]], o) },
  donut: (g, k) => { k.place(g, new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.2, 12, 28), k.M(P.white, SOFT)), 0, 0, 0, {}); puffs(g, k, P.white, Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * Math.PI * 2; return [Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.2 + (i % 3) * 0.03] as const })) },
  kutsu: (g, k) => {
    k.cyl(g, 0.23, 0.22, 0.75, P.white, -0.12, 0.24, 0, { ...SOFT, seg: 16 }); puffs(g, k, P.white, [[-0.1, -0.2, 0.27], [0.12, -0.28, 0.25], [0.34, -0.3, 0.22], [-0.12, 0.62, 0.2], [-0.3, 0.6, 0.12], [0.06, 0.6, 0.12]])
    for (const y of [0.3, 0.44]) k.cyl(g, 0.242, 0.24, 0.07, P.mint, -0.12, y, 0, { seg: 18 })
    k.sph(g, 0.17, 0xe8f3f8, 0.42, -0.31, 0.05, { ...SOFT, seg: 12, sy: 0.86 })
  },
  fusen: (g, k) => { k.sph(g, 0.46, P.red, 0, 0.2, 0, { seg: 18, sy: 1.18, rough: 0.35, emissive: P.red, ei: 0.12 }); k.sph(g, 0.1, 0xffc9bf, -0.17, 0.42, 0.36, { seg: 10, sy: 1.5, rz: -0.4 }); k.cyl(g, 0.01, 0.07, 0.1, 0xb8473a, 0, -0.38, 0, { seg: 10 }); for (let i = 0; i < 5; i++) k.cyl(g, 0.009, 0.009, 0.14, P.stem, Math.sin(i * 1.5) * 0.035, -0.5 - i * 0.12, 0, { seg: 5, rz: Math.cos(i * 1.5) * 0.4 }) },
  shabon: (g, k) => {
    for (const [x, y, r] of [[-0.18, 0.12, 0.42], [0.36, -0.28, 0.25], [0.36, 0.38, 0.16]] as const) {
      k.sph(g, r, 0xd8f1f8, x, y, 0, { seg: 20, alpha: 0.42, rough: 0.1, emissive: 0xbfe6f2, ei: 0.35 }); k.sph(g, r * 0.16, P.white, x - r * 0.45, y + r * 0.48, r * 0.7, { seg: 8, sx: 1.5, rz: 0.6, emissive: P.white, ei: 0.7 }); k.sph(g, r * 0.1, P.pinkD, x + r * 0.42, y - r * 0.5, r * 0.72, { seg: 8, sx: 1.6, rz: 0.7, emissive: P.pinkD, ei: 0.5 })
    }
  },
  kami: (g, k) => { const n = [0.7, 0.32, 0.1], t = [-0.7, 0.05, -0.05]; tri3(g, k, P.paper, n, t, [-0.12, -0.12, 0.42]); tri3(g, k, P.paperD, n, [-0.42, -0.2, 0.12], t); tri3(g, k, P.paper, n, [-0.3, 0.3, -0.4], t); tri3(g, k, P.paperD, n, [-0.12, -0.12, 0.42], [-0.42, -0.38, 0.1]) },
  boushi: (g, k) => { k.cyl(g, 0.62, 0.64, 0.05, P.straw, 0, -0.1, 0, { seg: 28 }); k.sph(g, 0.36, P.strawL, 0, 0, 0, { seg: 18, sy: 0.95 }); k.cyl(g, 0.366, 0.372, 0.12, P.coral, 0, 0, 0, { seg: 24 }); g.rotation.x = 0.35; k.box(g, 0.2, 0.05, 0.02, P.coral, 0.42, -0.02, 0.14, { rz: -0.5 }) },
  watage: (g, k) => {
    for (const [x, y, s] of [[-0.3, 0.3, 1], [0.32, 0.36, 0.9], [0.05, -0.18, 1.1]] as const) {
      const q = new THREE.Group(); q.position.set(x, y, 0); q.scale.setScalar(s); g.add(q)
      k.cyl(q, 0.012, 0.012, 0.36, P.stem, 0, -0.18, 0, { seg: 5 }); k.sph(q, 0.04, P.seed, 0, -0.38, 0, { seg: 7, sy: 1.6 })
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, up = i % 2 ? 0.75 : 0.4, d = new THREE.Vector3(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up)).multiplyScalar(0.24); const m = k.cyl(q, 0.009, 0.009, 0.24, P.white, d.x / 2, d.y / 2, d.z / 2, { seg: 4, ...SOFT }); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); k.sph(q, 0.05, P.white, d.x, d.y, d.z, { seg: 7, ...SOFT, ei: 0.4 }) }
    }
  },
  uchiwa: (g, k) => { k.cyl(g, 0.52, 0.52, 0.035, P.blue, 0, 0.16, 0, { seg: 30, rx: Math.PI / 2 }); k.cyl(g, 0.21, 0.21, 0.05, P.red, 0, 0.2, 0, { seg: 22, rx: Math.PI / 2 }); k.box(g, 0.06, 0.7, 0.05, P.woodL, 0, -0.55, 0); for (const [x, y] of [[-0.3, -0.06], [-0.1, -0.12], [0.1, -0.12], [0.3, -0.06]]) k.sph(g, 0.06, P.white, x, y, 0.022, { seg: 8, sx: 1.7, sz: 0.2, sy: 0.55 }) },
  momiji: (g, k) => {
    const pts = [[0, 0.72], [0.14, 0.38], [0.36, 0.5], [0.31, 0.2], [0.64, 0.18], [0.42, -0.08], [0.54, -0.28], [0.2, -0.26], [0, -0.42], [-0.2, -0.26], [-0.54, -0.28], [-0.42, -0.08], [-0.64, 0.18], [-0.31, 0.2], [-0.36, 0.5], [-0.14, 0.38]] as const
    flat(g, k, pts, P.leaf, 0.03, { emissive: P.leaf, ei: 0.12 }); k.cyl(g, 0.02, 0.026, 0.4, P.leafD, 0, -0.56, 0, { seg: 6 }); k.box(g, 0.022, 0.85, 0.02, 0xf3a06f, 0, 0.05, 0.05); for (const s of [-1, 1]) k.box(g, 0.02, 0.5, 0.02, 0xf3a06f, s * 0.2, 0.0, 0.05, { rz: -s * 1.0 })
  },
  yuki: (g, k) => { const o = { emissive: P.ice, ei: 0.4, rough: 0.4 }; for (let i = 0; i < 6; i++) { const q = new THREE.Group(); q.rotation.z = (i / 6) * Math.PI * 2; g.add(q); k.box(q, 0.075, 0.6, 0.075, P.ice, 0, 0.3, 0, o); for (const s of [-1, 1]) k.box(q, 0.055, 0.24, 0.055, P.ice, s * 0.085, 0.44, 0, { ...o, rz: -s * 0.8 }); k.sph(q, 0.062, P.white, 0, 0.62, 0, { ...SOFT, seg: 8 }) } k.sph(g, 0.12, P.white, 0, 0, 0, { ...SOFT, seg: 10, sz: 0.6 }) },
  amatsubu: (g, k) => { const o = { emissive: P.drop, ei: 0.3, rough: 0.15, alpha: 0.86 }, pts = Array.from({ length: 16 }, (_, i) => { const u = i / 15, a = u * Math.PI; return new THREE.Vector2(Math.sin(a) * 0.42 * (1 - 0.55 * u ** 2.2) + 0.0005, -0.42 * Math.cos(a) + (u > 0.5 ? (u - 0.5) ** 1.6 * 1.05 : 0)) }); k.place(g, new THREE.Mesh(new THREE.LatheGeometry(pts, 24), k.M(P.drop, { ...o, double: true })), 0, 0, 0, {}); k.sph(g, 0.08, P.white, -0.17, 0, 0.32, { seg: 8, sy: 1.7, emissive: P.white, ei: 0.7 }) },
  ichiban: (g, k) => { const pts = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.32 : 0.66; return [Math.cos(a) * r, Math.sin(a) * r] as const }); flat(g, k, pts, P.star, 0.14, { emissive: 0xffc93f, ei: 0.55, rough: 0.5 }); face(g, k, 0.06, 0.115, false) },
  oyasumi: (g, k) => { const o = { emissive: 0xb9bdf0, ei: 0.3, rough: 1 }; puffs(g, k, P.lilac, [[0, 0, 0.44], [-0.42, -0.08, 0.32], [0.42, -0.06, 0.34], [-0.2, 0.24, 0.3], [0.22, 0.28, 0.32], [0, -0.14, 0.38, 0.12]], o); face(g, k, 0.02, 0.45, true) },
}
export function meetModel(k: RoomKit, id: MeetId): THREE.Group {
  const g = new THREE.Group(), q = new THREE.Group(); g.add(q)
  MEET[id](q, k); k.merge(q)
  g.traverse((o) => { o.castShadow = o.receiveShadow = false; o.raycast = () => {} })
  return g
}
/** 会ったときに、ぱっとちる光の色 */
export const MEET_TINT: Record<MeetId, number> = { wata: 0xffc4db, donut: 0xffffff, kutsu: 0xbfe6f2, fusen: 0xff9d8e, shabon: 0xc9eef8, kami: 0xffffff, boushi: 0xffe0a0, watage: 0xffffff, uchiwa: 0x9fdcf0, momiji: 0xffb07a, yuki: 0xd8f3ff, amatsubu: 0xa8dcf2, ichiban: 0xffe27a, oyasumi: 0xd9daff }
/** 台の、世界の中の場所 */
export const standAt = (x = 0, y = 0, z = 0) => new THREE.Vector3(KITE.x + x, y, KITE.z + z)
