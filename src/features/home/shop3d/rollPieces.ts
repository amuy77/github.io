import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { RoomKit } from './roomPieces'
import { noteTexture } from './tunePieces'
import { BALL_R, BARS, BELLS, LOOP, MAX_BALLS, RAMP, RUNS, RUN_H, RUN_W, TUNNEL, WHEEL, runOf, trackOf, type Hit, type Run } from '../rollPath'
import { BALLS, FIRST_COURSE, ballAfter, encode, type BallId, type Course, type PieceId } from '../rolls'

/**
 * ころころコースの 3D（決まりは ../rolls.ts、玉の通り道は ../rollPath.ts、場所は outside.ts の ROLL）:
 * 立てた木の板に、しかけが 5 段。上のうけ口から玉が入って、下の受け皿にならぶ。
 * しかけ 1 つは、色を頂点にもたせた 1 つの形（＋動くところが 1 つ）。右から左へ行く段は、左右をうら返して使う
 */
const P = {
  wood: 0xcaa67d, woodL: 0xe2c79f, woodD: 0xa07e58, board: 0xfdf3dd, line: 0xecd9b4, leaf: 0x7fb069, leafD: 0x5b8c4c, sea: 0x5fb0cf, foam: 0xe8f6fb, coral: 0xee7d68, coralL: 0xffb3a0,
  lemon: 0xf2c14e, lemonD: 0xd99f2b, pink: 0xf4a6bd, pinkL: 0xfbd3de, gold: 0xf0bb45, goldL: 0xffe08a, water: 0x86cbe3, dark: 0x4a3a2c, hill: 0x8dbb6a, hillL: 0xb3d58c, flower: 0xffffff, sand: 0xf1dfb8,
}
/** 木きんの板の色（低い音から） */
export const BAR_TINTS = [0xee7d68, 0xf2b04e, 0xa8c95f, 0x5fb0cf, 0xb48bd0] as const
/** 受け皿の高さ・板の、いちばん上の段の上・玉が通る奥行き */
const TRAY_Y = 0.42, TOP_Y = TRAY_Y + BALL_R + RUNS * RUN_H, LANE = 0.095
const HALF = RUN_W / 2, SIDE = HALF + BALL_R + 0.02
/** 板のいちばん上（かざりの上） */
const HEAD_Y = TOP_Y + 0.42

// ---------- 色つきの形を、1 つにまとめる ----------
class Paint {
  private parts: THREE.BufferGeometry[] = []
  private c = new THREE.Color()
  add(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, o: { rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number } = {}) {
    g.deleteAttribute('uv')
    if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i))
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0))
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)))
    this.c.set(color)
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [this.c.r, this.c.g, this.c.b]).flat(), 3))
    this.parts.push(g)
    return this
  }
  box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, o) }
  /** たての円柱（rx: Math.PI / 2 で、こっちを向く） */
  cyl(r0: number, r1: number, h: number, color: number, x: number, y: number, z: number, o: { rx?: number; rz?: number; seg?: number } = {}) { return this.add(new THREE.CylinderGeometry(r0, r1, h, o.seg ?? 12), color, x, y, z, o) }
  sph(r: number, color: number, x: number, y: number, z: number, o = {}) { return this.add(new THREE.SphereGeometry(r, 14, 10), color, x, y, z, o) }
  /** 点をむすぶ、丸い棒 */
  rod(pts: readonly (readonly [number, number])[], r: number, color: number, z: number, z1 = z) {
    const v = pts.map(([x, y], i) => new THREE.Vector3(x, y, z + ((z1 - z) * i) / (pts.length - 1)))
    return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v), Math.max(8, pts.length), r, 7), color)
  }
  /** 今まで足した形の数（動くところが、どの頂点からどこまでかを知るため） */
  get at() { return this.parts.reduce((n, g) => n + g.getAttribute('position').count, 0) }
  get empty() { return !this.parts.length }
  done() { const g = mergeGeometries(this.parts)!; for (const x of this.parts) x.dispose(); return g }
}
/** 段の中の場所（u, d）→ 段の左上のすみからの、x・y（まん中が x = 0） */
const xy = ([u, d]: readonly [number, number]): [number, number] => [(u - 0.5) * RUN_W, -d * RUN_H]
/** 玉の通り道の、すぐ下（外がわ）にしく板。r0〜r1: 玉のまん中からの長さ */
function ribbon(way: readonly (readonly [number, number])[], r0: number, r1: number, z0: number, z1: number): THREE.BufferGeometry {
  const pts = way.map(xy), pos: number[] = [], idx: number[] = []
  const out = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] })
  const up = pts.map(([x, y], i) => [x + out[i][0] * r0, y + out[i][1] * r0]), lo = pts.map(([x, y], i) => [x + out[i][0] * r1, y + out[i][1] * r1])
  const strip = (a: number[][], za: number, b: number[][], zb: number) => {
    const n = pos.length / 3
    a.forEach((p, i) => pos.push(p[0], p[1], za, b[i][0], b[i][1], zb))
    for (let i = 0; i < a.length - 1; i++) { const k = n + i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3) }
  }
  strip(up, z0, up, z1); strip(up, z1, lo, z1); strip(lo, z1, lo, z0); strip(lo, z0, up, z0)
  for (const [i, s] of [[0, 1], [pts.length - 1, 0]]) { const n = pos.length / 3; for (const [p, z] of [[up[i], z0], [up[i], z1], [lo[i], z0], [lo[i], z1]] as [number[], number][]) pos.push(p[0], p[1], z); idx.push(...(s ? [n, n + 2, n + 1, n + 1, n + 2, n + 3] : [n, n + 1, n + 2, n + 1, n + 3, n + 2])) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
  return g
}
const Z0 = 0.012, Z1 = 0.18
/** 木の板のレールと、その手前のふち（色で、何のしかけか分かるように） */
const rail = (p: Paint, way: readonly (readonly [number, number])[], edge: number, wood = P.wood) => {
  p.add(ribbon(way, BALL_R, BALL_R + 0.03, Z0, Z1 - 0.022), wood)
  p.add(ribbon(way, BALL_R - 0.012, BALL_R + 0.036, Z1 - 0.022, Z1), edge)
}
/** 板にうちこんだ、丸いくぎ（レールをささえているように見える） */
const peg = (p: Paint, at: readonly [number, number], color = P.woodD) => { const [x, y] = xy(at); p.cyl(0.02, 0.02, Z1 - 0.02, color, x, y - BALL_R - 0.052, Z1 / 2 - 0.02, { rx: Math.PI / 2, seg: 10 }) }

