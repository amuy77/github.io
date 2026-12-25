import * as THREE from 'three'
import type { RoomKit } from './roomPieces'
import { BEDS_MAX, CROPS, type CropId, type CropStage } from '../farm'
import { FARM, bedAt } from './outside'

/**
 * はたけの 3D（決まりは features/home/farm.ts、場所は outside.ts の FARM）。
 * 木の枠のうねが 8 つ（まだひらいていないうねは、土だけの平らなところ）。野菜の形は、野菜と育ちぐあいごとに 1 つだけ作って、うねどうしで使いまわす。
 * できた野菜は、畑の画面の間、小さくゆれて「とれるよ」と分かる
 */
const P = {
  soil: 0x7a5a43, soilL: 0x9a7a5e, wood: 0xdcbf95, woodD: 0xb08d63, trunk: 0xa77b56, cream: 0xfff4dd, white: 0xffffff, ink: 0x3b2f2a,
  leaf: 0x5aa469, leafD: 0x458a57, leafL: 0x86c07a, carrot: 0xf0894a, carrotD: 0xd9702f, pepper: 0x3f9a4d, cuke: 0x4d8f4a, tomato: 0xd94a38,
  berry: 0xe2504a, corn: 0xf3cf55, husk: 0x9ccb7c, silk: 0xc98f4e, imo: 0x8e4a72, imoD: 0x73395c, radish: 0xfbf7ee, yellow: 0xf6d84c,
}
/** うねの土の高さ */
export const BED_TOP = 0.15
/** とれて消えるまで・植わって大きくなるまでの秒 */
const GONE = 0.75, GROW = 0.4

