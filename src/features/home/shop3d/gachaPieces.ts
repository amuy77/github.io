import * as THREE from 'three'
import { GACHA_T } from '../gacha'
import { BED, FURIN_Y } from './outside'
import { crescentShape, type RoomKit, type RoomPlaceOpts } from './roomPieces'

/**
 * 来店ガチャ（features/home/gacha.ts）の 3D: ガチャの機械（回す・カプセルが出る・開く）と、出てくる飾りのうち外に置くもの
 * （はにわ・しゃぼん玉・ほたる・風りん）。置き場所は outside.ts の GACHA と DECOR_AT、動かすのは shopScene.ts（stepGachaScene / stepDecor）。
 * どれも足元を原点、正面を +z に作る
 */
const P = {
  oak: 0xdcbf95, oakD: 0xb08d63, coral: 0xf08a6b, coralD: 0xd9704f, cream: 0xfff4dd, white: 0xffffff, mustard: 0xe9b04f, mint: 0x9fd4c7, sea: 0x4fa3b8,
  ink: 0x2b2420, clay: 0xc88a5c, clayD: 0x9c6440, leaf: 0x4f8f5a, glass: 0xdff1f4,
}
/** 機械の中に見えるカプセルの色 */
const BALLS = [P.coral, P.mint, P.mustard, P.sea, P.cream]

export interface GachaMachine {
  g: THREE.Group
  /** 回すレバー */
  crank: THREE.Group
  /** 中のカプセル（回すと、がらがら動く） */
  balls: THREE.Group
  /** 出てくるカプセル（下半分の色は、中身の種類ごと） */
  capsule: THREE.Group
  top: THREE.Group
  bottom: THREE.Group
  tint: THREE.MeshStandardMaterial
  /** 開いたときの光（輪と、とびちる星） */
  halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  stars: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]
  /** まわせる日のしるし: 上の三日月が光る */
  moon: THREE.MeshStandardMaterial
  /** まわし始めた時刻（−1 = まわしていない） */
  at: number
}

