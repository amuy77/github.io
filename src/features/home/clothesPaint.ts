/**
 * おようふくづくりの、ぬの・ワッペン・ふくの絵を canvas にかく（3D のふく・物干しのふく・図かん・絵としてのこす で、同じ絵の具）。
 * 決まりは clothes.ts。長さの目もりは、LaRa の体（3D の m）と同じ: 横は体のまん中が 0、たては足もとが 0
 */
import { COLORS, CUTS, MAX_CODE, PAINTS, PRINTS, decode, type Clothes, type ColorId, type CutId, type PrintId } from './clothes'
import { DrawPad } from './drawPad'
import { MODES, STAMPS, fromGrid, type Op } from './latte'
import { curve, repeat, shape } from './lattePaint'

type Ctx = CanvasRenderingContext2D
const TAU = Math.PI * 2, INK = '#3b2a20'
/** ふくの輪郭: [半径, 高さ] を上から下へ（LaRa の体より、少しだけ外側）。half: 前からどこまで回っているか（π = ぐるっと 1 周）・draw: 絵をかく四角のまん中の高さと、半分の大きさ */
export interface Pattern { p: readonly (readonly [number, number])[]; half: number; draw: { y: number; r: number } }
export const PATTERNS: Record<CutId, Pattern> = {
  shirt: { p: [[0.132, 0.43], [0.158, 0.405], [0.178, 0.365], [0.198, 0.31], [0.21, 0.25], [0.214, 0.2], [0.21, 0.172]], half: Math.PI, draw: { y: 0.288, r: 0.114 } },
  onepiece: { p: [[0.132, 0.43], [0.158, 0.405], [0.174, 0.365], [0.192, 0.31], [0.222, 0.24], [0.262, 0.165], [0.3, 0.095]], half: Math.PI, draw: { y: 0.236, r: 0.124 } },
  apron: { p: [[0.15, 0.415], [0.17, 0.375], [0.19, 0.31], [0.213, 0.24], [0.235, 0.165], [0.252, 0.105]], half: 1.2, draw: { y: 0.24, r: 0.12 } },
  overall: { p: [[0.166, 0.385], [0.184, 0.34], [0.198, 0.295], [0.207, 0.24], [0.204, 0.19], [0.18, 0.145], [0.12, 0.125]], half: Math.PI, draw: { y: 0.272, r: 0.104 } },
}
/** つなぎの、むねあてのはば（前からの角度）と、むねあてのおわり（p の番号） */
export const BIB = { half: 0.72, to: 2 }
/** 輪郭の、高さ y での半径 */
export function radiusAt(p: Pattern['p'], y: number): number {
  for (let i = 1; i < p.length; i++) if (y >= p[i][1]) return p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * (p[i - 1][1] - y)) / (p[i - 1][1] - p[i][1] || 1)
  return p[p.length - 1][0]
}

// ---------- ぬの ----------
/** もようの色: しろい ぬのは、もようごとに。色のぬのは、明るい色 */
const ON_WHITE: Record<PrintId, string> = { muji: '#ffffff', shima: '#4b93d1', mizutama: '#ee6f80', check: '#ef8f9c', hana: '#a988e4', hoshi: '#f4b73a' }
const ON_COLOR: Record<Exclude<ColorId, 'shiro'>, string> = { kiiro: '#fffaf0', pink: '#fffaf7', midori: '#fff7d6', mizuiro: '#ffffff', kon: '#ffe07a' }
export const inkOf = (color: ColorId, print: PrintId) => (color === 'shiro' ? ON_WHITE[print] : color === 'kon' && print !== 'hoshi' && print !== 'hana' ? '#e9eefc' : ON_COLOR[color])
/** もようの 1 つぶの大きさ（m） */
const UNIT = 0.084

