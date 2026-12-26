import * as THREE from 'three'
import type { RoomKit } from './roomPieces'
import { FRIEND_FLAGS } from './outside'

/**
 * お店の前に立つ、友だちの小さな旗（だれの旗を出すかは club/friendFlags.ts）。
 * 開いた旗 = いま、本物のお店にいる / まいてある旗 = 今日、来る。旗には、呼び名の頭文字。
 * だれも来ていなければ、何も立っていない（足元の丸太も出さない）
 */
export type FriendFlag = { id: string; initial: string; color: number; open: boolean }

const P = { wood: 0xdcbf95, woodD: 0xb08d63, woodDD: 0x8a6a48, mustard: 0xe0b04a, cream: 0xfff8ea, ink: 0x3b2f2a }
const W = 0.44, H = 0.33, POLE = 1.15
/** 立つときに、ぽんと出てくる秒 */
const GROW = 0.45

/** 旗の布の絵: 色の地に、クリーム色のふちと頭文字 */
function clothTexture(f: FriendFlag): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 160; c.height = 120
  const g = c.getContext('2d')
  if (g) {
    g.fillStyle = `#${f.color.toString(16).padStart(6, '0')}`; g.fillRect(0, 0, 160, 120)
    g.strokeStyle = '#fff8ea'; g.lineWidth = 5; g.setLineDash([12, 8]); g.strokeRect(10, 10, 140, 100)
    g.fillStyle = '#fff8ea'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.font = 'bold 80px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif'
    g.fillText(f.initial, 80, 65)
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

type Up = { flag: FriendFlag; g: THREE.Group; cloth: THREE.Group | null; popAt: number; own: { dispose(): void }[] }

export class FriendFlags {
  readonly root = new THREE.Group()
  private ups: Up[] = []
  private k: RoomKit
  constructor(k: RoomKit) { this.k = k }

  /** 立っている旗 */
  get list(): readonly FriendFlag[] { return this.ups.map((u) => u.flag) }

  /** 旗を立てかえる。pop: あとから立った旗は、ぽんと出る。変わったら true */
  set(flags: readonly FriendFlag[], pop: boolean, t: number): boolean {
    const next = flags.slice(0, FRIEND_FLAGS.x.length)
    const same = (a: FriendFlag, b: FriendFlag) => a.id === b.id && a.open === b.open && a.initial === b.initial && a.color === b.color
    if (next.length === this.ups.length && next.every((f, i) => same(f, this.ups[i].flag))) return false
    const was = this.ups
    this.ups = next.map((f, i) => {
      const old = was.find((u) => same(u.flag, f))
      const u = old ?? this.build(f, pop ? t : -1)
      u.g.position.set(FRIEND_FLAGS.x[i], 0, FRIEND_FLAGS.z)
      return u
    })
    for (const u of was) if (!this.ups.includes(u)) {
      this.root.remove(u.g); u.own.forEach((o) => o.dispose())
      u.g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose() })
    }
    return true
  }

  private build(f: FriendFlag, popAt: number): Up {
    const k = this.k, g = new THREE.Group(), own: Up['own'] = []
    g.rotation.y = FRIEND_FLAGS.face; this.root.add(g)
    // 足元の、輪切りの丸太
    k.cyl(g, 0.105, 0.115, 0.1, P.wood, 0, 0.05, 0, { seg: 12 }); k.cyl(g, 0.115, 0.118, 0.07, P.woodD, 0, 0.035, 0, { seg: 12 })
    k.cyl(g, 0.016, 0.02, POLE, P.woodDD, 0, POLE / 2, 0, { seg: 7 })
    k.sph(g, 0.036, P.mustard, 0, POLE + 0.015, 0, { seg: 8 })
    if (!f.open) {
      // まいてある旗と、むすんだリボン
      k.cyl(g, 0.042, 0.05, H, f.color, 0.012, POLE - 0.05 - H / 2, 0, { seg: 9 })
      k.cyl(g, 0.053, 0.053, 0.035, P.cream, 0.012, POLE - 0.1 - H / 2, 0, { seg: 9 })
      for (const s of [-1, 1]) k.sph(g, 0.034, P.cream, 0.012 + s * 0.034, POLE - 0.1 - H / 2, 0.052, { seg: 7, sy: 0.62, sz: 0.4, rz: s * 0.5 })
    }
    k.merge(g)
    // 指で押しやすいように、見えない大きめの当たり
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.56, POLE + 0.1, 0.34), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    hit.position.set(0.16, (POLE + 0.1) / 2, 0); g.add(hit); own.push(hit.material)
    let cloth: THREE.Group | null = null
    if (f.open) {
      cloth = new THREE.Group(); cloth.position.set(0.012, POLE - 0.05 - H / 2, 0); g.add(cloth)
      const tex = clothTexture(f), geo = new THREE.PlaneGeometry(W, H), mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })
      own.push(tex, geo, mat)
      // 表と裏（裏からも、字がさかさまにならないように 2 枚）
      for (const ry of [0, Math.PI]) k.place(cloth, new THREE.Mesh(geo, mat), W / 2, 0, ry ? -0.002 : 0.002, { ry })
    }
    if (popAt >= 0) g.scale.setScalar(0.01)
    return { flag: f, g, cloth, popAt, own }
  }

  /** 1 コマ進める。動いているものがあれば true（旗は風でゆれる） */
  step(t: number, still: boolean): boolean {
    let moving = false
    this.ups.forEach((u, i) => {
      if (u.popAt >= 0) {
        const a = still ? 1 : (t - u.popAt) / GROW
        if (a >= 1) { u.popAt = -1; u.g.scale.setScalar(1) } else u.g.scale.setScalar(Math.max(0.01, 1 + 2.7 * (a - 1) ** 3 + 1.7 * (a - 1) ** 2))
        moving = true
      }
      if (u.cloth && !still) { u.cloth.rotation.y = Math.sin(t * 1.7 + i * 1.1) * 0.2 - 0.12; moving = true }
    })
    return moving
  }
}