interface Parts {
  still: THREE.BufferGeometry
  live?: THREE.BufferGeometry
  /** 動くところ: 木きんの板・かねは、頂点のはんい（はねる・ゆれる）。水車は、まわるまん中 */
  spans?: { from: number; to: number; x: number; y: number }[]
  wheel?: [number, number]
}
/** しかけ 1 つの形（左から右へ行く向き。原点は、段のいちばん上の、まん中） */
const MAKE: Record<PieceId, (p: Paint) => Omit<Parts, 'still'> | void> = {
  saka(p) {
    const [way] = trackOf('saka').rails
    rail(p, way, P.leaf); peg(p, [0.12, 0.1]); peg(p, [0.72, 0.59])
    // 坂の下に、草
    for (const [u, d] of [[0.3, 0.86], [0.42, 0.9], [0.55, 0.93]] as const) { const [x, y] = xy([u, d]); for (const a of [-0.5, 0, 0.5]) p.add(new THREE.ConeGeometry(0.014, 0.07, 5), a ? P.leaf : P.leafD, x + a * 0.035, y - 0.01, 0.03, { rz: -a * 0.8 }) }
  },
  nami(p) {
    const [way] = trackOf('nami').rails
    rail(p, way, P.foam, P.sea)
    p.add(ribbon(way, BALL_R + 0.03, BALL_R + 0.075, Z0, Z1 - 0.05), P.sea)
    for (const u of [0.2, 0.52, 0.82]) { const [x, y] = xy([u, 0.74 * (u / 0.88) + 0.36]); if (y > -RUN_H * 1.02) p.sph(0.014, P.foam, x, y, 0.05) }
  },
  kaidan(p) {
    const live = new Paint(), spans = BARS.map((b, i) => {
      const [x, y] = xy(b), from = live.at, w = 0.196 - i * 0.012
      live.box(w, 0.034, 0.15, BAR_TINTS[i], x, y - BALL_R - 0.017, LANE)
      live.cyl(0.011, 0.011, 0.012, 0xfff6e2, x - w * 0.36, y - BALL_R + 0.002, LANE, { seg: 8 }).cyl(0.011, 0.011, 0.012, 0xfff6e2, x + w * 0.36, y - BALL_R + 0.002, LANE, { seg: 8 })
      p.box(0.022, 0.12, 0.05, P.woodL, x, y - BALL_R - 0.095, 0.06); p.box(0.075, 0.02, 0.09, P.woodD, x, y - BALL_R - 0.045, 0.07)
      return { from, to: live.at, x, y: y - BALL_R }
    })
    return { live: live.done(), spans }
  },
  kururi(p) {
    const [a, , c] = trackOf('kururi').rails, [cx, cy] = xy([LOOP.u, LOOP.d]), r = LOOP.ru * RUN_W + BALL_R, my = cy + LOOP.rd * RUN_H
    rail(p, a, P.coral); rail(p, c, P.coral); peg(p, [0.1, 0.3])
    // 2 本の輪のあいだを、玉が通る
    const ring = Array.from({ length: 41 }, (_, i): [number, number] => { const t = (i / 40) * Math.PI * 2; return [cx + r * Math.sin(t), my - r * Math.cos(t)] })
    p.rod(ring, 0.014, P.coral, 0.026).rod(ring, 0.014, P.coral, Z1 - 0.012)
    for (let i = 1; i < 12; i++) { if (i === 6) continue; const t = (i / 12) * Math.PI * 2; p.cyl(0.007, 0.007, Z1 - 0.05, P.coralL, cx + r * Math.sin(t), my - r * Math.cos(t), LANE, { rx: Math.PI / 2, seg: 6 }) }
    p.sph(0.03, P.lemon, cx, my, 0.02)
  },
  jump(p) {
    const [a, b] = trackOf('jump').rails, [x, y] = xy(RAMP.land)
    rail(p, a, P.lemon); peg(p, [0.12, 0.5])
    p.add(ribbon(b, BALL_R, BALL_R + 0.05, Z0, Z1), P.pink)
    // おりるところの、ふかふかのクッション
    p.add(new THREE.CapsuleGeometry(0.036, 0.17, 4, 10), P.pinkL, x + 0.02, y - BALL_R - 0.045, Z1 - 0.02, { rz: Math.PI / 2 - 0.06 })
    // はしに、ぴょんの星
    const s = new THREE.Shape(), [lx, ly] = xy(RAMP.lip); for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2, r = i % 2 ? 0.022 : 0.048; if (i) s.lineTo(Math.sin(t) * r, Math.cos(t) * r); else s.moveTo(0, r) }
    p.add(new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false }), P.lemon, lx + 0.17, ly + 0.055, 0.004)
  },
  suisha(p) {
    const [a, b] = trackOf('suisha').rails, [x, y] = xy([WHEEL.u, WHEEL.d]), live = new Paint(), R = WHEEL.r + 0.035
    rail(p, a, P.water); rail(p, b, P.water); peg(p, [0.1, 0.06]); peg(p, [0.86, 0.86])
    p.cyl(0.028, 0.028, 0.02, P.woodD, x, y, Z0 + 0.004, { rx: Math.PI / 2 })
    // 水車: 2 まいの輪と、玉をのせる板 6 まい（まん中が原点）
    for (const z of [0.03, Z1 + 0.004]) live.add(new THREE.TorusGeometry(R, 0.013, 6, 28), P.wood, 0, 0, z)
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2
      live.box(0.015, R, 0.014, P.woodL, (Math.sin(t) * R) / 2, (Math.cos(t) * R) / 2, Z1 + 0.004, { rz: -t })
      live.box(0.02, 0.1, 0.15, P.water, Math.sin(t) * (R - 0.045), Math.cos(t) * (R - 0.045), LANE + 0.008, { rz: -t })
    }
    live.cyl(0.026, 0.026, 0.03, P.woodD, 0, 0, Z1 + 0.012, { rx: Math.PI / 2 })
    return { live: live.done(), wheel: [x, y] }
  },
  kane(p) {
    const [way] = trackOf('kane').rails, live = new Paint()
    rail(p, way, P.gold)
    peg(p, [0.4, 0.84]); peg(p, [0.75, 0.88])
    const spans = BELLS.map((u) => {
      const [x] = xy([u, 0]), from = live.at, y = -0.018, g = new THREE.LatheGeometry([[0, 0.092], [0.016, 0.09], [0.03, 0.076], [0.036, 0.045], [0.044, 0.02], [0.06, 0], [0.054, -0.004], [0, 0]].map(([r, h]) => new THREE.Vector2(r, h)), 16)
      live.add(g, P.gold, x, y - 0.122, LANE); live.sph(0.015, P.goldL, x, y - 0.13, LANE); live.cyl(0.006, 0.006, 0.05, P.woodD, x, y - 0.012, LANE, { seg: 6 })
      p.cyl(0.011, 0.011, LANE + 0.02, P.woodD, x, y + 0.008, (LANE + 0.02) / 2, { rx: Math.PI / 2, seg: 8 })
      return { from, to: live.at, x, y }
    })
    return { live: live.done(), spans }
  },
  tonneru(p) {
    const [a, b] = trackOf('tonneru').rails, [ax, ay] = xy(TUNNEL.a), [bx, by] = xy(TUNNEL.b), s = new THREE.Shape()
    rail(p, a, P.hill); p.add(ribbon(b, BALL_R, BALL_R + 0.034, Z0, Z1), P.hill)
    // 草の山（左から入って、右から出る）
    const l = ax - 0.03, r = bx + 0.02, base = by - 0.13
    s.moveTo(l, base); s.lineTo(l, ay - 0.02); s.bezierCurveTo(l + 0.02, ay + 0.13, l + 0.16, ay + 0.16, (l + r) / 2, ay + 0.1); s.bezierCurveTo(r - 0.1, ay + 0.06, r, by + 0.14, r, by); s.lineTo(r, base); s.closePath()
    p.add(new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.014, bevelSegments: 2, curveSegments: 10 }), P.hill, 0, 0, Z0)
    const hole = (x: number, y: number, rz: number) => { p.cyl(0.092, 0.092, 0.016, P.sand, x, y, LANE + 0.004, { rz: Math.PI / 2 + rz, seg: 18 }); p.cyl(0.075, 0.075, 0.022, P.dark, x, y, LANE + 0.004, { rz: Math.PI / 2 + rz, seg: 18 }) }
    hole(l - 0.016, ay, 0); hole(r + 0.016, by, 0)
    // 山の正面の、入口のしるしと、花
    p.add(new THREE.CircleGeometry(0.052, 20, 0, Math.PI), P.dark, (l + r) / 2, base + 0.06, 0.211); p.add(new THREE.RingGeometry(0.052, 0.068, 20, 1, 0, Math.PI), P.sand, (l + r) / 2, base + 0.06, 0.211)
    for (const [x, y] of [[l + 0.09, ay + 0.02], [r - 0.09, by + 0.09], [(l + r) / 2 + 0.02, ay + 0.035]]) { for (let i = 0; i < 5; i++) { const t = (i / 5) * Math.PI * 2; p.sph(0.0095, P.flower, x + Math.cos(t) * 0.014, y + Math.sin(t) * 0.014, 0.212, { sz: 0.4 }) } p.sph(0.009, P.lemon, x, y, 0.216, { sz: 0.5 }) }
  },
}
const parts = new Map<PieceId, Parts>()
const partsOf = (id: PieceId): Parts => {
  const was = parts.get(id)
  if (was) return was
  const p = new Paint(), rest = MAKE[id](p) ?? {}, made: Parts = { still: p.done(), ...rest }
  parts.set(id, made)
  return made
}

