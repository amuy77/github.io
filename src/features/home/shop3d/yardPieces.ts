import * as THREE from 'three'
import { crescentShape, type RoomKit } from './roomPieces'
import { YARD_SPECS, type YardPiece } from '../yard'
import { YARD, YARD_SIGN, yardAt } from './outside'

/**
 * 原っぱに置く物の 3D（決まりは features/home/yard.ts、場所は outside.ts の YARD）。
 * 同じ物をいくつも置けるので、1 つの形を InstancedMesh で並べる（さくを 40 こ置いても、描く手間は 1 こ分とほとんど同じ）。
 * 形は、はじめて使うときに作る。木のさくは、となりのさくへ向けて横木がのびて、つながる（角も、行き止まりも）。
 * 回るはね・水・目印など、動くものは step が動かす
 */
const P = {
  wood: 0xf1ebe0, oak: 0xdcbf95, oakD: 0xb08d63, dark: 0x5e4636, trunk: 0xa77b56, sand: 0xe6d2a8, stone: 0xd9d2c4, stoneL: 0xe9e4d8, stoneD: 0xb9b0a0,
  mint: 0x9fd4c7, coral: 0xf08a6b, tomato: 0xd94a38, mustard: 0xe9b04f, cream: 0xfff4dd, sea: 0x4fa3b8, water: 0x8fd0dc,
  leaf: 0x5aa469, leafD: 0x458a57, leafL: 0x86c07a, white: 0xffffff, yellow: 0xf6d84c, brick: 0xc9775a, brickL: 0xd98f70, soil: 0x7a5a43, straw: 0xe3c67e, ink: 0x3b2f2a,
}
/** ぽんと現れる: はじめの大きさ・速さ */
const POP_FROM = 0.45, POP_SPEED = 2.2
const backOut = (x: number) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2
/** 向き（YardPiece.turn）→ rotation.y。0 = 手前（+z）を向く */
export const turnAngle = (turn: number) => (-turn * Math.PI) / 2

type Build = (g: THREE.Group) => void
/** 1 つの形（材質ごとに 1 つの InstancedMesh）。owner[i] = 何番目が、どの物か */
interface Layer { meshes: THREE.InstancedMesh[]; owner: YardPiece[] }

export class YardField {
  readonly root = new THREE.Group()
  /** 立て札（shopScene が、タップできる物にする） */
  readonly sign = new THREE.Group()
  private layers = new Map<string, Layer>()
  private list: YardPiece[] = []
  /** 現れる途中のもの（負の間は、まだ見えない） */
  private pops = new Map<string, number>()
  private grid = new THREE.Group()
  private mark = new THREE.Group()
  private markSize = 0
  /** 動くところ（置いてあるときだけ見える） */
  private live = new Map<string, THREE.Group>()
  /** 明かりの足元が、ぼんやり明るくなる（夜だけ） */
  private pool: THREE.InstancedMesh
  private night = false
  private k: RoomKit

