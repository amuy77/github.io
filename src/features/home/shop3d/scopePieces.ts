import * as THREE from 'three'
import type { RoomKit } from './roomPieces'
import { THINGS, type ThingId } from '../scope'
import { LOOKOUT } from './outside'

/**
 * ぼうえんきょうで見えるものの 3D（決まりは features/home/scope.ts）。のぞいている間だけ、奥の海の上か空に、1 つだけ出す。
 * 形は、横向き（鼻先や船首が +x）・手前が +z で作って、いつもカメラの方を向ける。大きさは、レンズの 3 分の 1 くらい（よこ 3〜7）。
 * 動くところは step で動かす（動きを減らす設定では、いちばんよく見える姿で止まる）
 */
/** カメラからの距離（霧が少しだけかかる、遠くに見えるところ） */
export const SCOPE_DIST = 36
const SEA_Y = -0.05
const P = {
  white: 0xffffff, cream: 0xfff4dd, ink: 0x3b2f2a, coral: 0xf08a6b, mustard: 0xe9b04f, mint: 0x9fd4c7, mintD: 0x6fb0a1, wood: 0xdcbf95, woodD: 0xb08d63,
  whale: 0x5b86ad, whaleD: 0x4a7299, dolphin: 0x86a9c4, dolphinL: 0xe6eff4, foam: 0xf3fbfb, wave: 0x79c3cd, waveD: 0x5fb0c0, rock: 0x9a8f83, rockD: 0x7f756b,
  shell: 0x8a7a4a, shellD: 0x6f6139, skin: 0xa9b27a, fly: 0x6d9cc4, navy: 0x3c5a7d, red: 0xd9604c, steel: 0xc9ced1, person: 0xf0c7a4, hair: 0x5e4636,
}
/** 光るもの（窓・電球・灯台・月）。昼間でも白っぽく見える */
const LIT = { emissive: 0xffd58a, ei: 1.5 }

/** 1 つ分: g = 形、mid = レンズのまん中に来てほしい高さ、step = 動き（秒） */
/** 白いものは、少しだけ自分でも光らせる（奥の海を見る向きは日かげの側なので、そのままだと灰色に見える） */
const PALE = new Set<number>([P.white, P.cream, P.foam, P.dolphinL])
type Opt = Parameters<RoomKit['sph']>[6]
const pale = (color: number, o?: Opt): Opt => (PALE.has(color) && !o?.emissive ? { emissive: color, ei: 0.3, ...o } : o)
const bright = (k: RoomKit): RoomKit => ({
  ...k,
  M: (c, o) => k.M(c, pale(c, o)),
  box: (g, w, h, d, c, x, y, z, o) => k.box(g, w, h, d, c, x, y, z, pale(c, o)),
  cyl: (g, a, b, h, c, x, y, z, o) => k.cyl(g, a, b, h, c, x, y, z, pale(c, o)),
  sph: (g, r, c, x, y, z, o) => k.sph(g, r, c, x, y, z, pale(c, o)),
})
/** 足し算で光る、まわりへ消えていく形（点ごとの明るさ 0〜1 を、at が決める） */
const shine = (geo: THREE.BufferGeometry, color: number, at: (x: number, y: number) => number, opacity = 1) => {
  const c = new THREE.Color(color), p = geo.attributes.position, col: number[] = []
  for (let i = 0; i < p.count; i++) { const a = at(p.getX(i), p.getY(i)); col.push(c.r * a, c.g * a, c.b * a) }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }))
  m.userData.shine = true; return m
}
/** 光が消えていく形（0 = まん中 → 1 = ふち）。画面の明るさは 2.2 乗で効くので、その分も入れて、ふちがくっきり見えないように */
const fade = (d: number) => Math.max(0, 1 - d) ** 3.2
const halo = (r: number, color: number, a: number) => shine(new THREE.RingGeometry(0, r, 32, 10), color, (x, y) => fade(Math.hypot(x, y) / r) * a)
interface Made { mid: number; step?: (t: number) => void }
type Build = (g: THREE.Group, k: RoomKit) => Made
const part = (g: THREE.Object3D, x = 0, y = 0, z = 0) => { const n = new THREE.Group(); n.position.set(x, y, z); g.add(n); return n }
/** 水しぶき・白い波（海の面に、ひらたく） */
const foam = (g: THREE.Object3D, k: RoomKit, pts: readonly (readonly [number, number, number])[]) => {
  for (const [x, z, r] of pts) k.sph(g, r, P.foam, x, SEA_Y + 0.02, z, { seg: 8, sy: 0.28 })
}
/** 三角の布（ほ・はた） */
const tri = (g: THREE.Object3D, k: RoomKit, color: number, pts: readonly [number, number][], z = 0) => {
  const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath()
  return k.place(g, new THREE.Mesh(new THREE.ShapeGeometry(s), k.M(color, { double: true })), 0, 0, z, {})
}
/** 船の体（上から見て、船首がとがっている） */
const hull = (g: THREE.Object3D, k: RoomKit, len: number, h: number, w: number, color: number, y = 0) => {
  const s = new THREE.Shape()
  s.moveTo(-len / 2 + 0.12, 0); s.lineTo(-len / 2, h); s.lineTo(len / 2, h); s.quadraticCurveTo(len / 2 - 0.12, h * 0.4, len / 2 - 0.5, 0); s.closePath()
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }), k.M(color))
  return k.place(g, m, 0, y, -w / 2, {})
}
/** 鳥（からだ・くちばし・羽 2 まい）。羽は flap で動かす */
const bird = (g: THREE.Object3D, k: RoomKit, body: number, wing: number, s = 1) => {
  const b = part(g); b.scale.setScalar(s)
  k.sph(b, 0.2, body, 0, 0, 0, { seg: 8, sx: 1.7, sy: 0.8, sz: 0.8 }); k.sph(b, 0.11, body, 0.34, 0.06, 0, { seg: 7 })
  k.cyl(b, 0.005, 0.04, 0.14, P.mustard, 0.48, 0.05, 0, { seg: 5, rz: -Math.PI / 2 })
  const wings = [-1, 1].map((sz) => { const w = part(b, 0, 0.06, sz * 0.1); k.sph(w, 0.36, wing, 0, 0, sz * 0.34, { seg: 7, sx: 0.42, sy: 0.12, sz: 1 }); return w })
  return { b, flap: (a: number) => { wings[0].rotation.x = a; wings[1].rotation.x = -a } }
}
const still = (list: THREE.Object3D[], k: RoomKit, g: THREE.Object3D) => k.merge(g, (o) => list.includes(o))

