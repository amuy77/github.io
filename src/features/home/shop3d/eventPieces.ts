import * as THREE from 'three'
import type { DayEventId } from '../events'
import type { RoomKit } from './roomPieces'

/**
 * 季節と行事（features/home/events.ts）の 3D の姿。置く・出し入れするのは shopScene.ts（setDayEvent / setDrift）。
 * どれも LaRa のお店のオリジナルの小物で、足元を原点に作る
 */

/** 飾る場所: corner = お店の入口の右の角（季節の飾りのとなり。季節の飾りと一緒に、屋根を下ろすと隠れる）、table = テラスのテーブルの上 */
export type DecorPlace = 'corner' | 'table'

const INK = 0x3b3430
const PAPER = [0xf28c7a, 0xf3c34f, 0x8fcfb6, 0x9db8ea, 0xf6f1e4]

/** 行事の日の飾り。corner のものは、角（季節の飾り）を原点にして、部屋の内側（-x, -z）へ並べる */
export function buildEventDecor(id: DayEventId, k: RoomKit): { g: THREE.Group; place: DecorPlace } {
  const g = new THREE.Group()
  const { box, cyl, sph } = k
  if (id === 'christmas') {
    // ツリーの足元の、リボンの付いたプレゼント 3 つ（入口の側から見えるように、ツリーの手前と横に）
    for (const [x, z, s, c, rb, ry] of [
      [-0.46, 0.14, 0.32, 0xd9534f, 0xf6e7b0, 0.3], [-0.2, 0.26, 0.24, 0x3f7f6a, 0xf3c34f, -0.4], [-0.62, -0.22, 0.22, 0xf3c34f, 0xd9534f, 0.15],
    ] as [number, number, number, number, number, number][]) {
      const p = new THREE.Group(); p.position.set(x, 0, z); p.rotation.y = ry; g.add(p)
      box(p, s, s * 0.8, s, c, 0, s * 0.4, 0)
      box(p, s * 1.02, s * 0.82, s * 0.18, rb, 0, s * 0.4, 0)
      box(p, s * 0.18, s * 0.82, s * 1.02, rb, 0, s * 0.4, 0)
      for (const a of [-0.7, 0.7]) sph(p, s * 0.16, rb, Math.sin(a) * s * 0.14, s * 0.86, 0, { seg: 6, sx: 1.3, sy: 0.7, rz: a })
    }
  } else if (id === 'newyear') {
    // 門松のとなりの鏡もち（台・白いおもち 2 段・みかん）
    const p = new THREE.Group(); p.position.set(-0.5, 0, 0.02); g.add(p)
    box(p, 0.36, 0.16, 0.36, 0xd8b98a, 0, 0.08, 0)
    box(p, 0.4, 0.02, 0.4, 0xc9a674, 0, 0.17, 0)
    box(p, 0.3, 0.012, 0.3, 0xf6f1e4, 0, 0.186, 0, { ry: Math.PI / 4 })
    sph(p, 0.14, 0xfbf8f0, 0, 0.25, 0, { seg: 14, sy: 0.5 })
    sph(p, 0.105, 0xfbf8f0, 0, 0.33, 0, { seg: 14, sy: 0.55 })
    sph(p, 0.06, 0xf29a3a, 0, 0.41, 0, { seg: 10, sy: 0.85 })
    sph(p, 0.025, 0x5a8a3a, 0.02, 0.46, 0.01, { seg: 6, sy: 0.4 })
  } else if (id === 'tanabata') {
    // 笹かざり（鉢に立てた笹に、色とりどりの短冊）
    const p = new THREE.Group(); p.position.set(-0.6, 0, -0.08); g.add(p)
    cyl(p, 0.13, 0.1, 0.24, 0xc9a674, 0, 0.12, 0, { seg: 12 })
    cyl(p, 0.025, 0.03, 1.5, 0x7fae5a, 0, 0.95, 0, { seg: 8 })
    for (let i = 0; i < 9; i++) {
      const y = 0.75 + i * 0.09, a = i * 2.3, r = 0.14 + (i % 3) * 0.05
      cyl(p, 0.008, 0.008, r * 1.6, 0x7fae5a, Math.cos(a) * r * 0.6, y, Math.sin(a) * r * 0.6, { seg: 4, rz: Math.cos(a) * 1.0, rx: -Math.sin(a) * 1.0 })
      sph(p, 0.06, 0x6a9e4c, Math.cos(a) * r * 1.2, y + 0.05, Math.sin(a) * r * 1.2, { seg: 6, sx: 0.4, sz: 1.6, ry: -a })
      if (i % 2 === 0) box(p, 0.05, 0.14, 0.006, PAPER[(i / 2) % PAPER.length], Math.cos(a) * r, y - 0.1, Math.sin(a) * r, { ry: -a + Math.PI / 2 })
    }
  } else if (id === 'halloween') {
    // 顔の光る、かぼちゃのランタン（暗くなると灯る）
    const p = new THREE.Group(); p.position.set(-0.62, 0, -0.12); p.rotation.y = -0.5; g.add(p)
    const r = 0.25
    sph(p, r, 0xe8862e, 0, r * 0.82, 0, { seg: 14, sy: 0.82 })
    for (let i = 0; i < 4; i++) sph(p, r * 1.01, 0xd4741f, 0, r * 0.82, 0, { seg: 14, sy: 0.82, sx: 0.4, ry: (i * Math.PI) / 4 })
    cyl(p, 0.025, 0.035, 0.1, 0x5a7a3a, 0, r * 1.66 + 0.03, 0, { seg: 6, rz: 0.2 })
    const face = new THREE.Group(); face.position.set(0, r * 0.82, r * 0.83); p.add(face)
    for (const x of [-0.08, 0.08]) {
      const eye = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.06, 3), k.glow); eye.position.set(x, 0.05, 0); eye.rotation.x = Math.PI / 2; eye.scale.z = 0.3; face.add(eye)
    }
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.035, 0.02), k.glow); mouth.position.set(0, -0.06, 0); face.add(mouth)
    for (const x of [-0.05, 0.05]) { const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.02, 0.022), k.M(0xe8862e)); tooth.position.set(x, -0.05, 0.002); face.add(tooth) }
  } else if (id === 'tsukimi') {
    // テラスのテーブルに、お月見だんご（台に 9 つ）と、すすき
    const p = new THREE.Group(); p.position.set(-0.18, 0, 0.12); g.add(p)
    box(p, 0.2, 0.06, 0.2, 0xd8b98a, 0, 0.03, 0)
    box(p, 0.16, 0.006, 0.16, 0xf6f1e4, 0, 0.063, 0, { ry: Math.PI / 4 })
    for (let i = 0; i < 9; i++) sph(p, 0.03, 0xfbf8f0, ((i % 3) - 1) * 0.055, 0.09, (Math.floor(i / 3) - 1) * 0.055, { seg: 8 })
    for (const [x, z] of [[-0.028, -0.028], [0.028, -0.028], [-0.028, 0.028], [0.028, 0.028]]) sph(p, 0.03, 0xfbf8f0, x, 0.14, z, { seg: 8 })
    sph(p, 0.03, 0xfbf8f0, 0, 0.19, 0, { seg: 8 })
    const v = new THREE.Group(); v.position.set(0.24, 0, 0.16); g.add(v)
    cyl(v, 0.05, 0.065, 0.2, 0x8a7a6a, 0, 0.1, 0, { seg: 10 })
    for (let i = 0; i < 5; i++) {
      const a = -0.5 + i * 0.25, h = 0.55 + (i % 2) * 0.12
      cyl(v, 0.005, 0.005, h, 0xb7a66a, Math.sin(a) * 0.06, 0.2 + h / 2, 0, { seg: 4, rz: -a * 0.5 })
      sph(v, 0.035, 0xe8dcc0, Math.sin(a) * (0.06 + h * 0.25), 0.2 + h, 0, { seg: 6, sx: 0.55, sy: 1.8, rz: -a * 0.5 })
    }
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return { g, place: id === 'tsukimi' ? 'table' : 'corner' }
}

