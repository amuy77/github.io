import * as THREE from 'three'
import { crescentShape, type RoomKit } from './roomPieces'
import { TREE } from './outside'

/**
 * LaRa の木（features/home/tree.ts）の 3D。日向夏の木（白い花が咲いて、黄色い実がなる）。
 * 段（種 → 芽 → 葉 → 花 → 実 → 鳥）ごとに形を用意しておいて、段の中では、来てくれた分だけ大きさ（scale）が変わる。
 * 木の足元が原点、正面（ベンチとブランコの向き）が +z。贈りもの（名札・ベンチ・ブランコ・実のかご・巣箱）は、大きさを変えない。
 * 動かすのは shopScene.ts（stepTree）
 */
const P = {
  soil: 0x8a6244, soilD: 0x73503a, trunk: 0xa77b56, trunkD: 0x8d6546, leaf: 0x5aa469, leafD: 0x458a57, leafL: 0x86c07a, sprout: 0x8fc46b,
  blossom: 0xffffff, pollen: 0xf2c14e, fruit: 0xf6d04d, fruitD: 0xe9b93a, oak: 0xdcbf95, oakD: 0xb08d63, rope: 0xe9dcc0, basket: 0xc79a5f, basketD: 0xa77c45,
  coral: 0xf08a6b, cream: 0xfff4dd, ink: 0x2b2420, sea: 0x4fa3b8, belly: 0xfff1da, beak: 0xe9a13b,
}
/** 木の大きさ（段の中で、はじめ → おわり）。いちばん上の段は 1 */
const SIZE: [number, number][] = [[1, 1], [1.25, 2], [0.5, 0.72], [0.8, 0.9], [0.9, 0.98], [1, 1]]
/** 木の大きさ: 段 l の中で、どこまで育ったか p（0〜1）から */
export const treeSize = (l: number, p: number) => { const [a, b] = SIZE[Math.max(0, Math.min(SIZE.length - 1, l))]; return a + (b - a) * Math.max(0, Math.min(1, p)) }

export interface LaraTree {
  g: THREE.Group
  /** 段ごとの形（0 種・1 芽・2 葉・3 花・4 実・5 鳥）。3〜5 は同じ幹と葉（full）に、花・実・鳥が足されていく */
  mound: THREE.Group
  sprout: THREE.Group
  young: THREE.Group
  full: THREE.Group
  blossoms: THREE.Group
  fruits: THREE.Group
  birds: THREE.Group[]
  /** 風でゆれる葉のかたまり（young と full） */
  crowns: THREE.Group[]
  /** 贈りもの（届く順: 名札・ベンチ・ブランコ・実のかご・巣箱） */
  gifts: THREE.Group[]
  /** ブランコの、ゆれる部分（枝の高さが回転の軸） */
  swing: THREE.Group
  /** 地面に落ちる明かりの輪（名札の明かり。暗いときだけ出す） */
  pool: THREE.Mesh
}

/** 決まった順に出てくる乱数（いつ開いても、同じ木） */
function dice(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 } }

/** 幹と枝: 折れ線にそって、だんだん細くなる円柱をつなぐ */
function limb(k: RoomKit, g: THREE.Object3D, pts: [number, number, number][], r0: number, r1: number, color: number) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < pts.length - 1; i++) {
    a.set(...pts[i]); b.set(...pts[i + 1])
    const n = pts.length - 1, ra = r0 + ((r1 - r0) * i) / n, rb = r0 + ((r1 - r0) * (i + 1)) / n, d = b.clone().sub(a), len = d.length()
    const m = k.cyl(g, rb, ra, len + rb * 0.7, color, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, { seg: 9 })
    m.quaternion.setFromUnitVectors(up, d.normalize())
  }
}