/** ガチャの機械: 木の台・コーラル色の箱・ガラスのドーム（中にカプセル）・からし色のレバー・屋根の上の三日月 */
export function buildGachaMachine(k: RoomKit): GachaMachine {
  const { box, cyl, sph, M, place } = k
  const g = new THREE.Group()
  const off = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; m.receiveShadow = false; return m }
  // 台
  box(g, 0.58, 0.05, 0.5, P.oak, 0, 0.27, 0)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.026, 0.032, 0.26, P.oakD, sx * 0.23, 0.13, sz * 0.19, { seg: 7 })
  box(g, 0.44, 0.03, 0.03, P.oakD, 0, 0.12, -0.19); box(g, 0.44, 0.03, 0.03, P.oakD, 0, 0.12, 0.19)
  // 箱
  box(g, 0.5, 0.36, 0.42, P.coral, 0, 0.475, 0)
  box(g, 0.54, 0.035, 0.46, P.cream, 0, 0.672, 0); box(g, 0.54, 0.03, 0.46, P.coralD, 0, 0.306, 0)
  box(g, 0.42, 0.28, 0.02, P.cream, 0, 0.485, 0.212)
  // 出てくる口と受け皿
  off(box(g, 0.15, 0.11, 0.012, P.ink, 0.115, 0.4, 0.224)); box(g, 0.19, 0.022, 0.09, P.coralD, 0.115, 0.338, 0.255)
  // スタンプを押した日に回せるしるし（小さな星）
  const star = new THREE.Shape()
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.02 : 0.044; if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r); else star.moveTo(Math.cos(a) * r, Math.sin(a) * r) }
  star.closePath()
  off(place(g, new THREE.Mesh(new THREE.ShapeGeometry(star), M(P.mustard)), 0.115, 0.55, 0.2235, {}))
  // ドーム: ガラスの中に、カプセルがいっぱい
  const balls = new THREE.Group(); g.add(balls); balls.position.set(0, 0.69, 0)
  const rows: [number, number, number][] = [[0, 0.06, 7], [0.115, 0.17, 7], [0.2, 0.09, 4]]
  let n = 0
  for (const [y, r, c] of rows) for (let i = 0; i < c; i++) {
    const a = (i / c) * Math.PI * 2 + y * 9, rr = i % 2 ? r + 0.05 : r + 0.015
    off(sph(balls, 0.062, BALLS[n++ % BALLS.length], Math.cos(a) * Math.min(rr, 0.17), 0.06 + y * 0.9, Math.sin(a) * Math.min(rr, 0.17), { seg: 9, rough: 0.45 }))
  }
  const dome = new THREE.SphereGeometry(0.255, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)
  const glass = new THREE.Mesh(dome, new THREE.MeshStandardMaterial({ color: P.glass, roughness: 0.08, transparent: true, opacity: 0.28, depthWrite: false }))
  glass.position.set(0, 0.79, 0); glass.renderOrder = 2; g.add(glass)
  // ガラスの光（白いすじ）
  const shine = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.011, 5, 10, 0.7), new THREE.MeshBasicMaterial({ color: P.white, transparent: true, opacity: 0.8, depthWrite: false }))
  shine.position.set(0, 0.8, 0.165); shine.rotation.set(-0.25, 0, 2.0); shine.renderOrder = 3; shine.raycast = () => {}; g.add(shine)
  // 屋根と三日月
  cyl(g, 0.1, 0.17, 0.06, P.coral, 0, 1.04, 0, { seg: 18 }); cyl(g, 0.035, 0.05, 0.05, P.cream, 0, 1.09, 0, { seg: 10 })
  const moon = new THREE.MeshStandardMaterial({ color: P.mustard, roughness: 0.6, emissive: 0xffc977, emissiveIntensity: 0 })
  const mg = new THREE.ExtrudeGeometry(crescentShape(0.105), { depth: 0.035, bevelEnabled: false, curveSegments: 14 }); mg.translate(0, 0, -0.0175)
  place(g, new THREE.Mesh(mg, moon), 0, 1.205, 0, { rz: 0.35 })
  // レバー（丸い座と、つまみ）
  const crank = new THREE.Group(); g.add(crank); crank.position.set(-0.095, 0.485, 0.225)
  cyl(crank, 0.078, 0.078, 0.02, P.white, 0, 0, 0.008, { seg: 20, rx: Math.PI / 2 })
  box(crank, 0.15, 0.036, 0.038, P.mustard, 0, 0, 0.036); for (const sx of [-1, 1]) cyl(crank, 0.018, 0.018, 0.038, P.mustard, sx * 0.075, 0, 0.036, { seg: 10, rx: Math.PI / 2 })
  k.merge(crank); k.merge(balls)

  // 出てくるカプセル: 上半分は白、下半分は中身の種類の色。まんなかに帯
  const capsule = new THREE.Group(); g.add(capsule); capsule.visible = false
  const top = new THREE.Group(), bottom = new THREE.Group(); capsule.add(top, bottom)
  const tint = new THREE.MeshStandardMaterial({ color: P.coral, roughness: 0.4, side: THREE.DoubleSide })
  place(top, new THREE.Mesh(new THREE.SphereGeometry(0.066, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: P.white, roughness: 0.25, side: THREE.DoubleSide })), 0, 0.002, 0, {})
  place(bottom, new THREE.Mesh(new THREE.SphereGeometry(0.066, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), tint), 0, -0.002, 0, {})
  off(place(bottom, new THREE.Mesh(new THREE.TorusGeometry(0.0665, 0.005, 6, 22), tint), 0, 0, 0, { rx: Math.PI / 2 }))
  const add = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  const halo = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(new THREE.RingGeometry(0.1, 0.13, 32), add(0xffe9a6)); halo.visible = false; halo.raycast = () => {}; g.add(halo)
  const stars = Array.from({ length: 9 }, (_, i) => {
    const s = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color: [0xffd95a, 0xf08a6b, 0x9fd4c7][i % 3], transparent: true, depthWrite: false, side: THREE.DoubleSide }))
    s.visible = false; s.raycast = () => {}; g.add(s); return s
  })
  k.merge(g, (o) => o === crank || o === balls || o === capsule || o === glass || o === shine || o === halo || (stars as THREE.Object3D[]).includes(o))
  return { g, crank, balls, capsule, top, bottom, tint, halo, stars, moon, at: -1 }
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x)), ease = (u: number) => u * u * (3 - 2 * u)
/** カプセルが浮かんでくる場所（機械の正面。機械の座標） */
export const CAPSULE_AT: readonly [number, number, number] = [0, 0.86, 0.74]
/**
 * 機械を動かす。t: いまの時刻、ready: まわせる（三日月が光って、ときどき小さくゆれる）、still: 動きを減らす設定。
 * 動いているあいだ true（描き直しがいる）
 */
