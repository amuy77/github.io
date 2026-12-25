import * as THREE from 'three'
import { crescentShape, type RoomKit } from './roomPieces'
import { HILL, LOOKOUT, LOOKOUT_TOP, hillY } from './outside'

/**
 * おかと、その上の見はらし台の 3D（場所と高さは outside.ts の HILL・LOOKOUT。歩く高さと同じ式 hillY で作る）。
 * 台は、木の床・低いさく（奥と両わき）・ぼうえんきょう・三日月の旗。どこを押しても、ぼうえんきょうをのぞく画面へ
 */
const P = {
  grass: 0xa5cf7f, grassD: 0x8bbd68, wood: 0xf1ebe0, oak: 0xdcbf95, oakD: 0xb08d63, dark: 0x5e4636, stone: 0xd9d2c4,
  mint: 0x9fd4c7, mintD: 0x6fb0a1, coral: 0xf08a6b, mustard: 0xe9b04f, cream: 0xfff4dd, glass: 0xbfe3ee, white: 0xffffff,
}

/** おかの地面（タップすると、そこへ歩いてくる。まわりの草地と同じ色で、ふちはなだらかに消える） */
export function hillGround(k: RoomKit): THREE.Mesh {
  const RINGS = 18, SEG = 48, pos: number[] = [HILL.x, HILL.h, HILL.z], idx: number[] = []
  for (let r = 1; r <= RINGS; r++) for (let i = 0; i < SEG; i++) {
    const a = (i / SEG) * Math.PI * 2, d = r / RINGS, dz = Math.sin(a) * d
    const x = HILL.x + Math.cos(a) * d * HILL.rx, z = HILL.z + dz * (dz > 0 ? HILL.rs : HILL.rn)
    // いちばん外は、草地にぴったり（草地と重なってちらつかないように、ほんの少しだけ上）
    pos.push(x, r === RINGS ? 0.002 : hillY(x, z) + 0.004, z)
  }
  for (let i = 0; i < SEG; i++) idx.push(0, 1 + ((i + 1) % SEG), 1 + i)
  for (let r = 0; r < RINGS - 1; r++) for (let i = 0; i < SEG; i++) {
    const a = 1 + r * SEG + i, b = 1 + r * SEG + ((i + 1) % SEG), c = a + SEG, d = b + SEG
    idx.push(a, b, c, b, d, c)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
  const m = new THREE.Mesh(g, k.M(P.grass, { rough: 1 }))
  m.receiveShadow = true
  return m
}

/** 公園のさくの切れ目から、台の入口までの、丸太の階段と、手前の飛び石・足元の花 */
export function hillSteps(k: RoomKit): THREE.Group {
  const g = new THREE.Group(), off = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; return m }
  for (const [x, z] of [[19.3, -3.6], [19.5, -4.35]]) off(k.cyl(g, 0.27, 0.29, 0.04, P.stone, x, 0.02, z, { seg: 9, sx: 1.15 }))
  for (let i = 0; i < 6; i++) {
    const z = -5.05 - i * 0.4, x = HILL.x + Math.sin(i * 1.1) * 0.05, y = hillY(x, z)
    k.box(g, 0.92, 0.1, 0.3, i % 2 ? P.oak : P.oakD, x, y + 0.02, z - 0.1)
    k.cyl(g, 0.07, 0.07, 1.04, P.oakD, x, y + 0.03, z + 0.08, { seg: 8, rz: Math.PI / 2 })
  }
  // 階段のわきと、おかの斜面の小さな花（公園の側だけ。奥は見えない）
  const flowers: [number, number][] = [[18.6, -5.3], [20.3, -5.5], [18.2, -6.2], [20.8, -6.4], [17.0, -6.6], [16.3, -7.3], [21.9, -6.9], [22.7, -7.8], [17.6, -7.6], [21.4, -7.9]]
  flowers.forEach(([x, z], i) => {
    const y = hillY(x, z)
    off(k.sph(g, 0.055, [P.white, P.mustard, P.coral][i % 3], x, y + 0.09, z, { seg: 6 }))
    for (const s of [-1, 1]) off(k.sph(g, 0.05, P.grassD, x + s * 0.06, y + 0.03, z + 0.02, { seg: 6, sy: 0.6 }))
  })
  k.merge(g)
  return g
}

