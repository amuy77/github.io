/**
 * お絵かきラテの、泡と絵を canvas にかく（3D のカップ・図かん・絵としてのこす で、同じ絵の具）。
 * 決まりは latte.ts。同じ絵なら、いつ・どの大きさでかいても、同じ見た目になる（でたらめな点も、決まった並び）
 */
import { MODES, SAUCES, STAMPS, drinkById, fromGrid, type DrinkId, type Latte, type Mode, type Op, type StampId } from './latte'

type Ctx = CanvasRenderingContext2D
/** 線の太さ・こなの大きさ・のばす つまようじの太さ（まん中からふちまでを 1 として） */
const WIDTH = 0.115, STAMP_R = 0.235, PULL_R = 0.058, PULL_STEP = 0.022
const TAU = Math.PI * 2
/** 決まった並びの、でたらめな数 */
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

/** 泡（何もかいていないカップ）。size: canvas の 1 辺。ふちの外は、すきとおったまま */
export function paintFoam(ctx: Ctx, size: number, drink: DrinkId) {
  const d = drinkById(drink), R = size / 2, r = seeded(77)
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, size, size)
  ctx.beginPath(); ctx.arc(R, R, R, 0, TAU); ctx.fillStyle = d.rim; ctx.fill()
  const g = ctx.createRadialGradient(R, R, R * 0.2, R, R, R)
  g.addColorStop(0, d.foam); g.addColorStop(0.84, d.foam); g.addColorStop(0.95, d.rim); g.addColorStop(1, d.rim)
  ctx.fillStyle = g; ctx.fill()
  // ふちの近くの、こまかい泡
  for (let i = 0; i < 90; i++) {
    const a = r() * TAU, k = 0.86 + r() * 0.11, s = (0.008 + r() * 0.02) * R, x = R + Math.sin(a) * k * R, y = R + Math.cos(a) * k * R
    ctx.globalAlpha = 0.5; ctx.fillStyle = d.foam; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill()
    ctx.globalAlpha = 0.35; ctx.strokeStyle = d.rim; ctx.lineWidth = Math.max(0.5, R * 0.004); ctx.stroke()
  }
  ctx.restore()
}

