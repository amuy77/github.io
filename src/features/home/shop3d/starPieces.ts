import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { crescentShape, type RoomKit } from './roomPieces'
import { STARTENT } from './outside'
import { BLANK, MAX_LINES, SKY_H, SKY_W, STARS, endsOf, skyStars, type Draw } from '../stars'

/**
 * 星のテントの 3D（遊びの決まりは ../stars.ts、場所は outside.ts の STARTENT）: うしろが貝がらの形のテントに、少し上を向いた、暗い星の板。
 * 板の中は、昼でも星空。星・線・えんぴつの丸は、いつも光って見えるように、光の当たり方で色が変わらない材質で描く
 */
const P = {
  cloth: 0x4b5a94, clothL: 0x7f8fc4, cream: 0xfff1d6, mustard: 0xefc978, mustardD: 0xd9a441, coral: 0xf08a6b, wood: 0xb98a5a, woodL: 0xd9b487, mat: 0x5e9c97, matL: 0xf3e4c3,
}
/** 板の、うしろへの倒れぐあい（カメラが、まっすぐ見るくらい） */
export const TILT = 0.42
/** テントの口の、よこ半分と高さ（板にそって）。形は、四角と丸のあいだ */
const A = 1.8, B = 2.76, N = 4.2
/** 板の下のはしの高さ（板にそって）と、星 1 めもりの大きさ */
const FOOT = 0.34, UNIT = 0.0295
const arch = (f: number, a: number, b: number): [number, number] => {
  const c = Math.cos(f), s = Math.sin(f)
  return [Math.sign(c) * Math.abs(c) ** (2 / N) * a, Math.abs(s) ** (2 / N) * b]
}
/** 星の場所（板の上の、下のまん中から） */
const spotOf = (x: number, y: number): [number, number] => [(x - SKY_W / 2) * UNIT, FOOT + 0.1 + (SKY_H - y) * UNIT]

/** 星の光（まん中が明るくて、まわりがぼんやり。十字に少しのびる） */
function starTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d')
  if (x) {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.42)'); g.addColorStop(0.6, 'rgba(255,255,255,0.1)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g; x.fillRect(0, 0, 64, 64)
    for (const [w, h] of [[2.6, 31], [31, 2.6]]) { x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.ellipse(32, 32, w, h, 0, 0, Math.PI * 2); x.fill() }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
/** 板の絵: 夜の空・小さな星・下に、島の影（おかと、ヤシの木） */
function boardTexture(): THREE.Texture {
  const W = 768, H = 580, c = document.createElement('canvas'); c.width = W; c.height = H
  const x = c.getContext('2d')
  if (x) {
    const g = x.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#111a40'); g.addColorStop(0.55, '#24346f'); g.addColorStop(0.86, '#4c5796'); g.addColorStop(1, '#6f6fa6')
    x.fillStyle = g; x.fillRect(0, 0, W, H)
    let a = 7
    const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647 }
    for (let i = 0; i < 150; i++) { const s = r() < 0.2 ? 1.5 : 0.9; x.fillStyle = `rgba(214,224,255,${(0.1 + r() * 0.24).toFixed(2)})`; x.beginPath(); x.arc(r() * W, r() * H * 0.86, s, 0, 7); x.fill() }
    x.fillStyle = '#18204a'
    x.beginPath(); x.moveTo(0, H); x.lineTo(0, H - 34); x.bezierCurveTo(W * 0.14, H - 66, W * 0.26, H - 50, W * 0.4, H - 26); x.bezierCurveTo(W * 0.56, H - 8, W * 0.66, H - 58, W * 0.82, H - 54); x.bezierCurveTo(W * 0.92, H - 50, W * 0.96, H - 34, W, H - 30); x.lineTo(W, H); x.fill()
    // ヤシの木の影
    for (const [px, py, k] of [[W * 0.2, H - 52, 1], [W * 0.245, H - 48, 0.72], [W * 0.84, H - 50, 0.86]]) {
      x.save(); x.translate(px, py); x.scale(k, k); x.strokeStyle = x.fillStyle = '#18204a'; x.lineCap = 'round'
      x.lineWidth = 5; x.beginPath(); x.moveTo(0, 8); x.quadraticCurveTo(-5, -24, 5, -46); x.stroke()
      x.lineWidth = 5; for (const [ex, ey] of [[-27, -40], [-20, -62], [8, -70], [30, -58], [33, -38]]) { x.beginPath(); x.moveTo(5, -46); x.quadraticCurveTo((5 + ex) / 2, Math.min(-46, ey) - 9, ex, ey + 6); x.stroke() }
      x.restore()
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}
/** うしろの幕: 口のふちから、うしろの地面の 1 点へすぼまる、貝がらのようなすじ。which = 0 / 1 で、色ちがいのすじを交ごに */
function shell(which: 0 | 1, depth: number): THREE.BufferGeometry {
  const GORES = 11, U = 6, V = 9, pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let g = which; g < GORES; g += 2) {
    const at = pos.length / 3
    for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
      const f = ((g + i / U) / GORES) * Math.PI, s = (j / V) * (Math.PI / 2), k = Math.cos(s) ** 0.62, puff = 1 + 0.035 * Math.sin((i / U) * Math.PI) * Math.sin(s * 2)
      const [x, y] = arch(f, A, B * Math.cos(TILT))
      pos.push(x * k * puff, y * k * puff, -Math.tan(TILT) * y * k - depth * Math.sin(s)); uv.push(i / U, j / V)
    }
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = at + i * (V + 1) + j, b = a + V + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals()
  return geo
}