/** ぬのを、いまの目もりで、四角（x, y から w × h）いっぱいに。n: もようを、横にぴったり何こ（ぐるっと 1 周させるとき。つなぎ目が、ずれない） */
export function paintCloth(ctx: Ctx, color: number, print: number, x: number, y: number, w: number, h: number, n = 0) {
  const c = COLORS[color], id = PRINTS[print].id, u = n ? w / n : UNIT, ink = inkOf(c.id, id)
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  ctx.fillStyle = c.color; ctx.fillRect(x, y, w, h)
  // もようは、横のまん中で、左右が同じになるように
  const mid = x + w / 2, cols = Math.ceil(w / u / 2) + 1, v = UNIT
  ctx.fillStyle = ink
  const each = (row: number, f: (px: number, py: number) => void) => { for (let j = 0, py = y + row * 0.5; py < y + h + row; py += row, j++) for (let i = -cols; i <= cols; i++) f(mid + (i + (j % 2) * 0.5) * u, py) }
  if (id === 'shima') for (let py = y + v * 0.22; py < y + h; py += v * 0.78) ctx.fillRect(x, py, w, v * 0.36)
  if (id === 'mizutama') each(v * 0.56, (px, py) => { ctx.beginPath(); ctx.ellipse(px, py, u * 0.17, v * 0.17, 0, 0, TAU); ctx.fill() })
  if (id === 'check') { ctx.globalAlpha = 0.5; for (let i = -cols; i <= cols; i++) ctx.fillRect(mid + (i - 0.25) * u, y, u * 0.5, h); for (let py = y + v * 0.2; py < y + h; py += v) ctx.fillRect(x, py, w, v * 0.5) }
  if (id === 'hana') each(v * 0.72, (px, py) => {
    ctx.fillStyle = ink
    for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; ctx.beginPath(); ctx.ellipse(px + Math.sin(a) * u * 0.14, py - Math.cos(a) * v * 0.14, u * 0.11, v * 0.11, 0, 0, TAU); ctx.fill() }
    ctx.fillStyle = c.id === 'kiiro' || ink === '#ffe07a' ? '#f08a6b' : '#ffd34d'; ctx.beginPath(); ctx.ellipse(px, py, u * 0.085, v * 0.085, 0, 0, TAU); ctx.fill()
  })
  if (id === 'hoshi') each(v * 0.66, (px, py) => { ctx.save(); ctx.translate(px, py); ctx.scale(u * 0.24, v * 0.24); shape(ctx, 'star'); ctx.fill(); ctx.restore() })
  ctx.restore()
}

// ---------- かいた絵（クレヨンと、ワッペン） ----------
/** 線の太さ・ワッペンの大きさ（かく四角の、まん中からはしまでを 1 として） */
const WIDTH = 0.125, PATCH = 0.235
/** ひとつかく。size: かく四角の 1 辺（px） */
export function paintMark(ctx: Ctx, size: number, o: Op) {
  const p = o.p.map(fromGrid)
  if (o.k === 'line') {
    const color = PAINTS[o.c].color, R = size / 2
    ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'
    for (let i = 0; i < MODES[o.m].n; i++) {
      ctx.setTransform(R, 0, 0, R, R, R)
      if (o.m === 1 && i) ctx.scale(-1, 1)
      if (o.m === 2) ctx.rotate((i / 6) * TAU)
      ctx.strokeStyle = ctx.fillStyle = color
      if (p.length === 2) { ctx.beginPath(); ctx.arc(p[0], p[1], WIDTH * 0.72, 0, TAU); ctx.fill() } else { ctx.lineWidth = WIDTH; curve(ctx, p); ctx.stroke() }
    }
    ctx.restore()
  } else if (o.k === 'stamp') {
    const t = STAMPS[o.s]
    repeat(ctx, size, o.m, () => {
      ctx.translate(p[0], p[1]); ctx.scale(PATCH, PATCH); ctx.lineJoin = 'round'
      // ワッペン: しろいふちと、ぬい目
      ctx.strokeStyle = '#fffdf8'; ctx.lineWidth = 0.42; shape(ctx, t.id); ctx.stroke()
      ctx.strokeStyle = t.dark; ctx.globalAlpha = 0.5; ctx.lineWidth = 0.07; ctx.setLineDash([0.2, 0.15]); ctx.save(); ctx.scale(1.13, 1.13); shape(ctx, t.id); ctx.stroke(); ctx.restore(); ctx.setLineDash([])
      ctx.globalAlpha = 1; ctx.fillStyle = t.color; shape(ctx, t.id); ctx.fill()
      if (t.id === 'clover') { ctx.lineWidth = 0.12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0.05); ctx.quadraticCurveTo(0.02, 0.7, 0.24, 1.05); ctx.stroke() }
      if (t.id === 'flower') { ctx.fillStyle = '#ffe07a'; ctx.beginPath(); ctx.arc(0, 0, 0.28, 0, TAU); ctx.fill() }
    })
  }
}
export function paintMarks(ctx: Ctx, size: number, ops: readonly Op[]) {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, size, size); ctx.restore()
  for (const o of ops) paintMark(ctx, size, o)
}
/** かくところ（かいた絵だけ。ぬのは、すきとおっている） */
export class ClothesPad extends DrawPad {
  constructor() { super(MAX_CODE - 3); this.load([]) }
  protected ground(ctx: Ctx, size: number) { paintMarks(ctx, size, []) }
  protected mark(ctx: Ctx, size: number, o: Op) { paintMark(ctx, size, o) }
  protected inside(x: number, y: number) { return Math.max(Math.abs(x), Math.abs(y)) < 1.04 }
}

