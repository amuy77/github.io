import * as THREE from 'three'
import type { RoomKit } from './roomPieces'
import { KITE } from './outside'
import { ISLAND_BOX } from './lookAround'
import { skyViewAt, type SkyView } from './skyFx'
import { KiteModel, MEET_TINT, Thread, cloud, meetModel } from './kitePieces'
import type { Kite, MeetId } from '../kites'

/**
 * たこをとばす動き。カメラもここで決める（shopScene は、view() のとおりにカメラを置いて、step を呼ぶだけ）:
 * - たこは、いつも画面の中にいる（u, v = 画面のどこか）。指でさした方へ飛ぶ。まん中より上にいるあいだ、カメラごと上へあがる（climb 0 → 1）
 * - とちゅうに、空にいるもの（stops）が待っている。近づくと会えて、しっぽのうしろについてくる。通りすぎても、下から追いかけてくる（とり逃しは無い）
 * - ぜんぶに会うと、カメラがぐっと引いて、島ぜんたいが見える（top 0 → 1）
 * - 「もっと上へ」（up）は、つぎのものまで、ひとりでに飛ぶ
 * 落ちない・時間の決まりも無い
 */
/** たこまでの長さ（m）・たこの大きさ・あがる高さ（はじめ → いちばん上）・たこの板（世界の z） */
const DEEP = 12, SIZE = 1.62, LOW = 4, HIGH = 31, PLANE = KITE.z + 2.6
/** あがる速さ（m/s）・ひとりでに飛ぶ速さ・会える近さ（m） */
const SPEED = 5, AUTO = 6.4, NEAR = 1.45
/** 台から空へ出るまで・島ぜんたいが見えるまで（秒） */
const OUT_S = 1.9, TOP_S = 3.4
/** 空のもの: 高さ（climb）と、左右（画面のはばに対して） */
const AT: readonly [number, number][] = [[0.3, 0.5], [0.62, -0.5], [0.95, 0.3]]
/** 島ぜんたいを見下ろす角 */
const TILT = 0.6
const rad = THREE.MathUtils.degToRad, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp
const ease = (k: number) => k * k * (3 - 2 * k)

/** 画面の、つかえるところ（px。パネルや見出しをよけた残り） */
export interface FreeBox { left: number; right: number; top: number; bottom: number }
interface Stop { id: MeetId; g: THREE.Group; a: number; u: number; met: boolean; k: number }
export type FlightEvent = { kind: 'meet'; id: MeetId } | { kind: 'top' }