type Build = (g: THREE.Group, k: RoomKit) => void
const leafy = (g: THREE.Group, k: RoomKit, x: number, z: number, n: number, len: number, up: number, color: number, wide = 0.34) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + x * 7
    const m = k.sph(g, len / 2, i % 2 ? color : P.leafL, x + Math.cos(a) * len * 0.3, len * 0.45 * up, z + Math.sin(a) * len * 0.3, { seg: 7, sx: wide, sz: 0.2 })
    m.rotation.set(Math.sin(a) * (1.1 - up * 0.55), -a + Math.PI / 2, -Math.cos(a) * (1.1 - up * 0.55))
  }
}
/** め: ふたばが 3 つ（野菜がちがっても、ほとんど同じ） */
const sprout: Build = (g, k) => {
  for (const [x, z] of [[-0.17, 0.08], [0.02, -0.12], [0.18, 0.1]]) {
    k.cyl(g, 0.01, 0.013, 0.09, P.leaf, x, 0.045, z, { seg: 5 })
    for (const s of [-1, 1]) k.sph(g, 0.042, P.leafL, x + s * 0.034, 0.1, z, { seg: 7, sy: 0.4, sz: 0.7, rz: s * 0.45 })
  }
}
/** はっぱだけの間 */
const YOUNG: Record<CropId, Build> = {
  ninjin: (g, k) => { for (const [x, z] of [[-0.18, 0.08], [0.02, -0.1], [0.19, 0.09]]) leafy(g, k, x, z, 5, 0.17, 1.3, P.leaf, 0.26) },
  piman: (g, k) => { k.cyl(g, 0.016, 0.02, 0.2, P.leafD, 0, 0.1, 0, { seg: 6 }); leafy(g, k, 0, 0, 6, 0.24, 1, P.leaf, 0.5) },
  kyuri: (g, k) => { trellis(g, k); for (const [x, y] of [[-0.14, 0.1], [0.12, 0.16], [-0.06, 0.26]]) k.sph(g, 0.07, P.leaf, x, y, 0.04, { seg: 7, sz: 0.35 }) },
  tomato: (g, k) => { k.cyl(g, 0.013, 0.013, 0.62, P.woodD, 0, 0.31, 0, { seg: 6 }); for (const y of [0.1, 0.24]) k.sph(g, 0.1, P.leaf, 0, y, 0, { seg: 7, sy: 0.6 }) },
  ichigo: (g, k) => { for (const [x, z] of [[-0.16, 0.05], [0.16, 0.05]]) leafy(g, k, x, z, 6, 0.18, 0.7, P.leaf, 0.6) },
  corn: (g, k) => { for (const x of [-0.14, 0.14]) { k.cyl(g, 0.018, 0.022, 0.34, P.leaf, x, 0.17, 0, { seg: 6 }); leafy(g, k, x, 0, 4, 0.3, 1.2, P.leafD, 0.2) } },
  imo: (g, k) => { for (const [x, z] of [[-0.18, 0.1], [0, -0.08], [0.17, 0.1]]) leafy(g, k, x, z, 4, 0.16, 0.5, P.leaf, 0.7) },
  daikon: (g, k) => { for (const x of [-0.15, 0.15]) leafy(g, k, x, 0, 6, 0.22, 1.1, P.leaf, 0.3) },
}
/** きゅうりのつるを、のぼらせる網 */
const trellis = (g: THREE.Group, k: RoomKit) => {
  for (const x of [-0.26, 0.26]) k.cyl(g, 0.014, 0.014, 0.66, P.woodD, x, 0.33, -0.02, { seg: 6 })
  for (const y of [0.24, 0.44, 0.64]) k.cyl(g, 0.009, 0.009, 0.54, P.woodD, 0, y, -0.02, { seg: 5, rz: Math.PI / 2 })
}
const READY: Record<CropId, Build> = {
  // 土から、だいだい色の頭が出ている
  ninjin: (g, k) => { for (const [x, z] of [[-0.18, 0.08], [0.02, -0.1], [0.19, 0.09]]) { k.sph(g, 0.066, P.carrot, x, 0.03, z, { seg: 10, sy: 0.95 }); leafy(g, k, x, z, 7, 0.27, 1.35, P.leaf, 0.24) } },
  piman: (g, k) => {
    k.cyl(g, 0.02, 0.026, 0.34, P.leafD, 0, 0.17, 0, { seg: 6 })
    for (const [x, y, z] of [[-0.13, 0.32, -0.04], [0.14, 0.34, -0.06], [0, 0.44, -0.08]]) k.sph(g, 0.12, P.leafL, x, y, z, { seg: 8, sy: 0.62 })
    for (const [x, y, z] of [[-0.17, 0.2, 0.1], [0.03, 0.26, 0.15], [0.18, 0.18, 0.08]]) { k.sph(g, 0.075, P.pepper, x, y, z, { seg: 10, sy: 1.25 }); k.cyl(g, 0.012, 0.012, 0.05, P.leafD, x, y + 0.1, z, { seg: 5 }) }
  },
  kyuri: (g, k) => {
    trellis(g, k)
    for (const [x, y] of [[-0.2, 0.58], [0.06, 0.62], [0.21, 0.44], [-0.08, 0.36], [0.16, 0.16], [-0.2, 0.18]]) k.sph(g, 0.085, P.leafL, x, y, -0.01, { seg: 7, sz: 0.35 })
    for (const [x, y, rz] of [[-0.13, 0.4, 0.1], [0.04, 0.3, -0.08], [0.2, 0.3, 0.05]]) k.sph(g, 0.045, P.cuke, x, y, 0.07, { seg: 9, sy: 3, rz })
    k.sph(g, 0.035, P.yellow, -0.02, 0.52, 0.06, { seg: 7, sz: 0.5 })
  },
  tomato: (g, k) => {
    k.cyl(g, 0.014, 0.014, 0.78, P.woodD, 0, 0.39, -0.03, { seg: 6 })
    for (const [x, y, z] of [[-0.1, 0.22, -0.04], [0.11, 0.36, -0.05], [-0.06, 0.52, -0.04], [0.04, 0.66, -0.03]]) k.sph(g, 0.115, P.leaf, x, y, z, { seg: 8, sy: 0.6 })
    for (const [x, y, z] of [[-0.14, 0.16, 0.1], [0.13, 0.22, 0.12], [-0.05, 0.36, 0.13], [0.12, 0.48, 0.09]]) { k.sph(g, 0.075, P.tomato, x, y, z, { seg: 11, sy: 0.9 }); k.sph(g, 0.03, P.leafD, x, y + 0.062, z, { seg: 6, sy: 0.4 }) }
  },
  ichigo: (g, k) => {
    for (const [x, z] of [[-0.17, -0.06], [0.16, -0.05]]) leafy(g, k, x, z, 7, 0.21, 0.8, P.leafD, 0.6)
    for (const [x, z] of [[-0.23, 0.16], [-0.07, 0.2], [0.1, 0.18], [0.25, 0.15]]) { k.sph(g, 0.056, P.berry, x, 0.055, z, { seg: 9, sy: 1.15 }); k.sph(g, 0.04, P.leaf, x, 0.112, z, { seg: 6, sy: 0.3 }) }
    for (const [x, z] of [[0.02, 0.02], [-0.02, -0.18]]) { k.sph(g, 0.04, P.white, x, 0.2, z, { seg: 7, sy: 0.4 }); k.sph(g, 0.017, P.yellow, x, 0.218, z, { seg: 6 }) }
  },
  corn: (g, k) => {
    for (const [x, h] of [[-0.15, 0.68], [0.15, 0.61]]) {
      k.cyl(g, 0.02, 0.027, h, P.leaf, x, h / 2, 0, { seg: 6 })
      for (const [y, s] of [[0.14, 1], [0.29, -1], [0.44, 1]]) { const m = k.sph(g, 0.17, P.leafD, x + s * 0.1, y + 0.06, 0, { seg: 7, sy: 0.22, sz: 0.24 }); m.rotation.z = s * 0.55 }
      k.sph(g, 0.055, P.corn, x + 0.01, h * 0.56, 0.075, { seg: 10, sy: 2.1 }); k.sph(g, 0.058, P.husk, x + 0.01, h * 0.47, 0.066, { seg: 8, sy: 1.5 })
      k.cyl(g, 0.02, 0.008, 0.06, P.silk, x + 0.01, h * 0.56 + 0.135, 0.08, { seg: 5 })
      for (const a of [-0.35, 0, 0.35]) k.cyl(g, 0.006, 0.006, 0.12, P.silk, x + a * 0.12, h + 0.05, 0, { seg: 4, rz: -a })
    }
  },
  imo: (g, k) => {
    for (const [x, z] of [[-0.2, -0.1], [0, -0.14], [0.2, -0.08], [-0.1, 0.02], [0.1, 0.03]]) leafy(g, k, x, z, 5, 0.17, 0.6, P.leaf, 0.75)
    for (const [x, z, ry] of [[-0.17, 0.18, 0.5], [0.05, 0.21, -0.2], [0.23, 0.16, -0.7]]) { k.sph(g, 0.058, P.imo, x, 0.03, z, { seg: 10, sx: 1.8, ry }) }
  },
  daikon: (g, k) => { for (const [x, z] of [[-0.16, 0.02], [0.16, 0.04]]) { k.cyl(g, 0.074, 0.08, 0.13, P.radish, x, 0.06, z, { seg: 12 }); k.sph(g, 0.074, 0xdcebc4, x, 0.125, z, { seg: 11, sy: 0.55 }); leafy(g, k, x, z, 8, 0.32, 1.15, P.leaf, 0.3) } },
}