  constructor(k: RoomKit) {
    this.k = k
    const off = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; return m }
    const w = YARD.cols, d = YARD.rows, cx = YARD.x0 + w / 2, cz = YARD.z0 + d / 2
    // 物を置けるところ: 刈りそろえた、少し明るい草（しまもよう）
    const lawn = new THREE.Group(); this.root.add(lawn)
    for (let i = 0; i < d; i++) off(k.box(lawn, w, 0.012, 1, i % 2 ? 0xb5d79a : 0xadd091, cx, 0.001, YARD.z0 + i + 0.5, { rough: 1 }))
    k.merge(lawn)
    // 四すみの小さなくい
    const pegs = new THREE.Group(); this.root.add(pegs)
    for (const sx of [0, 1]) for (const sz of [0, 1]) k.cyl(pegs, 0.035, 0.045, 0.2, P.oakD, YARD.x0 + sx * w + (sx ? 0.08 : -0.08), 0.1, YARD.z0 + sz * d + (sz ? 0.08 : -0.08), { seg: 6 })
    k.merge(pegs)
    // 立て札: 木の柱と板に、葉っぱのしるし
    const s = new THREE.Group(); this.sign.add(s); this.sign.position.set(YARD_SIGN[0], 0, YARD_SIGN[1]); this.sign.rotation.y = 0.3
    k.cyl(s, 0.045, 0.055, 0.95, P.trunk, 0, 0.475, 0, { seg: 7 })
    k.box(s, 0.82, 0.5, 0.06, P.oak, 0, 0.92, 0.05); k.box(s, 0.72, 0.4, 0.02, P.cream, 0, 0.92, 0.085)
    for (const sx of [-1, 1]) off(k.sph(s, 0.1, sx < 0 ? P.leaf : P.leafL, sx * 0.09, 0.95, 0.1, { seg: 10, sx: 1.05, sy: 0.6, sz: 0.14, rz: sx * 0.55 }))
    off(k.box(s, 0.024, 0.18, 0.016, P.leafD, 0, 0.85, 0.102))
    k.merge(s)
    // マス目（物を置く画面の間だけ）
    const line = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62, depthWrite: false })
    const bar = (lx: number, lz: number, x: number, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(lx, lz), line); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.022, z); this.grid.add(m) }
    for (let i = 0; i <= w; i++) bar(i % w ? 0.03 : 0.07, d, YARD.x0 + i, cz)
    for (let i = 0; i <= d; i++) bar(w, i % d ? 0.03 : 0.07, cx, YARD.z0 + i)
    k.merge(this.grid)
    this.grid.visible = false; this.root.add(this.grid)
    // 明かりの足元の、丸い光: まん中が明るくて、ふちで消える（光源は増やさない）
    const disc = new THREE.CircleGeometry(1.7, 24).rotateX(-Math.PI / 2), n = disc.attributes.position.count, tint = new Float32Array(n * 3); tint.fill(1, 0, 3)
    disc.setAttribute('color', new THREE.BufferAttribute(tint, 3))
    this.pool = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: 0xffb45a, vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending }), Object.keys(LAMPS).reduce((s, id) => s + YARD_SPECS[id].many, 0))
    this.pool.count = 0; this.pool.visible = false; this.root.add(this.pool)
    // えらんでいる物の、からし色のふち
    this.mark.visible = false; this.root.add(this.mark)
  }

  /** 夜: 明かりの足元を明るくする */
  setNight(on: boolean) { this.night = on; this.pool.visible = on && this.pool.count > 0 }
  /** 物を置く画面の間: マス目を出す */
  showGrid(on: boolean) { this.grid.visible = on; if (!on) this.setMark(null) }
  /** えらんでいる物の足元に、ふちを出す（null で消す） */
  setMark(p: YardPiece | null) {
    this.mark.visible = !!p
    if (!p) return
    const w = YARD_SPECS[p.id].w, [x, z] = yardAt(p.c, p.r, w)
    if (this.markSize !== w) {
      this.markSize = w
      for (const m of [...this.mark.children]) { this.mark.remove(m); (m as THREE.Mesh).geometry.dispose() }
      const mat = this.k.M(P.mustard, { emissive: P.mustard, ei: 0.35 })
      for (const s of [-1, 1]) for (const [lx, lz, px, pz] of [[w + 0.08, 0.08, 0, (s * w) / 2], [0.08, w + 0.08, (s * w) / 2, 0]] as const) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(lx, 0.05, lz), mat); m.position.set(px, 0.04, pz); this.mark.add(m)
      }
    }
    this.mark.position.set(x, 0, z)
  }

  /** 置いてある物を、この並びにする。pop: 新しい物は、ぽんと大きくなって現れる（delay 秒たってから） */
  set(list: readonly YardPiece[], pop: boolean, delay = 0): number {
    const key = (p: YardPiece) => `${p.id}@${p.c},${p.r},${p.turn}`
    const had = new Set(this.list.map(key))
    const fresh = list.filter((p) => !had.has(key(p)))
    for (const k of [...this.pops.keys()]) if (!list.some((p) => key(p) === k)) this.pops.delete(k)
    if (pop) for (const p of fresh) this.pops.set(key(p), -0.001 - delay * POP_SPEED)
    this.list = [...list]
    this.lay()
    return fresh.length
  }
  /** 1 コマ進める。dark: 暗い（夕方と夜）。動きがあれば true（appeared: いま現れた物がある） */
  step(t: number, dt: number, still: boolean): { moving: boolean; appeared: boolean } {
    let appeared = false
    if (this.pops.size) {
      for (const [k, v] of this.pops) {
        const n = v + dt * POP_SPEED
        if (v < 0 && n >= 0) appeared = true
        if (n >= 1) this.pops.delete(k); else this.pops.set(k, n)
      }
      this.lay()
    }
    if (still) return { moving: appeared || this.pops.size > 0, appeared }
    let moving = this.pops.size > 0 || appeared
    const mill = this.live.get('yard-windmill'), water = this.live.get('yard-fountain')
    if (mill?.visible) { mill.children[0].rotation.z = t * 0.7; moving = true }
    if (water?.visible) {
      water.children.forEach((m, i) => { const k = (t * 0.9 + i / water.children.length) % 1, a = i * 2.4; m.position.set(Math.cos(a) * 0.42 * k, 1.02 + 1.3 * k - 2.1 * k * k, Math.sin(a) * 0.42 * k) })
      moving = true
    }
    return { moving, appeared }
  }
  /** 光線が当たった物（置いてある物のどれか）。無ければ null */
  hit(ray: THREE.Raycaster): { piece: YardPiece; distance: number } | null {
    const meshes: THREE.Object3D[] = [], at = new Map<THREE.Object3D, Layer>()
    for (const l of this.layers.values()) for (const m of l.meshes) if (m.count) { meshes.push(m); at.set(m, l) }
    const h = ray.intersectObjects(meshes, false)[0]
    const piece = h && h.instanceId !== undefined ? at.get(h.object)?.owner[h.instanceId] : undefined
    return piece ? { piece, distance: h.distance } : null
  }

  // ---------- 並べる ----------
  private layer(id: string): Layer {
    let l = this.layers.get(id)
    if (l) return l
    const g = new THREE.Group()
    SHAPES[id]?.(this.k)(g)
    this.k.merge(g); g.updateMatrixWorld(true)
    const cap = id === 'fence-arm' ? YARD_SPECS['yard-fence'].many * 4 : id === 'fence-post' ? YARD_SPECS['yard-fence'].many : YARD_SPECS[id].many
    const parts: THREE.Mesh[] = []
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh) })
    l = { owner: [], meshes: parts.map((m) => {
      const im = new THREE.InstancedMesh(m.geometry.clone().applyMatrix4(m.matrixWorld), m.material, cap)
      m.geometry.dispose()
      im.castShadow = m.castShadow; im.receiveShadow = true; im.count = 0
      this.root.add(im)
      return im
    }) }
    this.layers.set(id, l)
    return l
  }
  private lay() {
    for (const l of this.layers.values()) { l.owner = []; for (const m of l.meshes) m.count = 0 }
    for (const g of this.live.values()) g.visible = false
    const at = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), mx = new THREE.Matrix4()
    const put = (id: string, p: YardPiece, angle: number, size: number) => {
      const l = this.layer(id), i = l.owner.length, [x, z] = yardAt(p.c, p.r, YARD_SPECS[p.id].w)
      mx.compose(at.set(x, 0, z), q.setFromAxisAngle(up, angle), sc.setScalar(size))
      l.owner.push(p)
      for (const m of l.meshes) { m.setMatrixAt(i, mx); m.count = i + 1 }
    }
    this.pool.count = 0
    const fences = new Set(this.list.filter((p) => p.id === 'yard-fence').map((p) => `${p.c},${p.r}`))
    for (const p of this.list) {
      const t = this.pops.get(`${p.id}@${p.c},${p.r},${p.turn}`)
      if (t !== undefined && t < 0) continue
      const size = t === undefined ? 1 : POP_FROM + (1 - POP_FROM) * backOut(t)
      if (p.id === 'yard-fence') {
        put('fence-post', p, 0, size)
        // となりのさくへ、横木をのばす。どこにもつながらないときは、向きに合わせて左右へ
        const dirs = ([[1, 0, 0], [0, 1, 1], [-1, 0, 2], [0, -1, 3]] as const).filter(([dc, dr]) => fences.has(`${p.c + dc},${p.r + dr}`)).map(([, , d]) => d)
        for (const d of dirs.length ? dirs : p.turn % 2 ? [1, 3] : [0, 2]) put('fence-arm', p, turnAngle(d), size)
        continue
      }
      put(p.id, p, turnAngle(p.turn), size)
      if (LAMPS[p.id]) {
        const [x, z] = yardAt(p.c, p.r, YARD_SPECS[p.id].w)
        this.pool.setMatrixAt(this.pool.count++, mx.compose(at.set(x, 0.05, z), q.identity(), sc.setScalar(LAMPS[p.id] * size)))
      }
      const make = LIVE[p.id]
      if (make) {
        let g = this.live.get(p.id)
        if (!g) { g = new THREE.Group(); make(this.k)(g); this.root.add(g); this.live.set(p.id, g) }
        const [x, z] = yardAt(p.c, p.r, YARD_SPECS[p.id].w)
        g.visible = true; g.position.set(x, 0, z); g.rotation.y = turnAngle(p.turn); g.scale.setScalar(size)
      }
    }
    this.pool.visible = this.night && this.pool.count > 0; this.pool.instanceMatrix.needsUpdate = true; this.pool.computeBoundingSphere()
    for (const l of this.layers.values()) for (const m of l.meshes) if (m.count) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere() }
  }
}