// ---------- 玉 ----------
/** 玉の形（色は頂点に。ころがると、もようが回って見える） */
const ballGeo = (() => {
  const made = new Map<BallId, THREE.BufferGeometry>()
  const paint = (f: (x: number, y: number, z: number) => number) => {
    const g = new THREE.SphereGeometry(BALL_R, 24, 18); g.deleteAttribute('uv')
    const p = g.getAttribute('position'), c = new THREE.Color(), col: number[] = []
    for (let i = 0; i < p.count; i++) { c.set(f(p.getX(i) / BALL_R, p.getY(i) / BALL_R, p.getZ(i) / BALL_R)); col.push(c.r, c.g, c.b) }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    return g
  }
  const plus = (g: THREE.BufferGeometry, more: Paint) => mergeGeometries([g, more.done()])!
  const wave = (v: number) => v - Math.floor(v)
  const MAKE_BALL: Record<BallId, () => THREE.BufferGeometry> = {
    donguri: () => plus(paint((x) => (Math.abs(x) < 0.16 ? 0xc98a4b : 0xb5763a)), new Paint().add(new THREE.SphereGeometry(BALL_R * 1.07, 18, 8, 0, Math.PI * 2, 0, 1.12), 0x7a5434).cyl(0.006, 0.008, 0.024, 0x5d3f27, 0, BALL_R * 1.16, 0, { seg: 6 })),
    ki: () => paint((x, y, z) => (wave((x * 0.8 + y * 0.35 + z * 0.2) * 3) < 0.28 ? 0xb98a58 : 0xe0b981)),
    garasu: () => paint((x, y, z) => { const a = wave((Math.atan2(y, x) / Math.PI + z * 0.9) * 1.5); return a < 0.3 ? 0xffffff : a < 0.52 ? 0x2f86b8 : 0x7fd0e6 }),
    hyuga: () => plus(paint((_x, y) => (y > 0.93 ? 0xe5c33f : 0xffd84a)), new Paint().add(new THREE.SphereGeometry(0.021, 8, 6), 0x6fa352, 0.018, BALL_R * 1.02, 0, { sx: 1.25, sy: 0.4, sz: 0.7 }).cyl(0.004, 0.005, 0.018, 0x5b7a3c, 0, BALL_R * 1.06, 0, { seg: 6 })),
    shima: () => paint((x, y) => [0xee6a5b, 0xfff8ec, 0x4f9fc4, 0xfff8ec, 0xf3c04c, 0xfff8ec][Math.floor(wave(Math.atan2(y, x) / (Math.PI * 2)) * 6) % 6]),
    yuki: () => paint((x, y, z) => (wave((x + y * 1.7 + z * 2.3) * 1.9) < 0.16 ? 0xcfe3ef : 0xffffff)),
  }
  return (id: BallId) => { const g = made.get(id) ?? MAKE_BALL[id](); made.set(id, g); return g }
})()