interface Bed { g: THREE.Group; plant: THREE.Group | null; crop: CropId | null; stage: CropStage | 0; goneAt: number; popAt: number }
export interface FarmLook { crop: CropId; stage: CropStage }

export class FarmField {
  /** 畑のまん中が原点（タップではずむとき、まん中を軸にするため） */
  readonly root = new THREE.Group()
  readonly sign = new THREE.Group()
  /** 土の高さの、見えない板（どのうねを押したかを、まっすぐ決める） */
  readonly pad: THREE.Mesh
  private beds: Bed[] = []
  private shapes = new Map<string, THREE.Group>()
  private open = 0
  private k: RoomKit

  constructor(k: RoomKit) {
    this.k = k
    const w = FARM.cols * FARM.w, d = FARM.rows * FARM.d, cx = FARM.x0 + w / 2, cz = FARM.z0 + d / 2
    const off = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; return m }
    this.root.position.set(cx, 0, cz)
    // たがやした土と、四すみのくい
    const land = new THREE.Group(); this.root.add(land)
    off(k.box(land, w + 0.22, 0.03, d + 0.22, P.soilL, 0, 0.004, 0, { rough: 1 }))
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(land, 0.035, 0.045, 0.24, P.woodD, sx * (w / 2 + 0.12), 0.12, sz * (d / 2 + 0.12), { seg: 6 })
    k.merge(land)
    this.pad = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.24, d + 0.24), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    this.pad.rotation.x = -Math.PI / 2; this.pad.position.y = BED_TOP; this.pad.castShadow = false; this.root.add(this.pad)
    // うね: 木の枠と、こんもりした土
    for (let i = 0; i < BEDS_MAX; i++) {
      const [x, z] = bedAt(i), g = new THREE.Group(), frame = new THREE.Group(), bw = FARM.w - 0.1, bd = FARM.d - 0.12
      g.position.set(x - cx, 0, z - cz); g.visible = false; this.root.add(g); g.add(frame)
      for (const s of [-1, 1]) { k.box(frame, bw, 0.13, 0.035, P.wood, 0, 0.065, (s * bd) / 2, {}); k.box(frame, 0.035, 0.13, bd, P.wood, (s * bw) / 2, 0.065, 0, {}) }
      off(k.box(frame, bw - 0.03, 0.12, bd - 0.03, P.soil, 0, 0.06, 0, { rough: 1 }))
      for (const s of [-1, 0, 1]) off(k.sph(frame, 0.11, P.soil, s * 0.19, 0.115, 0, { seg: 8, sy: 0.36, sz: 2.4, rough: 1 }))
      k.merge(frame)
      this.beds.push({ g, plant: null, crop: null, stage: 0, goneAt: -1, popAt: -1 })
    }
    // 立て札: にんじんのしるし
    const s = this.sign; s.position.set(FARM.sign[0], 0, FARM.sign[1]); s.rotation.y = 0.3
    k.cyl(s, 0.04, 0.05, 0.8, P.trunk, 0, 0.4, 0, { seg: 7 })
    k.box(s, 0.6, 0.44, 0.055, P.wood, 0, 0.8, 0.045); k.box(s, 0.52, 0.36, 0.02, P.cream, 0, 0.8, 0.078)
    off(k.place(s, new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.23, 10), k.M(P.carrot)), 0, 0.765, 0.095, { rx: Math.PI, sz: 0.25 }))
    for (const a of [-0.5, 0, 0.5]) off(k.sph(s, 0.05, a ? P.leaf : P.leafL, a * 0.11, 0.92, 0.095, { seg: 7, sx: 0.5, sy: 1.1, sz: 0.25, rz: -a }))
    k.merge(s)
  }

  /** 野菜の形（はじめて使うときに作って、あとは使いまわす） */
  private shape(crop: CropId, stage: CropStage): THREE.Group {
    const key = stage === 1 ? 'sprout' : `${crop}:${stage}`
    let g = this.shapes.get(key)
    if (!g) {
      g = new THREE.Group()
      ;(stage === 1 ? sprout : stage === 2 ? YOUNG[crop] : READY[crop])(g, this.k)
      this.k.merge(g); this.shapes.set(key, g)
    }
    return g.clone()
  }

  /** うねの並びを映す（null = 土だけ。長さ = ひらいているうねの数）。pop: 新しく植わった・ふえたところは、ぽんと現れる。変わったら true */
  set(view: readonly (FarmLook | null)[], pop: boolean, t: number): boolean {
    let changed = false
    this.beds.forEach((b, i) => {
      const v = view[i] ?? null, on = i < view.length
      if (b.g.visible !== on) { b.g.visible = on; changed = true; b.popAt = on && pop ? t : -1 }
      if (b.goneAt >= 0 && !v) return   // とれて、はねている途中
      if (b.crop === (v?.crop ?? null) && b.stage === (v?.stage ?? 0)) return
      changed = true
      this.clear(b)
      if (!v) return
      b.crop = v.crop; b.stage = v.stage
      b.plant = this.shape(v.crop, v.stage); b.plant.position.y = BED_TOP; b.g.add(b.plant)
      if (pop) { b.popAt = t; b.plant.scale.setScalar(0.01) }
    })
    this.open = view.length
    return changed
  }
  private clear(b: Bed) { if (b.plant) b.g.remove(b.plant); b.plant = null; b.crop = null; b.stage = 0; b.goneAt = -1; b.popAt = -1; b.g.scale.setScalar(1) }
  /** とれた: はねて、消える（still: すぐ消える） */
  pick(bed: number, t: number, still: boolean) { const b = this.beds[bed]; if (!b?.plant) return; if (still) this.clear(b); else { b.goneAt = t; b.popAt = -1 } }
  /** いま見えているうねの数 */
  get size() { return this.open }
  /** うねの、画面にうつすときの点（土の上） */
  at(bed: number, out: THREE.Vector3): THREE.Vector3 { const [x, z] = bedAt(bed); return out.set(x, BED_TOP, z) }

  /** 1 コマ進める。動いているものがあれば true。sway: 畑の画面の間（できた野菜が、小さくゆれる） */
  step(t: number, sway: boolean, still: boolean): boolean {
    let moving = false
    this.beds.forEach((b, i) => {
      if (!b.plant) return
      if (b.goneAt >= 0) {
        const u = (t - b.goneAt) / GONE
        if (u >= 1) this.clear(b)
        else { b.plant.position.y = BED_TOP + Math.sin(Math.PI * Math.min(1, u * 0.9)) * 0.62; b.plant.rotation.y = u * 4; b.plant.scale.setScalar(Math.max(0.01, 1 + 0.25 * u - 1.25 * u ** 3)) }
        moving = true
        return
      }
      if (b.popAt >= 0) {
        const u = still ? 1 : (t - b.popAt) / GROW
        if (u >= 1) { b.popAt = -1; b.plant.scale.setScalar(1) } else b.plant.scale.setScalar(Math.max(0.01, 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2))
        moving = true
        return
      }
      const rock = sway && !still && b.stage === 3 ? Math.sin(t * 3.2 + i * 1.3) * 0.055 : 0
      if (b.plant.rotation.z !== rock) { b.plant.rotation.z = rock; moving = true }
    })
    return moving
  }
}

/** 形のある野菜（単体テスト用） */
export const CROP_SHAPES: readonly CropId[] = CROPS.map((c) => c.id).filter((id) => YOUNG[id] && READY[id])