export function stepGachaMachine(m: GachaMachine, t: number, ready: boolean, dark: boolean, still: boolean): boolean {
  const u = m.at < 0 ? -1 : t - m.at
  // 三日月: まわせる日は、ゆっくり光る。夜はうっすら
  m.moon.emissiveIntensity = ready ? (still ? 0.75 : 0.65 + Math.sin(t * 2.6) * 0.3) : dark ? 0.35 : 0
  if (u < 0 || still) {
    m.capsule.visible = m.halo.visible = false; for (const s of m.stars) s.visible = false
    m.crank.rotation.z = 0; m.balls.rotation.y = 0; m.balls.position.y = 0.69
    // まわせるとき: 4 秒に 1 回、「こっちだよ」と小さくゆれる
    const w = (t % 4) / 0.7
    m.g.rotation.z = ready && !still && w < 1 ? Math.sin(w * Math.PI * 5) * 0.035 * (1 - w) : 0
    return ready && !still
  }
  const T = GACHA_T
  // レバー: 半回転ずつ 2 回（がちゃ、がちゃ）
  const h1 = ease(clamp01((u - T.crank) / 0.38)), h2 = ease(clamp01((u - T.crank2) / 0.38))
  m.crank.rotation.z = -(h1 + h2) * Math.PI
  const shake = u < T.drop ? 1 : Math.max(0, 1 - (u - T.drop) / 0.3)
  m.balls.rotation.y = (h1 + h2) * 0.45; m.balls.position.y = 0.69 + Math.abs(Math.sin(u * 21)) * 0.014 * shake
  m.g.rotation.z = Math.sin(u * 27) * 0.012 * shake
  // カプセル: 口から受け皿へころん → 正面へ浮かんで大きく → ふるえて → ぱかっ
  m.capsule.visible = u >= T.drop && u < T.open + 0.55
  if (m.capsule.visible) {
    const [ex, ey, ez] = CAPSULE_AT, f = clamp01((u - T.drop) / 0.34), r = ease(clamp01((u - T.rise) / 0.6)), o = clamp01((u - T.open) / 0.5)
    const bounce = f < 1 ? 0 : Math.abs(Math.sin((u - T.drop - 0.34) * 14)) * 0.02 * Math.max(0, 1 - (u - T.drop - 0.34) / 0.2)
    const sx = 0.115, sy = 0.44 - f * f * 0.028 + bounce, sz = 0.19 + f * 0.09
    m.capsule.position.set(sx + (ex - sx) * r, sy + (ey - sy) * r + Math.sin(Math.PI * r) * 0.12, sz + (ez - sz) * r)
    m.capsule.scale.setScalar(1 + r * 1.5)
    const quiver = u > T.open - 0.28 && u < T.open ? Math.sin(u * 60) * 0.12 : 0
    m.capsule.rotation.set((1 - r) * f * 2.2, 0, quiver + (1 - r) * 0.5)
    m.top.position.y = o * 0.16; m.top.rotation.z = -o * 1.1; m.bottom.position.y = -o * 0.1; m.bottom.rotation.z = o * 0.5
    const fade = 1 - ease(clamp01((o - 0.35) / 0.65)); m.top.scale.setScalar(Math.max(0.001, fade)); m.bottom.scale.setScalar(Math.max(0.001, fade))
  }
  // 開いた光: 輪が広がって、星がとびちる
  const b = (u - T.open) / 0.9, lit = b >= 0 && b < 1
  m.halo.visible = lit
  if (lit) { m.halo.position.set(...CAPSULE_AT); m.halo.scale.setScalar(1 + b * 4.5); m.halo.material.opacity = 0.9 * (1 - b) }
  m.stars.forEach((s, i) => {
    s.visible = lit
    if (!lit) return
    const a = (i / m.stars.length) * Math.PI * 2 + 0.3, d = 0.1 + ease(Math.min(1, b * 1.3)) * (0.42 + (i % 3) * 0.1)
    s.position.set(CAPSULE_AT[0] + Math.cos(a) * d, CAPSULE_AT[1] + Math.sin(a) * d - b * b * 0.18, CAPSULE_AT[2] + 0.02)
    s.rotation.z = b * 4 + i; s.scale.setScalar(1.5 * (1 - b * 0.7)); s.material.opacity = 1 - b * b
  })
  if (u > T.open + 1) { m.at = -1; m.g.rotation.z = 0 }
  return true
}