// ---------- ふくの絵（前から見た形。物干しに、ほしてあるところ） ----------
/** 絵の四角: 横は ±w/2、たては top から下へ h（m） */
export const SHEET = { w: 0.7, h: 0.42, top: 0.474 }
/** ロープにとめるところ（左右の x と、高さ） */
export const PEGS: Record<CutId, { x: number; y: number }> = { shirt: { x: 0.105, y: 0.428 }, onepiece: { x: 0.1, y: 0.428 }, apron: { x: 0.075, y: 0.452 }, overall: { x: 0.082, y: 0.455 } }
type Pt = readonly [number, number]
/** 右半分の点（上から下へ）を、左右にうつして、ひとつの輪に */
const both = (ctx: Ctx, right: readonly Pt[], from: Pt = right[0], dip = 0) => {
  ctx.beginPath(); ctx.moveTo(-from[0], -from[1]); ctx.quadraticCurveTo(0, -from[1] + dip, from[0], -from[1])
  for (const [x, y] of right) ctx.lineTo(x, -y)
  const [bx, by] = right[right.length - 1]
  ctx.quadraticCurveTo(0, -by + 0.022, -bx, -by)
  for (const [x, y] of [...right].reverse()) ctx.lineTo(-x, -y)
  ctx.closePath()
}
/**
 * ふくの絵。k: 1m が何 px か。絵の四角（SHEET）の左上が、canvas の左上。
 * art: かいた絵もいっしょに（遊びの間の大きなふくは、絵だけを別の面にはるので false）・guide: かくところの、うすい点線
 */