const BUILD: Record<ThingId, Build> = {
  // くじら: まるい背中・尾びれ・しおふき
  kujira: (g, k) => {
    const body = part(g)
    k.sph(body, 1.5, P.whale, 0, 0.05, 0, { seg: 20, sx: 1.7, sy: 0.82, sz: 0.95 })
    k.sph(body, 1.38, P.dolphinL, 0.35, -0.22, 0.12, { seg: 16, sx: 1.62, sy: 0.7, sz: 0.95 })
    k.sph(body, 0.075, P.ink, 1.72, 0.42, 1.02, { seg: 8 })
    k.sph(body, 0.5, P.whaleD, 0.3, 0.05, 1.42, { seg: 8, sx: 1.2, sy: 0.22, sz: 0.6, rx: 0.5 })
    const tail = part(body, -2.35, 0.1, 0)
    k.sph(tail, 0.5, P.whale, -0.45, 0.4, 0, { seg: 10, sx: 1.7, sy: 0.62, sz: 0.7, rz: -0.85 })
    for (const sz of [-1, 1]) k.sph(tail, 0.52, P.whaleD, -0.95, 1.12, sz * 0.38, { seg: 8, sx: 0.55, sy: 0.24, sz: 1.15, rz: -0.6, ry: sz * 0.55 })
    foam(g, k, [[2.5, 0.3, 0.45], [-2.6, 0.3, 0.42], [1.4, 1.35, 0.4], [-1.2, 1.35, 0.42], [0.2, 1.5, 0.36]])
    const spout = part(g, 0.75, 1.2, 0)
    const drops = Array.from({ length: 9 }, (_, i) => { const s = i < 3 ? 0 : i % 2 ? 1 : -1; return { m: k.sph(spout, 0.17, 0xe4f6fb, 0, 0, 0, { seg: 10, emissive: 0xbfe9f5, ei: 0.55 }), s, i } })
    k.merge(tail); still([tail], k, body); still([body, spout], k, g)
    return { mid: 1.1, step: (t) => {
      body.position.y = Math.sin(t * 0.9) * 0.1; body.rotation.z = Math.sin(t * 0.9 + 0.6) * 0.025; tail.rotation.z = Math.sin(t * 1.3) * 0.16
      // しおは、ふいて、少しおいて、またふく
      const c = (t % 5.2) / 5.2, up = c < 0.62 ? Math.sin((c / 0.62) * Math.PI) : 0
      spout.visible = up > 0.03; spout.position.y = 1.2 + body.position.y
      for (const d of drops) {
        const h = d.i < 3 ? 0.35 + d.i * 0.42 : 1.42 - Math.floor((d.i - 3) / 2) * 0.24, w = d.i < 3 ? 0 : 0.3 + Math.floor((d.i - 3) / 2) * 0.28
        d.m.position.set(d.s * w * up, h * up, 0); d.m.scale.setScalar(Math.max(0.01, up) * (d.i < 3 ? 0.8 : 1.1))
      }
    } }
  },
  // イルカ: 2 とうが、じゅんばんに、海からとび出す
  iruka: (g, k) => {
    const R = 1.9, make = (s: number) => {
      const a = part(g), b = part(a, 0, R, 0); b.scale.setScalar(s)
      k.sph(b, 0.62, P.dolphin, 0, 0, 0, { seg: 14, sx: 2.05, sy: 0.72, sz: 0.68 }); k.sph(b, 0.54, P.dolphinL, 0.1, -0.12, 0.06, { seg: 12, sx: 1.9, sy: 0.6, sz: 0.68 })
      k.sph(b, 0.2, P.dolphin, 1.34, -0.06, 0, { seg: 8, sx: 1.5, sy: 0.55, sz: 0.6 }); k.sph(b, 0.045, P.ink, 0.98, 0.08, 0.3, { seg: 6 })
      k.sph(b, 0.3, P.dolphin, -0.12, 0.46, 0, { seg: 8, sx: 0.8, sy: 1, sz: 0.2, rz: 0.5 }); k.sph(b, 0.28, P.dolphin, 0.42, -0.3, 0.36, { seg: 7, sx: 0.55, sy: 1, sz: 0.22, rz: 0.7 })
      for (const sz of [-1, 1]) k.sph(b, 0.3, P.dolphin, -1.4, 0.02, sz * 0.22, { seg: 7, sx: 0.6, sy: 0.2, sz: 1.1, ry: sz * 0.5 })
      k.merge(b); return a
    }
    const two = [make(1), make(0.86)], rings = part(g)
    two[0].position.set(-0.7, -1.1, 0); two[1].position.set(0.9, -1.2, -0.9)
    foam(rings, k, [[-2.3, 0.1, 0.34], [-1.95, 0.4, 0.26], [1, 0.1, 0.34], [2.4, -0.7, 0.3], [2.75, -0.5, 0.22]])
    k.merge(rings); g.scale.setScalar(1.3)
    return { mid: 1.1, step: (t) => two.forEach((a, i) => { const c = ((t + i * 0.5) % 3.4) / 3.4; a.rotation.z = c < 0.62 ? 1.7 - (c / 0.62) * 3.4 : Math.PI; a.visible = c < 0.62 }) }
  },
  // さかなとりの船: はたをなびかせて、カモメがついてくる
  gyosen: (g, k) => {
    const boat = part(g)
    hull(boat, k, 4.6, 0.85, 1.2, P.white, -0.15); k.box(boat, 4.3, 0.12, 1.24, P.navy, 0, 0.5, 0)
    k.box(boat, 1.2, 0.85, 0.9, P.white, -0.9, 1.1, 0); k.box(boat, 1.36, 0.1, 1.06, P.navy, -0.9, 1.56, 0); k.box(boat, 0.8, 0.3, 0.92, 0x8fc4d6, -0.75, 1.2, 0.01)
    k.cyl(boat, 0.035, 0.045, 1.9, P.woodD, 0.55, 1.55, 0, { seg: 6 }); k.cyl(boat, 0.03, 0.03, 1.5, P.woodD, 1.1, 1.25, 0, { seg: 6, rz: -0.9 })
    const flags = [P.red, P.mustard, P.mint].map((c, i) => { const f = part(boat, 0.55, 2.35 - i * 0.42, 0.02); tri(f, k, c, [[0, 0.18], [0.75, 0], [0, -0.18]]); return f })
    k.box(boat, 0.5, 0.26, 0.6, P.mustard, 1.35, 0.8, 0.1)
    foam(g, k, [[2.5, 0.3, 0.36], [2.1, 0.75, 0.3], [-2.7, 0.2, 0.42], [-3.2, 0.4, 0.3]])
    const gulls = [0, 1, 2].map((i) => ({ ...bird(g, k, P.white, P.steel, 0.95), i }))
    still(flags, k, boat); still([boat, ...gulls.map((x) => x.b)], k, g)
    return { mid: 1.35, step: (t) => {
      boat.position.y = Math.sin(t * 1.4) * 0.09; boat.rotation.z = Math.sin(t * 1.1) * 0.035
      flags.forEach((f, i) => { f.rotation.y = Math.sin(t * 4 + i) * 0.35 })
      for (const x of gulls) { const a = t * 0.6 + x.i * 2.1; x.b.position.set(-0.6 + Math.cos(a) * 2.1, 2.5 + x.i * 0.35 + Math.sin(t * 1.3 + x.i) * 0.14, Math.sin(a) * 0.9); x.b.rotation.y = a + Math.PI / 2 + (Math.sin(a) > 0 ? Math.PI : Math.PI); x.flap(Math.sin(t * 7 + x.i * 2) * 0.5) }
    } }
  },
  // ヨット: 白い大きなほと、だいだいの小さなほ
  yotto: (g, k) => {
    const b = part(g)
    hull(b, k, 3.4, 0.6, 0.9, P.white, -0.12); k.box(b, 3.3, 0.1, 0.94, P.coral, 0, 0.36, 0); k.box(b, 1.1, 0.24, 0.6, P.cream, -0.2, 0.6, 0)
    k.cyl(b, 0.035, 0.05, 4, P.woodD, 0.25, 2.4, 0, { seg: 8 }); k.cyl(b, 0.025, 0.025, 1.7, P.woodD, -0.6, 0.86, 0, { seg: 6, rz: Math.PI / 2 })
    tri(b, k, P.white, [[0.16, 0.95], [0.16, 4.2], [-1.5, 0.95]]); tri(b, k, P.coral, [[0.4, 0.85], [0.4, 3.5], [1.55, 0.7]])
    k.box(b, 0.9, 0.09, 0.02, P.mint, -0.38, 1.75, 0.02); tri(b, k, P.mustard, [[0.25, 4.62], [0.25, 4.36], [-0.25, 4.49]])
    foam(g, k, [[1.9, 0.3, 0.3], [1.5, 0.6, 0.24], [-2, 0.2, 0.32]])
    k.merge(b); still([b], k, g)
    return { mid: 2.1, step: (t) => { b.rotation.z = 0.06 + Math.sin(t * 1.1) * 0.05; b.position.y = Math.sin(t * 1.5) * 0.07; b.position.x = Math.sin(t * 0.25) * 0.5 } }
  },
  // サーファー: 大きななみの前を、すべっていく
  surfer: (g, k) => {
    const wave = part(g), man = part(g)
    k.sph(wave, 1.5, P.wave, -0.2, -0.1, -0.7, { seg: 18, sx: 2.5, sy: 1.15, sz: 0.55 }); k.sph(wave, 1.3, P.waveD, 0.3, -0.25, -0.4, { seg: 16, sx: 2.5, sy: 0.9, sz: 0.5 })
    for (let i = 0; i < 9; i++) k.sph(wave, 0.24 + (i % 3) * 0.05, P.foam, -3 + i * 0.62, 0.55 + Math.sin(((i + 0.8) / 9) * Math.PI) * 1.08, -0.62, { seg: 8 })
    foam(wave, k, [[-3.2, 0.2, 0.5], [-2.4, 0.5, 0.4], [3, 0.3, 0.45], [2.2, 0.6, 0.34]])
    k.sph(man, 0.95, P.mustard, 0, 0, 0, { seg: 12, sx: 1, sy: 0.07, sz: 0.26 }); k.box(man, 1.5, 0.02, 0.05, P.coral, 0, 0.07, 0)
    for (const [x, r] of [[-0.24, 0.35], [0.26, -0.3]] as const) k.cyl(man, 0.08, 0.075, 0.5, P.navy, x, 0.32, 0, { seg: 8, rz: r })
    k.sph(man, 0.24, P.coral, -0.02, 0.78, 0, { seg: 10, sy: 1.25, rz: -0.25 })
    for (const s of [-1, 1]) k.cyl(man, 0.055, 0.05, 0.56, P.person, s * 0.38, 0.92, 0, { seg: 7, rz: s * -1.25 })
    k.sph(man, 0.19, P.person, 0.1, 1.26, 0, { seg: 10 }); k.sph(man, 0.2, P.hair, 0.06, 1.32, -0.03, { seg: 10, sy: 0.85 })
    k.merge(wave); k.merge(man); man.scale.setScalar(1.15)
    return { mid: 0.95, step: (t) => { const s = Math.sin(t * 0.7); man.position.set(s * 1.5, 0.42 + Math.cos(t * 1.4) * 0.12, 0.35); man.rotation.z = Math.cos(t * 0.7) * -0.12; wave.position.y = Math.sin(t * 1.1) * 0.06 } }
  },
  // 気きゅう: しましまの大きなふうせんと、かご
  kikyu: (g, k) => {
    const b = part(g), N = 10
    for (let i = 0; i < N; i++) k.place(b, new THREE.Mesh(new THREE.SphereGeometry(1.5, 4, 16, (i / N) * Math.PI * 2, (Math.PI * 2) / N), k.M([P.coral, P.cream, P.mustard, P.cream, P.mint][i % 5])), 0, 1.1, 0, { sy: 1.12 })
    k.cyl(b, 0.72, 0.3, 0.75, P.coral, 0, -0.62, 0, { seg: 16 }); k.cyl(b, 0.3, 0.26, 0.42, P.woodD, 0, -1.72, 0, { seg: 10 }); k.cyl(b, 0.34, 0.34, 0.08, P.wood, 0, -1.5, 0, { seg: 10 })
    for (const a of [0.8, 2.4, 3.9, 5.5]) k.cyl(b, 0.015, 0.015, 0.62, P.ink, Math.cos(a) * 0.27, -1.22, Math.sin(a) * 0.27, { seg: 4 })
    k.merge(b)
    return { mid: 0.1, step: (t) => { b.position.y = Math.sin(t * 0.6) * 0.22; b.rotation.y = t * 0.12; b.rotation.z = Math.sin(t * 0.5) * 0.03 } }
  },
  // ソフトクリームぐも: うずをまいて、上へ
  softkumo: (g, k) => {
    const c = part(g), o = { emissive: 0xffffff, ei: 0.22, rough: 1 }
    for (const [x, y, r] of [[-1.7, -1.5, 0.75], [-0.6, -1.7, 0.9], [0.7, -1.65, 0.95], [1.8, -1.45, 0.7], [2.5, -1.7, 0.45], [-2.4, -1.75, 0.45]] as const) k.sph(c, r, P.white, x, y, 0, { ...o, seg: 14, sy: 0.72, sz: 0.7 })
    for (let i = 0; i < 22; i++) { const u = i / 21, a = u * Math.PI * 6.4, r = 1.18 * (1 - u) ** 0.85; k.sph(c, 0.62 - u * 0.4, i % 6 === 5 ? 0xf6f2ea : P.white, Math.cos(a) * r, -0.95 + u * 2.75, Math.sin(a) * r * 0.7, { ...o, seg: 12, sy: 0.8 }) }
    k.sph(c, 0.17, P.white, 0.2, 1.98, 0, { ...o, seg: 9, sy: 1.3, rz: -0.6 })
    k.merge(c)
    return { mid: 0, step: (t) => { c.position.x = Math.sin(t * 0.18) * 0.4; c.scale.setScalar(1 + Math.sin(t * 0.8) * 0.012) } }
  },
  // にじ: 5 つの色の橋。両はしに、雲
  niji: (g, k) => {
    const mats: THREE.MeshBasicMaterial[] = []
    ;[0xf08a7a, 0xf6b66a, 0xf7e07a, 0x93d39a, 0x86b8e6].forEach((color, i) => {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, fog: false }); mats.push(mat)
      const m = new THREE.Mesh(new THREE.RingGeometry(3.62 - i * 0.23, 3.86 - i * 0.23, 64, 1, 0, Math.PI), mat); m.position.set(0, -0.1, -0.2); g.add(m)
    })
    const puffs = part(g)
    for (const s of [-1, 1]) for (const [x, y, r] of [[3.2, 0.12, 0.6], [2.5, 0.05, 0.45], [3.9, 0.05, 0.42]] as const) k.sph(puffs, r, P.white, s * x, y, 0.2, { seg: 12, sy: 0.7, emissive: 0xffffff, ei: 0.15 })
    k.merge(puffs)
    return { mid: 2.3, step: (t) => mats.forEach((m) => { m.opacity = 0.72 + Math.sin(t * 0.9) * 0.1 }) }
  },
  // とびうお: ひれを広げて、つぎつぎに
  tobiuo: (g, k) => {
    const fish = [0, 1, 2, 3].map((i) => {
      const f = part(g), s = 1.05 - i * 0.08; f.scale.setScalar(s)
      k.sph(f, 0.3, P.fly, 0, 0, 0, { seg: 10, sx: 2.2, sy: 0.72, sz: 0.6 }); k.sph(f, 0.27, P.dolphinL, 0.06, -0.07, 0.03, { seg: 9, sx: 2.05, sy: 0.6, sz: 0.6 }); k.sph(f, 0.05, P.ink, 0.46, 0.05, 0.16, { seg: 6 })
      for (const sz of [-1, 1]) k.sph(f, 0.5, 0xbfe0ee, -0.05, 0.12, sz * 0.5, { seg: 8, sx: 0.5, sy: 0.07, sz: 1.05, rx: sz * -0.55, ry: sz * 0.45, alpha: 0.9 })
      for (const s2 of [-1, 1]) k.sph(f, 0.22, P.fly, -0.76, s2 * 0.13, 0, { seg: 7, sx: 1, sy: 0.35, sz: 0.2, rz: s2 * -0.7 })
      k.merge(f); return f
    })
    const drops = part(g); foam(drops, k, [[-2.6, 0.2, 0.26], [-1.4, 0.5, 0.2], [2.3, 0.3, 0.26], [1.2, 0.6, 0.18]]); k.merge(drops)
    return { mid: 0.85, step: (t) => fish.forEach((f, i) => { const c = ((t * 0.32 + i * 0.27) % 1); f.position.set(-3 + c * 6, Math.sin(c * Math.PI) * (1.5 + (i % 2) * 0.35) - 0.35, (i - 1.5) * 0.7); f.rotation.z = Math.cos(c * Math.PI) * 0.45 }) }
  },
  // うみがめ: こうらと、ゆっくり動くひれ
  umigame: (g, k) => {
    const b = part(g)
    k.sph(b, 1.15, P.shell, 0, -0.1, 0, { seg: 16, sx: 1.35, sy: 0.72, sz: 1 }); k.sph(b, 1.2, P.shellD, 0, -0.18, 0, { seg: 16, sx: 1.4, sy: 0.34, sz: 1.05 })
    for (const [x, y, z] of [[0, 0.66, 0.2], [0.72, 0.5, 0.35], [-0.72, 0.5, 0.35], [0.36, 0.4, 0.78], [-0.4, 0.4, 0.78]] as const) k.sph(b, 0.3, P.shellD, x, y, z, { seg: 6, sy: 0.35, rx: z * 0.9 })
    const head = part(b, 1.6, 0.2, 0.1); k.sph(head, 0.4, P.skin, 0.12, 0.12, 0, { seg: 12, sx: 1.15 }); k.sph(head, 0.06, P.ink, 0.34, 0.22, 0.3, { seg: 6 }); k.sph(head, 0.3, P.skin, -0.25, -0.1, 0, { seg: 8, sx: 1.4, sy: 0.7 })
    const fins = [[0.85, 1.0], [-1.05, 0.9]].map(([x, z]) => { const f = part(b, x, -0.05, z); k.sph(f, 0.5, P.skin, 0.1, 0, 0.34, { seg: 8, sx: 0.55, sy: 0.18, sz: 1.1 }); k.merge(f); return f })
    foam(g, k, [[2.3, 0.5, 0.24], [-1.9, 0.5, 0.3], [0.4, 1.7, 0.24], [-0.7, 1.75, 0.2]])
    k.merge(head); still([head, ...fins], k, b); still([b], k, g); g.scale.setScalar(1.15)
    return { mid: 0.35, step: (t) => { b.position.y = Math.sin(t * 0.9) * 0.08; head.rotation.z = Math.sin(t * 0.7) * 0.14; fins.forEach((f, i) => { f.rotation.x = Math.sin(t * 1.4 + i * 1.8) * 0.4; f.rotation.y = Math.sin(t * 1.4 + i) * 0.25 }) } }
  },
  // わたりどり: 「く」の字
  wataridori: (g, k) => {
    const flock = part(g), birds = Array.from({ length: 9 }, (_, i) => {
      const side = i === 0 ? 0 : i % 2 ? 1 : -1, n = Math.ceil(i / 2), x = bird(flock, k, 0x8d8478, 0xa79d90, 0.95)
      x.b.position.set(1.9 - n * 0.92, side * n * 0.46, -n * 0.1); return { ...x, i }
    })
    return { mid: 0, step: (t) => { flock.position.set(Math.sin(t * 0.22) * 0.8, Math.sin(t * 0.5) * 0.15, 0); for (const x of birds) x.flap(Math.sin(t * 5 + x.i * 0.7) * 0.6) } }
  },
  // 大きなフェリー: まどのあかりが、ならんでいる
  ferry: (g, k) => {
    const s = part(g)
    hull(s, k, 7.4, 1.05, 1.5, P.white, -0.15); k.box(s, 7.1, 0.3, 1.54, P.navy, -0.08, 0.28, 0); k.box(s, 7.1, 0.07, 1.55, P.coral, -0.08, 0.5, 0)
    k.box(s, 5.4, 0.6, 1.3, P.white, -0.5, 1.2, 0); k.box(s, 4.5, 0.55, 1.1, P.white, -0.75, 1.76, 0); k.box(s, 1.1, 0.5, 1.2, P.white, 1.3, 1.95, 0)
    k.box(s, 0.95, 0.2, 1.22, P.cream, 1.4, 1.98, 0, LIT)
    k.box(s, 0.7, 0.85, 0.6, P.navy, -1.9, 2.4, 0); k.box(s, 0.74, 0.2, 0.62, P.coral, -1.9, 2.55, 0); k.cyl(s, 0.03, 0.03, 0.9, P.steel, 0.9, 2.6, 0, { seg: 5 }); k.sph(s, 0.07, P.cream, 0.9, 3.08, 0, { seg: 6, ...LIT })
    for (let i = 0; i < 12; i++) k.box(s, 0.24, 0.2, 0.04, P.cream, -2.95 + i * 0.44, 1.24, 0.65, LIT)
    for (let i = 0; i < 9; i++) k.box(s, 0.24, 0.18, 0.04, P.cream, -2.6 + i * 0.44, 1.78, 0.55, LIT)
    const smoke = [0, 1, 2].map((i) => k.sph(s, 0.2, 0xe9e4dc, -2, 3, 0, { seg: 8, alpha: 0.6, rough: 0.99 - i * 0.01 }))
    foam(g, k, [[3.8, 0.4, 0.4], [3.3, 0.9, 0.3], [-4, 0.3, 0.42], [-4.5, 0.5, 0.3]])
    still(smoke, k, s); still([s], k, g)
    return { mid: 1.25, step: (t) => { s.position.x = Math.sin(t * 0.12) * 0.7; s.position.y = Math.sin(t * 0.8) * 0.04; smoke.forEach((m, i) => { const c = (t * 0.22 + i / 3) % 1; m.position.set(-2.1 - c * 1.4, 2.95 + c * 0.7, 0); m.scale.setScalar(0.5 + c * 1.5); (m.material as THREE.MeshStandardMaterial).opacity = 0.55 * (1 - c) }) } }
  },
  // とうだい: 小さな岩の上。光が、ゆっくりまわる
  toudai: (g, k) => {
    const b = part(g)
    for (const [x, y, z, r, c] of [[0, -0.2, 0, 1.2, P.rock], [1.1, -0.25, 0.3, 0.75, P.rockD], [-1.15, -0.25, 0.2, 0.8, P.rockD], [0.3, 0, 0.8, 0.6, P.rock], [-0.4, 0.2, 0.5, 0.6, 0x8bbd68]] as const) k.sph(b, r, c, x, y, z, { seg: 7, flat: true })
    k.cyl(b, 0.42, 0.62, 2.7, P.white, 0, 2, 0, { seg: 18 }); k.cyl(b, 0.485, 0.53, 0.5, P.red, 0, 2.25, 0, { seg: 18 }); k.cyl(b, 0.62, 0.55, 0.14, P.steel, 0, 3.4, 0, { seg: 18 })
    k.cyl(b, 0.32, 0.32, 0.5, P.cream, 0, 3.7, 0, { seg: 12, ...LIT }); k.cyl(b, 0.06, 0.48, 0.38, P.red, 0, 4.14, 0, { seg: 16 }); k.sph(b, 0.08, P.mustard, 0, 4.36, 0, { seg: 7 })
    k.box(b, 0.3, 0.5, 0.08, P.woodD, 0, 0.95, 0.6)
    foam(b, k, [[-1.9, 0.5, 0.34], [1.8, 0.6, 0.32], [0.6, 1.4, 0.3], [-0.6, 1.4, 0.26]])
    k.merge(b)
    // 光は、左右にのびちぢみして見える（ぐるっとまわっている光を、遠くから見た形）。こっちを向いたときは、ぱっと明るい
    const lamp = part(g, 0, 3.7, 0.4), beams = [-1, 1].map((s) => {
      const geo = new THREE.PlaneGeometry(1, 1, 22, 14), q = geo.attributes.position
      for (let i = 0; i < q.count; i++) { const u = q.getX(i) + 0.5; q.setXY(i, u * 5.4, q.getY(i) * (0.24 + u * 1.7)) }
      const m = shine(geo, 0xffd488, (x, y) => fade(x / 5.4) * (1 - Math.abs(y) / (0.12 + (x / 5.4) * 0.85)) ** 0.8 * 0.95)
      m.rotation.y = s < 0 ? Math.PI : 0; lamp.add(m); return { m, s }
    })
    const flash = halo(1, 0xffdf9e, 0.8); flash.position.z = 0.4; lamp.add(flash)
    return { mid: 2.2, step: (t) => { const a = t * 0.8, c = Math.cos(a); for (const { m, s } of beams) { m.scale.x = Math.max(0.001, c * s); m.visible = c * s > 0.02 } flash.scale.setScalar(1.1 + Math.max(0, Math.sin(a)) * 1.2) } }
  },
  // いかつりの船: まるいあかりを、ずらりと下げた船が 3 そう
  ikatsuri: (g, k) => {
    const lights: THREE.Mesh[] = []
    const boats = ([[0, 0.6, 1], [-2.9, -1.6, 0.72], [2.8, -2.2, 0.62]] as const).map(([x, z, s]) => {
      const b = part(g, x, 0, z); b.scale.setScalar(s)
      hull(b, k, 3, 0.6, 0.9, P.white, -0.12); k.box(b, 2.9, 0.12, 0.94, P.navy, 0, 0.3, 0); k.box(b, 0.7, 0.6, 0.7, P.white, -0.75, 0.75, 0); k.box(b, 0.3, 0.2, 0.72, P.cream, -0.6, 0.85, 0.01, LIT)
      for (const px of [-1.2, 1.15]) k.cyl(b, 0.03, 0.03, 1.4, P.woodD, px, 1.1, 0, { seg: 5 })
      k.cyl(b, 0.02, 0.02, 2.4, P.woodD, 0, 1.75, 0, { seg: 5, rz: Math.PI / 2 })
      for (let i = 0; i < 8; i++) k.sph(b, 0.13, P.white, -1.05 + i * 0.3, 1.58, 0, { seg: 8, emissive: 0xfff3cf, ei: 2.2 })
      const glow = halo(2.5, 0xffb84f, 0.75); glow.position.set(0, 1.5, 0.5); glow.scale.set(1.4, 0.85, 1)
      const path = shine(new THREE.PlaneGeometry(2.8, 6, 10, 10), 0xffbf5e, (x, y) => fade(Math.abs(x) / 1.4) * fade((3 - y) / 6) * 0.8); path.rotation.x = -Math.PI / 2; path.position.set(0, SEA_Y + 0.03, 3.5)
      lights.push(glow, path)
      k.merge(b); b.add(glow, path); return b
    })
    return { mid: 0.9, step: (t) => { boats.forEach((b, i) => { b.position.y = Math.sin(t * 1.2 + i * 1.7) * 0.06; b.rotation.z = Math.sin(t * 0.9 + i) * 0.03 }); for (const l of lights) (l.material as THREE.MeshBasicMaterial).opacity = 0.92 + Math.sin(t * 2.1) * 0.08 } }
  },
  // 月の道: 水平線の上の大きな月と、海にのびる光
  tsuki: (g, k) => {
    k.sph(g, 1.25, 0xfff2c9, 0, 3.1, -1, { seg: 26, emissive: 0xffe9b0, ei: 1.25 })
    for (const [x, y, r] of [[-0.4, 3.4, 0.22], [0.35, 2.9, 0.3], [0.1, 3.75, 0.15]] as const) k.sph(g, r, 0xf3dfa6, x, y, -0.02, { seg: 10, sz: 0.15, emissive: 0xe9d49a, ei: 0.7 })
    const bars = Array.from({ length: 13 }, (_, i) => {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffefbe, transparent: true, opacity: 0.7, depthWrite: false, fog: false })
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mat); m.rotation.x = -Math.PI / 2
      m.position.set(0, SEA_Y + 0.04, -3 + i * 1.7); g.add(m); return { m, mat, i }
    })
    return { mid: 1.9, step: (t) => { for (const { m, mat, i } of bars) { const w = 0.55 + i * 0.06 + Math.sin(t * 1.7 + i * 2.3) * 0.16; m.scale.set(w, 0.34 + i * 0.012, 1); m.position.x = Math.sin(t * 1.1 + i * 1.9) * 0.14; mat.opacity = 0.62 + Math.sin(t * 2.3 + i * 1.3) * 0.22 } } }
  },
}
/** 形のあるもの（scope.ts の THINGS と、いつも同じ） */
export const SCOPE_SHAPES = Object.keys(BUILD) as ThingId[]

