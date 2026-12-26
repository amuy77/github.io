import * as THREE from 'three'
import type { RoomKit } from './roomPieces'
import type { Season, TreeLook } from '@/features/home/fourSeasons'

/**
 * 島の四季の 3D（決まりは features/home/fourSeasons.ts）: 花壇の花と野菜、木の葉の色、草の間の小さな花。
 * 花壇のマスの原点は土の上。スマホの小さな画面で分かるように、形は大きめ・色ははっきり
 */
const P = {
  stem: 0x5a9a50, leaf: 0x4f8f5a, leafD: 0x2f6440, leafL: 0x8cc06a, white: 0xffffff, cream: 0xfff1c9, yellow: 0xf6cf45, mustard: 0xe9b04f, brown: 0x6b4427,
  pink: 0xf4a3bd, pinkL: 0xfbd0dc, rose: 0xe0607f, coral: 0xf08a6b, red: 0xe2563e, orange: 0xf0903c, violet: 0x8a78c8, violetD: 0x5b4a94, hibiscus: 0xf5754f, hibiscusB: 0xf5a54a,
  tomato: 0xe2563e, pumpkin: 0xe8862e, radish: 0xfaf6ee, berry: 0xe0434a,
}
/** 花の色（花壇の列 0〜5 の順に、くり返して使う） */
const FLOWER: Record<Season, number[]> = {
  spring: [P.red, P.yellow, P.pink, P.coral],
  summer: [P.yellow, P.hibiscus, P.yellow, P.hibiscusB],
  autumn: [P.pink, P.rose, P.pinkL, P.orange],
  winter: [P.violet, P.yellow, P.white, P.rose],
}
export const flowerColor = (s: Season, col: number) => FLOWER[s][col % 4]

/** 顔をこちらへ少し上げた、花びらの輪（n 枚）と、まん中 */
function daisy(k: RoomKit, g: THREE.Object3D, y: number, n: number, r: number, petal: number, core: number, coreR: number, long: number) {
  const f = new THREE.Group(); f.position.set(0, y, 0.02); f.rotation.x = -0.32; g.add(f)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const m = k.sph(f, r, petal, Math.cos(a) * r * long, Math.sin(a) * r * long, 0, { seg: 6, sx: 1.15, sy: 0.62, sz: 0.28 })
    m.rotation.z = a
  }
  k.sph(f, coreR, core, 0, 0, 0.012, { seg: 8, sz: 0.5 })
  return f
}

