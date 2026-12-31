import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { RoomKit } from './roomPieces'
import { TUNES } from './outside'
import { TINTS, TONES } from '../tunes'

/**
 * 貝がらの音あそびの 3D（遊びの決まりは ../tunes.ts、場所は outside.ts の TUNES）: 流木を組んだ、少し手前にかたむいた台に、貝がらが 8 つ。
 * 低い音ほど大きい。となりどうしは、手前と奥にずらして置く（せまい画面でも、指でおしわけられるように）
 */
const P = { wood: 0xc2a27c, woodL: 0xd8bd98, woodD: 0x9c7f5d, rope: 0xe9d7b4, sign: 0xe3c79a, ink: 0x5b4230, star: 0xf0805f, starL: 0xffc3a6 }
/** 台のかたむき（手前が低い）と、貝の面の、まん中の高さ */
const TILT = 0.36, TOP = 0.36
/** 貝の大きさ（ドから高いドへ）と、手前・奥のずれ */
const SIZE = TONES.map((_, i) => 0.232 - i * 0.0085), STEP = 0.158
/** 貝の、台の上のよこの場所 */
const AT: readonly number[] = (() => {
  const x = [0]
  for (let i = 1; i < SIZE.length; i++) x.push(x[i - 1] + (SIZE[i - 1] + SIZE[i]) * 0.775)
  const mid = (x[0] - SIZE[0] + x[x.length - 1] + SIZE[SIZE.length - 1]) / 2
  return x.map((v) => v - mid)
})()
const rowZ = (i: number) => (i % 2 ? -STEP : STEP)