export class KiteFlight {
  readonly root = new THREE.Group()
  private model: KiteModel
  private thread = new Thread()
  /** 背景の雲の色 */
  private sheep = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff })
  private clouds: { g: THREE.Group; y: number }[] = []
  private stops: Stop[] = []
  private sparks: { m: THREE.Mesh; v: THREE.Vector3; t: number }[] = []
  private climb = 0
  private top = 0
  private topping = false
  /** 島ぜんたいが見えるところに着いたことを、もう知らせた */
  private told = false
  private wait = 0
  private go = 0
  private u = 0
  private v = 0
  private goal = { u: 0, v: 0 }
  private finger = false
  private auto: Stop | null = null
  private w = 1
  private h = 1
  private fly: FreeBox = { left: 0, right: 1, top: 0, bottom: 1 }
  private show: FreeBox = { left: 0, right: 1, top: 0, bottom: 1 }
  private from = new THREE.Vector3()
  private pos = new THREE.Vector3()
  private r = new THREE.Vector3(); private up3 = new THREE.Vector3(); private f = new THREE.Vector3(); private tmp = new THREE.Vector3(); private tmp2 = new THREE.Vector3()
  private vx = 0
  on = false
  private k: RoomKit
  constructor(k: RoomKit) {
    this.k = k
    this.model = new KiteModel(k.glow); this.model.root.rotation.order = 'YXZ'
    this.root.add(this.model.root, this.thread.mesh); this.root.visible = false
    // 雲: のぼっていく道の、左右とおくに。たこの通り道のまん中には、置かない
    const kinds = [0, 1, 2].map((i) => cloud(k, i, this.sheep)), P: readonly [number, number, number, number, number][] = [
      [-7, 10, -7, 0, 1], [8, 13, -9, 1, 1.2], [-4.4, 16.5, -11, 1, 1], [10, 20, -5, 2, 1], [-10, 22, -9, 2, 1.2], [4.6, 24.5, -12, 0, 0.9], [-5, 28, -6, 1, 1.1],
      [9.5, 30, -10, 0, 1.2], [-9, 33.5, -12, 0, 1.3], [3.2, 36, -9, 1, 1], [-15, 15, -14, 2, 1.4], [16, 26, -15, 2, 1.5], [15, 9, -16, 0, 1.2], [-17, 30, -13, 1, 1.7],
    ]
    for (const [x, y, z, kind, s] of P) {
      const g = kinds[kind].clone(); g.position.set(KITE.x + x, y, PLANE + z); g.scale.setScalar(s); g.userData.s = s; this.root.add(g); this.clouds.push({ g, y })
    }
    this.root.traverse((o) => { o.raycast = () => {}; o.castShadow = o.receiveShadow = false })
  }
  /** とばしはじめる（from: 台のたこの場所）。still: 動きを減らす設定 = すぐ空へ */
  begin(kite: Kite, stops: readonly MeetId[], from: THREE.Vector3, night: boolean, still: boolean) {
    this.clear()
    this.on = true; this.root.visible = true
    this.model.set(kite); this.setNight(night)
    this.from.copy(from); this.pos.copy(from)
    this.climb = this.top = this.wait = this.u = this.vx = 0; this.topping = this.told = false; this.go = still ? 1 : 0; this.finger = false; this.auto = null
    this.rest(); this.v = this.goal.v; this.u = this.goal.u
    stops.slice(0, AT.length).forEach((id, i) => {
      const g = meetModel(this.k, id); this.root.add(g)
      this.stops.push({ id, g, a: AT[i][0], u: AT[i][1], met: false, k: 0 })
    })
  }
  private clear() {
    for (const s of this.stops) { this.root.remove(s.g); s.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()) }
    for (const s of this.sparks) { this.root.remove(s.m); s.m.geometry.dispose(); (s.m.material as THREE.Material).dispose() }
    this.stops = []; this.sparks = []
  }
  end() { this.on = false; this.root.visible = false; this.finger = false; this.auto = null; this.clear() }
  setNight(on: boolean) { this.model.setNight(on); this.sheep.color.set(on ? 0x8d97c4 : 0xffffff); this.sheep.emissive.set(on ? 0x5a648f : 0xffffff); this.sheep.emissiveIntensity = on ? 0.5 : 0.58 }
  /** 画面の大きさと、つかえるところ（fly: とばしているあいだ / show: 島ぜんたいを見ているあいだ） */
  size(w: number, h: number, fly: FreeBox, show: FreeBox) { this.w = w; this.h = h; this.fly = fly; this.show = show; if (this.on && !this.finger) this.rest() }
  private box(): FreeBox { const k = ease(this.top), { fly: a, show: b } = this; return { left: lerp(a.left, b.left, k), right: lerp(a.right, b.right, k), top: lerp(a.top, b.top, k), bottom: lerp(a.bottom, b.bottom, k) } }
  private ndc(x: number, y: number) { return { u: (x / this.w) * 2 - 1, v: 1 - (y / this.h) * 2 } }
  /** たこが、ふだんいるところ（画面の、つかえるところのまん中。島を見ているときは、島の上） */
  private home() { const b = this.box(), k = ease(this.top); return this.ndc((b.left + b.right) / 2, lerp(b.top, b.bottom, lerp(0.46, 0.23, k))) }
  private rest() { const h = this.home(); this.goal.u = this.top > 0 || this.stops.length === 0 ? h.u : this.goal.u; this.goal.v = h.v }
  /** 指・マウス: 画面のこの点へ（px） */
  point(x: number, y: number) {
    if (this.go < 1) return
    const b = this.box(), m = Math.min(46, (b.right - b.left) * 0.12)
    this.goal = this.ndc(clamp(x, b.left + m, b.right - m), clamp(y, b.top + m, b.bottom - m)); this.finger = true; this.auto = null
  }
  /** 指をはなした: その場で、ふわふわ（おちない） */
  release() { this.finger = false; this.rest() }
  flip() { this.model.flip() }
  /** つぎのものまで、ひとりでに飛ぶ。もう無ければ false */
  up(still: boolean): boolean {
    const s = this.stops.filter((x) => !x.met).sort((a, b) => a.a - b.a)[0]
    if (!s || this.go < 1) return false
    this.finger = false; this.auto = s
    if (still) { this.climb = s.a; const h = this.home(); this.u = this.goal.u = this.across(s.u); this.v = this.goal.v = h.v }
    return true
  }
  /** 島ぜんたいが見えるところへ（とちゅうで「ここまで」にしたときも） */
  toTop(still: boolean) { if (!this.on || this.topping) return; this.topping = true; this.auto = null; this.go = 1; if (still) { this.top = 1; this.climb = 1 } }
  /** 左右の場所（-1〜1）を、画面の横の場所へ（つかえるところの中で） */
  private across(u: number) { const b = this.fly, mid = (b.left + b.right) / 2, half = Math.min((b.right - b.left) / 2 - 40, this.h * 0.42); return ((mid + u * half) / this.w) * 2 - 1 }
  get atTop() { return this.top >= 1 }
  /** 0 = いつもの眺め 〜 1 = 島ぜんたい（霧のかかり方に使う） */
  get wide() { return ease(this.top) }

  // ---------- カメラ ----------
  private fov(top: number) { return this.w / this.h < 0.8 ? lerp(55, 60, top) : lerp(44, 42, top) }
  private camAt(climb: number) { return { x: KITE.x, y: LOW + (HIGH - LOW) * climb, z: PLANE + DEEP + climb * 2, up: rad(3 - 15 * climb) } }
  /** 島ぜんたいが、つかえるところに入るカメラ */
  private topCam() {
    const b = this.show, box = ISLAND_BOX, tan = Math.tan(rad(this.fov(1)) / 2) / (this.h / 2), cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2, hx = (box.x1 - box.x0) / 2, hz = (box.z1 - box.z0) / 2
    const far = clamp(Math.max((hx * 1.05) / (((b.right - b.left) / 2) * tan) + hz * Math.cos(TILT), (hz * Math.sin(TILT)) / (((b.bottom - b.top) * 0.3) * tan)), 62, 190)
    // 島のまん中が、つかえるところの、少し下に来るように向ける
    const ox = ((b.left + b.right) / 2 - this.w / 2) * tan, oy = (this.h / 2 - lerp(b.top, b.bottom, 0.66)) * tan
    return { x: cx - ox * far, y: far * Math.sin(TILT), z: cz + far * Math.cos(TILT), up: -TILT - Math.atan(oy), far }
  }
  /** 島までの長さ（霧をかけはじめるところ） */
  get reach() { return this.topCam().far }
  view(): SkyView {
    const a = this.camAt(this.climb), k = ease(this.top)
    if (k <= 0) return skyViewAt([a.x, a.y, a.z], Math.PI, a.up, this.fov(0))
    const b = this.topCam()
    return skyViewAt([lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k)], Math.PI, lerp(a.up, b.up, Math.min(1, k * 1.15)), lerp(this.fov(0), this.fov(1), k))
  }

  // ---------- 動き ----------
  /** カメラの前の、画面の (u, v) の場所（DEEP だけ先） */
  private spot(cam: THREE.PerspectiveCamera, u: number, v: number, out: THREE.Vector3) {
    const t = Math.tan(rad(cam.fov) / 2) * DEEP
    return out.copy(cam.position).addScaledVector(this.f, DEEP).addScaledVector(this.r, u * t * cam.aspect).addScaledVector(this.up3, v * t)
  }
  /** 空のものの、世界の中の場所（その高さまであがったとき、たこがいるはずのところ） */
  private stopAt(s: Stop, out: THREE.Vector3) {
    const c = this.camAt(s.a), t = Math.tan(rad(this.fov(0)) / 2) * DEEP, h = this.ndc(0, lerp(this.fly.top, this.fly.bottom, 0.46)).v
    return out.set(c.x + this.across(s.u) * t * (this.w / this.h), c.y + Math.sin(c.up) * DEEP + Math.cos(c.up) * h * t, c.z - Math.cos(c.up) * DEEP + Math.sin(c.up) * h * t)
  }
  /** sway: 本物の風から決めた、ゆれ方 / hand: 糸のはし（LaRa の手か、台） */
  step(t: number, dt: number, cam: THREE.PerspectiveCamera, sway: number, hand: THREE.Vector3, still: boolean): FlightEvent[] {
    const out: FlightEvent[] = []
    if (!this.on) return out
    cam.updateMatrixWorld()
    this.r.setFromMatrixColumn(cam.matrixWorld, 0); this.up3.setFromMatrixColumn(cam.matrixWorld, 1); this.f.setFromMatrixColumn(cam.matrixWorld, 2).negate()
    if (this.go < 1) this.go = Math.min(1, this.go + dt / OUT_S)
    // あがる・さがる
    const h = this.home()
    if (this.auto && !this.topping) {
      const s = this.auto, left = (s.a - this.climb) * (HIGH - LOW)
      this.goal.u = this.across(s.u); this.goal.v = h.v + clamp(left * 0.12, -0.18, 0.2)
      this.climb = clamp(this.climb + clamp(left * 2.2, -AUTO, AUTO) * dt / (HIGH - LOW), 0, 1)
    } else if (!this.topping && this.go >= 1) {
      const over = this.v - h.v, room = this.finger ? clamp((Math.abs(over) - 0.07) / 0.45, 0, 1) * Math.sign(over) : 0
      if (room) this.climb = clamp(this.climb + room * SPEED * dt / (HIGH - LOW), 0, 1)
    }
    if (this.topping && !this.told) { this.top = Math.min(1, this.top + dt / TOP_S); if (!this.finger) this.rest(); if (this.top >= 1) { this.told = true; out.push({ kind: 'top' }) } }
    // たこは、指（または、いつものところ）へ
    const pull = still ? 1 : 1 - Math.exp(-dt * (this.finger ? 6.5 : 3.2)), was = this.u
    this.u += (this.goal.u - this.u) * pull; this.v += (this.goal.v - this.v) * pull
    this.vx += ((dt > 0 ? (this.u - was) / dt : 0) - this.vx) * Math.min(1, dt * 8)
    const w = still ? 0 : sway
    this.spot(cam, this.u, this.v, this.tmp)
    this.tmp.addScaledVector(this.r, Math.sin(t * 0.9) * 0.16 * w).addScaledVector(this.up3, Math.sin(t * 1.37) * 0.13 * w)
    if (this.go < 1) { const k = ease(this.go); this.pos.lerpVectors(this.from, this.tmp, k); this.pos.y += Math.sin(k * Math.PI) * 0.7 } else this.pos.copy(this.tmp)
    const m = this.model.root, small = lerp(1, 0.68, ease(this.top)), size = lerp(1, SIZE, ease(this.go)) * small
    m.position.copy(this.pos); m.scale.setScalar(size); m.quaternion.copy(cam.quaternion)
    this.model.step(t, dt, w * 1.1)
    m.rotateZ(clamp(-this.vx * 0.32, -0.5, 0.5)); m.rotateX(-0.16)
    this.tmp2.copy(this.pos); this.thread.draw(hand, this.tmp2, cam.position, lerp(0.7, 3, this.climb) * (1 - ease(this.top) * 0.92))
    // 空のもの
    let n = 0
    for (const s of this.stops) {
      if (!s.met) {
        // 通りすぎたら、下から追いかけてくる
        if (this.climb - s.a > 0.15) s.a = Math.min(this.climb, s.a + (SPEED * 1.5 * dt) / (HIGH - LOW))
        this.stopAt(s, this.tmp)
        this.tmp.y += still ? 0 : Math.sin(t * 1.1 + s.u * 6) * 0.12
        s.g.position.copy(this.tmp); s.g.rotation.y = still ? 0 : Math.sin(t * 0.8 + s.u * 5) * 0.35
        s.k = Math.min(1, s.k + dt * 2); s.g.scale.setScalar(s.k * (still ? 1 : 1 + Math.sin(t * 2.2 + s.u * 4) * 0.03)); s.g.visible = true
        // 会えた: 画面の上での近さ（おくゆきは、くらべない）
        this.tmp2.copy(this.tmp).sub(this.pos); const x = this.tmp2.dot(this.r), y = this.tmp2.dot(this.up3)
        if (this.go >= 1 && !this.topping && Math.hypot(x, y) < NEAR) {
          s.met = true; s.k = 1; this.burst(s, still); out.push({ kind: 'meet', id: s.id }); if (this.auto === s) this.auto = null
          if (!this.finger) { this.goal.u = this.u; this.goal.v = h.v }
          if (this.stops.every((q) => q.met)) this.wait = t + (still ? 0.5 : 1.7)
        }
      }
      if (s.met) {
        // しっぽのうしろに、ならんでついてくる
        s.k = Math.max(0, s.k - dt * 0.9)
        const far = (1.62 + n * 0.86) * small, sw = still ? 0 : 0.16
        this.tmp.copy(this.pos).addScaledVector(this.up3, -far).addScaledVector(this.r, Math.sin(t * 1.6 - n * 1.1) * sw - clamp(this.vx * 0.5, -0.7, 0.7) * (0.5 + n * 0.35))
        s.g.position.lerp(this.tmp, still ? 1 : 1 - Math.exp(-dt * (5.5 - n * 0.9)))
        // カメラが大きく引くあいだも、はなれない
        if (s.g.position.distanceTo(this.tmp) > 2.4 && s.k <= 0) s.g.position.copy(this.tmp).addScaledVector(this.tmp2.copy(s.g.position).sub(this.tmp).normalize(), 2.4)
        s.g.scale.setScalar(lerp(0.54, 1.12, ease(s.k)) * small); s.g.quaternion.copy(cam.quaternion); if (!still) s.g.rotateZ(Math.sin(t * 1.9 + n) * 0.14)
        n++
      }
    }
    if (this.wait && t >= this.wait) { this.wait = 0; this.toTop(still) }
    // 雲: 島ぜんたいを見るときは、じゃまにならないように、うすくなって消える
    const thin = 1 - ease(clamp(this.top * 1.6, 0, 1))
    this.clouds.forEach((c, i) => { c.g.visible = thin > 0.02; c.g.scale.setScalar((c.g.userData.s as number) * Math.max(0.01, thin)); if (!still) c.g.position.y = c.y + Math.sin(t * 0.4 + i * 1.7) * 0.18 })
    for (const s of this.sparks) {
      if (s.t >= 1) continue
      s.t = Math.min(1, s.t + dt / 0.9); s.m.visible = s.t < 1
      s.m.position.addScaledVector(s.v, dt * (1 - s.t) * 1.6); s.m.scale.setScalar(Math.max(0.01, Math.sin(Math.min(1, s.t * 1.15) * Math.PI)))
    }
    return out
  }
  private burst(s: Stop, still: boolean) {
    if (still) return
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, m = new THREE.Mesh(new THREE.OctahedronGeometry(i % 2 ? 0.09 : 0.13), new THREE.MeshBasicMaterial({ color: MEET_TINT[s.id], fog: false, toneMapped: false }))
      m.position.copy(s.g.position); m.raycast = () => {}; this.root.add(m)
      this.sparks.push({ m, v: new THREE.Vector3().addScaledVector(this.r, Math.cos(a) * 2.1).addScaledVector(this.up3, Math.sin(a) * 2.1), t: 0 })
    }
  }
  /** 確認用: いまのようす（at: たこが、画面のどこにいるか） */
  debug() { return { on: this.on, go: this.go, climb: this.climb, top: this.top, u: this.u, v: this.v, auto: !!this.auto, finger: this.finger, stops: this.stops.map((s) => ({ id: s.id, met: s.met, a: s.a })) } }
  /** たこの場所・空のもの i の場所（世界の中） */
  where(i = -1, out = new THREE.Vector3()) { return i < 0 ? out.copy(this.pos) : out.copy(this.stops[i]?.g.position ?? this.pos) }
}