const LINE = new THREE.Color(0xffe7ae), BAND = new THREE.Color(0x9fb2e8), USED = new THREE.Color(0xffe3a0), FREE = [new THREE.Color(0xc4d2ff), new THREE.Color(0xe6ecff), new THREE.Color(0xffffff)]
const SIZE = [0.15, 0.19, 0.25]
export class StarTent {
  /** 押すと始まるもの: テント・敷きもの・クッション */
  readonly root = new THREE.Group()
  /** 板（下のまん中が原点。+y が、板にそって上） */
  private board = new THREE.Group()
  private stars: THREE.InstancedMesh
  private lines: THREE.InstancedMesh
  private ring: THREE.Mesh
  private k = 0
  private draw: Draw = BLANK
  private key = ''
  private on = false
  /** のびていく線（線 → 0〜1） */
  private grow = new Map<string, number>()
  /** できあがりの、光（1 → 0） */
  private shine = 0
  /** なぞっている指の場所（板の上） */
  private finger: [number, number] | null = null
  private dirty = true
  private m = new THREE.Matrix4()
  private c = new THREE.Color()
  constructor(k: RoomKit) {
    const { root, board } = this, S = new THREE.Group()
    root.add(S, board)
    board.rotation.x = -TILT
    // うしろの幕と、口のふち
    for (const w of [0, 1] as const) k.place(S, new THREE.Mesh(shell(w, 1.2), k.M(w ? P.clothL : P.cloth, { rough: 0.9, double: true })), 0, 0, 0, {})
    const rim = new THREE.Group(); S.add(rim); rim.rotation.x = -TILT
    const edge = Array.from({ length: 49 }, (_, i) => { const [x, y] = arch((i / 48) * Math.PI, A, B); return new THREE.Vector3(x, y, 0) })
    k.place(rim, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge), 72, 0.06, 8), k.M(P.cream, { rough: 0.8 })), 0, 0, 0.02, {})
    // 板の下の、木の台
    k.box(rim, A * 2 - 0.1, FOOT + 0.02, 0.1, P.woodL, 0, FOOT / 2, 0.02, { rough: 0.75 }); k.box(rim, A * 2 - 0.02, 0.05, 0.16, P.wood, 0, FOOT + 0.02, 0.04, { rough: 0.75 })
    // 上のふちの、小さなはた。間に、暗くなると灯る電球
    const flag = () => { const s = new THREE.Shape(); s.moveTo(-0.1, 0); s.lineTo(0.1, 0); s.lineTo(0, -0.19); s.closePath(); return mergeVertices(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false })) }
    for (let i = 0; i < 11; i++) {
      const [x, y] = arch(Math.PI * (0.2 + 0.06 * i), A - 0.04, B - 0.05), m = k.place(rim, new THREE.Mesh(flag(), k.M([P.mustard, P.cream, P.coral][i % 3], { rough: 0.8 })), x, y, 0.07, {})
      m.rotation.z = (x / A) * -0.35; m.castShadow = false
      if (i < 10) { const [bx, by] = arch(Math.PI * (0.23 + 0.06 * i), A - 0.02, B - 0.03), b = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), k.glow); b.position.set(bx, by - 0.02, 0.1); rim.add(b) }
    }
    // てっぺんの三日月（LaRa のしるし）
    const moon = k.place(rim, new THREE.Mesh(mergeVertices(new THREE.ExtrudeGeometry(crescentShape(0.2), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 14 })), k.M(P.mustardD, { rough: 0.45 })), 0, B + 0.24, -0.02, {})
    moon.rotation.z = -0.5
    // 両わきの、しばったカーテン
    const bunch = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 14)
    for (const s of [-1, 1]) {
      k.place(rim, new THREE.Mesh(bunch([[0.02, 0], [0.25, 0.02], [0.2, 0.4], [0.09, 0.86], [0.17, 1.2], [0.2, 1.62], [0.13, 2.12], [0.02, 2.3]]), k.M(P.cream, { rough: 0.9 })), s * (A - 0.04), 0.02, 0.1, { sz: 0.55 })
      const tie = k.place(rim, new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 16), k.M(P.mustardD, { rough: 0.7 })), s * (A - 0.04), 0.88, 0.1, { sy: 0.62 }); tie.rotation.x = Math.PI / 2
    }
    // 敷きものと、クッション 2 つ（LaRa と、となりの子）
    const mz = STARTENT.seat[1] - STARTENT.z
    k.cyl(S, 1.18, 1.18, 0.022, P.mat, 0, 0.011, mz, { seg: 40, sz: 0.62, rough: 1 }).castShadow = false; k.cyl(S, 1.02, 1.02, 0.024, P.matL, 0, 0.014, mz, { seg: 40, sz: 0.58, rough: 1 }).castShadow = false
    for (const [at, color] of [[STARTENT.seat, P.mustardD], [STARTENT.mate, P.coral]] as const) k.sph(S, 0.31, color, at[0] - STARTENT.x, 0.085, at[1] - STARTENT.z, { sy: 0.3, seg: 20, rough: 0.9 })
    k.merge(S)
    // 星の板
    const shape = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const [x, y] = arch((i / 40) * Math.PI, A - 0.05, B - 0.05); if (i) shape.lineTo(x, y); else shape.moveTo(x, y) }
    const face = new THREE.ShapeGeometry(shape), pos = face.getAttribute('position'), uv = face.getAttribute('uv') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (A * 2) + 0.5, (pos.getY(i) - FOOT) / (B - FOOT))
    board.add(new THREE.Mesh(face, new THREE.MeshBasicMaterial({ map: boardTexture(), toneMapped: false })))
    const quad = new THREE.PlaneGeometry(1, 1)
    this.lines = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }), MAX_LINES + 1)
    this.stars = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ map: starTexture(), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), STARS)
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.122, 32), new THREE.MeshBasicMaterial({ color: P.mustard, transparent: true, depthWrite: false, toneMapped: false }))
    this.lines.position.z = 0.012; this.stars.position.z = 0.02; this.ring.position.z = 0.016
    this.lines.renderOrder = 1; this.ring.renderOrder = 2; this.stars.renderOrder = 3
    for (const o of [this.lines, this.stars, this.ring]) { o.frustumCulled = false; o.raycast = () => {}; board.add(o) }
    this.ring.visible = false
    this.paint(0, true)
  }
  /** 板に出す空と線。遊んでいる間に増えた線は、すっとのびる。変わっていれば true */
  set(k: number, d: Draw): boolean {
    const key = `${k}/${d.lines.join('')}/${d.pen}`
    if (key === this.key) return false
    if (this.on && k === this.k) for (const l of d.lines) if (!this.draw.lines.includes(l)) this.grow.set(l, 0)
    for (const l of [...this.grow.keys()]) if (!d.lines.includes(l)) this.grow.delete(l)
    this.key = key; this.k = k; this.draw = d; this.dirty = true
    return true
  }
  setOn(on: boolean) { this.on = on; this.finger = null; this.shine = 0; this.grow.clear(); this.dirty = true }
  /** できあがり: 線と星が、ふわっと光る */
  cheer() { this.shine = 1; this.dirty = true }
  /** なぞっている指（null = はなした） */
  setFinger(at: [number, number] | null) { this.finger = at; this.dirty = true }
  /** 板の上の、どこか（板の外でもよい。うしろからなら null） */
  planeAt(ray: THREE.Ray): [number, number] | null {
    const o = this.board.worldToLocal(ray.origin.clone()), d = ray.direction.clone().transformDirection(this.board.matrixWorld.clone().invert())
    if (o.z <= 0 || d.z >= 0) return null
    const k = -o.z / d.z
    return [o.x + d.x * k, o.y + d.y * k]
  }
  /** 星 i の、世界の中の場所 */
  worldAt(i: number, out = new THREE.Vector3()) { const s = skyStars(this.k)[i], [x, y] = spotOf(s.x, s.y); return this.board.localToWorld(out.set(x, y, 0.02)) }
  /** 板の四すみと、てっぺん（カメラを合わせるため） */
  corners(): THREE.Vector3[] { return [[-A, 0.1], [A, 0.1], [-A + 0.1, B - 0.3], [A - 0.1, B - 0.3], [0, B + 0.1]].map(([x, y]) => this.board.localToWorld(new THREE.Vector3(x, y, 0))) }
  /** 描き直しがいれば true */
  step(t: number, dt: number, still: boolean): boolean {
    for (const [l, k] of this.grow) { if (k >= 1 || still) this.grow.delete(l); else this.grow.set(l, Math.min(1, k + dt * 6)); this.dirty = true }
    if (this.shine > 0) { this.shine = Math.max(0, this.shine - dt * 0.5); this.dirty = true }
    const live = this.on && !still
    if (!this.dirty && !live) return false
    this.paint(t, !live); this.dirty = false
    return true
  }
  private paint(t: number, still: boolean) {
    const all = skyStars(this.k), { lines, pen } = this.draw, used = new Set(lines.flatMap((l) => endsOf(l))), shine = Math.sin(this.shine * Math.PI) * 0.8
    all.forEach((s, i) => {
      const [x, y] = spotOf(s.x, s.y), lit = used.has(i) || i === pen, tw = still ? 1 : 0.92 + 0.12 * Math.sin(t * (1.3 + (i % 5) * 0.35) + i * 2.1)
      const size = (SIZE[s.size - 1] + (lit ? 0.09 : 0)) * tw * (lit ? 1 + shine * 0.7 : 1)
      this.stars.setMatrixAt(i, this.m.makeScale(size, size, 1).setPosition(x, y, 0))
      this.stars.setColorAt(i, this.c.copy(lit ? USED : FREE[s.size - 1]).multiplyScalar(lit ? 1 : 0.72 + s.size * 0.09))
    })
    this.stars.instanceMatrix.needsUpdate = true; if (this.stars.instanceColor) this.stars.instanceColor.needsUpdate = true
    let n = 0
    const put = (a: [number, number], b: [number, number], w: number, c: THREE.Color) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
      if (len < 0.001) return
      const ux = dx / len, uy = dy / len
      this.m.set(dx, -uy * w, 0, (a[0] + b[0]) / 2, dy, ux * w, 0, (a[1] + b[1]) / 2, 0, 0, 1, 0, 0, 0, 0, 1)
      this.lines.setMatrixAt(n, this.m); this.lines.setColorAt(n++, c)
    }
    for (const l of lines) {
      const [i, j] = endsOf(l), k = this.grow.get(l) ?? 1
      // いま、えんぴつのある星へ向かって、のびる
      const [f, g] = j === pen ? [i, j] : [j, i], a = spotOf(all[f].x, all[f].y), b = spotOf(all[g].x, all[g].y)
      put(a, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], 0.026 * (1 + shine), LINE)
    }
    if (this.finger && pen !== null) put(spotOf(all[pen].x, all[pen].y), this.finger, 0.02, BAND)
    this.lines.count = n; this.lines.instanceMatrix.needsUpdate = true; if (this.lines.instanceColor) this.lines.instanceColor.needsUpdate = true
    this.ring.visible = this.on && pen !== null
    if (pen !== null) { const [x, y] = spotOf(all[pen].x, all[pen].y); this.ring.position.setX(x).setY(y); this.ring.scale.setScalar(still ? 1 : 1 + 0.09 * Math.sin(t * 5)) }
  }
  /** 確認用 */
  debug() { return { k: this.k, lines: [...this.draw.lines], pen: this.draw.pen, finger: !!this.finger } }
}
