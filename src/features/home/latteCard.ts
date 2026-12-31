import { formatMD } from '@/lib/dates'
import { DISPLAY_FONT, TEXT_FONT, fontListReady } from '@/lib/canvasText'
import { drinkById, type Latte } from './latte'
import { paintLatte } from './lattePaint'

/**
 * 「絵をのこす」: かいたラテを、画像 1 まいにする（上から見たカップ・絵の名前・日にち・お店の名前）。
 * どこかへ送るのではなくて、その人のスマホに残すだけ（スマホでは「共有」が開くので、どうするかは、その人が決める）
 */
export const LATTE_CARD = { w: 1080, h: 1350 }
const PAPER = '#fdf6ea', INK = '#3b1f14', SUB = '#7a5a48', CORAL = '#f08a6b'
export const latteFileName = (day: string) => `lara-latte-${day.replaceAll('-', '')}.png`

/** 上から見たカップと受け皿（まん中 x, y。r: 泡の面の半径） */
function drawCup(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, l: Latte) {
  const disc = (k: number, color: string, line?: string, w = 0) => { ctx.beginPath(); ctx.arc(x, y, r * k, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); if (line) { ctx.strokeStyle = line; ctx.lineWidth = w; ctx.stroke() } }
  ctx.save()
  ctx.shadowColor = 'rgba(90, 60, 30, 0.24)'; ctx.shadowBlur = r * 0.12; ctx.shadowOffsetY = r * 0.05
  disc(1.38, '#fffdf9'); ctx.restore()
  disc(1.3, '#fffdf9', CORAL, r * 0.02)
  // 持つところ
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.36); ctx.lineCap = 'round'
  for (const [c, w] of [['#e6d8c4', 0.13], ['#ffffff', 0.1]] as const) { ctx.strokeStyle = c; ctx.lineWidth = r * w; ctx.beginPath(); ctx.moveTo(r * 1.02, -r * 0.13); ctx.bezierCurveTo(r * 1.36, -r * 0.2, r * 1.36, r * 0.2, r * 1.02, r * 0.13); ctx.stroke() }
  ctx.restore()
  ctx.save(); ctx.shadowColor = 'rgba(90, 60, 30, 0.28)'; ctx.shadowBlur = r * 0.08; ctx.shadowOffsetY = r * 0.03
  disc(1.075, '#ffffff'); ctx.restore()
  disc(1.075, '#ffffff', '#eadfce', r * 0.008)
  const c = document.createElement('canvas'), px = Math.round(r * 2); c.width = c.height = px
  const cc = c.getContext('2d'); if (cc) paintLatte(cc, px, l)
  ctx.drawImage(c, x - r, y - r, r * 2, r * 2)
}

export async function makeLatteCard(l: Latte, name: string, day: string): Promise<Blob> {
  const { w, h } = LATTE_CARD, words = `${name}${formatMD(day)}LaRa Cafe & Sweets Lab`
  // 字の一覧は、もう届いていることが多い。待つのは少しだけ（「共有」は、押してからすぐでないと開けない）
  await Promise.race([
    fontListReady().then(() => Promise.all([document.fonts.load(`700 84px "Shippori Mincho B1"`, words), document.fonts.load(`500 40px "Zen Kaku Gothic New"`, words)])).catch(() => []),
    new Promise((ok) => window.setTimeout(ok, 900)),
  ])
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h)
  // うすい水玉のテーブルクロス
  ctx.fillStyle = drinkById(l.drink).foam; ctx.globalAlpha = 0.55
  for (let j = 0; j < 15; j++) for (let i = 0; i < 13; i++) { ctx.beginPath(); ctx.arc(i * 92 + (j % 2 ? 46 : 0) - 12, j * 92 + 20, 13, 0, Math.PI * 2); ctx.fill() }
  ctx.globalAlpha = 1
  drawCup(ctx, w / 2, 560, 340, l)
  ctx.textAlign = 'center'; ctx.fillStyle = INK
  ctx.font = `700 84px ${DISPLAY_FONT}`; ctx.fillText(name, w / 2, 1180)
  ctx.fillStyle = SUB; ctx.font = `500 40px ${TEXT_FONT}`
  ctx.fillText(`${formatMD(day)}\u3000LaRa Cafe & Sweets Lab`, w / 2, 1262)
  return new Promise((ok, ng) => canvas.toBlob((b) => (b ? ok(b) : ng(new Error('png'))), 'image/png'))
}