// ---------- 形（足元が 0。正面は +z） ----------
type Shape = (k: RoomKit) => Build
const soft = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; return m }
const cone = (k: RoomKit, g: THREE.Object3D, r: number, h: number, seg: number, color: number, x: number, y: number, z: number, o: Parameters<RoomKit['place']>[5] = {}) => k.place(g, new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), k.M(color)), x, y, z, o)
/** ハイビスカスの花（5 まいの花びらと、黄色いしべ）。手前の上を向く */
const flower = (k: RoomKit, g: THREE.Object3D, x: number, y: number, z: number, r: number, color: number) => {
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; soft(k.sph(g, r * 0.62, color, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.55, z, { seg: 7, sz: 0.35 })) }
  soft(k.sph(g, r * 0.26, P.yellow, x, y, z + r * 0.34, { seg: 6 }))
}
/** 夜に足元を照らす物と、光の大きさ */
const LAMPS: Record<string, number> = { 'yard-lantern': 1, 'yard-moonlamp': 1.35 }
const SHAPES: Record<string, Shape> = {
  'yard-hibiscus': (k) => (g) => {
    soft(k.cyl(g, 0.33, 0.36, 0.05, P.soil, 0, 0.025, 0, { seg: 12 }))
    k.sph(g, 0.31, P.leafD, 0, 0.36, -0.03, { seg: 9, sy: 0.95 }); k.sph(g, 0.2, P.leaf, 0.2, 0.3, 0.12, { seg: 8 }); k.sph(g, 0.2, P.leaf, -0.2, 0.26, 0.1, { seg: 8 })
    flower(k, g, 0.02, 0.5, 0.25, 0.15, P.tomato); flower(k, g, -0.24, 0.34, 0.27, 0.12, P.coral); flower(k, g, 0.27, 0.32, 0.29, 0.12, P.tomato)
  },
  'yard-himawari': (k) => (g) => {
    soft(k.cyl(g, 0.24, 0.27, 0.05, P.soil, 0, 0.025, 0, { seg: 10 }))
    for (const [x, z, h, s] of [[0, 0, 1.18, 1], [-0.24, 0.12, 0.86, 0.78], [0.24, 0.1, 0.72, 0.7]] as const) {
      k.cyl(g, 0.025, 0.032, h, P.leafD, x, h / 2, z, { seg: 6 })
      for (const sx of [-1, 1]) soft(k.sph(g, 0.13 * s, P.leaf, x + sx * 0.12 * s, h * 0.45 + sx * 0.05, z, { seg: 7, sy: 0.35, rz: sx * 0.4 }))
      const head = new THREE.Group(); head.position.set(x, h, z + 0.03); head.rotation.x = 0.25; g.add(head)
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; soft(k.sph(head, 0.07 * s, P.yellow, Math.cos(a) * 0.19 * s, Math.sin(a) * 0.19 * s, 0, { seg: 6, sz: 0.35 })) }
      k.cyl(head, 0.15 * s, 0.15 * s, 0.06, P.dark, 0, 0, 0.01, { seg: 14, rx: Math.PI / 2 })
    }
  },
  'fence-post': (k) => (g) => { k.cyl(g, 0.06, 0.065, 0.66, P.wood, 0, 0.33, 0, { seg: 8 }); k.sph(g, 0.065, P.wood, 0, 0.67, 0, { seg: 8 }) },
  'fence-arm': (k) => (g) => {
    for (const y of [0.26, 0.5]) k.box(g, 0.5, 0.075, 0.045, P.wood, 0.25, y, 0)
    k.box(g, 0.1, 0.58, 0.05, P.wood, 0.34, 0.31, 0)
  },
  'yard-stone': (k) => (g) => {
    soft(k.cyl(g, 0.36, 0.39, 0.05, P.stone, 0, 0.026, 0, { seg: 10, sx: 1.08 })); soft(k.cyl(g, 0.29, 0.29, 0.01, P.stoneL, -0.02, 0.054, -0.02, { seg: 10 }))
    soft(k.cyl(g, 0.09, 0.1, 0.04, P.stoneD, 0.4, 0.022, 0.38, { seg: 7 }))
  },
  'yard-brick': (k) => (g) => {
    soft(k.box(g, 1, 0.022, 1, P.sand, 0, 0.013, 0))
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      const w = r % 2 ? [0.22, 0.46, 0.22][c] : [0.47, 0.47, 0][c], x = r % 2 ? [-0.375, 0, 0.375][c] : [-0.25, 0.25, 0][c]
      if (w) soft(k.box(g, w, 0.03, 0.21, (r + c) % 3 ? P.brick : P.brickL, x, 0.03, -0.375 + r * 0.25))
    }
  },
  'yard-hyuganatsu': (k) => (g) => {
    soft(k.cyl(g, 0.3, 0.33, 0.05, P.soil, 0, 0.025, 0, { seg: 12 }))
    k.cyl(g, 0.05, 0.07, 0.6, P.trunk, 0, 0.3, 0, { seg: 7 })
    k.sph(g, 0.4, P.leafD, 0, 0.92, 0, { seg: 9 }); k.sph(g, 0.27, P.leaf, 0.22, 1.08, 0.08, { seg: 8 }); k.sph(g, 0.26, P.leaf, -0.24, 0.84, 0.1, { seg: 8 })
    for (const [x, y, z] of [[0.05, 0.96, 0.38], [-0.26, 1.04, 0.27], [0.33, 0.86, 0.24], [-0.36, 0.76, 0.14], [0.16, 0.7, 0.3], [0.02, 1.27, 0.2], [-0.12, 0.86, -0.38], [0.3, 1.02, -0.22]]) k.sph(g, 0.085, P.yellow, x, y, z, { seg: 8 })
  },
  'yard-palm': (k) => (g) => {
    let x = 0
    for (let i = 0; i < 7; i++) { x += 0.014 * i; k.cyl(g, 0.09 - i * 0.005, 0.11 - i * 0.005, 0.28, i % 2 ? P.trunk : P.oakD, x, 0.13 + i * 0.26, 0, { seg: 8, rz: -0.05 * i }) }
    const top = 1.86
    for (let i = 0; i < 8; i++) {
      // 葉: 中心から外へ、のびてたれる 2 枚つなぎ
      const a = (i / 8) * Math.PI * 2, leaf = new THREE.Group(); leaf.position.set(x, top, 0); leaf.rotation.y = a; g.add(leaf)
      k.sph(leaf, 0.3, i % 2 ? P.leaf : P.leafL, 0.26, 0.09, 0, { seg: 8, sy: 0.12, sz: 0.4, rz: 0.24 }); k.sph(leaf, 0.27, i % 2 ? P.leafD : P.leaf, 0.66, -0.02, 0, { seg: 8, sy: 0.12, sz: 0.36, rz: -0.65 })
    }
    for (let i = 0; i < 3; i++) k.sph(g, 0.07, P.dark, x + Math.cos(i * 2.1) * 0.1, top - 0.09, Math.sin(i * 2.1) * 0.1, { seg: 7 })
  },
  'yard-bench': (k) => (g) => {
    for (const z of [-0.12, 0.02, 0.16]) k.box(g, 0.88, 0.045, 0.12, P.oak, 0, 0.36, z)
    for (const y of [0.56, 0.72]) k.box(g, 0.88, 0.11, 0.04, P.oak, 0, y, -0.22, { rx: -0.12 })
    for (const sx of [-1, 1]) { k.box(g, 0.06, 0.36, 0.38, P.wood, sx * 0.36, 0.18, 0.01); k.box(g, 0.06, 0.5, 0.05, P.wood, sx * 0.36, 0.55, -0.24, { rx: -0.12 }) }
  },
  'yard-lantern': (k) => (g) => {
    k.cyl(g, 0.17, 0.2, 0.1, P.stoneD, 0, 0.05, 0, { seg: 8 })
    k.box(g, 0.32, 0.035, 0.32, P.dark, 0, 0.12, 0)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(g, 0.03, 0.34, 0.03, P.dark, sx * 0.13, 0.3, sz * 0.13)
    soft(k.place(g, new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.27, 0.2), k.glow), 0, 0.28, 0, {}))
    cone(k, g, 0.27, 0.16, 4, P.dark, 0, 0.55, 0, { ry: Math.PI / 4 }); soft(k.cyl(g, 0.025, 0.025, 0.07, P.mustard, 0, 0.65, 0, { seg: 6 }))
  },
  'yard-pond': (k) => (g) => {
    soft(k.cyl(g, 0.82, 0.82, 0.03, P.water, 0, 0.03, 0, { seg: 22, sx: 1.04 })); soft(k.cyl(g, 0.52, 0.52, 0.004, P.sea, 0.05, 0.047, -0.05, { seg: 18 }))
    for (let i = 0; i < 13; i++) { const a = (i / 13) * Math.PI * 2, r = 0.13 + (i % 3) * 0.02; k.sph(g, r, i % 2 ? P.stone : P.stoneD, Math.cos(a) * 0.86, 0.05, Math.sin(a) * 0.83, { seg: 7, sy: 0.65, ry: a }) }
    for (const [x, z, r] of [[-0.36, 0.22, 0.17], [-0.1, 0.42, 0.12], [0.4, -0.28, 0.15]] as const) soft(k.cyl(g, r, r, 0.012, P.leafL, x, 0.056, z, { seg: 12 }))
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; soft(k.sph(g, 0.06, 0xf6b9c4, -0.36 + Math.cos(a) * 0.05, 0.1, 0.22 + Math.sin(a) * 0.05, { seg: 6 })) }
    for (const [x, h] of [[0.62, 0.62], [0.7, 0.48], [0.54, 0.42]] as const) { soft(k.cyl(g, 0.012, 0.016, h, P.leafD, x, h / 2, -0.55, { seg: 5 })); soft(k.cyl(g, 0.032, 0.032, 0.13, P.trunk, x, h, -0.55, { seg: 7 })) }
  },
  'yard-picnic': (k) => (g) => {
    for (let i = 0; i < 4; i++) k.box(g, 1.5, 0.05, 0.17, P.oak, 0, 0.64, -0.285 + i * 0.19)
    for (const sz of [-1, 1]) for (const dz of [-0.075, 0.075]) k.box(g, 1.5, 0.045, 0.13, P.oak, 0, 0.36, sz * 0.66 + dz)
    for (const sx of [-1, 1]) { k.box(g, 0.07, 0.07, 1.46, P.wood, sx * 0.5, 0.31, 0); for (const sz of [-1, 1]) k.box(g, 0.07, 0.74, 0.08, P.wood, sx * 0.5, 0.33, sz * 0.3, { rx: sz * -0.5 }) }
    // テーブルの上: 布とおやつ
    soft(k.box(g, 0.5, 0.012, 0.78, P.coral, 0, 0.672, 0)); for (const z of [-0.2, 0.2]) soft(k.box(g, 0.5, 0.004, 0.08, P.white, 0, 0.68, z))
    k.cyl(g, 0.15, 0.12, 0.05, P.white, 0, 0.705, 0.02, { seg: 14 }); for (const [x, z] of [[-0.05, 0], [0.05, 0.02], [0, 0.07]]) soft(k.sph(g, 0.05, P.mustard, x, 0.75, z + 0.02, { seg: 7 }))
    k.cyl(g, 0.055, 0.045, 0.12, P.mint, 0.42, 0.725, -0.12, { seg: 10 })
  },
  'yard-tent': (k) => (g) => {
    // 三角のテント: 4 面を、しま（ミントと白）で。手前に入口
    const h = 1.75, b = 0.86, n = 5
    const tri = (pts: number[][], mat: THREE.Material) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(pts.flatMap(() => [0, 0]), 2))
      geo.setIndex(pts.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]); geo.computeVertexNormals(); k.place(g, new THREE.Mesh(geo, mat), 0, 0, 0, {})
    }
    for (let f = 0; f < 4; f++) for (let i = 0; i < n; i++) {
      if (f === 0 && i === 2) continue   // 入口
      const a = -b + (2 * b * i) / n, c = -b + (2 * b * (i + 1)) / n, an = (f * Math.PI) / 2, at = (x: number, z: number) => [x * Math.cos(an) + z * Math.sin(an), 0, -x * Math.sin(an) + z * Math.cos(an)]
      tri([at(a, b), at(c, b), [0, h, 0]], k.M(i % 2 ? P.white : P.mint, { double: true }))
    }
    // 入口の中のくらがり・めくれた布・中のクッション
    tri([[-0.17, 0.004, b - 0.05], [0.17, 0.004, b - 0.05], [0, h * 0.94, 0.02]], k.M(0x7fb0a4, { double: true }))
    k.cyl(g, 0.016, 0.016, 0.34, P.oakD, 0, h + 0.08, 0, { seg: 5 }); soft(k.box(g, 0.24, 0.14, 0.012, P.coral, 0.13, h + 0.18, 0))
    soft(k.cyl(g, 0.33, 0.35, 0.05, P.mustard, 0.02, 0.025, b + 0.02, { seg: 14, sz: 0.5 }))
  },
  'yard-windmill': (k) => (g) => {
    k.cyl(g, 0.72, 0.78, 0.16, P.stoneD, 0, 0.08, 0, { seg: 12 })
    k.cyl(g, 0.4, 0.62, 1.9, P.cream, 0, 1.1, 0, { seg: 10 }); k.cyl(g, 0.5, 0.5, 0.07, P.oakD, 0, 2.06, 0, { seg: 10 })
    cone(k, g, 0.54, 0.58, 10, P.coral, 0, 2.38, 0)
    k.box(g, 0.34, 0.6, 0.06, P.oakD, 0, 0.45, 0.6, { rx: -0.11 }); soft(k.sph(g, 0.025, P.mustard, 0.1, 0.45, 0.65, { seg: 6 }))
    for (const y of [1.15]) soft(k.place(g, new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.04), k.glow), 0, y, 0.52, { rx: -0.11 }))
    k.cyl(g, 0.05, 0.05, 0.36, P.dark, 0, 1.86, 0.5, { seg: 8, rx: Math.PI / 2 })
  },
  'yard-fountain': (k) => (g) => {
    k.cyl(g, 0.86, 0.9, 0.3, P.stoneL, 0, 0.15, 0, { seg: 18 }); soft(k.cyl(g, 0.72, 0.72, 0.02, P.water, 0, 0.305, 0, { seg: 18 }))
    k.cyl(g, 0.1, 0.15, 0.5, P.stone, 0, 0.5, 0, { seg: 10 }); k.cyl(g, 0.42, 0.18, 0.16, P.stoneL, 0, 0.78, 0, { seg: 16 }); soft(k.cyl(g, 0.36, 0.36, 0.02, P.water, 0, 0.87, 0, { seg: 16 }))
    k.cyl(g, 0.05, 0.07, 0.18, P.stone, 0, 0.94, 0, { seg: 8 })
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; soft(k.cyl(g, 0.018, 0.03, 0.48, P.water, Math.cos(a) * 0.42, 0.56, Math.sin(a) * 0.42, { seg: 6 })) }
  },
  'yard-moonlamp': (k) => (g) => {
    k.cyl(g, 0.18, 0.21, 0.08, P.dark, 0, 0.04, 0, { seg: 12 }); k.cyl(g, 0.026, 0.035, 0.98, P.dark, 0, 0.52, 0, { seg: 8 })
    const geo = new THREE.ExtrudeGeometry(crescentShape(0.32), { depth: 0.09, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }); geo.translate(0, 0, -0.045)
    soft(k.place(g, new THREE.Mesh(geo, k.glow), 0.05, 1.28, 0, { rz: 0.45 }))
    soft(k.sph(g, 0.05, P.mustard, 0.14, 1.3, 0.02, { seg: 8 }))
  },
  'yard-kinoko': (k) => (g) => {
    k.cyl(g, 0.15, 0.2, 0.24, P.cream, 0, 0.12, 0, { seg: 12 })
    k.sph(g, 0.36, P.tomato, 0, 0.2, 0, { seg: 16, sy: 0.42 }); soft(k.cyl(g, 0.3, 0.2, 0.05, P.cream, 0, 0.19, 0, { seg: 14 }))
    for (const [a, r, s] of [[0.4, 0.24, 0.06], [1.7, 0.27, 0.05], [2.9, 0.22, 0.065], [4.1, 0.27, 0.05], [5.2, 0.24, 0.06]] as const) soft(k.sph(g, s, P.white, Math.cos(a) * r, 0.2 + 0.15 * Math.sqrt(Math.max(0, 1 - (r / 0.36) ** 2)), Math.sin(a) * r, { seg: 8, sy: 0.4 }))
  },
  'yard-kakashi': (k) => (g) => {
    // LuRu ににせた、わらのかかし（ヤシの葉のかみ・ねこの耳・青いオーバーオール）
    k.cyl(g, 0.035, 0.045, 1.0, P.trunk, 0, 0.5, 0, { seg: 7 }); k.cyl(g, 0.028, 0.028, 1.0, P.trunk, 0, 0.78, 0, { seg: 7, rz: Math.PI / 2 })
    k.cyl(g, 0.15, 0.2, 0.42, P.sea, 0, 0.62, 0, { seg: 10 }); for (const sx of [-1, 1]) { k.box(g, 0.05, 0.2, 0.03, P.sea, sx * 0.08, 0.86, 0.13); k.cyl(g, 0.075, 0.075, 0.3, P.white, sx * 0.27, 0.78, 0, { seg: 8, rz: Math.PI / 2 }) }
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) soft(cone(k, g, 0.03, 0.15, 5, P.straw, sx * (0.46 + i * 0.01), 0.75 + i * 0.03, (i - 1) * 0.05, { rz: sx * 1.7 }))
    for (let i = 0; i < 6; i++) soft(cone(k, g, 0.03, 0.16, 5, P.straw, Math.cos(i) * 0.11, 0.38, Math.sin(i) * 0.11, { rx: Math.PI }))
    k.sph(g, 0.24, P.straw, 0, 1.12, 0, { seg: 12, sy: 0.92 })
    for (const sx of [-1, 1]) { cone(k, g, 0.085, 0.17, 4, P.straw, sx * 0.15, 1.33, 0, { rz: -sx * 0.3 }); soft(k.sph(g, 0.03, P.ink, sx * 0.09, 1.13, 0.215, { seg: 7 })); soft(k.sph(g, 0.035, P.coral, sx * 0.15, 1.05, 0.19, { seg: 6, sy: 0.7, sz: 0.4 })) }
    soft(k.sph(g, 0.022, P.dark, 0, 1.08, 0.235, { seg: 6 }))
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, leaf = new THREE.Group(); leaf.position.set(0, 1.34, 0); leaf.rotation.y = a; g.add(leaf); k.sph(leaf, 0.15, i % 2 ? P.leaf : P.leafL, 0.14, 0.03, 0, { seg: 7, sy: 0.16, sz: 0.42, rz: -0.35 }) }
  },
}
/** 動くところ（1 つしか置けない物だけ。置いた物といっしょに動く・まわる） */
const LIVE: Record<string, Shape> = {
  'yard-windmill': (k) => (g) => {
    const hub = new THREE.Group(); hub.position.set(0, 1.86, 0.68); g.add(hub)
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group(); arm.rotation.z = (i / 4) * Math.PI * 2; hub.add(arm)
      k.box(arm, 0.045, 0.98, 0.035, P.oakD, 0, 0.5, 0); k.box(arm, 0.24, 0.72, 0.018, i % 2 ? P.white : P.mint, 0.12, 0.6, 0.004)
    }
    k.sph(hub, 0.085, P.mustard, 0, 0, 0.03, { seg: 10 })
    k.merge(hub)
  },
  'yard-fountain': (k) => (g) => { for (let i = 0; i < 12; i++) soft(k.sph(g, 0.045, P.water, 0, 1.02, 0, { seg: 6 })) },
}
/** 形のある物の id（置ける物が増えたのに、形が無い、とならないように確かめる） */
export const YARD_SHAPES: ReadonlySet<string> = new Set([...Object.keys(SHAPES).filter((k) => k.startsWith('yard-')), 'yard-fence'])