/** かきかたの数だけ、くり返す（かがみは左右、くるくるは 6 つに回す）。まん中が 0、ふちが 1 の目もりで */
export function repeat(ctx: Ctx, size: number, m: Mode, draw: () => void) {
  const R = size / 2
  for (let i = 0; i < MODES[m].n; i++) {
    ctx.save(); ctx.setTransform(R, 0, 0, R, R, R)
    if (m === 1 && i) ctx.scale(-1, 1)
    if (m === 2) ctx.rotate((i / 6) * TAU)
    draw(); ctx.restore()
  }
}
/** となりの点。はじめと終わりが同じ点の線（輪）は、つながっているので、ひとまわりする */
const beside = (p: readonly number[]) => {
  const n = p.length / 2, loop = n > 3 && p[0] === p[n * 2 - 2] && p[1] === p[n * 2 - 1]
  return (i: number) => (loop ? (i + n - 1) % (n - 1) : Math.max(0, Math.min(n - 1, i))) * 2
}
/** 指のふるえと、マス目のぎざぎざを、少しならす（とがった角・点の間が広いところは、そのまま） */
function smooth(p: readonly number[]): readonly number[] {
  const at = beside(p), out = [...p], n = p.length / 2
  for (let i = 0; i < n; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), ax = p[b] - p[a], ay = p[b + 1] - p[a + 1], bx = p[c] - p[b], by = p[c + 1] - p[b + 1], u = Math.hypot(ax, ay), v = Math.hypot(bx, by)
    if (!u || !v || u > 0.27 || v > 0.27 || ax * bx + ay * by < 0.4 * u * v) continue
    out[i * 2] = (p[a] + p[b] * 3 + p[c]) / 5; out[i * 2 + 1] = (p[a + 1] + p[b + 1] * 3 + p[c + 1]) / 5
  }
  return out
}
/** 点を通る、なめらかな線 */
export function curve(ctx: Ctx, raw: readonly number[]) {
  const p = smooth(raw), at = beside(p), n = p.length / 2, X = (i: number) => p[at(i)], Y = (i: number) => p[at(i) + 1]
  ctx.beginPath(); ctx.moveTo(X(0), Y(0))
  for (let i = 0; i < n - 1; i++) ctx.bezierCurveTo(X(i) + (X(i + 1) - X(i - 1)) / 6, Y(i) + (Y(i + 1) - Y(i - 1)) / 6, X(i + 1) - (X(i + 2) - X(i)) / 6, Y(i + 1) - (Y(i + 2) - Y(i)) / 6, X(i + 1), Y(i + 1))
}
/** ソース: ふちどり → 本体 → つや（重なっても、ふちどりが本体の上に出ないように、ぜんぶの分を、順に） */
function paintLine(ctx: Ctx, size: number, c: number, m: Mode, p: readonly number[]) {
  const s = SAUCES[c] ?? SAUCES[0], dot = p.length === 2
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  for (const [color, w, dx, dy, alpha] of [[s.dark, WIDTH + 0.022, 0, 0.006, 0.55], [s.color, WIDTH, 0, 0, 1], ['#ffffff', WIDTH * 0.2, -WIDTH * 0.16, -WIDTH * 0.2, s.id === 'milk' ? 0.8 : 0.32]] as const) {
    ctx.globalAlpha = alpha; ctx.strokeStyle = ctx.fillStyle = color
    const R = size / 2
    for (let i = 0; i < MODES[m].n; i++) {
      ctx.setTransform(R, 0, 0, R, R + dx * R, R + dy * R)
      if (m === 1 && i) ctx.scale(-1, 1)
      if (m === 2) ctx.rotate((i / 6) * TAU)
      if (dot) { ctx.beginPath(); ctx.arc(p[0], p[1], w * 0.72, 0, TAU); ctx.fill() }
      else { ctx.lineWidth = w; curve(ctx, p); ctx.stroke() }
    }
  }
  ctx.restore()
}
/** こなの形（まん中が原点、大きさ 1） */
export function shape(ctx: Ctx, id: StampId) {
  ctx.beginPath()
  if (id === 'heart') { ctx.moveTo(0, 0.92); ctx.bezierCurveTo(-1.5, 0, -0.95, -1.12, 0, -0.44); ctx.bezierCurveTo(0.95, -1.12, 1.5, 0, 0, 0.92) }
  else if (id === 'star') { for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = i % 2 ? 0.46 : 1.05; if (i) ctx.lineTo(Math.sin(a) * r, -Math.cos(a) * r); else ctx.moveTo(0, -r) } ctx.closePath() }
  // にっこりの口の向き（LaRa の三日月）
  else if (id === 'moon') { ctx.arc(0, -0.34, 1.04, 0.02 * Math.PI, 0.98 * Math.PI); ctx.quadraticCurveTo(0, 0.42, 1.04 * Math.cos(0.02 * Math.PI), -0.34 + 1.04 * Math.sin(0.02 * Math.PI)) }
  else if (id === 'flower') for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; ctx.moveTo(Math.sin(a) * 0.56 + 0.42, -Math.cos(a) * 0.56); ctx.arc(Math.sin(a) * 0.56, -Math.cos(a) * 0.56, 0.42, 0, TAU) }
  else if (id === 'paw') { ctx.ellipse(0, 0.36, 0.56, 0.46, 0, 0, TAU); for (const [x, y] of [[-0.68, -0.16], [-0.25, -0.58], [0.25, -0.58], [0.68, -0.16]]) { ctx.moveTo(x + 0.22, y); ctx.ellipse(x, y, 0.22, 0.29, x * 0.5, 0, TAU) } }
  // よつば: まん中から、ハートが 4 つ
  else for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + TAU / 8, X = Math.sin(a), Y = -Math.cos(a), at = (u: number, v: number): [number, number] => [X * v - Y * u, Y * v + X * u]
    ctx.moveTo(...at(0, 0.1)); ctx.bezierCurveTo(...at(-0.72, 0.42), ...at(-0.6, 1.24), ...at(0, 0.9)); ctx.bezierCurveTo(...at(0.6, 1.24), ...at(0.72, 0.42), ...at(0, 0.1))
  }
}
function paintStamp(ctx: Ctx, size: number, s: number, m: Mode, x: number, y: number) {
  const t = STAMPS[s] ?? STAMPS[0]
  repeat(ctx, size, m, () => {
    ctx.translate(x, y); ctx.scale(STAMP_R, STAMP_R)
    const r = seeded(31 + s * 97)
    // まわりに、少しこぼれたこな
    ctx.fillStyle = t.color; ctx.globalAlpha = 0.4
    for (let i = 0; i < 46; i++) { const a = r() * TAU, d = 0.85 + r() * 0.5; ctx.beginPath(); ctx.arc(Math.sin(a) * d, Math.cos(a) * d, 0.02 + r() * 0.03, 0, TAU); ctx.fill() }
    ctx.globalAlpha = 0.5; ctx.strokeStyle = t.dark; ctx.lineWidth = 0.13; ctx.lineJoin = 'round'; shape(ctx, t.id); ctx.stroke()
    ctx.globalAlpha = 1; shape(ctx, t.id); ctx.fill()
    if (t.id === 'clover') { ctx.lineWidth = 0.12; ctx.lineCap = 'round'; ctx.strokeStyle = t.dark; ctx.beginPath(); ctx.moveTo(0, 0.05); ctx.quadraticCurveTo(0.02, 0.7, 0.24, 1.12); ctx.stroke() }
    if (t.id === 'flower') { ctx.fillStyle = '#ffe07a'; ctx.beginPath(); ctx.arc(0, 0, 0.28, 0, TAU); ctx.fill() }
    ctx.save(); shape(ctx, t.id); ctx.clip()
    for (let i = 0; i < 90; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : t.dark; ctx.globalAlpha = i % 2 ? 0.3 : 0.2; ctx.beginPath(); ctx.arc((r() - 0.5) * 2.2, (r() - 0.5) * 2.2, 0.025 + r() * 0.03, 0, TAU); ctx.fill() }
    ctx.restore()
  })
}

