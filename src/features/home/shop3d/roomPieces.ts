import * as THREE from 'three'

/**
 * 模様替えで置くもの（features/home/shells.ts の id）の 3D の姿と、かべ紙・ゆか・ラグの柄。
 * 置き方の決まりは features/home/room.ts、置く・動かすのは shopScene.ts（setRoom / stepRoom）。
 * 家具は足元を原点、正面を +z に作る。かべ飾りは、かべに付く面のまん中を原点、正面を +z に作る
 */
export type RoomMatOpts = { rough?: number; metal?: number; flat?: boolean; alpha?: number; emissive?: number; ei?: number; double?: boolean }
export type RoomPlaceOpts = RoomMatOpts & { ry?: number; rx?: number; rz?: number; seg?: number; sx?: number; sy?: number; sz?: number }
type Prim3 = (p: THREE.Object3D, a: number, b: number, c: number, color: number, x: number, y: number, z: number, o?: RoomPlaceOpts) => THREE.Mesh
/** shopScene の部品づくりの道具（同じ色は同じ材質を使い回す） */
export interface RoomKit {
  box: Prim3
  cyl: (p: THREE.Object3D, rt: number, rb: number, h: number, color: number, x: number, y: number, z: number, o?: RoomPlaceOpts) => THREE.Mesh
  sph: (p: THREE.Object3D, r: number, color: number, x: number, y: number, z: number, o?: RoomPlaceOpts) => THREE.Mesh
  M: (color: number, o?: RoomMatOpts) => THREE.MeshStandardMaterial
  place: <T extends THREE.Mesh>(p: THREE.Object3D, mesh: T, x: number, y: number, z: number, o: RoomPlaceOpts) => T
  /** 暗くなると灯る電球の材質（ガーランドと同じ） */
  glow: THREE.Material
  /** 動かない部品を、色ごとに 1 つへまとめる（skip が true のものは、そのまま） */
  merge: (g: THREE.Object3D, skip?: (o: THREE.Object3D) => boolean) => void
}
/** 動くところ（shopScene.stepRoom が動かす） */
export interface RoomLive {
  /** レコードの盤 */
  disc: THREE.Group
  /** 水槽の魚（x を行き来する） */
  fish: THREE.Group[]
  /** まきストーブの火（窓の明かり） */
  fire: THREE.MeshStandardMaterial
  /** 望遠鏡の筒（のぞく人のほうへ向ける） */
  scope: THREE.Group
  /** かべ時計の針 */
  hour: THREE.Group
  minute: THREE.Group
  /** 三日月のネオン */
  neon: THREE.MeshStandardMaterial
  /** フロアランプのかさ（暗くなると、内から灯ったように光る）と、床に落ちるあかりの輪 */
  shade: THREE.MeshStandardMaterial
  pool: THREE.Mesh
  /** 水槽のガラス（暗くなると、水の色にうっすら光る） */
  tank: THREE.MeshStandardMaterial
}

const P = {
  oak: 0xdcbf95, oakD: 0xb08d63, woodDD: 0x5e4636, whiteWood: 0xf1ebe0, ink: 0x1f1a16, white: 0xffffff, cream: 0xfff4dd,
  mint: 0x9fd4c7, sea: 0x4fa3b8, coral: 0xf08a6b, mustard: 0xe9b04f, terracotta: 0xc9774f, rattan: 0xcaa46a, rattanD: 0xa9834f,
  leafD: 0x2f6440, leaf: 0x4f8f5a, sand: 0xe6d2a8, shell: 0xf6e7da, jute: 0xcdb48a, whale: 0x6aa9c9, whaleL: 0xdcecf2, iron: 0x3a3532, hibiscus: 0xf5754f,
}

/** 三日月の形（LaRa のしるし。右が欠ける）。r = 半径 */
export function crescentShape(r: number): THREE.Shape {
  const s = new THREE.Shape()
  s.absarc(0, 0, r, 0.829, 5.454, false)
  s.absarc(0.42 * r, 0, 0.78 * r, 5.047, 1.236, true)
  return s
}

