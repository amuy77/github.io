import * as THREE from 'three'
import type { RoomKit } from './roomPieces'
import type { RelicId } from '../isle'

/**
 * 小島でほり出した宝ものの 3D（決まりは isle.ts の RELICS、絵は IsleArt.tsx）。
 * 原点が、ものの下のまん中・正面は +z・大きさは 0.35〜0.5 くらい。足すとき: 同じ id で、ここの BUILD に 1 つ（無いと isleArt.test.ts が教えてくれる）
 */
const P = {
  gold: 0xf2c14e, goldD: 0xc9922e, copper: 0xc07b4a, rust: 0xa9623b, clay: 0xcf8a5c, clayD: 0xa8663f, glass: 0x7cc7d8, glassD: 0x3f8fb0, coral: 0xf08a6b, red: 0xd9534a,
  ivory: 0xf6efdd, ivoryD: 0xd9cdb0, jade: 0x5fae8c, jadeL: 0x9fd8bd, stone: 0x9a938a, stoneD: 0x746e67, white: 0xffffff, ink: 0x3a322c, wood: 0x9a6b43, woodD: 0x6f4a2e,
  sand: 0xf0d79a, mint: 0x9fd4c7, blue: 0x5b8fc4, tyre: 0x3a3532, egg: 0xe9e0c8, spot: 0x8db48a, pink: 0xf6b7c1,
}
type Build = (k: RoomKit, g: THREE.Group) => void
const shine = { metal: 0.35, rough: 0.35 }
const lathe = (k: RoomKit, g: THREE.Group, pts: [number, number][], color: number, seg = 18) =>
  k.place(g, new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), k.M(color, { double: true })), 0, 0, 0, {})
const torus = (k: RoomKit, g: THREE.Group, r: number, tube: number, color: number, x: number, y: number, z: number, o: { rx?: number; ry?: number; rz?: number; arc?: number; metal?: number; rough?: number } = {}) =>
  k.place(g, new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 24, o.arc), k.M(color, { metal: o.metal, rough: o.rough })), x, y, z, o)
const flatShape = (k: RoomKit, g: THREE.Group, s: THREE.Shape, depth: number, color: number, x: number, y: number, z: number, o: { rz?: number; metal?: number; rough?: number } = {}) =>
  k.place(g, new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 14 }), k.M(color, { metal: o.metal, rough: o.rough })), x, y, z - depth / 2, { rz: o.rz })