// ---------- 外に置く飾り ----------
export interface GachaDecor {
  bubbles: THREE.Group
  puffs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]
  fireflies: THREE.Group
  bugs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]
  bell: THREE.Group
  strip: THREE.Group
}
/** piece: shopScene の buildDecor の「飾りを 1 つ作る」（置き場所の原点に、見えないまとまりを作る） */
export function buildGachaDecor(k: RoomKit, piece: (id: 'haniwa' | 'bubbles' | 'fireflies' | 'furin', y?: number) => THREE.Group): GachaDecor {
  const { box, cyl, sph, M, place } = k
  const off = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; m.receiveShadow = false; return m }
  const tube = (p: THREE.Object3D, pts: [number, number, number][], r: number, color: number, o: RoomPlaceOpts = {}) =>
    place(p, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), 14, r, 7, false), M(color)), 0, 0, 0, o)

  // はにわ: 丸い筒の体・まるい目と口・片手を上げて、片手は腰。頭に小さな結び
  const hn = piece('haniwa'); hn.rotation.y = 0.5
  cyl(hn, 0.17, 0.2, 0.05, P.clayD, 0, 0.025, 0, { seg: 18 })
  cyl(hn, 0.125, 0.155, 0.42, P.clay, 0, 0.25, 0, { seg: 18 })
  cyl(hn, 0.142, 0.146, 0.035, P.clayD, 0, 0.27, 0, { seg: 18 })
  cyl(hn, 0.118, 0.122, 0.26, P.clay, 0, 0.58, 0, { seg: 18 }); sph(hn, 0.118, P.clay, 0, 0.71, 0, { seg: 16, sy: 0.75 })
  cyl(hn, 0.128, 0.128, 0.022, P.clayD, 0, 0.7, 0, { seg: 18 }); sph(hn, 0.036, P.clayD, 0, 0.815, 0, { seg: 8 })
  for (const sx of [-1, 1]) { off(sph(hn, 0.023, P.ink, sx * 0.046, 0.635, 0.108, { seg: 9, sy: 0.72, sz: 0.4 })); off(sph(hn, 0.02, 0xe59a78, sx * 0.078, 0.592, 0.092, { seg: 8, sy: 0.7, sz: 0.4 })) }
  off(sph(hn, 0.03, P.ink, 0, 0.565, 0.112, { seg: 10, sy: 1.15, sz: 0.4 }))
  tube(hn, [[-0.115, 0.43, 0], [-0.21, 0.5, 0.02], [-0.225, 0.66, 0.03]], 0.034, P.clay); sph(hn, 0.036, P.clay, -0.225, 0.665, 0.03, { seg: 8 })
  tube(hn, [[0.115, 0.43, 0], [0.225, 0.37, 0.02], [0.15, 0.29, 0.08]], 0.034, P.clay)

  // しゃぼん玉: 小さな木の台に、液のびんと、輪っかの付いた棒。そこから玉が、ふわふわ上がっていく（stepGachaDecor）
  const bb = piece('bubbles')
  cyl(bb, 0.15, 0.15, 0.03, P.oak, 0, 0.3, 0, { seg: 16 }); cyl(bb, 0.035, 0.05, 0.29, P.oakD, 0, 0.145, 0, { seg: 8 }); cyl(bb, 0.11, 0.12, 0.025, P.oakD, 0, 0.012, 0, { seg: 14 })
  cyl(bb, 0.05, 0.055, 0.11, P.mint, -0.045, 0.37, 0, { seg: 12, rough: 0.35 }); cyl(bb, 0.03, 0.05, 0.03, P.mint, -0.045, 0.44, 0, { seg: 12, rough: 0.35 })
  cyl(bb, 0.008, 0.008, 0.26, P.coral, 0.05, 0.43, 0, { seg: 6, rz: -0.35 })
  place(bb, new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.009, 7, 18), M(P.coral)), 0.108, 0.595, 0, { rz: -0.35, ry: 0.5 })
  const puffMat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.42, depthWrite: false, emissive: c, emissiveIntensity: 0.18 })
  const bubbleGeo = new THREE.SphereGeometry(1, 14, 10)
  const puffs = Array.from({ length: 9 }, (_, i) => {
    const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(bubbleGeo, puffMat([0xcfeaf7, 0xf7d6e6, 0xd9f3df][i % 3])); m.renderOrder = 3; m.raycast = () => {}; bb.add(m)
    // つやの点（どの向きからも見えるように、少し上の手前）
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), new THREE.MeshBasicMaterial({ color: P.white, transparent: true, opacity: 0.9, depthWrite: false })); s.position.set(0.32, 0.5, 0.6); s.renderOrder = 4; s.raycast = () => {}; m.add(s)
    return m
  })

  // ほたるのあかり: 花壇のかどに小さな草のランプ。夜になると、花壇のまわりを光がとぶ（stepGachaDecor）
  const ff = piece('fireflies')
  const bw = (BED.x1 - BED.x0) / 2, bd = (BED.z1 - BED.z0) / 2
  for (const [x, z, h] of [[-bw + 0.05, bd - 0.05, 0.62], [bw - 0.05, bd - 0.05, 0.54]] as [number, number, number][]) {
    tube(ff, [[x, BED.h, z], [x + 0.01, h - 0.05, z], [x - Math.sign(x) * 0.05, h + 0.02, z + 0.02], [x - Math.sign(x) * 0.09, h - 0.03, z + 0.03]], 0.009, P.leaf)
    off(place(ff, new THREE.Mesh(new THREE.SphereGeometry(0.038, 9, 7), k.glow), x - Math.sign(x) * 0.095, h - 0.065, z + 0.032, { sy: 1.2 }))
  }
  const bugGeo = new THREE.SphereGeometry(0.024, 7, 5), haloGeo = new THREE.CircleGeometry(0.1, 16)
  const bugs = Array.from({ length: 10 }, () => {
    const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(bugGeo, new THREE.MeshBasicMaterial({ color: 0xe9ff8a, transparent: true, depthWrite: false })); m.raycast = () => {}; m.visible = false; ff.add(m)
    const a = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ color: 0xc8f060, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })); a.raycast = () => {}; m.add(a)
    return m
  })

  // 風りん: テラスの柱から腕木でつるした、ガラスの風りん。短冊が風でゆれる
  const fr = piece('furin', FURIN_Y)
  cyl(fr, 0.014, 0.014, 0.4, P.oakD, 0.14, 0.02, 0.14, { seg: 6, rz: Math.PI / 2, ry: -Math.PI / 4 })
  const bell = new THREE.Group(); fr.add(bell); bell.position.set(0.26, 0.02, 0.26)
  off(cyl(bell, 0.003, 0.003, 0.09, P.ink, 0, -0.045, 0, { seg: 4 }))
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), new THREE.MeshStandardMaterial({ color: 0xbfe6f0, roughness: 0.1, transparent: true, opacity: 0.62, side: THREE.DoubleSide, emissive: 0x7cc4d8, emissiveIntensity: 0.12 }))
  cup.position.y = -0.2; cup.castShadow = true; bell.add(cup)
  // ガラスの絵: 赤い金魚のかわりに、日向夏の実 2 つと葉
  for (const [a, c] of [[0.2, P.mustard], [1.1, P.mustard], [0.65, P.leaf]] as [number, number][]) off(sph(bell, 0.026, c, Math.sin(a) * 0.112, -0.2, Math.cos(a) * 0.112, { seg: 8, sy: c === P.leaf ? 0.5 : 1, sz: 0.6 }))
  off(cyl(bell, 0.0035, 0.0035, 0.3, P.ink, 0, -0.27, 0, { seg: 4 })); off(sph(bell, 0.018, P.mustard, 0, -0.27, 0, { seg: 7 }))
  const strip = new THREE.Group(); bell.add(strip); strip.position.y = -0.4
  box(strip, 0.075, 0.24, 0.006, P.white, 0, -0.12, 0); off(box(strip, 0.075, 0.035, 0.008, P.coral, 0, -0.018, 0)); off(box(strip, 0.075, 0.02, 0.008, P.sea, 0, -0.215, 0))

  k.merge(hn); k.merge(bb, (o) => (puffs as THREE.Object3D[]).includes(o)); k.merge(ff, (o) => (bugs as THREE.Object3D[]).includes(o)); k.merge(strip); k.merge(bell, (o) => o === cup || o === strip); k.merge(fr, (o) => o === bell)
  return { bubbles: bb, puffs, fireflies: ff, bugs, bell, strip }
}
/** 飾りを動かす: しゃぼん玉は上がっていく、ほたるは夜だけとぶ、風りんは風でゆれる。raining: 雨や雪（しゃぼん玉とほたるは休み） */
export function stepGachaDecor(d: GachaDecor, t: number, on: ReadonlySet<string>, night: boolean, raining: boolean, still: boolean, faceYaw: number) {
  if (on.has('bubbles')) d.puffs.forEach((m, i) => {
    m.visible = !raining
    if (raining) return
    // 1 つ 5 秒ほどで上がって、上でぱちんと消える。動きを減らす設定では、浮いたまま
    const life = 5 + (i % 3) * 0.7, u = still ? (i + 1) / 10 : ((t + i * 1.37) % life) / life
    const size = (0.045 + (i % 4) * 0.016) * Math.min(1, u * 7) * (u > 0.97 ? 1.25 : 1)
    m.scale.setScalar(size)
    m.position.set(0.11 + Math.sin(i * 2.1) * 0.55 * u + Math.sin(t * 0.9 * (still ? 0 : 1) + i) * 0.07 * u, 0.62 + u * 1.75, Math.cos(i * 1.7) * 0.5 * u)
    m.material.opacity = 0.42 * Math.min(1, (1 - u) * 12)
  })
  if (on.has('fireflies')) d.bugs.forEach((m, i) => {
    m.visible = night && !raining
    if (!m.visible) return
    const a = (still ? 0 : t * (0.16 + (i % 3) * 0.05)) + i * 0.63 * 2
    m.position.set(Math.cos(a) * (1.15 + Math.sin(i * 3.1) * 0.4), 0.62 + Math.sin((still ? 0 : t * 0.7) + i * 1.9) * 0.28 + (i % 4) * 0.08, Math.sin(a * 1.13) * (0.55 + (i % 3) * 0.12))
    const blink = still ? 0.9 : 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.7 + i * 2.3))
    m.material.opacity = blink; const halo = m.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; halo.material.opacity = 0.45 * blink; halo.rotation.y = faceYaw
  })
  if (on.has('furin') && !still) { d.bell.rotation.z = Math.sin(t * 1.5) * 0.07; d.strip.rotation.y = 0.7 + Math.sin(t * 1.1) * 0.7; d.strip.rotation.x = Math.sin(t * 2.3) * 0.16 }
}