export function paintClothes(ctx: Ctx, k: number, c: Clothes, o: { art?: boolean; guide?: boolean } = {}) {
  const id = CUTS[c.cut].id, { p, draw } = PATTERNS[id], base = COLORS[c.color]
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, SHEET.w * k, SHEET.h * k)
  ctx.setTransform(k, 0, 0, k, (SHEET.w / 2) * k, SHEET.top * k)
  ctx.lineJoin = ctx.lineCap = 'round'
  const edge = 0.0105
  const line = (w = edge, color = INK) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke() }
  /** いまの形に、ぬのをつめて、ふちをかく */
  const cloth = (path: () => void, print = c.print) => {
    ctx.save(); path(); ctx.clip(); paintCloth(ctx, c.color, print, -SHEET.w / 2, -SHEET.top, SHEET.w, SHEET.h)
    // ぬのの、やわらかい影（左右のはし）
    const g = ctx.createLinearGradient(-0.24, 0, 0.24, 0)
    for (const [t, a] of [[0, 0.16], [0.24, 0.02], [0.5, 0], [0.76, 0.02], [1, 0.16]] as const) g.addColorStop(t, `rgba(70, 40, 30, ${a})`)
    ctx.fillStyle = g; ctx.fillRect(-SHEET.w / 2, -SHEET.top, SHEET.w, SHEET.h); ctx.restore()
    path(); line()
  }
  const poly = (pts: readonly Pt[]) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, -y) : ctx.moveTo(x, -y))); ctx.closePath() }
  const stitch = (pts: readonly Pt[], color = 'rgba(59, 42, 32, 0.34)') => { ctx.save(); ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, -y) : ctx.moveTo(x, -y))); ctx.setLineDash([0.012, 0.01]); ctx.strokeStyle = color; ctx.lineWidth = 0.0045; ctx.stroke(); ctx.restore() }
  const pale = base.id === 'kon' ? 'rgba(255, 255, 255, 0.55)' : undefined
  const side = (half = Math.PI / 2): Pt[] => p.map(([r, y]) => [r * Math.sin(Math.min(half, Math.PI / 2)), y])
  if (id === 'shirt') {
    for (const s of [-1, 1]) { const arm: Pt[] = [[0.125, 0.424], [0.285, 0.345], [0.315, 0.316], [0.262, 0.242], [0.17, 0.3]]; cloth(() => poly(arm.map(([x, y]) => [x * s, y]))); stitch([[0.3 * s, 0.33], [0.25 * s, 0.258]], pale) }
    cloth(() => both(ctx, [[0.14, 0.428], ...side().slice(2)], [0.072, 0.434], 0.05))
    ctx.beginPath(); ctx.moveTo(-0.072, -0.434); ctx.quadraticCurveTo(0, -0.384, 0.072, -0.434); line(0.026); line(0.0125, base.id === 'shiro' ? inkOf('shiro', PRINTS[c.print].id === 'muji' ? 'shima' : PRINTS[c.print].id) : '#fffaf0')
    stitch([[-0.205, 0.19], [0, 0.18], [0.205, 0.19]], pale)
  }
  if (id === 'onepiece') {
    for (const s of [-1, 1]) cloth(() => { ctx.beginPath(); ctx.ellipse(s * 0.182, -0.372, 0.072, 0.058, s * 0.5, 0, TAU) })
    cloth(() => both(ctx, [[0.14, 0.428], ...side().slice(2)], [0.07, 0.434], 0.03))
    // すその、波のレース
    ctx.save(); ctx.fillStyle = base.id === 'shiro' ? '#ffe3ea' : '#fffaf0'
    for (let i = -6; i <= 6; i++) { const x = i * 0.046; ctx.beginPath(); ctx.arc(x, -0.096 + 0.011 * (1 - (x / 0.3) ** 2), 0.024, 0, Math.PI); ctx.fill(); line(0.006) }
    // まるいえりと、ボタン
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, -0.408); ctx.quadraticCurveTo(s * 0.07, -0.41, s * 0.078, -0.44); ctx.quadraticCurveTo(s * 0.128, -0.4, s * 0.09, -0.378); ctx.quadraticCurveTo(s * 0.04, -0.358, 0, -0.404); ctx.closePath(); ctx.fillStyle = base.id === 'shiro' ? '#ffe3ea' : '#fffaf0'; ctx.fill(); line(0.007) }
    ctx.fillStyle = '#f08a6b'; ctx.beginPath(); ctx.arc(0, -0.394, 0.011, 0, TAU); ctx.fill(); line(0.005); ctx.restore()
  }
  if (id === 'apron') {
    // 首と、こしのひも
    for (const [w, col] of [[0.024, INK], [0.012, base.color]] as const) {
      ctx.strokeStyle = col; ctx.lineWidth = w
      ctx.beginPath(); ctx.moveTo(-0.1, -0.41); ctx.quadraticCurveTo(-0.09, -0.462, 0, -0.462); ctx.quadraticCurveTo(0.09, -0.462, 0.1, -0.41); ctx.stroke()
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 0.19, -0.27); ctx.bezierCurveTo(s * 0.25, -0.29, s * 0.28, -0.22, s * 0.3, -0.13); ctx.stroke() }
    }
    cloth(() => both(ctx, [[0.118, 0.412], [0.132, 0.36], [0.17, 0.3], ...side(1.2).slice(3)], [0.118, 0.412], -0.004))
    stitch([[-0.108, 0.4], [0.108, 0.4]], pale); stitch([[-0.222, 0.122], [0, 0.112], [0.222, 0.122]], pale)
  }
  if (id === 'overall') {
    for (const s of [-1, 1]) cloth(() => poly([[s * 0.1, 0.382], [s * 0.118, 0.45], [s * 0.084, 0.464], [s * 0.062, 0.386]]), 0)
    const [b0, b1] = [Math.sin(BIB.half) * 0.17, Math.sin(BIB.half) * 0.2]
    cloth(() => poly([[-b0, 0.39], [b0, 0.39], [b1, 0.3], [0.2, 0.293], [0.209, 0.24], [0.222, 0.084], [0.03, 0.084], [0, 0.155], [-0.03, 0.084], [-0.222, 0.084], [-0.209, 0.24], [-0.2, 0.293], [-b1, 0.3]]))
    stitch([[-0.195, 0.28], [-b1 * 0.9, 0.29]], pale); stitch([[0.195, 0.28], [b1 * 0.9, 0.29]], pale); stitch([[-0.215, 0.1], [-0.04, 0.1]], pale); stitch([[0.215, 0.1], [0.04, 0.1]], pale); stitch([[0, 0.28], [0, 0.17]], pale)
    for (const s of [-1, 1]) { ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(s * 0.081, -0.374, 0.0135, 0, TAU); ctx.fill(); line(0.006) }
  }
  if (o.guide) { ctx.save(); ctx.beginPath(); ctx.roundRect?.(-draw.r, -draw.y - draw.r, draw.r * 2, draw.r * 2, 0.02); ctx.setLineDash([0.012, 0.011]); ctx.strokeStyle = base.id === 'kon' ? 'rgba(255, 255, 255, 0.6)' : 'rgba(59, 42, 32, 0.4)'; ctx.lineWidth = 0.004; ctx.stroke(); ctx.restore() }
  if (o.art !== false && c.ops.length) {
    const a = document.createElement('canvas'), px = Math.max(2, Math.round(draw.r * 2 * k)); a.width = a.height = px
    const ac = a.getContext('2d'); if (ac) { paintMarks(ac, px, c.ops); ctx.drawImage(a, -draw.r, -draw.y - draw.r, draw.r * 2, draw.r * 2) }
  }
  ctx.restore()
}
/** 覚えた文字から、じかに（こわれていたら、何もかかない） */
export const paintCode = (ctx: Ctx, k: number, s: string) => { const c = decode(s); if (c) paintClothes(ctx, k, c) }