const BUILD: Record<RelicId, Build> = {
  coin: (k, g) => {
    const s = new THREE.Shape(); s.absarc(0, 0, 0.2, 0, Math.PI * 2, false)
    const h = new THREE.Path(); h.moveTo(-0.055, -0.055); h.lineTo(-0.055, 0.055); h.lineTo(0.055, 0.055); h.lineTo(0.055, -0.055); h.closePath(); s.holes.push(h)
    flatShape(k, g, s, 0.03, P.goldD, 0, 0.21, 0, shine)
    for (const z of [-0.034, 0.034]) torus(k, g, 0.17, 0.012, P.gold, 0, 0.21, z, shine)
  },
  kagi: (k, g) => {
    torus(k, g, 0.1, 0.03, P.rust, 0, 0.36, 0); k.cyl(g, 0.026, 0.026, 0.3, P.rust, 0, 0.14, 0, { seg: 8 })
    k.box(g, 0.12, 0.045, 0.04, P.rust, 0.06, 0.02, 0); k.box(g, 0.09, 0.04, 0.04, P.copper, 0.05, 0.1, 0); k.sph(g, 0.04, P.copper, 0, 0.265, 0, { seg: 8 })
  },
  tsubo: (k, g) => {
    lathe(k, g, [[0, 0], [0.1, 0], [0.17, 0.07], [0.2, 0.16], [0.16, 0.26], [0.085, 0.31], [0.08, 0.35], [0.115, 0.38], [0.095, 0.38], [0.06, 0.34]], P.clay, 22)
    torus(k, g, 0.2, 0.012, P.clayD, 0, 0.17, 0, { rx: Math.PI / 2 }); torus(k, g, 0.178, 0.01, P.clayD, 0, 0.23, 0, { rx: Math.PI / 2 })
  },
  biidama: (k, g) => {
    k.sph(g, 0.17, P.glass, 0, 0.17, 0, { seg: 20, alpha: 0.75, rough: 0.05 })
    const c = new THREE.CatmullRomCurve3([[-0.09, 0.09, 0], [0.03, 0.14, 0.05], [-0.03, 0.2, -0.04], [0.09, 0.26, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)))
    k.place(g, new THREE.Mesh(new THREE.TubeGeometry(c, 16, 0.032, 6, false), k.M(P.coral)), 0, 0, 0, {}); k.sph(g, 0.03, P.white, -0.06, 0.26, 0.11, { seg: 8 })
  },
  samenoha: (k, g) => {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.05, 0.16, 0.17, 0.26); s.lineTo(-0.17, 0.26); s.quadraticCurveTo(-0.05, 0.16, 0, 0)
    flatShape(k, g, s, 0.05, P.ivory, 0, 0.02, 0); k.box(g, 0.38, 0.09, 0.1, P.stone, 0, 0.32, 0); for (const x of [-0.12, 0.12]) k.sph(g, 0.055, P.stoneD, x, 0.37, 0, { seg: 8 })
  },
  magatama: (k, g) => {
    const s = new THREE.Shape(); s.absarc(0, 0.12, 0.11, -0.4, Math.PI * 0.75, false); s.quadraticCurveTo(-0.2, 0.05, -0.05, -0.16); s.quadraticCurveTo(-0.04, -0.03, 0.03, 0.01); s.closePath()
    flatShape(k, g, s, 0.06, P.jade, 0, 0.18, 0, { rough: 0.25 }); k.cyl(g, 0.028, 0.028, 0.1, P.ink, 0, 0.31, 0, { seg: 10, rx: Math.PI / 2 })
    torus(k, g, 0.15, 0.009, P.copper, 0, 0.44, 0)
  },
  ammonite: (k, g) => {
    for (let i = 0; i < 22; i++) { const a = i * 0.52, r = 0.02 + i * 0.0082, s = 0.028 + i * 0.0026; k.sph(g, s, i % 2 ? P.copper : P.stone, Math.cos(a) * r, 0.23 + Math.sin(a) * r, 0, { seg: 8, sz: 0.8 }) }
  },
  compass: (k, g) => {
    k.cyl(g, 0.19, 0.19, 0.07, P.goldD, 0, 0.2, 0, { seg: 26, rx: Math.PI / 2, ...shine }); k.cyl(g, 0.16, 0.16, 0.076, P.ivory, 0, 0.2, 0, { seg: 26, rx: Math.PI / 2 }); torus(k, g, 0.045, 0.014, P.goldD, 0, 0.43, 0, shine)
    for (const [c, r] of [[P.red, 0], [P.blue, Math.PI]] as const) { const n = new THREE.Group(); n.position.set(0, 0.2, 0.045); n.rotation.z = 0.5 + r; g.add(n); k.place(n, new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.13, 4), k.M(c)), 0, 0.065, 0, { sz: 0.35 }) }
    k.sph(g, 0.02, P.ink, 0, 0.2, 0.055, { seg: 8 })
  },
  sunadokei: (k, g) => {
    for (const y of [0.02, 0.42]) k.cyl(g, 0.15, 0.15, 0.04, P.wood, 0, y, 0, { seg: 18 }); for (let i = 0; i < 3; i++) { const a = 0.5 + (i * Math.PI * 2) / 3; k.cyl(g, 0.014, 0.014, 0.38, P.woodD, Math.cos(a) * 0.125, 0.22, Math.sin(a) * 0.125, { seg: 6 }) }
    const cone = (y: number, up: boolean, r: number, h: number, c: number, o = {}) => k.place(g, new THREE.Mesh(new THREE.ConeGeometry(r, h, 16), k.M(c, o)), 0, y, 0, { rx: up ? 0 : Math.PI })
    cone(0.13, true, 0.1, 0.18, 0xcfe8ee, { alpha: 0.45 }); cone(0.31, false, 0.1, 0.18, 0xcfe8ee, { alpha: 0.45 }); cone(0.09, true, 0.085, 0.09, P.sand); cone(0.275, false, 0.05, 0.09, P.sand)
  },
  haniwa: (k, g) => {
    k.cyl(g, 0.085, 0.11, 0.24, P.clay, 0, 0.12, 0, { seg: 14 }); k.sph(g, 0.115, P.clay, 0, 0.33, 0, { seg: 14, sy: 1.12 })
    for (const x of [-0.042, 0.042]) k.sph(g, 0.022, P.ink, x, 0.35, 0.102, { seg: 8, sz: 0.5 }); k.sph(g, 0.024, P.ink, 0, 0.285, 0.108, { seg: 8, sz: 0.5 })
    // 片手を上げて、片手は下（おどっているみたいに）
    k.cyl(g, 0.026, 0.032, 0.17, P.clay, 0.13, 0.27, 0, { seg: 8, rz: -0.7 }); k.cyl(g, 0.026, 0.032, 0.17, P.clay, -0.13, 0.14, 0, { seg: 8, rz: -0.7 }); torus(k, g, 0.092, 0.012, P.clayD, 0, 0.2, 0, { rx: Math.PI / 2 })
  },
  buriki: (k, g) => {
    k.box(g, 0.42, 0.12, 0.2, P.red, 0, 0.13, 0, { rough: 0.4 }); k.box(g, 0.2, 0.12, 0.17, P.red, -0.02, 0.24, 0, { rough: 0.4 }); k.box(g, 0.16, 0.075, 0.176, 0xcfe8ee, -0.02, 0.245, 0)
    for (const x of [-0.13, 0.13]) for (const z of [-0.1, 0.1]) { k.cyl(g, 0.062, 0.062, 0.04, P.tyre, x, 0.065, z, { seg: 14, rx: Math.PI / 2 }); k.cyl(g, 0.026, 0.026, 0.046, P.gold, x, 0.065, z, { seg: 10, rx: Math.PI / 2 }) }
    for (const z of [-0.06, 0.06]) k.sph(g, 0.024, P.gold, 0.21, 0.14, z, { seg: 8 }); k.box(g, 0.425, 0.022, 0.205, P.ivory, 0, 0.105, 0)
    k.cyl(g, 0.012, 0.012, 0.08, P.goldD, -0.24, 0.15, 0, { seg: 6, rz: Math.PI / 2 }); torus(k, g, 0.03, 0.012, P.goldD, -0.29, 0.15, 0, { ry: Math.PI / 2 })
  },
  takarabako: (k, g) => {
    k.box(g, 0.44, 0.2, 0.28, P.wood, 0, 0.1, 0); k.cyl(g, 0.14, 0.14, 0.44, P.wood, 0, 0.21, 0, { seg: 18, rz: Math.PI / 2, sx: 0.95 })
    for (const x of [-0.17, 0.17]) { k.box(g, 0.05, 0.205, 0.29, P.gold, x, 0.1, 0, shine); k.cyl(g, 0.146, 0.146, 0.05, P.gold, x, 0.21, 0, { seg: 18, rz: Math.PI / 2, ...shine }) }
    k.box(g, 0.45, 0.03, 0.292, P.woodD, 0, 0.205, 0); k.box(g, 0.09, 0.11, 0.03, P.gold, 0, 0.19, 0.146, shine); k.cyl(g, 0.016, 0.016, 0.034, P.ink, 0, 0.19, 0.15, { seg: 8, rx: Math.PI / 2 })
  },
  oukan: (k, g) => {
    k.place(g, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.155, 0.1, 24, 1, true), k.M(P.gold, { double: true, ...shine })), 0, 0.08, 0, {})
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 2, x = Math.cos(a) * 0.17, z = Math.sin(a) * 0.17; k.place(g, new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.17, 4), k.M(P.gold, shine)), x, 0.2, z, { ry: -a, sx: 0.5 }); k.sph(g, 0.026, P.ivory, x, 0.295, z, { seg: 8 }); k.sph(g, 0.026, [P.red, P.blue, P.jade][i % 3], x * 1.0, 0.085, z * 1.0, { seg: 8 }) }
    torus(k, g, 0.16, 0.014, P.goldD, 0, 0.035, 0, { rx: Math.PI / 2, ...shine })
  },
  orgel: (k, g) => {
    k.box(g, 0.38, 0.15, 0.27, 0x8b5a6b, 0, 0.075, 0); k.box(g, 0.33, 0.02, 0.22, P.pink, 0, 0.152, 0)
    const lid = new THREE.Group(); lid.position.set(0, 0.155, -0.13); lid.rotation.x = -1.15; g.add(lid); k.box(lid, 0.38, 0.03, 0.27, 0x8b5a6b, 0, 0, 0.13); k.box(lid, 0.3, 0.012, 0.19, 0xcfe8ee, 0, -0.016, 0.13)
    // 中で回る、小さな貝がら
    k.cyl(g, 0.05, 0.06, 0.025, P.gold, 0, 0.172, 0.02, { seg: 14, ...shine }); for (let i = -2; i <= 2; i++) k.cyl(g, 0.012, 0.03, 0.12, i % 2 ? P.ivory : 0xffdfd0, i * 0.026, 0.24 - Math.abs(i) * 0.008, 0.02, { seg: 6, rz: -i * 0.3 })
    k.cyl(g, 0.011, 0.011, 0.09, P.goldD, 0.23, 0.07, 0, { seg: 6, rz: Math.PI / 2 }); k.sph(g, 0.024, P.gold, 0.275, 0.07, 0, { seg: 8 })
  },
  tamago: (k, g) => {
    k.sph(g, 0.18, P.egg, 0, 0.24, 0, { seg: 20, sy: 1.28, rough: 0.8 })
    for (const [a, y, r] of [[0.2, 0.34, 0.05], [1.5, 0.2, 0.06], [-0.6, 0.2, 0.055], [0.7, 0.13, 0.04], [2.6, 0.32, 0.05], [3.8, 0.2, 0.06], [-1.4, 0.35, 0.045], [0.1, 0.43, 0.03]]) { const w = 0.18 * Math.sqrt(Math.max(0, 1 - ((y - 0.24) / 0.23) ** 2)); k.sph(g, r, P.spot, Math.sin(a) * w, y, Math.cos(a) * w, { seg: 8, sx: 0.8, sy: 0.9, sz: 0.8 }) }
  },
}
export const RELIC_SHAPES = Object.keys(BUILD) as RelicId[]
/** 宝もの 1 つ（まわりに、金色の光の輪） */
export function buildRelic(k: RoomKit, id: RelicId): THREE.Group {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body)
  BUILD[id](k, body); k.merge(body)
  return g
}