/** ほたて貝の形（ちょうつがいが手前 +z、広がるほうが奥。半径 1、ふくらみが上）。色は、すじと、しまもようまで頂点にもたせる */
function scallop(tint: THREE.Color): THREE.BufferGeometry {
  const U = 12, V = 54, WIDE = 1.1, RIBS = 9, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), white = new THREE.Color(0xfff8ee), deep = tint.clone().multiplyScalar(0.74)
  for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
    const u = i / U, f = ((j / V) * 2 - 1) * WIDE, rib = Math.cos((f / WIDE) * Math.PI * RIBS), len = 2 * Math.cos(f) ** 0.8 * (1 + 0.035 * rib * u)
    const side = Math.max(0, Math.cos((f / WIDE) * (Math.PI / 2))) ** 0.45
    const y = side * (0.44 * Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.94) ** 0.8) ** 0.75 + 0.05 * rib * Math.sin(Math.PI * u) ** 0.6)
    pos.push(Math.sin(f) * u * len, y + 0.02, 1 - Math.cos(f) * u * len)
    // 地の色 → すじの山は明るく、谷は濃く → うすいしまを 2 本 → ふちは白っぽく
    c.copy(tint).lerp(rib > 0 ? white : deep, Math.abs(rib) * (rib > 0 ? 0.3 : 0.5) * Math.min(1, u * 1.6))
    const band = Math.max(0, 1 - Math.abs(u - 0.62) / 0.07) + Math.max(0, 1 - Math.abs(u - 0.8) / 0.06)
    c.lerp(white, Math.min(0.55, band * 0.4 + (u > 0.93 ? 0.4 : 0) + (u < 0.1 ? 0.35 : 0)))
    col.push(c.r, c.g, c.b)
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j, b = a + V + 1; idx.push(a, a + 1, b, b, a + 1, b + 1) }
  const fan = new THREE.BufferGeometry()
  fan.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fan.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); fan.setIndex(idx); fan.computeVertexNormals()
  // ちょうつがいの、両わきの耳
  const ear = new THREE.BoxGeometry(0.74, 0.14, 0.3); ear.translate(0, 0.08, 0.9); ear.deleteAttribute('uv')
  c.copy(tint).lerp(white, 0.35); ear.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: ear.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
  return mergeGeometries([fan, ear])!
}
/** 「ド レ ミ …」の字（8 ます）。貝の上に書く、白い字 */
function letters(): THREE.Texture {
  const S = 128, c = document.createElement('canvas'); c.width = S * 8; c.height = S
  const x = c.getContext('2d')
  if (x) {
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'
    TONES.forEach((s, i) => {
      x.font = `900 ${s.length > 1 ? 70 : 96}px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Zen Kaku Gothic New", "Hiragino Sans", sans-serif`
      x.strokeStyle = 'rgba(74,45,30,0.82)'; x.lineWidth = 15; x.strokeText(s, S * (i + 0.5), S * 0.54); x.fillStyle = '#fffdf6'; x.fillText(s, S * (i + 0.5), S * 0.54)
    })
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}
/** ふわっと上がる音符 */
export function noteTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d')
  if (x) {
    const draw = () => { x.beginPath(); x.ellipse(24, 47, 11, 8, -0.4, 0, 7); x.fill(); x.stroke(); x.fillRect(31, 12, 5, 35); x.beginPath(); x.moveTo(33, 11); x.quadraticCurveTo(40, 22, 51, 25); x.quadraticCurveTo(50, 34, 46, 38); x.quadraticCurveTo(46, 28, 33, 26); x.closePath(); x.fill() }
    x.fillStyle = x.strokeStyle = '#fff'; x.lineWidth = 2; draw()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

const POOL = 14
interface Fly { s: THREE.Sprite; t: number; x: number; z: number; w: number }
export class ShellPiano {
  /** 押すと始まるもの: 台と貝がら */
  readonly root = new THREE.Group()
  private rack = new THREE.Group()
  private shells: { g: THREE.Group; mat: THREE.MeshStandardMaterial; hit: number }[] = []
  private flies: Fly[] = []
  private next = 0
  constructor(k: RoomKit) {
    const { root, rack } = this, S = new THREE.Group(), half = TUNES.w / 2
    root.add(S, rack); rack.position.y = TOP; rack.rotation.x = TILT
    // 流木: 少しくねった丸太（a から b へ。太さ r）
    const log = (a: [number, number, number], b: [number, number, number], r: number, color: number, bend = 0.03) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), n = 6
      const pts = Array.from({ length: n + 1 }, (_, i) => { const q = A.clone().lerp(B, i / n); if (i && i < n) { q.y += Math.sin(i * 2.3 + a[0]) * bend; q.z += Math.cos(i * 1.7 + a[2]) * bend } return q })
      const m = k.place(S, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, r, 9), k.M(color, { rough: 0.95 })), 0, 0, 0, {})
      for (const e of [A, B]) k.sph(S, r * 1.02, P.woodL, e.x, e.y, e.z, { rough: 0.95, seg: 10 })
      return m
    }
    // 台の上の (よこ, たて) → 世界（根もとから）
    const on = (x: number, z: number, y = 0): [number, number, number] => [x, TOP + y * Math.cos(TILT) - z * Math.sin(TILT), z * Math.cos(TILT) + y * Math.sin(TILT)]
    for (const z of [0.23, -0.23]) log(on(-half + 0.03, z, -0.09), on(half - 0.03, z, -0.09), 0.055, z > 0 ? P.wood : P.woodL)
    for (const s of [-1, 1]) {
      // 両はしの、ばってんの足と、上にのせた短い木
      log([s * (half - 0.16), 0.02, 0.42], on(s * (half - 0.16), -0.34, -0.06), 0.045, P.woodD, 0.012)
      log([s * (half - 0.24), 0.02, -0.4], on(s * (half - 0.24), 0.33, -0.05), 0.045, P.wood, 0.012)
      // ひもで、ぐるぐる
      for (const z of [0.23, -0.23]) for (const d of [-0.028, 0.012, 0.05]) { const q = on(s * (half - 0.2) + d, z, -0.09), m = k.place(S, new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.015, 6, 14), k.M(P.rope, { rough: 1 })), q[0], q[1], q[2], {}); m.rotation.y = Math.PI / 2 }
    }
    // 右の手前の、小さな札（♪）と、左の足もとの、ひとで
    const sg = new THREE.Group(); S.add(sg); sg.position.set(half + 0.16, 0, 0.32); sg.rotation.y = -0.28
    k.cyl(sg, 0.022, 0.028, 0.44, P.woodD, 0, 0.22, 0, { seg: 7, rough: 0.95 }); k.box(sg, 0.3, 0.24, 0.035, P.sign, 0, 0.45, 0.01, { rough: 0.9, rz: 0.05 })
    const ink = { rough: 0.9 }
    k.sph(sg, 0.036, P.ink, -0.035, 0.405, 0.034, { ...ink, seg: 10, sy: 0.78, sz: 0.3 }); k.box(sg, 0.014, 0.12, 0.012, P.ink, -0.004, 0.465, 0.033, ink); k.box(sg, 0.06, 0.02, 0.012, P.ink, 0.022, 0.515, 0.033, { ...ink, rz: -0.45 })
    const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.045 : 0.1; if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r); else star.moveTo(Math.cos(a) * r, Math.sin(a) * r) }
    const st = k.place(S, new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 }), k.M(P.star, { rough: 0.8 })), -half - 0.1, 0.03, 0.34, {}); st.rotation.x = -Math.PI / 2
    // 形のちがうもの（くだ・星）を、まとめられるようにしてから、色ごとに 1 つへ
    S.traverse((o) => { const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (g && !g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i)) })
    k.merge(S)
    // 貝がら
    const text = letters(), quad = (i: number) => { const g = new THREE.PlaneGeometry(1.12, 1.12), uv = g.getAttribute('uv') as THREE.BufferAttribute; for (let n = 0; n < uv.count; n++) uv.setX(n, (uv.getX(n) + i) / 8); return g }
    const ink2 = new THREE.MeshLambertMaterial({ map: text, transparent: true, depthWrite: false, emissive: 0xffffff, emissiveMap: text, emissiveIntensity: 0.25 })
    TONES.forEach((_, i) => {
      const tint = new THREE.Color(TINTS[i]), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, emissive: tint, emissiveIntensity: 0, side: THREE.DoubleSide }), g = new THREE.Group()
      const m = new THREE.Mesh(scallop(tint), mat); m.castShadow = m.receiveShadow = true
      const l = new THREE.Mesh(quad(i), ink2); l.rotation.x = -Math.PI / 2 + 0.12; l.position.set(0, 0.6, 0.02); l.raycast = () => {}; l.renderOrder = 1
      g.add(m, l); g.scale.setScalar(SIZE[i]); g.position.set(AT[i], 0, rowZ(i)); rack.add(g)
      this.shells.push({ g, mat, hit: 1 })
    })
    const nt = noteTexture()
    for (let i = 0; i < POOL; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: nt, transparent: true, depthWrite: false })); s.visible = false; s.raycast = () => {}; root.add(s)
      this.flies.push({ s, t: 1, x: 0, z: 0, w: 0 })
    }
  }
  /** 貝 i が鳴った: ぽんとはねて光る。音符がひとつ、ふわっと上がる（still = 動きを減らす設定。光るだけ） */
  hit(i: number, still: boolean) {
    const s = this.shells[i]
    if (!s) return
    s.hit = 0
    if (still) return
    const f = this.flies[this.next++ % POOL], [x, y, z] = this.local(i)
    f.t = 0; f.x = x; f.z = z; f.w = (this.next % 3) - 1
    f.s.material.color.set(TINTS[i]).lerp(new THREE.Color(0xffffff), 0.18); f.s.position.set(x, y + 0.2, z); f.s.visible = true
  }
  private local(i: number): [number, number, number] { const z = rowZ(i); return [AT[i], TOP - z * Math.sin(TILT), z * Math.cos(TILT)] }
  /** 貝 i の、世界の中の場所 */
  worldAt(i: number, out = new THREE.Vector3()) { return this.root.localToWorld(out.set(...this.local(i))) }
  /** 台の四すみ（カメラを合わせるため） */
  corners(): THREE.Vector3[] { const h = TUNES.w / 2; return [[-h, 0, 0.46], [h, 0, 0.46], [-h, 0.55, -0.4], [h, 0.55, -0.4]].map(([x, y, z]) => this.root.localToWorld(new THREE.Vector3(x, y, z))) }
  /** 描き直しがいれば true */
  step(dt: number, still: boolean): boolean {
    let moved = false
    this.shells.forEach((s, i) => {
      if (s.hit >= 1) return
      s.hit = Math.min(1, s.hit + dt / 0.42); moved = true
      const k = s.hit, wob = still ? 0 : Math.sin(k * Math.PI * 2.5) * (1 - k)
      s.g.position.y = -wob * 0.05; s.g.scale.setScalar(SIZE[i] * (1 + (still ? 0 : Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.16))); s.g.rotation.x = wob * 0.12
      s.mat.emissiveIntensity = 0.55 * (1 - k) ** 1.4
    })
    for (const f of this.flies) {
      if (f.t >= 1) continue
      f.t = Math.min(1, f.t + dt / 1.15); moved = true
      const k = f.t, size = 0.26 * Math.min(1, k * 7)
      f.s.position.x = f.x + Math.sin(k * 5 + f.w) * 0.07 + f.w * k * 0.12; f.s.position.y = TOP + 0.24 + k * 0.85; f.s.scale.setScalar(size); f.s.material.opacity = 1 - k ** 2.2
      if (k >= 1) f.s.visible = false
    }
    return moved
  }
}