/** ぼうえんきょうの先。1 つだけ出す */
export class ScopeField {
  root = new THREE.Group()
  private made = new Map<ThingId, { g: THREE.Group; m: Made }>()
  private on: { g: THREE.Group; m: Made; spot: THREE.Vector3 } | null = null
  /** はれた夜の星（奥の海の上だけ） */
  private stars: THREE.Points
  /** いつもある景色（遠くの雲・波・小さな島）。引っぱったときに、動いていることが分かるように。はじめてのぞいたときに作る */
  private view: { clouds: THREE.Group; waves: THREE.InstancedMesh } | null = null
  constructor(private k: RoomKit) {
    this.root.visible = false
    const pos: number[] = [], [ex, ey, ez] = LOOKOUT.eye
    for (let i = 0; i < 220; i++) {
      // ばらばらに見えるように、決まった並びで散らす（黄金比）
      const az = ((i * 0.618034) % 1) * 2.6 - 1.3, up = 0.035 + (((i * 0.754877) % 1) ** 1.2) * 0.5, d = 70
      pos.push(ex + Math.sin(az) * d, ey + Math.tan(up) * d, ez - Math.cos(az) * d)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff6dc, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false, fog: false }))
    this.stars.frustumCulled = false; this.root.add(this.stars)
  }
  private scenery() {
    if (this.view) return this.view
    const k = bright(this.k), [ex, , ez] = LOOKOUT.eye, all = new THREE.Group(), clouds = new THREE.Group()
    const at = (az: number, d: number): [number, number] => [ex + Math.sin(az) * d, ez - Math.cos(az) * d]
    for (let i = 0; i < 9; i++) {
      const az = (i - 4) * 0.27 + (((i * 0.618) % 1) - 0.5) * 0.12, [x, z] = at(az, 62), y = LOOKOUT.eye[1] + 7 + ((i * 0.755) % 1) * 10, c = part(clouds, x, y, z), s = 0.8 + ((i * 0.37) % 1) * 0.6
      c.rotation.y = -az; c.scale.setScalar(s)
      for (const [dx, dy, r] of [[-2.3, 0, 0.8], [-0.9, 0.35, 1.25], [0.8, 0.2, 1.05], [2.2, -0.05, 0.7]] as const) k.sph(c, r, P.white, dx, dy, 0, { seg: 10, sx: 1.35, sy: 0.62, sz: 0.5, emissive: 0xffffff, ei: 0.75 })
    }
    k.merge(clouds)
    // 水平線の小さな島。まっすぐ前の、少し左
    const isle = part(all, ...((p) => [p[0], 0, p[1]] as const)(at(-0.09, 58))); isle.rotation.y = 0.09
    k.sph(isle, 2.3, 0x8bbd68, 0, -0.5, 0, { seg: 12, sx: 1.5, sy: 0.62, sz: 0.8 }); k.sph(isle, 1.3, 0x7bad5b, 2.4, -0.4, 0, { seg: 10, sx: 1.4, sy: 0.6, sz: 0.8 }); k.cyl(isle, 4.2, 4.5, 0.2, 0xe8d3ac, 0.5, 0, 0, { seg: 20 })
    k.cyl(isle, 0.07, 0.11, 1.5, P.woodD, -0.9, 1.5, 0, { seg: 6, rz: 0.12 }); for (const a of [0, 1.05, 2.1, 3.15, 4.2, 5.25]) k.sph(isle, 0.5, 0x4f9a5a, -1 + Math.cos(a) * 0.52, 2.1, Math.sin(a) * 0.52, { seg: 7, sx: 1.35, sy: 0.24, sz: 0.45, ry: -a, rz: -0.55 })
    k.merge(isle)
    // 波のすじ。手前ほど、間があく
    const N = 150, waves = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 0.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }), N), m = new THREE.Object3D()
    for (let i = 0; i < N; i++) {
      const az = ((i * 0.618034) % 1) * 2.3 - 1.15, d = 19 + ((i * 0.754877) % 1) ** 0.9 * 34, [x, z] = at(az, d)
      m.position.set(x, SEA_Y + 0.035, z); m.rotation.y = -az; m.scale.set(0.6 + ((i * 0.31) % 1), 1, d / 18); m.updateMatrix(); waves.setMatrixAt(i, m.matrix)
    }
    waves.frustumCulled = false; all.add(waves, clouds)
    all.traverse((o) => { o.castShadow = false; o.receiveShadow = false })
    this.root.add(all)
    return (this.view = { clouds, waves })
  }
  /** その向き（度）に、出す。null = しまう。night: 雲をしまって、波を暗く */
  show(to: { id: ThingId; az: number; up: number } | null, stars = false, night = stars) {
    for (const x of this.made.values()) x.g.visible = false
    this.on = null; this.root.visible = !!to; this.stars.visible = stars
    if (!to) return
    const v = this.scenery(); v.clouds.visible = !night; (v.waves.material as THREE.MeshBasicMaterial).opacity = night ? 0.14 : 0.5
    let x = this.made.get(to.id)
    if (!x) {
      const inner = new THREE.Group(), g = new THREE.Group(); g.add(inner)
      x = { g, m: BUILD[to.id](inner, bright(this.k)) }
      // 影は、手前の島だけに落とす。遠くの物の影は描かない
      g.traverse((o) => { o.castShadow = false; o.receiveShadow = false })
      this.made.set(to.id, x); this.root.add(g)
    }
    const az = THREE.MathUtils.degToRad(to.az), up = THREE.MathUtils.degToRad(to.up), [ex, ey, ez] = LOOKOUT.eye
    const high = !!THINGS.find((t) => t.id === to.id)?.high
    x.g.position.set(ex + Math.sin(az) * SCOPE_DIST, high ? ey + Math.tan(up) * SCOPE_DIST : 0, ez - Math.cos(az) * SCOPE_DIST)
    x.g.rotation.y = -az; x.g.visible = true
    // 空がまだ明るい夕方は、光を弱く（足し算の光なので、そのままだと、絵が白くとぶ）
    x.g.traverse((o) => { if (o.userData.shine) ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setScalar(night ? 1 : 0.3) })
    this.on = { ...x, spot: new THREE.Vector3(x.g.position.x, x.g.position.y + x.m.mid, x.g.position.z) }
    x.m.step?.(STILL_T)
  }
  /** レンズのまん中に来てほしい向き（度） */
  aim(): { az: number; up: number } | null {
    if (!this.on) return null
    const [ex, ey, ez] = LOOKOUT.eye, d = this.on.spot
    return { az: THREE.MathUtils.radToDeg(Math.atan2(d.x - ex, ez - d.z)), up: THREE.MathUtils.radToDeg(Math.atan2(d.y - ey, SCOPE_DIST)) }
  }
  /** 動かす。動いたら true */
  step(t: number, still: boolean): boolean {
    if (!this.on || still) return false
    if (this.view) { this.view.waves.position.x = Math.sin(t * 0.5) * 0.35; this.view.clouds.position.x = Math.sin(t * 0.05) * 1.5 }
    this.on.m.step?.(t); return !!this.on.m.step
  }
}
/** 動きを減らす設定で止まっている姿（しおをふいて、イルカがとび出しているところ） */
const STILL_T = 1.05