/** 流れついたもの（events.ts の DRIFT の id）。g は shopScene の当たりのまとまり（hot('drift')）。見えない大きめの当たりも足す */
export function buildDrift(id: string, g: THREE.Group, k: RoomKit) {
  const { cyl, sph } = k
  if (id === 'driftwood') {
    // 白っぽく乾いた流木（太い幹と、二股の枝）
    cyl(g, 0.05, 0.07, 0.9, 0xb9ab95, 0, 0.06, 0, { seg: 7, rz: Math.PI / 2, ry: 0.4 })
    cyl(g, 0.025, 0.04, 0.38, 0xa8987f, 0.12, 0.08, 0.16, { seg: 6, rz: Math.PI / 2, ry: -0.5 })
    sph(g, 0.07, 0xa8987f, -0.4, 0.06, 0.17, { seg: 6, sx: 0.8 })
  } else if (id === 'glassfloat') {
    // 青緑のガラスの浮き玉（網の目のロープ付き）
    sph(g, 0.17, 0x5fb3b3, 0, 0.16, 0, { seg: 16, rough: 0.15, metal: 0.1, alpha: 0.82 })
    sph(g, 0.06, 0xd8f4f0, -0.06, 0.24, 0.1, { seg: 8, rough: 0.1, alpha: 0.7 })
    for (let i = 0; i < 3; i++) {
      const ring = k.place(g, new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.009, 5, 24), k.M(0x9c7c52)), 0, 0.16, 0, { ry: (i * Math.PI) / 3 })
      ring.castShadow = false
    }
    k.place(g, new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.009, 5, 24), k.M(0x9c7c52)), 0, 0.16, 0, { rx: Math.PI / 2 })
  } else if (id === 'coconut') {
    // ヤシの実（茶色い繊維の殻と、3 つの目）
    sph(g, 0.15, 0x7a5232, 0, 0.12, 0, { seg: 12, sx: 1.2, sy: 0.85, ry: 0.6 })
    sph(g, 0.153, 0x8f6440, 0, 0.12, 0, { seg: 12, sx: 0.45, sy: 0.86, ry: 0.6 })
    for (const [x, y] of [[-0.035, 0.03], [0.035, 0.03], [0, -0.025]]) sph(g, 0.018, INK, -0.17 + y * 0.2, 0.16 + y, x, { seg: 6 })
  } else if (id === 'seaglass') {
    // 角のとれたシーグラス（白・水色・緑の小さなかけら）
    for (const [x, z, c, s] of [[0, 0, 0x9fd6c2, 0.1], [0.17, 0.11, 0xcfe6f0, 0.08], [-0.15, 0.14, 0x7fb88f, 0.09], [0.06, -0.17, 0xb9d9ea, 0.07]] as [number, number, number, number][]) {
      sph(g, s, c, x, s * 0.35, z, { seg: 7, sy: 0.4, rough: 0.35, alpha: 0.9 })
    }
  }
  // 指で押しやすいように、見えない大きめの当たり（44px ぶん）
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  hit.position.y = 0.25; hit.castShadow = false; g.add(hit)
}