/** 模様替えで置くもの全部（id → まとまり）を作る。どれも、はじめは見えない */
export function buildRoomPieces(k: RoomKit): { pieces: Map<string, THREE.Group>; live: RoomLive } {
  const { box, cyl, sph, M, place } = k
  const pieces = new Map<string, THREE.Group>()
  const piece = (id: string) => { const g = new THREE.Group(); g.visible = false; g.userData.room = id; pieces.set(id, g); return g }
  const noShadow = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; return m }
  const cone = (p: THREE.Object3D, r: number, h: number, color: number, x: number, y: number, z: number, seg = 10, o: RoomPlaceOpts = {}) => place(p, new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), M(color, o)), x, y, z, o)
  const flower = (p: THREE.Object3D, x: number, y: number, z: number, color: number, r: number) => {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; sph(p, r * 0.62, color, x + Math.cos(a) * r * 0.6, y, z + Math.sin(a) * r * 0.6, { seg: 6, sy: 0.45 }) }
    sph(p, r * 0.3, P.mustard, x, y + r * 0.25, z, { seg: 6 })
  }

  // ---------- 家具 ----------
  // 花のサイドテーブル: 丸い天板・3 本あし・白い花びんにハイビスカス
  const st = piece('sidetable')
  cyl(st, 0.27, 0.27, 0.035, P.oak, 0, 0.5, 0, { seg: 20 })
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; cyl(st, 0.016, 0.02, 0.5, P.oakD, Math.cos(a) * 0.17, 0.25, Math.sin(a) * 0.17, { seg: 6, rz: -Math.cos(a) * 0.16, rx: Math.sin(a) * 0.16 }) }
  cyl(st, 0.055, 0.07, 0.17, P.white, 0, 0.6, 0, { seg: 12, rough: 0.4 })
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + 0.4, fx = Math.cos(a) * 0.07, fz = Math.sin(a) * 0.07, fy = 0.83 + (i % 2) * 0.07
    cyl(st, 0.006, 0.006, fy - 0.66, P.leafD, fx * 0.6, (fy + 0.66) / 2, fz * 0.6, { seg: 4 })
    flower(st, fx, fy, fz, i === 1 ? 0xf5a54a : P.hibiscus, 0.075)
  }

  // ゴムの木: 素焼きの鉢・まっすぐな幹・つやのある大きな葉
  const pl = piece('plant')
  cyl(pl, 0.21, 0.16, 0.34, P.terracotta, 0, 0.17, 0, { seg: 16 }); cyl(pl, 0.225, 0.225, 0.04, P.terracotta, 0, 0.34, 0, { seg: 16 })
  cyl(pl, 0.18, 0.18, 0.02, P.woodDD, 0, 0.345, 0, { seg: 14 })
  cyl(pl, 0.022, 0.03, 1.0, 0x6d5642, 0, 0.84, 0, { seg: 7 })
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, y = 0.62 + i * 0.075, len = 0.25 - i * 0.008, tilt = 0.5 + (i % 3) * 0.12
    const leaf = new THREE.Group(); pl.add(leaf); leaf.position.set(0, y, 0); leaf.rotation.y = a
    const inner = new THREE.Group(); leaf.add(inner); inner.rotation.x = -tilt
    sph(inner, 1, i % 2 ? 0x2f6b47 : 0x3c7d55, 0, 0.012, len * 0.62 + 0.03, { seg: 8, sx: len * 0.42, sy: 0.014, sz: len * 0.62, rough: 0.45 })
  }
  cone(pl, 0.022, 0.13, 0xb5563f, 0, 1.4, 0, 6)

  // ビーズクッション: 沈んだ座面と、うしろのもたれ
  const cu = piece('cushion')
  sph(cu, 0.44, P.coral, 0, 0.17, 0.02, { seg: 14, sy: 0.42, rough: 1 })
  sph(cu, 0.36, P.coral, 0, 0.33, -0.17, { seg: 12, sy: 0.72, sz: 0.62, rough: 1 })
  sph(cu, 0.2, 0xf6a58c, 0, 0.27, 0.1, { seg: 10, sy: 0.3, sx: 1.25, rough: 1 })
  cyl(cu, 0.035, 0.035, 0.015, P.cream, 0, 0.59, -0.17, { seg: 8 })

  // フロアランプ: 丸い台・細い柱・ラタンのかさ。暗くなると、かさが内から灯って、床にあかりの輪が落ちる（stepRoom）
  const la = piece('lamp')
  cyl(la, 0.17, 0.19, 0.035, P.ink, 0, 0.018, 0, { seg: 16 })
  cyl(la, 0.014, 0.014, 1.3, P.ink, 0, 0.68, 0, { seg: 6 })
  const shade = new THREE.MeshStandardMaterial({ color: P.rattan, roughness: 1, emissive: 0xffb257, emissiveIntensity: 0 })
  const shadeMesh = place(la, new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.25, 0.3, 14), shade), 0, 1.42, 0, {})
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.85, 28), new THREE.MeshBasicMaterial({ color: 0xffb862, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }))
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.03; pool.visible = false; pool.renderOrder = 2; la.add(pool)
  for (const [y, r] of [[1.29, 0.246], [1.42, 0.192], [1.55, 0.136]] as [number, number][]) noShadow(place(la, new THREE.Mesh(new THREE.TorusGeometry(r, 0.01, 4, 18), M(P.rattanD)), 0, y, 0, { rx: Math.PI / 2 }))
  noShadow(place(la, new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), k.glow), 0, 1.29, 0, {}))

  // くじらのぬいぐるみ: まるい体・白いおなか・尾びれ・しおふき
  const ph = piece('plush')
  sph(ph, 0.34, P.whale, 0, 0.27, 0, { seg: 14, sx: 0.98, sy: 0.8, sz: 1.22, rough: 1 })
  sph(ph, 0.31, P.whaleL, 0, 0.2, 0.05, { seg: 12, sx: 0.9, sy: 0.62, sz: 1.2, rough: 1 })
  sph(ph, 0.11, P.whale, 0, 0.3, -0.44, { seg: 8, sx: 0.8, sy: 0.7, sz: 1.3, rough: 1 })
  for (const sx of [-1, 1]) {
    sph(ph, 0.13, P.whale, sx * 0.12, 0.38, -0.58, { seg: 8, sx: 1, sy: 0.32, sz: 0.7, ry: sx * 0.6, rough: 1 })
    sph(ph, 0.1, P.whale, sx * 0.34, 0.16, 0.12, { seg: 8, sx: 0.9, sy: 0.3, sz: 0.6, rz: -sx * 0.5, rough: 1 })
    sph(ph, 0.026, P.ink, sx * 0.25, 0.34, 0.3, { seg: 6 })
  }
  cyl(ph, 0.012, 0.012, 0.1, P.white, 0, 0.58, 0.06, { seg: 5 })
  for (const sx of [-1, 1]) sph(ph, 0.035, P.white, sx * 0.05, 0.65, 0.06, { seg: 6 })

  // レコードプレーヤー: 脚つきの棚（中にレコード）・プレーヤー・回る盤・アーム
  const rc = piece('record')
  box(rc, 0.72, 0.4, 0.4, P.oak, 0, 0.36, 0)
  box(rc, 0.64, 0.3, 0.02, P.woodDD, 0, 0.36, 0.192)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(rc, 0.02, 0.014, 0.17, P.oakD, sx * 0.3, 0.085, sz * 0.15, { seg: 6, rz: -sx * 0.12 })
  for (let i = 0; i < 9; i++) box(rc, 0.028, 0.24 + (i % 3) * 0.015, 0.02, [P.coral, P.sea, P.mustard, P.cream, P.mint][i % 5], -0.26 + i * 0.065, 0.345, 0.2, { rz: i === 8 ? 0.22 : 0 })
  box(rc, 0.46, 0.07, 0.34, P.whiteWood, -0.08, 0.595, 0)
  const disc = new THREE.Group(); rc.add(disc); disc.position.set(-0.13, 0.636, 0)
  cyl(disc, 0.14, 0.14, 0.012, P.ink, 0, 0, 0, { seg: 22, rough: 0.35 })
  cyl(disc, 0.05, 0.05, 0.014, P.coral, 0, 0.002, 0, { seg: 12 })
  noShadow(box(disc, 0.075, 0.003, 0.012, 0x6b6660, 0.095, 0.007, 0))
  cyl(rc, 0.02, 0.02, 0.04, 0x9a9a9a, 0.1, 0.65, -0.11, { seg: 8, metal: 0.5, rough: 0.4 })
  box(rc, 0.012, 0.012, 0.2, 0x9a9a9a, 0.06, 0.668, -0.03, { ry: -0.42, metal: 0.5, rough: 0.4 })
  cyl(rc, 0.05, 0.06, 0.12, P.mint, 0.27, 0.62, 0.06, { seg: 10 }); sph(rc, 0.07, P.leaf, 0.27, 0.72, 0.06, { seg: 7, sy: 0.9 })

  // 水槽: 木の台・ガラスの水槽・砂・水草・行き来する小さな魚
  const aq = piece('aquarium')
  box(aq, 0.84, 0.46, 0.42, P.oak, 0, 0.29, 0)
  box(aq, 0.36, 0.3, 0.02, P.oakD, -0.2, 0.3, 0.212); box(aq, 0.36, 0.3, 0.02, P.oakD, 0.2, 0.3, 0.212)
  for (const sx of [-1, 1]) sph(aq, 0.02, P.mustard, sx * 0.05, 0.32, 0.225, { seg: 6 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(aq, 0.05, 0.06, 0.05, P.oakD, sx * 0.36, 0.03, sz * 0.16)
  box(aq, 0.72, 0.035, 0.32, P.sand, 0, 0.54, 0)
  for (const [x, z, h] of [[-0.26, -0.06, 0.26], [-0.2, -0.1, 0.18], [0.27, -0.08, 0.22]] as [number, number, number][]) cyl(aq, 0.012, 0.018, h, P.leaf, x, 0.555 + h / 2, z, { seg: 5, rz: x > 0 ? -0.12 : 0.1 })
  sph(aq, 0.05, 0xaaa59c, 0.14, 0.57, 0.03, { seg: 6, sy: 0.6, flat: true }); sph(aq, 0.035, P.shell, -0.05, 0.565, 0.08, { seg: 6, sy: 0.6 })
  const fish: THREE.Group[] = []
  for (const [color, y, z] of [[P.coral, 0.78, 0.03], [P.mustard, 0.68, -0.05], [P.white, 0.86, -0.02]] as [number, number, number][]) {
    const f = new THREE.Group(); aq.add(f); f.position.set(0, y, z); f.userData.y = y
    noShadow(sph(f, 0.045, color, 0, 0, 0, { seg: 8, sy: 0.62, sz: 0.4 }))
    noShadow(cone(f, 0.03, 0.05, color, -0.06, 0, 0, 4, { rz: -Math.PI / 2, sz: 0.3 }))
    noShadow(sph(f, 0.008, P.ink, 0.026, 0.008, 0.016, { seg: 4 }))
    fish.push(f)
  }
  const tank = new THREE.MeshStandardMaterial({ color: 0x9fdcec, roughness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, emissive: 0x58c8e0, emissiveIntensity: 0 })
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.36), tank)
  glass.position.set(0, 0.73, 0); aq.add(glass)
  box(aq, 0.8, 0.03, 0.4, P.whiteWood, 0, 0.955, 0); box(aq, 0.8, 0.02, 0.4, P.whiteWood, 0, 0.525, 0)
  noShadow(place(aq, new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.012, 0.05), k.glow), 0, 0.936, 0.1, {}))

  // まきストーブ: 鉄の箱・火の見える窓・えんとつ・横に薪
  const sv = piece('stove')
  box(sv, 0.5, 0.46, 0.42, P.iron, 0, 0.36, 0, { rough: 0.7 })
  box(sv, 0.56, 0.035, 0.48, P.iron, 0, 0.605, 0, { rough: 0.7 }); box(sv, 0.54, 0.03, 0.46, P.iron, 0, 0.125, 0, { rough: 0.7 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(sv, 0.022, 0.016, 0.12, P.iron, sx * 0.2, 0.06, sz * 0.16, { seg: 6 })
  const fire = new THREE.MeshStandardMaterial({ color: 0x2a2523, emissive: 0xff8a3c, emissiveIntensity: 0, roughness: 0.5 })
  noShadow(place(sv, new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.012), fire), 0, 0.37, 0.212, {}))
  for (const dx of [-0.165, 0.165]) box(sv, 0.03, 0.26, 0.02, P.iron, dx, 0.37, 0.216); for (const dy of [-0.125, 0.125]) box(sv, 0.36, 0.03, 0.02, P.iron, 0, 0.37 + dy, 0.216)
  sph(sv, 0.02, P.rattan, 0.2, 0.37, 0.235, { seg: 6 })
  cyl(sv, 0.065, 0.065, 1.35, P.iron, 0, 1.3, -0.1, { seg: 10, rough: 0.7 }); cyl(sv, 0.085, 0.085, 0.05, P.iron, 0, 1.97, -0.1, { seg: 10 })
  for (const [x, y, ry] of [[0.42, 0.06, 0.1], [0.53, 0.06, -0.08], [0.475, 0.165, 0.04]] as [number, number, number][]) {
    cyl(sv, 0.055, 0.055, 0.34, 0x8a6a4a, x, y, 0.02, { seg: 7, rx: Math.PI / 2, ry })
    noShadow(cyl(sv, 0.045, 0.045, 0.342, 0xdcc09a, x, y, 0.02, { seg: 7, rx: Math.PI / 2, ry }))
  }

  // 望遠鏡: 三脚の上に、空を向いた白い筒（筒はのぞく人のほうへ回す）
  const tl = piece('telescope')
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.3; cyl(tl, 0.016, 0.022, 1.02, P.oakD, Math.cos(a) * 0.2, 0.49, Math.sin(a) * 0.2, { seg: 6, rz: -Math.cos(a) * 0.4, rx: Math.sin(a) * 0.4 }) }
  cyl(tl, 0.05, 0.05, 0.07, P.ink, 0, 0.98, 0, { seg: 8 })
  const scope = new THREE.Group(); tl.add(scope); scope.position.set(0, 1.04, 0)
  const tube = new THREE.Group(); scope.add(tube); tube.rotation.x = -0.6
  // 筒は +z のほうが接眼（のぞく側）、−z のほうが空
  cyl(tube, 0.075, 0.06, 0.78, P.whiteWood, 0, 0, -0.12, { seg: 12, rx: -Math.PI / 2, rough: 0.5 })
  cyl(tube, 0.082, 0.082, 0.06, P.mustard, 0, 0, -0.5, { seg: 12, rx: Math.PI / 2 }); cyl(tube, 0.066, 0.066, 0.04, P.mustard, 0, 0, 0.1, { seg: 12, rx: Math.PI / 2 })
  cyl(tube, 0.035, 0.04, 0.12, P.ink, 0, 0, 0.32, { seg: 8, rx: Math.PI / 2 })
  cyl(tube, 0.02, 0.02, 0.22, P.ink, 0.085, 0.03, -0.2, { seg: 6, rx: Math.PI / 2 })

  // ---------- かべ飾り ----------
  // 海の絵: 木の枠に、空・海・砂・太陽・雲
  const as = piece('art-sea')
  box(as, 0.7, 0.54, 0.04, P.oakD, 0, 0, 0.02)
  noShadow(box(as, 0.62, 0.24, 0.01, 0xbfe3ee, 0, 0.11, 0.042)); noShadow(box(as, 0.62, 0.16, 0.01, P.sea, 0, -0.09, 0.042)); noShadow(box(as, 0.62, 0.07, 0.012, P.sand, 0, -0.195, 0.043))
  noShadow(cyl(as, 0.06, 0.06, 0.008, P.mustard, 0.17, 0.12, 0.05, { seg: 14, rx: Math.PI / 2 }))
  for (const [x, y, w] of [[-0.14, 0.15, 0.16], [-0.06, 0.12, 0.2]] as [number, number, number][]) noShadow(box(as, w, 0.035, 0.008, P.white, x, y, 0.05))
  for (const [x, y, w] of [[-0.1, -0.05, 0.2], [0.14, -0.11, 0.16]] as [number, number, number][]) noShadow(box(as, w, 0.012, 0.008, 0xd9f0f4, x, y, 0.05))

  // 貝がらのリース: 麻の輪に、貝がらをぐるりと
  const wr = piece('wreath')
  place(wr, new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.04, 6, 22), M(P.jute, { rough: 1 })), 0, 0, 0.045, {})
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + 0.2
    sph(wr, 0.05 + (i % 3) * 0.008, [P.shell, P.coral, P.white, P.sand][i % 4], Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.085, { seg: 7, sy: 0.8, sz: 0.5, rz: a })
  }
  cyl(wr, 0.006, 0.006, 0.14, P.woodDD, 0, 0.34, 0.03, { seg: 4 })
  for (const sx of [-1, 1]) box(wr, 0.09, 0.03, 0.01, P.mint, sx * 0.05, -0.3, 0.07, { rz: sx * 0.5 })

  // かべ時計: 木のふち・白い文字盤・本当の時刻で動く針
  const ck = piece('clock')
  cyl(ck, 0.28, 0.28, 0.05, P.oak, 0, 0, 0.025, { seg: 28, rx: Math.PI / 2 })
  noShadow(cyl(ck, 0.235, 0.235, 0.012, P.cream, 0, 0, 0.052, { seg: 28, rx: Math.PI / 2 }))
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; noShadow(box(ck, i % 3 ? 0.008 : 0.016, i % 3 ? 0.025 : 0.045, 0.006, P.woodDD, Math.sin(a) * 0.195, Math.cos(a) * 0.195, 0.06, { rz: -a })) }
  const hour = new THREE.Group(), minute = new THREE.Group(); ck.add(hour, minute); hour.position.z = 0.064; minute.position.z = 0.07
  noShadow(box(hour, 0.022, 0.12, 0.006, P.ink, 0, 0.05, 0)); noShadow(box(minute, 0.014, 0.18, 0.006, P.ink, 0, 0.08, 0))
  noShadow(cyl(ck, 0.02, 0.02, 0.012, P.coral, 0, 0, 0.074, { seg: 10, rx: Math.PI / 2 }))

  // 魚拓: 和紙に、墨の大きな魚と、赤い落款。上下に細い木
  const gy = piece('gyotaku')
  noShadow(box(gy, 0.84, 0.5, 0.012, 0xf7f1e3, 0, 0, 0.012))
  for (const sy of [-1, 1]) cyl(gy, 0.018, 0.018, 0.9, P.woodDD, 0, sy * 0.26, 0.022, { seg: 6, rz: Math.PI / 2 })
  const body = new THREE.Shape()
  body.moveTo(-0.3, 0); body.quadraticCurveTo(-0.16, 0.15, 0.06, 0.1); body.quadraticCurveTo(0.2, 0.06, 0.24, 0.01); body.lineTo(0.34, 0.11); body.lineTo(0.32, 0); body.lineTo(0.34, -0.11); body.lineTo(0.24, -0.01)
  body.quadraticCurveTo(0.2, -0.07, 0.06, -0.1); body.quadraticCurveTo(-0.16, -0.14, -0.3, 0)
  noShadow(place(gy, new THREE.Mesh(new THREE.ShapeGeometry(body), M(0x2b2724, { double: true })), -0.02, 0.01, 0.022, {}))
  const fin = new THREE.Shape(); fin.moveTo(-0.1, 0.11); fin.lineTo(0.0, 0.2); fin.lineTo(0.1, 0.09); fin.closePath()
  noShadow(place(gy, new THREE.Mesh(new THREE.ShapeGeometry(fin), M(0x2b2724, { double: true })), -0.02, 0.01, 0.022, {}))
  noShadow(cyl(gy, 0.016, 0.016, 0.004, 0xf7f1e3, -0.24, 0.035, 0.026, { seg: 8, rx: Math.PI / 2 }))
  noShadow(box(gy, 0.055, 0.055, 0.004, 0xc8402f, 0.33, -0.17, 0.022))
  for (let i = 0; i < 3; i++) noShadow(box(gy, 0.012, 0.05, 0.004, 0x2b2724, -0.35, 0.14 - i * 0.07, 0.022))

  // 三日月のネオン: 光る三日月と小さな星。暗くなると、やさしく光る（stepRoom）
  const ne = piece('neon')
  const neon = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffc24d, emissiveIntensity: 0.35, roughness: 0.4 })
  noShadow(box(ne, 0.66, 0.6, 0.014, 0x33485c, 0, 0, 0.008))
  const moon = new THREE.Mesh(new THREE.ExtrudeGeometry(crescentShape(0.2), { depth: 0.03, bevelEnabled: false }), neon)
  moon.position.set(-0.05, 0, 0.018); moon.rotation.z = 0.35; ne.add(moon)
  const star = new THREE.Shape()
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.022 : 0.06; if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r); else star.moveTo(Math.cos(a) * r, Math.sin(a) * r) }
  star.closePath()
  for (const [x, y, s] of [[0.2, 0.16, 1], [0.22, -0.14, 0.6]] as [number, number, number][]) { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: 0.02, bevelEnabled: false }), neon); m.position.set(x, y, 0.018); m.scale.setScalar(s); ne.add(m) }
  cyl(ne, 0.006, 0.006, 0.5, P.ink, 0.3, -0.52, 0.01, { seg: 4 })

  // ---------- 島のお客さんからのお礼 ----------
  // ウミガメのいす（ナギから）: 甲羅のかたちの座面に、もようと、短い 4 本足と、小さな頭
  const ts = piece('turtle-stool')
  sph(ts, 0.3, 0xb8693d, 0, 0.3, 0, { seg: 16, sy: 0.42, sz: 1.1, rough: 0.7 })
  sph(ts, 0.1, 0x96512c, 0, 0.42, 0, { seg: 8, sy: 0.3, sz: 1.2 })
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; sph(ts, 0.075, 0x96512c, Math.sin(a) * 0.17, 0.385, Math.cos(a) * 0.2, { seg: 7, sy: 0.3, ry: a }) }
  cyl(ts, 0.3, 0.3, 0.05, 0xead3a0, 0, 0.27, 0, { seg: 18, sz: 1.1 })
  for (const [x, z] of [[-0.18, 0.18], [0.18, 0.18], [-0.18, -0.18], [0.18, -0.18]]) cyl(ts, 0.05, 0.06, 0.26, 0xd9a24f, x, 0.13, z, { seg: 8 })
  sph(ts, 0.08, 0xd9a24f, 0, 0.3, 0.36, { seg: 10, sz: 1.2 })
  for (const sx of [-1, 1]) sph(ts, 0.014, P.ink, sx * 0.035, 0.33, 0.44, { seg: 5 })

  // おいものかご（コウから）: 編んだかごに、赤むらさきのおいもが山もり
  const ib = piece('imo-basket')
  cyl(ib, 0.3, 0.24, 0.3, P.rattan, 0, 0.15, 0, { seg: 16, rough: 1 })
  for (const y of [0.06, 0.15, 0.24]) noShadow(place(ib, new THREE.Mesh(new THREE.TorusGeometry(0.27 - (0.24 - y) * 0.2, 0.012, 4, 20), M(P.rattanD)), 0, y, 0, { rx: Math.PI / 2 }))
  noShadow(place(ib, new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 22), M(P.rattanD)), 0, 0.3, 0, { rx: Math.PI / 2 }))
  for (const [x, y, z, r] of [[-0.12, 0.33, 0.04, 0.4], [0.1, 0.34, -0.06, -0.5], [0.02, 0.38, 0.1, 1.2], [-0.04, 0.42, -0.05, 0.1], [0.14, 0.33, 0.12, 2.2]] as [number, number, number, number][]) {
    sph(ib, 0.065, 0x9b3b5e, x, y, z, { seg: 10, sx: 0.85, sz: 2, ry: r })
  }
  const handle = place(ib, new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.02, 5, 18, Math.PI), M(P.rattanD)), 0, 0.3, 0, {})
  handle.castShadow = false

  // 岬の夕やけの絵（ミサキから）: 木の枠に、夕やけの空・海・緑の岬・草を食べる馬
  const ca = piece('cape-art')
  box(ca, 0.74, 0.54, 0.04, P.oakD, 0, 0, 0.02)
  for (const [y, h, c] of [[0.17, 0.12, 0xf6c27a], [0.07, 0.1, 0xf29a6b], [-0.03, 0.1, 0xd9766b]] as [number, number, number][]) noShadow(box(ca, 0.66, h, 0.01, c, 0, y, 0.042))
  noShadow(cyl(ca, 0.065, 0.065, 0.008, 0xffe2a0, -0.16, 0.02, 0.05, { seg: 14, rx: Math.PI / 2 }))
  noShadow(box(ca, 0.66, 0.08, 0.011, 0x6a7fa8, 0, -0.12, 0.046))
  const capeHill = new THREE.Shape()
  capeHill.moveTo(-0.05, -0.23); capeHill.quadraticCurveTo(0.12, -0.02, 0.33, -0.04); capeHill.lineTo(0.33, -0.23); capeHill.closePath()
  const hill = new THREE.Mesh(new THREE.ExtrudeGeometry(capeHill, { depth: 0.008, bevelEnabled: false }), M(0x5f8f5a)); hill.position.z = 0.05; hill.castShadow = false; ca.add(hill)
  noShadow(box(ca, 0.1, 0.045, 0.006, 0x3f2b1f, 0.16, -0.06, 0.062)); noShadow(box(ca, 0.03, 0.06, 0.006, 0x3f2b1f, 0.22, -0.065, 0.062, { rz: -0.6 }))
  for (const x of [0.125, 0.19]) noShadow(box(ca, 0.012, 0.05, 0.006, 0x3f2b1f, x, -0.095, 0.062))

  // ---------- 来店ガチャから出てくるもの ----------
  // LuRu のぬいぐるみ: すわっている。緑のキャップ・ヤシの葉のえり・ぬい目のおなか
  const lp = piece('luru-plush'), DOLL = 0xf3ead8, CAP = 0x1f7a3d
  sph(lp, 0.2, DOLL, 0, 0.19, 0, { seg: 14, sy: 0.95, sz: 0.88, rough: 1 })
  for (const sx of [-1, 1]) {
    sph(lp, 0.085, DOLL, sx * 0.12, 0.08, 0.17, { seg: 10, sy: 0.85, sz: 1.25, rough: 1 })
    sph(lp, 0.06, DOLL, sx * 0.2, 0.24, 0.07, { seg: 8, sx: 0.8, sy: 1.35, rz: sx * 0.6, rough: 1 })
    sph(lp, 0.024, P.ink, sx * 0.085, 0.475, 0.215, { seg: 7, sy: 1.15, sz: 0.5 })
    box(lp, 0.075, 0.014, 0.012, P.ink, sx * 0.087, 0.515, 0.22, { rz: -sx * 0.32 })
    sph(lp, 0.03, 0xf2a99a, sx * 0.15, 0.425, 0.185, { seg: 7, sz: 0.3 })
  }
  sph(lp, 0.24, DOLL, 0, 0.48, 0, { seg: 16, sy: 0.88, sz: 0.94, rough: 1 })
  sph(lp, 0.012, P.ink, 0, 0.445, 0.228, { seg: 5 })
  const dollCap = place(lp, new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), M(CAP, { rough: 1 })), 0, 0.52, -0.01, {}); dollCap.scale.y = 0.8
  cyl(lp, 0.12, 0.13, 0.02, CAP, 0, 0.535, -0.24, { seg: 14 })
  sph(lp, 0.022, CAP, 0, 0.725, -0.01, { seg: 7 })
  for (let i = 0; i < 9; i++) { const a = -1.5 + (i / 8) * 3; noShadow(cone(lp, 0.034, 0.1, i % 2 ? P.leaf : P.leafD, Math.sin(a) * 0.15, 0.3, Math.cos(a) * 0.135, 5, { rx: Math.PI - 0.35 * Math.cos(a), rz: 0.35 * Math.sin(a) })) }

  // LaRa と LuRu の絵: 木の枠に、クレヨンでかいたふたりの顔と、太陽
  const da = piece('duo-art')
  box(da, 0.74, 0.54, 0.04, P.oak, 0, 0, 0.02)
  noShadow(box(da, 0.66, 0.46, 0.01, 0xfffaf0, 0, 0, 0.042)); noShadow(box(da, 0.66, 0.1, 0.011, 0x9fcf9a, 0, -0.18, 0.043))
  const disc2 = (r: number, color: number, x: number, y: number, z: number, sy = 1) => { const m = noShadow(cyl(da, r, r, 0.006, color, x, y, z, { seg: 20, rx: Math.PI / 2 })); m.scale.z = sy; return m }
  for (const sx of [-1, 1]) noShadow(cone(da, 0.05, 0.13, 0xe9cf5a, -0.155 + sx * 0.075, 0.085, 0.052, 4, { rz: -sx * 0.32 })).scale.z = 0.12
  disc2(0.115, 0xe9cf5a, -0.155, -0.02, 0.053); disc2(0.085, 0xfff4dd, -0.155, -0.035, 0.058, 0.92)
  disc2(0.115, 0xfff0dc, 0.155, -0.03, 0.053, 0.95)
  const cap2 = noShadow(place(da, new THREE.Mesh(new THREE.CircleGeometry(0.12, 20, 0, Math.PI), M(CAP)), 0.155, 0, 0.06, {})); cap2.scale.y = 0.95
  for (const cx of [-0.155, 0.155]) for (const sx of [-1, 1]) disc2(0.011, P.ink, cx + sx * 0.035, -0.035, 0.062)
  disc2(0.045, P.coral, 0.27, 0.17, 0.05)
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; noShadow(box(da, 0.03, 0.008, 0.005, P.coral, 0.27 + Math.cos(a) * 0.07, 0.17 + Math.sin(a) * 0.07 * 0.9, 0.05, { rz: a })) }

  // 描く回数を減らすため、同じ色の部品をまとめる（動かすところ・光り方を変えるところは別のまま）
  const live: RoomLive = { disc, fish, fire, scope, hour, minute, neon, shade, pool, tank }
  const keep = new Set<THREE.Object3D>([disc, ...fish, scope, hour, minute, glass, moon, shadeMesh, pool])
  for (const g of pieces.values()) k.merge(g, (o) => keep.has(o))
  return { pieces, live }
}