/** 咲いた花（育ちきったマスの、手前の列） */
export function seasonFlower(k: RoomKit, g: THREE.Object3D, s: Season, col: number) {
  const color = flowerColor(s, col)
  const leaves = (n: number, h: number, w: number) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.5; k.sph(g, w, P.leaf, Math.cos(a) * w * 0.9, h, Math.sin(a) * w * 0.9, { seg: 6, sy: 0.4, sz: 0.55, rz: Math.cos(a) * 0.5 }).rotation.y = -a } }
  const stem = (h: number, x = 0, z = 0) => k.cyl(g, 0.011, 0.013, h, P.stem, x, h / 2, z, { seg: 5 })
  if (s === 'spring') {
    // チューリップ 3 本: 細長い葉と、上がすぼまった花
    for (const [x, z, h] of [[0, 0.02, 0.24], [-0.07, -0.02, 0.18], [0.07, -0.01, 0.2]] as const) {
      stem(h, x, z)
      k.sph(g, 0.042, color, x, h + 0.03, z, { seg: 8, sy: 1.25 })
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; k.place(g, new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.055, 5), k.M(color)), x + Math.cos(a) * 0.024, h + 0.082, z + Math.sin(a) * 0.024, {}) }
    }
    for (const sg of [-1, 1]) k.place(g, new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.19, 5), k.M(P.leaf)), sg * 0.045, 0.09, 0.05, { rz: -sg * 0.3 })
  } else if (s === 'summer') {
    if (col % 2 === 0) {
      // ひまわり
      stem(0.3); leaves(3, 0.12, 0.062)
      daisy(k, g, 0.33, 11, 0.034, P.yellow, P.brown, 0.046, 2.05)
    } else {
      // ハイビスカス: 大きな 5 枚の花びらと、長いしべ
      k.place(g, new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 6), k.M(P.leafD)), 0, 0.1, 0, {})
      const f = daisy(k, g, 0.25, 5, 0.05, color, P.cream, 0.014, 0.95)
      k.cyl(f, 0.007, 0.007, 0.075, P.yellow, 0, 0, 0.04, { seg: 5, rx: Math.PI / 2 })
    }
  } else if (s === 'autumn') {
    // コスモス 3 輪: 細い茎で、すらっと高い
    for (const [x, z, h, d] of [[0, 0, 0.32, 0], [-0.08, 0.02, 0.24, 1], [0.08, 0.03, 0.21, 2]] as const) {
      stem(h, x, z)
      const g2 = new THREE.Group(); g2.position.set(x, 0, z); g.add(g2)
      daisy(k, g2, h + 0.015, 8, 0.023, d ? flowerColor(s, col + d) : color, P.yellow, 0.017, 1.75)
    }
    leaves(4, 0.06, 0.045)
  } else {
    // パンジー: 低くこんもり。花びら 5 枚で、まん中が濃い
    k.sph(g, 0.1, P.leafD, 0, 0.06, 0, { seg: 8, sy: 0.62 })
    for (const [x, z, y, d] of [[0, 0.075, 0.125, 0], [-0.085, 0.03, 0.12, 1], [0.085, 0.03, 0.12, 2], [0, -0.03, 0.15, 3]] as const) {
      const c = flowerColor(s, col + (d % 2)), f = new THREE.Group(); f.position.set(x, y, z); f.rotation.x = -0.5; g.add(f)
      for (const [px, py] of [[-0.022, 0.024], [0.022, 0.024], [-0.026, -0.006], [0.026, -0.006], [0, -0.024]] as const) k.sph(f, 0.027, c, px, py, 0, { seg: 6, sz: 0.3 })
      k.sph(f, 0.019, c === P.white || c === P.yellow ? P.violetD : P.violetD, 0, -0.004, 0.007, { seg: 6, sz: 0.3 })
      k.sph(f, 0.0085, P.yellow, 0, -0.002, 0.014, { seg: 5, sz: 0.4 })
    }
  }
}

/** 育ちきった野菜（奥の列） */
export function seasonVeg(k: RoomKit, g: THREE.Object3D, s: Season, col: number) {
  if (s === 'spring') {
    // いちご: 低い葉の下から、赤い実がのぞく（ひとつおきに、白い花）
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; k.sph(g, 0.062, i % 2 ? P.leaf : P.leafD, Math.cos(a) * 0.07, 0.1, Math.sin(a) * 0.07, { seg: 6, sy: 0.45 }) }
    for (const [x, z] of [[0.06, 0.11], [-0.07, 0.1], [0, 0.13]] as const) k.place(g, new THREE.Mesh(new THREE.ConeGeometry(0.031, 0.062, 7), k.M(P.berry)), x, 0.045, z, { rx: Math.PI })
    if (col % 2 === 0) for (const [x, z] of [[0.05, 0.03], [-0.05, 0.05]] as const) { k.sph(g, 0.025, P.white, x, 0.142, z, { seg: 6, sy: 0.4 }); k.sph(g, 0.01, P.yellow, x, 0.152, z, { seg: 5 }) }
  } else if (s === 'summer') {
    // トマト: 支柱に、赤い実
    k.cyl(g, 0.008, 0.008, 0.34, P.mustard, 0, 0.17, 0, { seg: 4 })
    k.sph(g, 0.1, P.leaf, 0, 0.13, 0, { seg: 7 }); k.sph(g, 0.075, P.leafD, 0.01, 0.24, -0.01, { seg: 7 })
    for (const [x, y, z] of [[0.065, 0.12, 0.075], [-0.07, 0.17, 0.06], [0.02, 0.23, 0.07]] as const) k.sph(g, 0.04, P.tomato, x, y, z, { seg: 7 })
  } else if (s === 'autumn') {
    // かぼちゃ（ひとつおきに、葉だけのさつまいも）
    if (col % 2 === 0) {
      for (let i = 0; i < 4; i++) k.sph(g, 0.082, i % 2 ? P.pumpkin : P.orange, 0, 0.066, 0.02, { seg: 10, sy: 0.78, sx: 0.55 }).rotation.y = (i * Math.PI) / 4
      k.cyl(g, 0.01, 0.014, 0.045, P.leafD, 0, 0.14, 0.02, { seg: 5 })
      for (const sg of [-1, 1]) k.sph(g, 0.06, P.leaf, sg * 0.1, 0.05, -0.04, { seg: 6, sy: 0.35 })
    } else for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.sph(g, 0.056, i % 2 ? P.leaf : P.violetD, Math.cos(a) * 0.08, 0.06 + (i % 3) * 0.022, Math.sin(a) * 0.07, { seg: 6, sy: 0.4 }) }
  } else {
    // だいこん: 白い肩と、立った葉
    k.cyl(g, 0.055, 0.05, 0.08, P.radish, 0, 0.035, 0.02, { seg: 9 }); k.sph(g, 0.055, P.radish, 0, 0.075, 0.02, { seg: 9, sy: 0.4 })
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.place(g, new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.2, 5), k.M(i % 2 ? P.leaf : P.leafL)), Math.cos(a) * 0.045, 0.165, 0.02 + Math.sin(a) * 0.045, { rz: -Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5 }) }
  }
}