export function buildLaraTree(k: RoomKit): LaraTree {
  const { box, cyl, sph, M, place } = k
  const g = new THREE.Group()
  const sub = (p: THREE.Object3D = g) => { const s = new THREE.Group(); p.add(s); return s }
  const off = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; m.receiveShadow = false; return m }

  // 土と、まわりの小石（いつもある）
  sph(g, 0.42, P.soil, 0, 0.01, 0, { seg: 14, sy: 0.24 })
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; sph(g, 0.055 + (i % 3) * 0.012, i % 2 ? P.cream : P.oak, Math.cos(a) * 0.46, 0.02, Math.sin(a) * 0.46, { seg: 6, sy: 0.7 }) }

  // 0 種: 植えたところに、目じるしの棒と、リボン
  const mound = sub()
  cyl(mound, 0.014, 0.018, 0.42, P.oakD, 0.13, 0.26, 0.05, { seg: 6, rz: -0.08 })
  box(mound, 0.15, 0.06, 0.012, P.coral, 0.21, 0.42, 0.055, { rz: -0.12 })

  // 1 芽: 茎と、ふたば
  const sprout = sub()
  limb(k, sprout, [[0, 0.06, 0], [0.012, 0.2, 0.01], [0, 0.33, 0]], 0.022, 0.014, P.sprout)
  // 芽は小さいので、葉をほんの少し光らせておく（夜でも見つかる）
  for (const s of [-1, 1]) place(sprout, new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 7), M(s < 0 ? P.leafL : P.sprout, { emissive: P.sprout, ei: 0.22 })), s * 0.1, 0.37, 0, { sy: 0.24, sz: 0.6, rz: s * 0.5 })
  sph(sprout, 0.026, P.leafL, 0, 0.36, 0, { seg: 6 })

  // 2 葉: 細い幹の若い木
  const young = sub(), yc = sub(young)
  limb(k, young, [[0, 0, 0], [0.05, 0.6, 0], [-0.02, 1.25, 0.02], [0.02, 1.8, 0]], 0.1, 0.05, P.trunk)
  limb(k, young, [[0, 1.05, 0.01], [0.3, 1.45, 0.1]], 0.045, 0.03, P.trunk); limb(k, young, [[0.03, 0.9, 0], [-0.3, 1.35, -0.05]], 0.045, 0.03, P.trunk)
  yc.position.y = 1.5
  for (const [x, y, z, r, c] of [[0, 0.42, 0, 0.58, P.leaf], [0.42, 0.05, 0.12, 0.42, P.leafD], [-0.42, 0, -0.04, 0.44, P.leafD], [0.05, 0.02, 0.36, 0.38, P.leafL], [-0.05, 0.2, -0.36, 0.42, P.leafD]] as const) sph(yc, r, c, x, y, z, { seg: 10, sy: 0.84 })

  // 3〜5: 大きな木。幹が少し曲がって、右の太い枝にブランコが下がる
  const full = sub(), fc = sub(full), by = TREE.branch
  limb(k, full, [[0, 0, 0], [0.07, 0.6, 0.02], [0.02, 1.25, 0], [-0.08, 1.9, 0], [-0.02, 2.6, 0]], 0.22, 0.1, P.trunk)
  // 根元のふくらみ
  for (const a of [0.4, 1.9, 3.3, 4.9]) limb(k, full, [[Math.cos(a) * 0.1, 0.24, Math.sin(a) * 0.1], [Math.cos(a) * 0.34, 0.02, Math.sin(a) * 0.34]], 0.1, 0.05, P.trunkD)
  // ブランコの枝（まっすぐ横へ）・反対の枝・奥の枝
  limb(k, full, [[0.02, by - 0.42, 0], [0.45, by - 0.1, 0.02], [0.9, by, 0], [TREE.swing[0] + 0.45, by + 0.04, 0]], 0.105, 0.06, P.trunk)
  limb(k, full, [[0, 1.45, 0], [-0.5, 1.95, 0.08], [-0.95, 2.2, 0.1]], 0.09, 0.05, P.trunk)
  limb(k, full, [[-0.05, 1.8, 0], [-0.1, 2.25, -0.5]], 0.08, 0.05, P.trunk)
  fc.position.y = 2.3
  const puffs: [number, number, number, number, number][] = [
    [0, 0.72, 0, 0.92, P.leaf], [0.82, 0.3, 0.05, 0.68, P.leafD], [-0.86, 0.25, 0.06, 0.7, P.leafD], [0.32, 0.22, 0.62, 0.6, P.leaf], [-0.42, 0.3, 0.6, 0.58, P.leafL],
    [0.05, 0.3, -0.68, 0.72, P.leafD], [0.5, 0.95, 0.28, 0.5, P.leafL], [-0.5, 0.92, -0.1, 0.55, P.leaf], [1.3, 0.12, 0, 0.42, P.leaf], [-1.3, 0.05, 0.1, 0.42, P.leaf],
  ]
  for (const [x, y, z, r, c] of puffs) sph(fc, r, c, x, y, z, { seg: 11, sy: 0.82 })
  // 花と実は、葉のかたまりの表面に。正面と上に多め
  const rnd = dice(7), spots: { p: THREE.Vector3; n: THREE.Vector3 }[] = []
  for (let guard = 0; spots.length < 64 && guard < 4000; guard++) {
    const [x, y, z, r] = puffs[Math.floor(rnd() * puffs.length)], a = rnd() * Math.PI * 2, u = rnd() * 1.75 - 0.75
    const n = new THREE.Vector3(Math.cos(a) * Math.sqrt(Math.max(0, 1 - u * u)), u, Math.sin(a) * Math.sqrt(Math.max(0, 1 - u * u)))
    if (n.z < -0.55) continue
    const p = new THREE.Vector3(x + n.x * r, y + n.y * r * 0.82, z + n.z * r)
    // ほかのかたまりの中に埋まる所と、近すぎる所は使わない
    if (puffs.some(([qx, qy, qz, qr]) => Math.hypot(p.x - qx, (p.y - qy) / 0.82, p.z - qz) < qr * 0.97) || spots.some((s) => s.p.distanceTo(p) < 0.24)) continue
    spots.push({ p, n })
  }
  const blossoms = sub(fc), fruits = sub(fc), face = new THREE.Vector3(0, 0, 1)
  const flower = (at: { p: THREE.Vector3; n: THREE.Vector3 }, s: number) => {
    const f = sub(blossoms); f.position.copy(at.p); f.quaternion.setFromUnitVectors(face, at.n); f.scale.setScalar(s)
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; off(place(f, new THREE.Mesh(new THREE.SphereGeometry(0.062, 7, 5), M(P.blossom)), Math.cos(a) * 0.062, Math.sin(a) * 0.062, 0.012, { sz: 0.35 })) }
    off(sph(f, 0.032, P.pollen, 0, 0, 0.032, { seg: 6 }))
  }
  // 日向夏: まるくて黄色い実に、小さな葉
  const fruit = (at: { p: THREE.Vector3; n: THREE.Vector3 }) => {
    const { x, y, z } = at.p
    sph(fruits, 0.115, P.fruit, x, y - 0.03, z, { seg: 12, sy: 0.95, rough: 0.5 }); off(sph(fruits, 0.02, P.leafD, x, y + 0.075, z, { seg: 5 }))
    off(place(fruits, new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 5), M(P.leafL)), x + 0.05, y + 0.085, z + 0.01, { sy: 0.22, sz: 0.55, rz: 0.4 }))
  }
  spots.forEach((s, i) => { if (i % 3 === 0) fruit(s); else flower(s, i % 2 ? 1 : 1.25) })
  // 花だけの段では、実の場所にも花を咲かせておく（実の段になったら、実に変わる）
  const early = sub(fc); spots.forEach((s, i) => { if (i % 3 === 0) { const keep = blossoms.children.length; flower(s, 1.1); early.add(blossoms.children[keep]) } })
  early.userData.early = true
  blossoms.userData.early = early

  // 葉の間の小さな電球（暗くなると灯る。昼はほとんど目立たない）
  const bulbs = sub(fc)
  spots.forEach((s, i) => { if (i % 4 === 1) off(place(bulbs, new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 5), k.glow), s.p.x + s.n.x * 0.05 + 0.1, s.p.y + s.n.y * 0.05 - 0.09, s.p.z + s.n.z * 0.05, {})) })

  // 5 鳥: 枝に小鳥が 2 羽（ときどき、ぴょこっと動く）
  const bird = (color: number, x: number, y: number, z: number, ry: number) => {
    const b = sub(full); b.position.set(x, y, z); b.rotation.y = ry
    sph(b, 0.105, color, 0, 0.1, 0, { seg: 12, sy: 0.95, sz: 1.12 }); sph(b, 0.08, color, 0, 0.215, 0.045, { seg: 12 })
    off(sph(b, 0.078, P.belly, 0, 0.088, 0.045, { seg: 10, sy: 0.9 }))
    off(place(b, new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 6), M(P.beak)), 0, 0.21, 0.14, { rx: Math.PI / 2 }))
    for (const s of [-1, 1]) { off(sph(b, 0.011, P.ink, s * 0.034, 0.235, 0.112, { seg: 6 })); off(place(b, new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M(color)), s * 0.098, 0.11, -0.02, { sx: 0.35, sy: 0.75, rx: -0.3 })) }
    box(b, 0.045, 0.014, 0.12, color, 0, 0.1, -0.15, { rx: 0.35 })
    k.merge(b)
    return b
  }
  const birds = [bird(P.sea, 0.52, by + 0.02, 0.05, 0.35), bird(P.coral, -0.72, 2.12, 0.16, -0.25)]

  k.merge(sprout); k.merge(mound); k.merge(yc); k.merge(young, (o) => o === yc)
  k.merge(blossoms); k.merge(fruits); k.merge(early)
  k.merge(fc, (o) => o === blossoms || o === fruits || o === early); k.merge(full, (o) => o === fc || birds.includes(o as THREE.Group))

  // ---------- 贈りもの ----------
  // 名札: 杭に、三日月のついた板（文字は書かない。LaRa が教えてくれる）
  const sign = sub(); sign.position.set(...TREE.sign); sign.rotation.y = 0.12
  for (const s of [-1, 1]) cyl(sign, 0.02, 0.024, 0.46, P.oakD, s * 0.15, 0.23, 0, { seg: 7 })
  box(sign, 0.46, 0.24, 0.035, P.oak, 0, 0.42, 0.012); box(sign, 0.5, 0.028, 0.045, P.oakD, 0, 0.552, 0.012)
  const moon = new THREE.ShapeGeometry(crescentShape(0.07)); off(place(sign, new THREE.Mesh(moon, M(P.pollen)), -0.12, 0.42, 0.032, { rz: 0.35 }))
  off(sph(sign, 0.034, P.leaf, 0.04, 0.44, 0.032, { seg: 8, sy: 0.6, sz: 0.2, rz: 0.5 })); off(sph(sign, 0.034, P.leaf, 0.1, 0.44, 0.032, { seg: 8, sy: 0.6, sz: 0.2, rz: -0.5 })); off(box(sign, 0.01, 0.09, 0.006, P.leafD, 0.07, 0.39, 0.033))

  // 名札の角に、小さな明かり（夜は、芽がまだ小さくても見える）
  cyl(sign, 0.007, 0.007, 0.07, P.ink, 0.21, 0.6, 0.012, { seg: 5 }); off(place(sign, new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), k.glow), 0.21, 0.66, 0.012, {}))
  // 明かりの輪は、名札から芽のほうへ。重ねるほど、まん中が明るい
  const ring = (r: number) => { const c = new THREE.CircleGeometry(r, 28); c.rotateX(-Math.PI / 2); return c }
  const pool = new THREE.Mesh(ring(1.25), new THREE.MeshBasicMaterial({ color: 0xffb65c, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending }))
  for (const r of [0.92, 0.6]) { const c = new THREE.Mesh(ring(r), pool.material); c.position.y = 0.004; pool.add(c) }
  pool.position.set(0.22, 0.035, 0.4); pool.visible = false; pool.renderOrder = 1; g.add(pool)

  // 木のベンチ: 丸太を半分に割った座面と、丸太の足
  const bench = sub(); bench.position.set(TREE.bench[0], 0, TREE.bench[1])
  const bw = TREE.benchW, bh = TREE.benchSeat
  box(bench, bw, 0.075, 0.36, P.oak, 0, bh - 0.037, 0); off(box(bench, bw, 0.012, 0.012, P.oakD, 0, bh + 0.002, 0.05)); off(box(bench, bw * 0.8, 0.012, 0.012, P.oakD, 0.08, bh + 0.002, -0.07))
  for (const s of [-1, 1]) { cyl(bench, 0.11, 0.12, bh - 0.075, P.trunk, s * (bw / 2 - 0.2), (bh - 0.075) / 2, 0, { seg: 10 }); cyl(bench, 0.085, 0.085, 0.012, P.oakD, s * (bw / 2 - 0.2), 0.006, 0, { seg: 10 }) }

  // ブランコ: 枝から 2 本のロープと、木の板。枝の高さ（木の大きさで変わる）に合わせて、ロープの長さを決める（setTree）
  const swingG = sub(); swingG.position.set(TREE.swing[0], 0, TREE.swing[1])
  const swing = sub(swingG)
  for (const s of [-1, 1]) {
    const rope = cyl(swing, 0.017, 0.017, 1, P.rope, s * 0.27, -0.5, 0, { seg: 6 }); rope.name = 'rope'
    const knot = sph(swing, 0.036, P.rope, s * 0.27, 0, 0, { seg: 7 }); knot.name = 'knot'
  }
  const plank = sub(swing); plank.name = 'plank'
  box(plank, 0.68, 0.045, 0.26, P.oak, 0, 0, 0); for (const s of [-1, 1]) sph(plank, 0.034, P.rope, s * 0.27, -0.03, 0, { seg: 7 })

  // 実のかご: 日向夏がいっぱい
  const basket = sub(); basket.position.set(...TREE.basket)
  cyl(basket, 0.23, 0.17, 0.2, P.basket, 0, 0.1, 0, { seg: 14 }); for (const y of [0.05, 0.12]) cyl(basket, 0.2 + y * 0.28, 0.196 + y * 0.28, 0.016, P.basketD, 0, y, 0, { seg: 14 })
  place(basket, new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.02, 6, 18), M(P.basketD)), 0, 0.2, 0, { rx: Math.PI / 2 })
  place(basket, new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.015, 6, 14, Math.PI), M(P.basketD)), 0, 0.2, -0.03, { rx: -0.35 })
  for (const [x, y, z] of [[0, 0.21, 0.06], [0.12, 0.2, -0.02], [-0.12, 0.2, 0], [0.05, 0.21, -0.12], [-0.07, 0.21, -0.1], [0, 0.31, -0.02], [0.09, 0.29, 0.07]] as const) sph(basket, 0.078, y > 0.25 ? P.fruit : P.fruitD, x, y, z, { seg: 10, rough: 0.5 })

  // 鳥の巣箱: 幹の正面に。三角の屋根と、丸い入口
  const house = sub(full); house.position.set(0.02, 1.32, 0.26)
  box(house, 0.27, 0.27, 0.19, P.cream, 0, 0, 0); off(cyl(house, 0.052, 0.052, 0.012, P.ink, 0, 0.03, 0.097, { seg: 14, rx: Math.PI / 2 })); cyl(house, 0.011, 0.011, 0.08, P.oakD, 0, -0.06, 0.13, { seg: 6, rx: Math.PI / 2 })
  for (const s of [-1, 1]) box(house, 0.25, 0.026, 0.28, P.coral, s * 0.085, 0.185, 0.01, { rz: -s * 0.72 })
  place(house, new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.1, 4), M(P.cream)), 0, 0.17, 0, { ry: Math.PI / 4, sz: 0.68 })

  const gifts = [sign, bench, swingG, basket, house]
  for (const x of [sign, bench, basket, house]) k.merge(x)
  k.merge(plank)
  return { g, mound, sprout, young, full, blossoms, fruits, birds, crowns: [yc, fc], gifts, swing, pool }
}

/** 段 l・大きさ s の姿にする（花・実・鳥・贈りものの出し入れと、ブランコのロープの長さ） */
export function shapeTree(t: LaraTree, l: number, s: number) {
  t.mound.visible = l === 0; t.sprout.visible = l === 1; t.young.visible = l === 2; t.full.visible = l >= 3
  for (const g of [t.sprout, t.young, t.full]) g.scale.setScalar(s)
  t.blossoms.visible = l >= 3; (t.blossoms.userData.early as THREE.Group).visible = l === 3; t.fruits.visible = l >= 4
  for (const b of t.birds) b.visible = l >= 5
  t.gifts.forEach((g, i) => { g.visible = l > i })
  // ロープ: 枝の下から、座る板まで
  const top = TREE.branch * s - 0.03, len = top - TREE.swingSeat
  t.swing.position.y = top
  for (const c of t.swing.children) { if (c.name === 'rope') { c.scale.y = len; c.position.y = -len / 2 } else if (c.name === 'plank') c.position.y = -len }
}
/** ブランコの、枝から座る板の上までの長さ（LaRa が乗ったときの場所を決めるのに使う） */
export const swingLength = (s: number) => TREE.branch * s - 0.03 - TREE.swingSeat