/** のばす ときの、つまみとった泡（ずっと使いまわす） */
let pinch: HTMLCanvasElement | null = null
/**
 * つまようじで引っぱる: a から b へ、まわりの泡ごと、少しずつ動かす。carry: 前の続き（すすんだ長さのあまり）。
 * 線をまたぐと、線がとがって伸びる（本物のラテアートと同じ）
 */
function paintPull(ctx: Ctx, size: number, m: Mode, ax: number, ay: number, bx: number, by: number) {
  const R = size / 2, len = Math.hypot(bx - ax, by - ay), steps = Math.max(1, Math.round(len / PULL_STEP)), r = Math.max(2, PULL_R * R), w = Math.ceil(r * 2)
  if (!len) return
  const cut = (pinch ??= document.createElement('canvas'))
  if (cut.width !== w) cut.width = cut.height = w
  const pc = cut.getContext('2d')!, soft = pc.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
  soft.addColorStop(0, 'rgba(0,0,0,1)'); soft.addColorStop(0.35, 'rgba(0,0,0,0.92)'); soft.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.beginPath(); ctx.arc(R, R, R * 0.985, 0, TAU); ctx.clip()
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < MODES[m].n; k++) {
      const turn = (x: number, y: number): [number, number] => { if (m === 1) return [k ? -x : x, y]; const a = m === 2 ? (k / 6) * TAU : 0; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] }
      const at = (t: number) => { const [x, y] = turn(ax + (bx - ax) * t, ay + (by - ay) * t); return [R + x * R - w / 2, R + y * R - w / 2] }
      const [x0, y0] = at(i / steps), [x1, y1] = at((i + 1) / steps)
      pc.globalCompositeOperation = 'copy'; pc.drawImage(ctx.canvas, x0, y0, w, w, 0, 0, w, w)
      pc.globalCompositeOperation = 'destination-in'; pc.fillStyle = soft; pc.fillRect(0, 0, w, w)
      ctx.drawImage(cut, x1, y1)
    }
  }
  ctx.restore()
}

/** ひとつかく。from: のばす の、もうかいた点の数（続きだけをかく） */
export function paintOp(ctx: Ctx, size: number, o: Op, from = 0) {
  const p = o.p.map(fromGrid)
  if (o.k === 'line') paintLine(ctx, size, o.c, o.m, p)
  else if (o.k === 'stamp') paintStamp(ctx, size, o.s, o.m, p[0], p[1])
  else for (let i = Math.max(1, from); i < p.length / 2; i++) paintPull(ctx, size, o.m, p[i * 2 - 2], p[i * 2 - 1], p[i * 2], p[i * 2 + 1])
}
/** ふちの外へはみ出した分を消して、ふちの色を、上からうっすら重ねる（カップの中に入っているように見える） */
export function paintEdge(ctx: Ctx, size: number, drink: DrinkId) {
  const R = size / 2
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(R, R, R, 0, TAU); ctx.fill()
  ctx.globalCompositeOperation = 'source-atop'
  const g = ctx.createRadialGradient(R, R, R * 0.9, R, R, R), rim = drinkById(drink).rim
  g.addColorStop(0, `${rim}00`); g.addColorStop(1, `${rim}b0`); ctx.fillStyle = g; ctx.fillRect(0, 0, size, size)
  ctx.restore()
}
/** 絵を、はじめからぜんぶ */
export function paintLatte(ctx: Ctx, size: number, l: Latte) {
  paintFoam(ctx, size, l.drink)
  for (const o of l.ops) paintOp(ctx, size, o)
  paintEdge(ctx, size, l.drink)
}