/** 見はらし台（原点は、台の入口側のまん中・床の高さ 0 ではなく、島と同じ座標のまま作る） */
export function lookoutDeck(k: RoomKit): THREE.Group {
  const L = LOOKOUT, g = new THREE.Group(), w = L.x1 - L.x0, d = L.z1 - L.z0, x = (L.x0 + L.x1) / 2, z = (L.z0 + L.z1) / 2, top = LOOKOUT_TOP
  const off = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; return m }
  // 床（板 7 枚）と、足（おかの丸みで、すき間が見えないように、少し長く）
  for (let i = 0; i < 7; i++) k.box(g, w / 7 - 0.015, 0.07, d, i % 2 ? P.oak : 0xe6cba4, L.x0 + (w * (i + 0.5)) / 7, top - 0.035, z)
  k.box(g, w - 0.06, 0.4, d - 0.06, P.oakD, x, top - 0.27, z)
  // 低いさく: 奥と両わき。柱の頭は丸い
  const post = (px: number, pz: number, h = 0.5) => { k.cyl(g, 0.04, 0.045, h, P.wood, px, top + h / 2, pz, { seg: 8 }); k.sph(g, 0.055, P.mustard, px, top + h + 0.03, pz, { seg: 8 }) }
  for (const px of [L.x0 + 0.04, x, L.x1 - 0.04]) post(px, L.z0 + 0.04)
  for (const px of [L.x0 + 0.04, L.x1 - 0.04]) { post(px, L.z1 - 0.06); for (const y of [0.22, 0.42]) k.box(g, 0.04, 0.05, d - 0.1, P.wood, px, top + y, z) }
  for (const y of [0.22, 0.42]) k.box(g, w - 0.08, 0.05, 0.04, P.wood, x, top + y, L.z0 + 0.04)
  // 旗: 台の左の奥。公園からも見える
  const fx = L.x0 + 0.04, fz = L.z0 + 0.04
  k.cyl(g, 0.026, 0.03, 1.9, P.wood, fx, top + 0.95, fz, { seg: 8 })
  k.sph(g, 0.05, P.mustard, fx, top + 1.92, fz, { seg: 8 })
  const cloth = new THREE.Shape(); cloth.moveTo(0, 0.24); cloth.lineTo(0.62, 0); cloth.lineTo(0, -0.24); cloth.closePath()
  off(k.place(g, new THREE.Mesh(new THREE.ShapeGeometry(cloth), k.M(P.coral, { double: true })), fx + 0.02, top + 1.6, fz, {}))
  const moon = new THREE.ShapeGeometry(crescentShape(0.1))
  off(k.place(g, new THREE.Mesh(moon, k.M(P.cream, { double: true })), fx + 0.2, top + 1.6, fz + 0.012, {}))
  k.merge(g)
  return g
}

/** ぼうえんきょう: 柱の上に、ミントの大きな筒。奥の海を向く。head は、のぞいている間に少し動く部分 */
export function telescope(k: RoomKit): { g: THREE.Group; head: THREE.Group } {
  const g = new THREE.Group(), head = new THREE.Group()
  g.position.set(LOOKOUT.scope[0], LOOKOUT_TOP, LOOKOUT.scope[1])
  k.cyl(g, 0.13, 0.16, 0.05, P.dark, 0, 0.025, 0, { seg: 14 })
  k.cyl(g, 0.045, 0.06, 0.62, P.wood, 0, 0.34, 0, { seg: 10 })
  k.cyl(g, 0.075, 0.06, 0.07, P.mustard, 0, 0.67, 0, { seg: 12 })
  // 筒は -z を向く（下の部品は +z を前に書いてあるので、半回転）
  head.position.y = 0.82; head.rotation.set(-0.08, Math.PI, 0, 'YXZ'); g.add(head)
  const tube = { seg: 16, rx: Math.PI / 2 }
  k.cyl(head, 0.115, 0.1, 0.42, P.mint, 0, 0, 0.06, tube)
  k.cyl(head, 0.135, 0.135, 0.08, P.coral, 0, 0, 0.28, tube)
  k.cyl(head, 0.1, 0.1, 0.012, P.glass, 0, 0, 0.322, tube)
  k.cyl(head, 0.108, 0.108, 0.05, P.mustard, 0, 0, -0.1, tube)
  k.cyl(head, 0.055, 0.07, 0.14, P.mintD, 0, 0, -0.2, tube)
  k.cyl(head, 0.066, 0.066, 0.035, P.dark, 0, 0, -0.28, tube)
  for (const s of [-1, 1]) k.sph(head, 0.045, P.coral, s * 0.13, 0, 0, { seg: 8 })
  k.merge(head); k.merge(g, (o) => o === head)
  return { g, head }
}
