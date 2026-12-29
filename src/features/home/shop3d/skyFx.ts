import * as THREE from 'three'
import type { Moon, SkyShow } from '../events'
import { SKY_W, type Figure } from '../stars'
import type { SoundEvent } from '../sound/engine'

/**
 * 夜空（features/home/events.ts の SkyShow）: 星・本物の満ち欠けの月・天の川・流れ星・花火。
 * 空はふだんのカメラ（見下ろし）からは見えないので、「夜空を見る」の間だけ、桟橋のつけ根から海の上の空を見上げる（skyView）。
 * 空のものは「とても遠く」にあるように、カメラからの向き（左右 az・高さ el）で決めて、カメラの位置に合わせて置く。
 * 向きの範囲は、画面の形（スマホの縦長は左右がせまい）から決めるので、どの画面でも空のまん中に見える。
 */

/** 空のものまでの距離（カメラの遠くの限界 100 より手前、霧の影響は受けない） */
const D = 60

/** 向き（az: 画面の右が +、el: 水平から上が +）→ 長さ 1 のベクトル（az = 0 で +z = 海の方） */
function dirOf(az: number, el: number, out = new THREE.Vector3()) {
  return out.set(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
}

/**
 * 夜空を見るカメラ。まわるカメラの形（注視点 target・距離 radius・角 pitch / yaw）と、画角 fov、
 * カメラの向き（az: 海の方から右へ回した角、up: 水平から見上げる角）。空のものは az / up を基準に置く
 */
export type SkyView = { target: [number, number, number]; radius: number; pitch: number; yaw: number; fov: number; az: number; up: number }
/** カメラの場所・向き・画角から SkyView を作る（rotation の yaw = π - az で、カメラは海を向く） */
export function skyViewAt(pos: [number, number, number], az: number, up: number, fov: number): SkyView {
  const r = 8, d = dirOf(az, up)
  return { target: [pos[0] + d.x * r, pos[1] + d.y * r, pos[2] + d.z * r], radius: r, pitch: Math.PI / 2 + up, yaw: Math.PI - az, fov, az, up }
}
/** 画面の形ごとの、夜空を見るカメラ（縦長のスマホは左右がせまいので、画角を広げて空を大きく見せる） */
export function skyView(aspect: number): SkyView {
  // 桟橋の先の LaRa（後ろ姿）が画面の下のほう（下のパネルより上）に小さく立ち、その上いっぱいに空が広がる
  return aspect < 0.8 ? skyViewAt([1.15, 1.24, 7.75], 0, 0.1, 54) : skyViewAt([1.15, 1.24, 7.75], 0, 0.1, 44)
}

/**
 * 自分で作った星座（features/home/stars.ts）を、夜空に出すところ: 画面のはばの半分・空の高さに対する割合（あたらしい順）。
 * 月（右上）・左上のボタン・おたがいの線と名前が、重ならないように。高さは、名前を入れて空の 3 割（たて長）・5 割（よこ長）くらい
 */
const FIGURE_AT = { tall: [[-0.22, 0.66], [0.47, 0.36], [-0.48, 0.27]], wide: [[-0.15, 0.62], [0.5, 0.36], [-0.62, 0.34]] } as const
/** 夜空に出す星座: 形と名前 */
export interface SkyFigure { figure: Figure; name: string }

const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** まるい光の点（星・花火の火の粉） */
function dotTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 32
  const x = c.getContext('2d')
  if (x) {
    const g = x.createRadialGradient(16, 16, 0, 16, 16, 16)
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g; x.fillRect(0, 0, 32, 32)
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
/** 流れ星の尾（左がうすく、右の頭が明るい） */
function streakTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 16
  const x = c.getContext('2d')
  if (x) {
    const g = x.createLinearGradient(0, 0, 256, 0)
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.75, 'rgba(220,236,255,0.55)'); g.addColorStop(0.97, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g
    x.beginPath(); x.moveTo(0, 8); x.lineTo(246, 3); x.quadraticCurveTo(256, 8, 246, 13); x.closePath(); x.fill()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
/** 天の川（ななめの、ぼんやりした光の帯に、小さな星） */
function milkyTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128
  const x = c.getContext('2d')
  if (x) {
    const g = x.createLinearGradient(0, 0, 0, 128)
    g.addColorStop(0, 'rgba(190,200,255,0)'); g.addColorStop(0.5, 'rgba(214,220,255,0.34)'); g.addColorStop(1, 'rgba(190,200,255,0)')
    x.fillStyle = g; x.fillRect(0, 0, 512, 128)
    for (let i = 0; i < 420; i++) {
      const px = Math.random() * 512, py = 64 + (Math.random() + Math.random() + Math.random() - 1.5) * 50
      x.fillStyle = `rgba(255,255,255,${(0.35 + Math.random() * 0.65).toFixed(2)})`
      x.fillRect(px, py, Math.random() < 0.15 ? 2 : 1, Math.random() < 0.15 ? 2 : 1)
    }
    // 両はしは、ふわっと消える
    const fade = x.createLinearGradient(0, 0, 512, 0)
    fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.18, 'rgba(0,0,0,0)'); fade.addColorStop(0.82, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)')
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = fade; x.fillRect(0, 0, 512, 128)
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
/** 月の絵（光っている割合 lit と、満ちていく途中か で、欠け方を描く。欠けた側も、ほんのり見える） */
function drawMoon(x: CanvasRenderingContext2D, m: Moon) {
  const s = x.canvas.width, r = s * 0.36, c = s / 2
  x.clearRect(0, 0, s, s)
  // まわりの光
  const halo = x.createRadialGradient(c, c, r * 0.9, c, c, s / 2)
  halo.addColorStop(0, `rgba(255,246,214,${(0.28 * m.lit).toFixed(3)})`); halo.addColorStop(1, 'rgba(255,246,214,0)')
  x.fillStyle = halo; x.fillRect(0, 0, s, s)
  // 欠けた側（地球の照り返しで、ほんのり）
  x.fillStyle = 'rgba(70,82,110,0.3)'; x.beginPath(); x.arc(c, c, r, 0, Math.PI * 2); x.fill()
  // 光っている側: 右半分の円 + 明暗の境目（楕円）。満ちていくときは右が光る（北半球）。
  // 半分より細い（三日月）ときは境目が右へふくらみ、半分より太いときは左へふくらむ
  const k = 1 - 2 * m.lit   // 境目の楕円の横の大きさ（-1〜1）
  x.save(); x.translate(c, c); if (!m.waxing) x.scale(-1, 1)
  x.beginPath()
  x.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false)
  x.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0)
  x.closePath()
  x.fillStyle = '#fff6d6'; x.fill()
  // 海（うすいかげ）は、光っている側にだけ
  x.clip(); x.fillStyle = 'rgba(200,184,140,0.35)'
  for (const [dx, dy, rr] of [[-0.3, -0.25, 0.22], [0.18, 0.1, 0.18], [-0.05, 0.38, 0.13], [0.35, -0.32, 0.1]]) { x.beginPath(); x.arc(dx * r, dy * r, rr * r, 0, Math.PI * 2); x.fill() }
  x.restore()
}

type Meteor = { s: THREE.Sprite; t0: number; dur: number; az: number; el: number; daz: number; del: number; len: number }
type Burst = { p: THREE.Points; t0: number; dur: number; center: THREE.Vector3; vel: Float32Array; rocket: THREE.Sprite; rise: number; from: THREE.Vector3; boomed: boolean }
/** 花火の火の粉の大きさ（遠くにあるので、少し大きめ） */
const BURST_DOT = 1.1
const FIRE = [0xff8a7a, 0xffd36b, 0x9fe3c9, 0xffb3d1, 0xfff4dc, 0x9cc8ff, 0xffa64d]

export class SkyFx {
  readonly group = new THREE.Group()
  private dot = dotTexture()
  private streak = streakTexture()
  private stars: THREE.Points
  private moon: THREE.Sprite
  private moonCanvas = document.createElement('canvas')
  private moonKey = ''
  private milky: THREE.Sprite
  private meteors: Meteor[] = []
  private bursts: Burst[] = []
  private show: SkyShow | null = null
  private watching = false
  private nextMeteor = 0
  private nextBurst = 0
  private tsukimi = false
  /** 自分で作った星座。figKey: いまの置き方（画面の形や向きが変わったら、作り直す） */
  private figures: readonly SkyFigure[] = []
  private figs = new THREE.Group()
  private figKey = ''
  /** 画面に入る向きの範囲（まん中 az0 から左右 ±halfH、上 top）。夜空を見るカメラ（SkyView）と画面の形から毎フレーム決める */
  private az0 = 0
  private halfH = 0.3
  private top = 0.5
  private tmp = new THREE.Vector3()
  /** 最後に流れ星が見えていた時刻（シーンの時計）。ねがいごとが間に合ったかに使う */
  lastMeteor = -99
  /** 流れ星が流れた / 花火が開いた（LaRa の反応に使う） */
  onEvent?: (e: 'meteor' | 'burst') => void

  constructor(private reduced: boolean, private onSound?: (e: SoundEvent) => void) {
    this.group.name = 'sky'
    this.group.renderOrder = -1
    // 星: 空の広い範囲に、明るさのちがう点
    const n = 220, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), v = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      dirOf(rand(-1.1, 1.1), Math.asin(rand(0.02, 0.95)), v).multiplyScalar(D)
      pos.set([v.x, v.y, v.z], i * 3)
      const b = rand(0.35, 1), warm = Math.random() < 0.2
      col.set([b, b * (warm ? 0.92 : 0.97), b * (warm ? 0.8 : 1)], i * 3)
    }
    const sg = new THREE.BufferGeometry()
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3))
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.6, sizeAttenuation: false, map: this.dot, vertexColors: true, transparent: true, depthWrite: false, fog: false }))
    this.stars.frustumCulled = false
    this.group.add(this.stars)
    this.moonCanvas.width = this.moonCanvas.height = 256
    const mt = new THREE.CanvasTexture(this.moonCanvas); mt.colorSpace = THREE.SRGBColorSpace
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, transparent: true, depthWrite: false, fog: false }))
    this.group.add(this.moon)
    this.milky = new THREE.Sprite(new THREE.SpriteMaterial({ map: milkyTexture(), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))
    this.group.add(this.milky)
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.streak, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))
      s.visible = false; this.group.add(s)
      this.meteors.push({ s, t0: -99, dur: 1, az: 0, el: 0, daz: 0, del: 0, len: 0 })
    }
    for (let i = 0; i < 6; i++) {
      const count = 150, g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
      const p = new THREE.Points(g, new THREE.PointsMaterial({ size: BURST_DOT, map: this.dot, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, color: 0xffffff }))
      p.visible = false; p.frustumCulled = false; this.group.add(p)
      const rocket = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, color: 0xffe2b0 }))
      rocket.visible = false; rocket.scale.setScalar(0.9); this.group.add(rocket)
      this.bursts.push({ p, t0: -99, dur: 2, center: new THREE.Vector3(), vel: new Float32Array(count * 3), rocket, rise: 0.9, from: new THREE.Vector3(), boomed: true })
    }
    this.group.add(this.figs)
    this.group.visible = false
  }

  /** 見えるもの（null = 昼・何も無い）。watching = 「夜空を見る」の間（流れ星と花火は、そのときだけ流す）。tsukimi = お月見の夜（月を大きく） */
  set(show: SkyShow | null, watching: boolean, tsukimi = false) {
    this.show = show; this.watching = watching; this.tsukimi = tsukimi
    const any = !!show && (show.stars || !!show.moon || !!show.fireworks || show.milkyWay)
    this.group.visible = any
    this.stars.visible = !!show?.stars
    this.milky.visible = !!show?.milkyWay
    this.figs.visible = !!show?.stars
    this.moon.visible = !!show?.moon
    if (show?.moon) {
      const key = `${show.moon.lit.toFixed(2)}/${show.moon.waxing}`
      if (key !== this.moonKey) {
        const x = this.moonCanvas.getContext('2d')
        if (x) drawMoon(x, show.moon)
        ;(this.moon.material.map as THREE.Texture).needsUpdate = true
        this.moonKey = key
      }
    }
    if (!watching || !show?.meteors) for (const m of this.meteors) m.s.visible = false
    if (!watching || !show?.fireworks) for (const b of this.bursts) { b.p.visible = false; b.rocket.visible = false }
  }
  /** 自分で作った星座（あたらしい順。3 つまで） */
  setFigures(list: readonly SkyFigure[]) { this.figures = list.slice(0, FIGURE_AT.tall.length); this.figKey = '' }
  /** 夜空の星座を、いまの画面の形に合わせて置く: 線・星・名前 */
  private layFigures(view: SkyView, aspect: number) {
    const key = [view.az, view.up, view.fov, aspect.toFixed(3), window.innerHeight].join('/')
    if (key === this.figKey) return
    this.figKey = key
    this.clearFigures()
    // 画面の 1 点が、空のどれだけか（名前の字の大きさ・線の太さを、どの画面でも同じに）
    const px = THREE.MathUtils.degToRad(view.fov) / window.innerHeight, tall = aspect < 0.8
    const wide = Math.min(this.halfH * 0.86, this.top * 0.56), high = this.top * (tall ? 0.26 : 0.42)
    for (const [n, { figure, name }] of this.figures.entries()) {
      const used = [...new Set(figure.lines.flat())], at = used.map((i) => figure.at[i]).filter(Boolean)
      if (!at.length) continue
      const xs = at.map((p) => p[0]), ys = at.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
      // 小さな星座も、見えるくらいには大きく（星と星の間が、はみ出さないところまで）
      const k = Math.min(wide / Math.max(x1 - x0, SKY_W * 0.3), high / Math.max(y1 - y0, SKY_W * 0.24)), [fa, fe] = FIGURE_AT[tall ? 'tall' : 'wide'][n]
      const az = this.az0 + fa * this.halfH, el = fe * this.top
      const spot = (p: readonly [number, number], out = new THREE.Vector3()) => dirOf(az + (p[0] - (x0 + x1) / 2) * k, el - (p[1] - (y0 + y1) / 2) * k, out).multiplyScalar(D)
      const stars = new THREE.Points(new THREE.BufferGeometry().setFromPoints(at.map((p) => spot(p))), new THREE.PointsMaterial({ size: 11, sizeAttenuation: false, map: this.dot, color: 0xfff2cf, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))
      // 線: カメラから見て、いつも同じ太さの、細い帯
      const pos: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3()
      for (const [i, j] of figure.lines) {
        if (!figure.at[i] || !figure.at[j]) continue
        spot(figure.at[i], a); spot(figure.at[j], b)
        side.subVectors(b, a).cross(a).normalize().multiplyScalar(D * px * 0.9)
        const [p, q, r, s] = [a.clone().add(side), a.clone().sub(side), b.clone().add(side), b.clone().sub(side)]
        for (const v of [p, q, r, r, q, s]) pos.push(v.x, v.y, v.z)
      }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      const lines = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: 0xf6d98f, transparent: true, opacity: 0.6, depthWrite: false, fog: false, side: THREE.DoubleSide }))
      const label = this.nameSprite(name, px)
      label.position.copy(dirOf(az, el - ((y1 - y0) / 2) * k - px * 20)).multiplyScalar(D)
      for (const o of [lines, stars, label]) { o.frustumCulled = false; this.figs.add(o) }
    }
  }
  private nameSprite(name: string, px: number) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), font = `700 42px ${getComputedStyle(document.documentElement).getPropertyValue('--font-sans') || 'sans-serif'}`
    if (x) x.font = font
    c.width = Math.ceil((x?.measureText(name).width ?? 200) + 24); c.height = 60
    if (x) { x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = 'rgba(12,18,48,0.9)'; x.shadowBlur = 8; x.fillStyle = '#fff2cf'; x.fillText(name, c.width / 2, 31) }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }))
    s.scale.set((c.width / 3) * px * D, (c.height / 3) * px * D, 1)   // 字は 14 点
    return s
  }
  private clearFigures() {
    for (const o of [...this.figs.children] as THREE.Mesh[]) {
      const m = o.material as THREE.SpriteMaterial
      if ((o as unknown as THREE.Sprite).isSprite) m.map?.dispose(); else o.geometry.dispose()
      m.dispose(); this.figs.remove(o)
    }
  }
  /** 確認用: 夜空に出ている星座の数 */
  get figureCount() { return this.figs.visible ? this.figs.children.length / 3 : 0 }
  /** 何か動いているか（花火・流れ星が出ている、またはこれから出す）= 毎フレーム描き直しがいる */
  busy(): boolean {
    return this.watching && !!this.show && (!!this.show.meteors || !!this.show.fireworks || this.meteors.some((m) => m.s.visible))
  }
  /** いま流れ星を 1 つ流す（テスト・デバッグ用） */
  meteorNow(t: number) { this.spawnMeteor(t) }
  activeMeteors() { return this.meteors.filter((m) => m.s.visible).length }
  activeBursts() { return this.bursts.filter((b) => b.p.visible || b.rocket.visible).length }

  /**
   * 毎フレーム: カメラに合わせて置き直し、流れ星と花火を進める。描き直しがいるときは true。
   * 置く範囲は、いまのカメラではなく、夜空を見るカメラ view で決める（向きが変わっていく途中でも、月や花火が動かない）
   */
  step(cam: THREE.PerspectiveCamera, t: number, view: SkyView): boolean {
    if (!this.group.visible) return false
    const halfV = THREE.MathUtils.degToRad(view.fov) / 2
    this.az0 = view.az
    this.halfH = Math.atan(Math.tan(halfV) * cam.aspect)
    this.top = Math.max(0.12, view.up + halfV - 0.04)
    const cp = cam.position
    // 星と天の川は、カメラといっしょに動く（とても遠い）
    this.stars.position.copy(cp)
    if (this.figs.visible) { this.layFigures(view, cam.aspect); this.figs.position.copy(cp) }
    if (this.milky.visible) {
      dirOf(this.az0 - 0.1 * this.halfH, this.top * 0.62, this.tmp).multiplyScalar(D).add(cp)
      this.milky.position.copy(this.tmp)
      const w = D * Math.max(this.halfH * 2.6, 0.9)
      this.milky.scale.set(w, w * 0.25, 1); this.milky.material.rotation = -0.55
    }
    if (this.moon.visible) {
      // 月は右上。ふだんは空の高さの 1 割半くらい、お月見の夜は大きめ
      const big = this.tsukimi ? 1.5 : 1
      dirOf(this.az0 + this.halfH * 0.55, this.top * 0.74, this.tmp).multiplyScalar(D).add(cp)
      this.moon.position.copy(this.tmp)
      this.moon.scale.setScalar(D * Math.min(this.top * 0.21, this.halfH * 0.5) * big)
    }
    let moving = false
    // 流れ星
    const show = this.show
    if (this.watching && show?.meteors) {
      if (this.nextMeteor <= 0) this.nextMeteor = t + rand(1.2, 3)
      if (t >= this.nextMeteor) { this.spawnMeteor(t); this.nextMeteor = t + (show.meteors === 'shower' ? rand(2.2, 5.5) : rand(14, 32)) }
    }
    for (const m of this.meteors) {
      if (!m.s.visible) continue
      const k = (t - m.t0) / m.dur
      if (k >= 1) { m.s.visible = false; continue }
      moving = true
      this.lastMeteor = t
      const go = this.reduced ? 0.5 : k
      dirOf(this.az0 + m.az + m.daz * go, m.el + m.del * go, this.tmp).multiplyScalar(D).add(cp)
      m.s.position.copy(this.tmp)
      m.s.material.opacity = this.reduced ? Math.sin(Math.PI * k) : Math.min(1, k * 6) * (1 - k * k)
      m.s.material.rotation = Math.atan2(m.del, m.daz)
      m.s.scale.set(m.len * (this.reduced ? 1 : 0.5 + go * 0.5), D * 0.006, 1)
    }
    // 花火
    if (this.watching && show?.fireworks) {
      if (this.nextBurst <= 0) this.nextBurst = t + 0.6
      if (t >= this.nextBurst) { this.spawnBurst(t); this.nextBurst = t + rand(1.1, 2.8) * (show.fireworks === 'newyear' ? 0.8 : 1) }
    }
    for (const b of this.bursts) {
      if (!b.rocket.visible && !b.p.visible) continue
      moving = true
      const a = t - b.t0
      if (a < b.rise) {
        // 上がっていく光（動きを減らす設定では、上がらずに開く）
        const k = a / b.rise
        b.rocket.position.lerpVectors(b.from, b.center, 1 - (1 - k) * (1 - k))
        b.rocket.material.opacity = 0.9 - k * 0.3
        continue
      }
      b.rocket.visible = false
      if (!b.boomed) {
        b.boomed = true; b.p.visible = true
        this.onEvent?.('burst')
        window.setTimeout(() => this.onSound?.({ kind: 'firework', far: 0.6 }), 350)
      }
      const s = a - b.rise
      if (s >= b.dur) { b.p.visible = false; continue }
      const pos = b.p.geometry.getAttribute('position') as THREE.BufferAttribute
      const spread = this.reduced ? 1 : 1 - Math.exp(-4.5 * s), drop = this.reduced ? 0 : 0.7 * s * s
      for (let i = 0; i < pos.count; i++) {
        pos.setXYZ(i, b.center.x + b.vel[i * 3] * spread, b.center.y + b.vel[i * 3 + 1] * spread - drop, b.center.z + b.vel[i * 3 + 2] * spread)
      }
      pos.needsUpdate = true
      const k = s / b.dur
      ;(b.p.material as THREE.PointsMaterial).opacity = this.reduced ? Math.sin(Math.PI * Math.min(1, k * 1.2)) : 1 - k * k
      ;(b.p.material as THREE.PointsMaterial).size = BURST_DOT * (1 - k * 0.35)
    }
    return moving
  }

  private spawnMeteor(t: number) {
    const m = this.meteors.find((x) => !x.s.visible)
    if (!m) return
    // 空の上のほうから、ななめ下へ（右へ流れることも、左へ流れることも）
    const side = Math.random() < 0.5 ? -1 : 1
    m.az = rand(-0.7, 0.7) * this.halfH; m.el = rand(0.55, 0.92) * this.top
    const ang = rand(0.35, 0.75), dist = rand(0.35, 0.6) * Math.min(this.top, this.halfH * 2)
    m.daz = side * Math.cos(ang) * dist; m.del = -Math.sin(ang) * dist
    m.len = D * dist * 0.55
    m.t0 = t; m.dur = this.reduced ? 1.6 : rand(0.7, 1.05)
    m.s.visible = true
    this.lastMeteor = t
    this.onSound?.({ kind: 'star' })
    this.onEvent?.('meteor')
  }
  private spawnBurst(t: number) {
    const b = this.bursts.find((x) => !x.p.visible && !x.rocket.visible)
    if (!b) return
    const cam = this.stars.position   // = カメラの位置
    // 月が出ている夜は、月（右上）に重ならないよう、まん中から左で開く
    const az = this.az0 + (this.moon.visible ? rand(-0.6, 0.15) : rand(-0.55, 0.55)) * this.halfH, el = rand(0.36, 0.6) * this.top
    b.center.copy(dirOf(az, el, this.tmp)).multiplyScalar(D).add(cam)
    b.from.copy(dirOf(az + rand(-0.02, 0.02), 0.01, this.tmp)).multiplyScalar(D).add(cam)
    b.rise = this.reduced ? 0 : rand(0.8, 1.1)
    b.dur = this.reduced ? 2.6 : rand(1.6, 2.2)
    b.t0 = t; b.boomed = false
    // 開く大きさ（画面の横の 4〜5 割くらい）と色（2 色のときは、内側と外側）
    const r = D * Math.min(this.halfH * 0.45, this.top * 0.3) * rand(0.85, 1.15)
    const c1 = new THREE.Color(FIRE[Math.floor(Math.random() * FIRE.length)]), c2 = new THREE.Color(FIRE[Math.floor(Math.random() * FIRE.length)])
    const n = b.vel.length / 3, cols = new Float32Array(n * 3), v = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1))
      if (v.lengthSq() < 1e-4) v.set(0, 1, 0)
      const inner = i % 3 === 0
      v.normalize().multiplyScalar(r * (inner ? 0.55 : rand(0.92, 1.05)))
      b.vel.set([v.x, v.y, v.z], i * 3)
      const c = inner ? c2 : c1
      cols.set([c.r, c.g, c.b], i * 3)
    }
    b.p.geometry.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    ;(b.p.material as THREE.PointsMaterial).vertexColors = true
    ;(b.p.material as THREE.PointsMaterial).needsUpdate = true
    const pos = b.p.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, b.center.x, b.center.y, b.center.z)
    pos.needsUpdate = true
    b.p.visible = false
    if (b.rise > 0) { b.rocket.visible = true; b.rocket.position.copy(b.from); this.onSound?.({ kind: 'firework', up: true, far: 0.6 }) }
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      const mat = m.material as THREE.Material & { map?: THREE.Texture | null } | undefined
      mat?.map?.dispose(); mat?.dispose()
    })
    this.dot.dispose(); this.streak.dispose()
  }
}