/** 花束の花を 1 輪（花びんにさすので、花のところだけ。どの向きから見ても花に見えるように、上を向かせる） */
export function posy(k: RoomKit, g: THREE.Object3D, s: Season, color: number, x: number, y: number, z: number) {
  const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.set(-Math.PI / 2 + 0.55 + z * 2.2, 0, -x * 1.5); g.add(f)
  if (s === 'spring') {
    // チューリップ: 上がすぼまった、ころんとした花
    k.sph(g, 0.046, color, x, y, z, { seg: 8, sy: 1.25 })
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; k.place(g, new THREE.Mesh(new THREE.ConeGeometry(0.023, 0.06, 5), k.M(color)), x + Math.cos(a) * 0.026, y + 0.054, z + Math.sin(a) * 0.026, {}) }
    return
  }
  const n = s === 'winter' ? 5 : s === 'summer' ? 9 : 8, r = s === 'winter' ? 0.032 : 0.027, long = s === 'winter' ? 0.95 : 1.7
  const core = s === 'summer' && color === P.yellow ? P.brown : s === 'winter' ? P.violetD : P.yellow
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    k.sph(f, r, color, Math.cos(a) * r * long, Math.sin(a) * r * long, 0, { seg: 6, sx: 1.15, sy: 0.66, sz: 0.34 }).rotation.z = a
  }
  k.sph(f, s === 'summer' && color === P.yellow ? 0.032 : 0.02, core, 0, 0, 0.012, { seg: 8, sz: 0.55 })
}

/** 木の葉のかたまり 3 つの色（[大きいかたまり, 上の明るいところ, 手前]。i は木の番号で、少しずつ変える） */
export function treeColors(look: TreeLook, i: number): [number, number, number] {
  if (look === 'blossom') return i % 2 ? [0xf3b4c6, 0xfbdbe4, 0xf6c5d3] : [0xefa6bc, 0xfad3de, 0xf4bccc]
  if (look === 'fresh') return i % 2 ? [0x7fbf62, 0xb4dc84, 0x6bae58] : [0x6bae58, 0xa8d57a, 0x7fbf62]
  if (look === 'red') return [[0xd9653b, 0xf0a24a, 0xc84f38], [0xe39a3a, 0xf4c65a, 0xd9803a], [0xc84f38, 0xe8803f, 0xb8443a]][i % 3] as [number, number, number]
  return i % 2 ? [0x5aa469, 0x86c07a, 0x458a57] : [0x458a57, 0x86c07a, 0x5aa469]
}

/** 草の間の小さな花の色 */
export const wildColors = (s: Season): number[] => ({
  spring: [P.white, 0xf6d84a, P.pink], summer: [P.white, P.mustard, P.coral], autumn: [P.pink, P.rose, P.white], winter: [P.white, P.yellow, P.violet],
}[s])