// ---------- かべ紙・ゆか・ラグの柄 ----------
/** 柄 1 枚が何 m ぶんか（かべは高さ 3.1m ぴったり、ゆかはくり返す） */
export const SKIN_SPAN: Record<string, number> = { wall: 3.1, 'floor-white': 1.6, 'floor-check': 1.6, 'floor-herring': 0.8 }
/** ゆかの柄を回す角（ヘリンボーンは、ななめに） */
export const SKIN_TURN: Record<string, number> = { 'floor-herring': Math.PI / 4 }

const rnd = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
/** かべの羽目板の横線（床から 0.32m、0.22m おき。いつものかべと同じ場所） */
function planks(g: CanvasRenderingContext2D, S: number, color: string, w = 2) {
  g.fillStyle = color
  for (let i = 0; i < 13; i++) g.fillRect(0, Math.round(S - ((0.32 + i * 0.22) / 3.1) * S), S, w)
}
function star4(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath()
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, q = i % 2 ? r * 0.36 : r; g.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q) }
  g.closePath(); g.fill()
}
function crescent(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, cut: string) {
  g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill()
  g.fillStyle = cut; g.beginPath(); g.arc(x + r * 0.42, y, r * 0.78, 0, Math.PI * 2); g.fill()
}
const DRAW: Record<string, (g: CanvasRenderingContext2D, S: number) => void> = {
  'wall-mint': (g, S) => { g.fillStyle = '#cfe9df'; g.fillRect(0, 0, S, S); planks(g, S, '#b2d7ca') },
  'wall-sunset': (g, S) => {
    const gr = g.createLinearGradient(0, 0, 0, S)
    gr.addColorStop(0, '#fdeccb'); gr.addColorStop(0.45, '#fbd0a4'); gr.addColorStop(1, '#f2a183')
    g.fillStyle = gr; g.fillRect(0, 0, S, S); planks(g, S, 'rgba(255,255,255,0.3)')
  },
  'wall-wave': (g, S) => {
    g.fillStyle = '#f6f1e7'; g.fillRect(0, 0, S, S); planks(g, S, '#e6ddce')
    g.lineCap = 'round'; g.lineJoin = 'round'
    // 下の方に、青い波を 4 段（横にくり返しても、つながる）
    for (let row = 0; row < 4; row++) {
      const y0 = S * (0.6 + row * 0.085), n = 4, amp = S * 0.022
      g.strokeStyle = ['#8cc3d0', '#6fb1c4', '#8cc3d0', '#4fa3b8'][row]; g.lineWidth = 6
      g.beginPath()
      for (let x = 0; x <= S; x += 4) { const y = y0 + Math.sin((x / S) * Math.PI * 2 * n + row * 1.6) * amp; if (x) g.lineTo(x, y); else g.moveTo(x, y) }
      g.stroke()
    }
    g.fillStyle = '#4fa3b8'; g.fillRect(0, S * 0.94, S, S * 0.06)
  },
  'wall-star': (g, S) => {
    const gr = g.createLinearGradient(0, 0, 0, S)
    gr.addColorStop(0, '#22314e'); gr.addColorStop(1, '#36507a')
    g.fillStyle = gr; g.fillRect(0, 0, S, S); planks(g, S, 'rgba(255,255,255,0.06)')
    const r = rnd(21)
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,244,214,${0.5 + r() * 0.5})`; g.beginPath(); g.arc(8 + r() * (S - 16), 8 + r() * (S * 0.86), 1.2 + r() * 2.2, 0, Math.PI * 2); g.fill() }
    g.fillStyle = '#f2c766'
    for (let i = 0; i < 7; i++) star4(g, 30 + r() * (S - 60), 30 + r() * (S * 0.7), 9 + r() * 7)
    crescent(g, S * 0.3, S * 0.2, 26, '#f2c766', '#263653')
  },
  'floor-white': (g, S) => {
    g.fillStyle = '#efe9dd'; g.fillRect(0, 0, S, S)
    const r = rnd(5)
    for (let i = 0; i < 4; i++) { g.fillStyle = ['#f3eee4', '#ebe4d6', '#f0eadf', '#e8e1d2'][i]; g.fillRect((i * S) / 4, 0, S / 4, S) }
    g.fillStyle = 'rgba(160,140,110,0.18)'
    for (let i = 0; i < 26; i++) g.fillRect(r() * S, r() * S, 2, 30 + r() * 90)
    g.fillStyle = '#d6cdbc'
    for (let i = 0; i < 4; i++) g.fillRect((i * S) / 4, 0, 3, S)
    // 板のつぎ目（列ごとに、ずらす）
    for (let i = 0; i < 4; i++) g.fillRect((i * S) / 4, ((i * 0.37) % 1) * S, S / 4, 3)
  },
  'floor-check': (g, S) => {
    const n = 4, c = S / n
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? '#a9d9cc' : '#f6f2ea'; g.fillRect(i * c, j * c, c, c) }
    g.fillStyle = 'rgba(120,110,95,0.22)'
    for (let i = 0; i < n; i++) { g.fillRect(i * c - 1, 0, 3, S); g.fillRect(0, i * c - 1, S, 3) }
  },
  'floor-herring': (g, S) => {
    // 長さ 4 ますの板を、横と縦に組む（(x − y) を 8 で割った余りで、横の板か縦の板かが決まる）。柄ごと 45° 回して使う
    const n = 4, c = S / (2 * n), tones = ['#dcbf95', '#d2b386', '#e3c9a2', '#c9a877']
    const id = (x: number, y: number) => { const m = (((x - y) % (2 * n)) + 2 * n) % (2 * n); return m < n ? `h${y}:${Math.floor((x - y) / (2 * n))}` : `v${x}:${Math.floor((x - y - n) / (2 * n))}` }
    const hash = (s: string) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 9973; return h }
    for (let x = 0; x < 2 * n; x++) for (let y = 0; y < 2 * n; y++) { g.fillStyle = tones[hash(id(x, y)) % tones.length]; g.fillRect(x * c, y * c, c + 1, c + 1) }
    g.fillStyle = 'rgba(110,80,50,0.5)'
    for (let x = 0; x < 2 * n; x++) for (let y = 0; y < 2 * n; y++) {
      if (id(x, y) !== id(x + 1, y)) g.fillRect((x + 1) * c - 1, y * c, 2, c)
      if (id(x, y) !== id(x, y + 1)) g.fillRect(x * c, (y + 1) * c - 1, c, 2)
    }
  },
  'rug-wave': (g, S) => {
    const h = S / 2
    g.fillStyle = '#f4eee1'; g.beginPath(); g.arc(h, h, h, 0, Math.PI * 2); g.fill()
    g.strokeStyle = '#4fa3b8'; g.lineWidth = S * 0.05; g.beginPath(); g.arc(h, h, h * 0.94, 0, Math.PI * 2); g.stroke()
    g.lineJoin = 'round'
    for (const [r0, color, w] of [[0.74, '#6fb1c4', 9], [0.52, '#8cc3d0', 8], [0.3, '#6fb1c4', 7]] as [number, string, number][]) {
      g.strokeStyle = color; g.lineWidth = w; g.beginPath()
      for (let i = 0; i <= 180; i++) { const a = (i / 180) * Math.PI * 2, r = h * (r0 + Math.sin(a * 9) * 0.035); const x = h + Math.cos(a) * r, y = h + Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y) }
      g.closePath(); g.stroke()
    }
    g.fillStyle = '#4fa3b8'; g.beginPath(); g.arc(h, h, h * 0.09, 0, Math.PI * 2); g.fill()
  },
  'rug-hyuganatsu': (g, S) => {
    const h = S / 2
    g.fillStyle = '#f0c93f'; g.beginPath(); g.arc(h, h, h, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#fcf7df'; g.beginPath(); g.arc(h, h, h * 0.88, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#f7e06c'
    for (let i = 0; i < 10; i++) {
      const a0 = (i / 10) * Math.PI * 2 + 0.05, a1 = ((i + 1) / 10) * Math.PI * 2 - 0.05
      g.beginPath(); g.moveTo(h + Math.cos((a0 + a1) / 2) * h * 0.1, h + Math.sin((a0 + a1) / 2) * h * 0.1); g.arc(h, h, h * 0.8, a0, a1); g.closePath(); g.fill()
    }
    g.fillStyle = '#fcf7df'; g.beginPath(); g.arc(h, h, h * 0.07, 0, Math.PI * 2); g.fill()
  },
  'rug-palm': (g, S) => {
    const h = S / 2
    g.fillStyle = '#f3ead2'; g.beginPath(); g.arc(h, h, h, 0, Math.PI * 2); g.fill()
    g.strokeStyle = '#2f6440'; g.lineWidth = S * 0.022; g.beginPath(); g.arc(h, h, h * 0.95, 0, Math.PI * 2); g.stroke()
    // ヤシの葉を 9 まい、まん中から外へ（すじの両側に、細い葉をならべる）
    for (let i = 0; i < 9; i++) {
      g.save(); g.translate(h, h); g.rotate((i / 9) * Math.PI * 2)
      g.fillStyle = i % 2 ? '#4f8f5a' : '#3b7a4b'
      for (let k = 0; k < 9; k++) {
        const x = h * (0.16 + k * 0.078), len = h * (0.1 + Math.sin(((k + 1) / 10) * Math.PI) * 0.15)
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + len * 0.7, s * len * 0.35, x + len * 0.95, s * len); g.quadraticCurveTo(x + len * 0.3, s * len * 0.75, x - h * 0.02, 0); g.closePath(); g.fill() }
      }
      g.strokeStyle = '#e4d9a8'; g.lineWidth = S * 0.007; g.beginPath(); g.moveTo(h * 0.12, 0); g.lineTo(h * 0.88, 0); g.stroke()
      g.restore()
    }
    g.fillStyle = '#e9b04f'; g.beginPath(); g.arc(h, h, h * 0.1, 0, Math.PI * 2); g.fill()
  },
  'rug-moon': (g, S) => {
    const h = S / 2
    g.fillStyle = '#2f4460'; g.beginPath(); g.arc(h, h, h, 0, Math.PI * 2); g.fill()
    g.strokeStyle = '#e9b04f'; g.lineWidth = S * 0.025; g.beginPath(); g.arc(h, h, h * 0.92, 0, Math.PI * 2); g.stroke()
    crescent(g, h - h * 0.06, h, h * 0.42, '#e9b04f', '#2f4460')
    g.fillStyle = '#f7e3b0'
    for (const [x, y, r] of [[0.66, 0.3, 0.06], [0.74, 0.6, 0.04], [0.3, 0.74, 0.045], [0.28, 0.26, 0.035]] as [number, number, number][]) star4(g, S * x, S * y, S * r)
  },
}
/** 柄のある品か（かべ紙・ゆか・ラグ） */
export const hasSkin = (id: string) => id in DRAW
/** 柄を描いた布（かべ紙・ゆかは、くり返して貼る。ラグは 1 枚） */
export function roomTexture(id: string): THREE.CanvasTexture | null {
  const draw = DRAW[id]
  if (!draw) return null
  const S = 512, canvas = document.createElement('canvas'); canvas.width = canvas.height = S
  const g = canvas.getContext('2d')
  if (!g) return null
  draw(g, S)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  if (!id.startsWith('rug-')) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.center.set(0.5, 0.5); tex.rotation = SKIN_TURN[id] ?? 0 }
  return tex
}