/** 「ころころ」の札 */
function signTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128
  const x = c.getContext('2d')
  if (x) {
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 92px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Zen Kaku Gothic New", "Hiragino Sans", sans-serif'
    ;[...'ころころ'].forEach((s, i) => { x.save(); x.translate(76 + i * 120, 66); x.rotate([-0.12, 0.08, -0.06, 0.12][i]); x.fillStyle = ['#d9604c', '#c98a1e', '#3d86a6', '#5b8c4c'][i]; x.fillText(s, 0, 0); x.restore() })
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

/** えらんでいる段の、うしろの光（ふちの丸い四角） */
function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 72
  const x = c.getContext('2d')
  if (x) { x.fillStyle = 'rgba(247,207,87,0.42)'; x.strokeStyle = '#e5a92c'; x.lineWidth = 5; x.beginPath(); x.roundRect(4, 4, 248, 64, 16); x.fill(); x.stroke() }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

interface Row { g: THREE.Group; still: THREE.Mesh; live: THREE.Mesh; spin: THREE.Group; id: PieceId | null; hits: number[]; turn: number; pop: number }
interface Rolling { m: THREE.Mesh; at: number; k: number; hit: number; done: boolean; x: number; ball: BallId }
interface Fly { s: THREE.Sprite; t: number; x: number; y: number }
export type RollEvent = { kind: 'hit'; hit: Hit; lead: boolean } | { kind: 'goal'; k: number } | { kind: 'end' }

export class RollBoard {
  /** 押すと始まるもの: 板まるごと */
  readonly root = new THREE.Group()
  private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 })
  private ballMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34 })
  private rows: Row[] = []
  private frame: THREE.Mesh
  private wait: THREE.Mesh
  private balls: Rolling[] = []
  private spare: THREE.Mesh[] = []
  private flies: Fly[] = []
  private nextFly = 0
  private course: Course = FIRST_COURSE
  private run: Run = runOf(FIRST_COURSE.rows)
  private clock = 0
  private ended = true
  constructor(k: RoomKit) {
    const { root } = this, p = new Paint()
    // 板（上が丸い）と、うっすら段の線
    const s = new THREE.Shape(), w = SIDE + 0.03, b = TRAY_Y - 0.14
    s.moveTo(-w, b); s.lineTo(w, b); s.lineTo(w, TOP_Y + 0.12); s.bezierCurveTo(w, HEAD_Y + 0.02, w * 0.4, HEAD_Y, 0, HEAD_Y); s.bezierCurveTo(-w * 0.4, HEAD_Y, -w, HEAD_Y + 0.02, -w, TOP_Y + 0.12); s.closePath()
    // （木かげや自分のかげで、しかけが見えにくくならないように、板だけは、かげを受けず、ほんのり明るい）
    const face = new Paint().add(new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false, curveSegments: 16 }), P.board, 0, 0, -0.04)
    for (let i = 1; i < RUNS; i++) face.box(SIDE * 1.7, 0.008, 0.004, P.line, 0, TOP_Y - i * RUN_H - BALL_R - 0.016, 0.001)
    this.face = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: P.board, emissiveIntensity: 0.3 })
    const panel = new THREE.Mesh(face.done(), this.face); root.add(panel)
    // 両わきの柱・玉がとび出さないふち・足
    for (const x of [-1, 1]) {
      p.box(0.055, TOP_Y - TRAY_Y + 0.36, 0.2, P.wood, x * (SIDE + 0.03), (TOP_Y + TRAY_Y) / 2 - 0.02, 0.075); p.sph(0.052, P.coral, x * (SIDE + 0.03), TOP_Y + 0.2, 0.075)
      p.cyl(0.036, 0.044, TRAY_Y + 0.1, P.woodD, x * (SIDE - 0.06), TRAY_Y / 2 - 0.02, 0.02, { seg: 9 }); p.box(0.09, 0.06, 0.66, P.woodD, x * (SIDE - 0.06), 0.03, 0.02)
      p.box(0.05, 1.5, 0.05, P.woodD, x * (SIDE - 0.06), 0.76, -0.2, { rx: 0.18 })
    }
    // 受け皿（左へ、すこしかたむく）
    p.box(SIDE * 2 + 0.06, 0.04, 0.24, P.wood, 0, TRAY_Y - 0.02, 0.1); p.box(SIDE * 2 + 0.06, 0.07, 0.026, P.woodL, 0, TRAY_Y + 0.012, 0.215)
    // うけ口（左の上）: じょうごの形
    p.cyl(0.13, 0.082, 0.1, P.coral, -HALF, TOP_Y + 0.165, LANE, { seg: 18 }); p.cyl(0.108, 0.07, 0.102, P.dark, -HALF, TOP_Y + 0.168, LANE, { seg: 18 })
    this.frame = new THREE.Mesh(p.done(), this.mat); root.add(this.frame)
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.19), new THREE.MeshLambertMaterial({ map: signTexture(), transparent: true, depthWrite: false })); sign.position.set(0.14, TOP_Y + 0.215, 0.006); sign.raycast = () => {}; root.add(sign)
    // しかけ 5 段
    for (let i = 0; i < RUNS; i++) {
      const g = new THREE.Group(), spin = new THREE.Group(), still = new THREE.Mesh(undefined, this.mat), live = new THREE.Mesh(undefined, this.mat)
      g.position.set(0, TOP_Y - i * RUN_H, 0); g.scale.x = i % 2 ? -1 : 1; spin.add(live); g.add(still, spin); root.add(g)
      this.rows.push({ g, still, live, spin, id: null, hits: [], turn: 0, pop: 1 })
    }
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(SIDE * 2 - 0.02, RUN_H + 0.02), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, toneMapped: false })); this.glow.visible = false; this.glow.raycast = () => {}; root.add(this.glow)
    this.wait = new THREE.Mesh(ballGeo('donguri'), this.ballMat); this.wait.position.set(-HALF, TOP_Y + 0.27, LANE); root.add(this.wait)
    // 夜の、あかり
    k.sph(root, 0.04, 0xffffff, SIDE + 0.03, TOP_Y + 0.29, 0.075, {}).material = k.glow; k.sph(root, 0.04, 0xffffff, -SIDE - 0.03, TOP_Y + 0.29, 0.075, {}).material = k.glow
    const nt = noteTexture()
    for (let i = 0; i < 12; i++) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: nt, transparent: true, depthWrite: false })); f.visible = false; f.raycast = () => {}; root.add(f); this.flies.push({ s: f, t: 1, x: 0, y: 0 }) }
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material !== sign.material && o !== this.glow) o.castShadow = o.receiveShadow = true })
    panel.receiveShadow = false
    this.set(FIRST_COURSE)
  }
  private glow: THREE.Mesh
  private face: THREE.MeshLambertMaterial
  /** 夜: 板のうっすらした明るさを、おさえる */
  setNight(on: boolean) { this.face.emissiveIntensity = on ? 0.1 : 0.3 }
  /** コースを、えらんだとおりに。pop: かわった段が、ぽんとはねる */
  set(c: Course, pop = false) {
    this.course = c; this.run = runOf(c.rows)
    this.wait.geometry = ballGeo(c.ball)
    this.rows.forEach((r, i) => {
      if (r.id === c.rows[i]) return
      const q = partsOf(c.rows[i])
      r.id = c.rows[i]; r.hits = q.spans?.map(() => 1) ?? []; r.turn = 0; r.still.geometry = q.still
      if (r.live.userData.own) r.live.geometry.dispose()
      r.live.visible = !!q.live
      // 木きんの板・かねは、はねる・ゆれるので、段ごとに形をもつ
      if (q.live) { r.live.geometry = q.spans ? q.live.clone() : q.live; r.live.userData.own = !!q.spans }
      r.spin.position.set(q.wheel?.[0] ?? 0, q.wheel?.[1] ?? 0, 0); r.spin.rotation.z = 0
      if (pop) r.pop = 0
    })
  }
  /** えらんでいる段（-1 = 玉、null = なし） */
  select(i: number | null) { this.glow.visible = i !== null && i >= 0; if (i !== null && i >= 0) this.glow.position.set(0, TOP_Y - (i + 0.5) * RUN_H - BALL_R * 0.55, 0.003); if (i === -1) this.jump = 0 }
  private jump = 1
  get rolling() { return this.balls.length > 0 && !this.ended }
  get count() { return this.balls.length }
  /** 玉を 1 つ、うけ口へ。もう入らなければ false */
  add(): boolean {
    if (this.balls.length >= MAX_BALLS) return false
    if (!this.balls.length) this.clock = 0
    const m = this.spare.pop() ?? new THREE.Mesh(ballGeo(this.course.ball), this.ballMat)
    m.castShadow = true; m.geometry = ballGeo(this.course.ball); m.rotation.set(0, 0, 0); m.visible = true; this.root.add(m)
    // 前の玉に、かさならないように
    const last = this.balls[this.balls.length - 1], at = Math.max(this.clock, last ? last.at + 0.34 : 0)
    this.balls.push({ m, at, k: this.balls.length, hit: 0, done: false, x: -HALF, ball: this.course.ball }); this.ended = false
    return true
  }
  /** 受け皿の玉を、かたづける */
  clear() { for (const b of this.balls) { this.root.remove(b.m); this.spare.push(b.m) } this.balls = []; this.ended = true }
  /** 先頭の玉がゴールするまでの、のこりの秒 */
  get goal() { return this.run.goal }
  /** 鳴ったところ: 板がはねる・かねがゆれる・音符がふわっと */
  private strike(h: Hit & { row: number }, still: boolean) {
    const r = this.rows[h.row], q = partsOf(r.id!)
    if (q.spans && (h.kind === 'kai' || h.kind === 'bell')) r.hits[h.i] = 0
    if (still || (h.kind !== 'kai' && h.kind !== 'bell')) return
    const f = this.flies[this.nextFly++ % this.flies.length], s = q.spans?.[h.i], side = h.row % 2 ? -1 : 1, at = this.run.at(h.t)
    f.t = 0; f.x = s ? s.x * side : at.x; f.y = TOP_Y + (s ? -h.row * RUN_H + s.y : at.y)
    f.s.material.color.set(r.id === 'kaidan' ? BAR_TINTS[h.i] : h.kind === 'bell' ? P.gold : r.id === 'nami' ? P.sea : P.coral); f.s.visible = true
  }
  /** 段 i の、世界の中の場所（-1 = 上で待っている玉） */
  worldAt(i: number, out = new THREE.Vector3()) { return this.root.localToWorld(i < 0 ? out.copy(this.wait.position) : out.set(0, TOP_Y - (i + 0.5) * RUN_H - BALL_R * 0.55, 0.1)) }
  /** 世界の中の点（板の面の上）が、どの段か。上のかざりは -1、板の外は null */
  rowAt(v: THREE.Vector3): number | null {
    const q = this.root.worldToLocal(v), i = Math.floor((TOP_Y - BALL_R * 0.55 - q.y) / RUN_H)
    return Math.abs(q.x) > SIDE + 0.12 || q.y > HEAD_Y + 0.2 || q.y < 0 ? null : i < 0 ? -1 : Math.min(RUNS - 1, i)
  }
  /** 板の四すみ（カメラを合わせるため）。y0: 下のはし（低い画面では、足をはぶく） */
  corners(y0 = 0): THREE.Vector3[] { const w = SIDE + 0.1; return [[-w, y0, 0.2], [w, y0, 0.2], [-w, HEAD_Y, 0], [w, HEAD_Y, 0]].map(([x, y, z]) => this.root.localToWorld(new THREE.Vector3(x, y, z))) }
  /** いちばん先を行く玉の場所（確かめる用） */
  lead() { const b = this.balls.find((x) => !x.done) ?? this.balls[this.balls.length - 1]; return b ? this.run.at(this.clock - b.at, b.k) : null }
  /** 確認用: 先へ進める（つぎの step で、とちゅうのできごとが、まとめて起きる） */
  skip(sec: number) { if (this.rolling) this.clock += sec }
  /** dt は秒。描き直しがいれば moved。still = 動きを減らす設定（段から段へ、ぱっとうつる） */
  step(dt: number, still: boolean): { moved: boolean; events: RollEvent[] } {
    const events: RollEvent[] = []
    let moved = false
    if (this.balls.length && !this.ended) {
      this.clock += dt; moved = true
      for (const b of this.balls) {
        const t = this.clock - b.at
        if (b.done) continue
        const s = this.run.at(still ? this.snap(t) : t, b.k), ball = ballAfter(this.course.ball, s.tunnels)
        while (b.hit < this.run.hits.length && this.run.hits[b.hit].t <= t) { const h = this.run.hits[b.hit++]; if (h.kind !== 'tick' || b.k === 0) events.push({ kind: 'hit', hit: h, lead: b.k === 0 }); this.strike(h, still) }
        if (ball !== b.ball) { b.ball = ball; b.m.geometry = ballGeo(ball) }
        b.m.visible = t >= 0 && !s.hide
        b.m.position.set(s.x, TOP_Y + s.y, LANE); b.m.rotation.z -= still ? 0 : (s.x - b.x) / BALL_R; b.x = s.x
        if (t >= this.run.end) { b.done = true; events.push({ kind: 'goal', k: b.k }) }
      }
      if (this.balls.every((b) => b.done)) { this.ended = true; events.push({ kind: 'end' }) }
    }
    this.rows.forEach((r, i) => {
      if (r.pop < 1) { r.pop = Math.min(1, r.pop + dt / 0.34); const q = still ? 1 : 1 + Math.sin(r.pop * Math.PI) * 0.12; r.g.scale.set((i % 2 ? -1 : 1) * (1 + (q - 1) * 0.4), q, q); moved = true }
      const q = partsOf(r.id!)
      if (q.wheel) {
        // 水車: 玉がのっているあいだ、玉といっしょに回る（なければ、とまっている）
        const on = this.balls.some((b) => { if (b.done) return false; const t = this.clock - b.at, s = this.run.at(t); return s.row === i && Math.hypot((s.x * (i % 2 ? -1 : 1)) - q.wheel![0], s.y + i * RUN_H - q.wheel![1]) < WHEEL.r + 0.006 })
        const v = on && !still ? (WHEEL.to - WHEEL.from) / WHEEL.sec : 0
        r.turn += (v - r.turn) * Math.min(1, dt * (v ? 14 : 2.2))
        if (Math.abs(r.turn) > 0.02) { r.spin.rotation.z -= r.turn * dt; moved = true }
      }
      if (q.spans && r.hits.some((h) => h < 1)) {
        const p = r.live.geometry.getAttribute('position') as THREE.BufferAttribute, b = q.live!.getAttribute('position'), bell = r.id === 'kane'
        q.spans.forEach((s, n) => {
          if (r.hits[n] >= 1) return
          const h = (r.hits[n] = Math.min(1, r.hits[n] + dt / (bell ? 1.1 : 0.4))), a = still || h >= 1 ? 0 : bell ? Math.sin(h * Math.PI * 7) * 0.5 * (1 - h) ** 1.4 : 0, dy = still || bell ? 0 : -Math.sin(h * Math.PI * 2.4) * (1 - h) * 0.028
          const [sin, cos] = [Math.sin(a), Math.cos(a)]
          for (let j = s.from; j < s.to; j++) { const x = b.getX(j) - s.x, y = b.getY(j) - s.y; p.setXY(j, s.x + x * cos - y * sin, s.y + x * sin + y * cos + dy) }
        })
        p.needsUpdate = true; moved = true
      }
    })
    if (this.jump < 1) { this.jump = Math.min(1, this.jump + dt / 0.4); this.wait.position.y = TOP_Y + 0.27 + (still ? 0 : Math.sin(this.jump * Math.PI) * 0.09); moved = true }
    const waiting = this.balls.length < MAX_BALLS
    if (this.wait.visible !== waiting) { this.wait.visible = waiting; moved = true }
    for (const f of this.flies) {
      if (f.t >= 1) continue
      f.t = Math.min(1, f.t + dt / 0.9); moved = true
      const k = f.t; f.s.position.set(f.x + Math.sin(k * 5) * 0.05, f.y + 0.1 + k * 0.42, 0.28); f.s.scale.setScalar(0.19 * Math.min(1, k * 7)); f.s.material.opacity = 1 - k ** 2.2
      if (k >= 1) f.s.visible = false
    }
    return { moved, events }
  }
  private snap(t: number) { const s = this.run.at(t); return s.row < 0 ? 0 : s.row >= RUNS ? this.run.end : this.run.rowAt(s.row) }
  /** 確かめる用: いまのコースと、玉の数 */
  debug() { return { code: encode(this.course), balls: this.balls.length, done: this.balls.filter((b) => b.done).length, kinds: this.balls.map((b) => b.ball), all: BALLS.length } }
}
