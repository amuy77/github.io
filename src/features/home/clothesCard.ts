import { formatMD } from '@/lib/dates'
import { DISPLAY_FONT, TEXT_FONT, fontListReady } from '@/lib/canvasText'
import { CUTS, type Clothes } from './clothes'
import { PEGS, SHEET, paintClothes } from './clothesPaint'

/**
 * 「絵をのこす」: 作ったふくを、画像 1 まいにする（ロープにほした ふく・名前・日にち・お店の名前）。
 * どこかへ送るのではなくて、その人のスマホに残すだけ（スマホでは「共有」が開くので、どうするかは、その人が決める）
 */
export const CLOTHES_CARD = { w: 1080, h: 1350 }
const SKY = '#e4f2f7', CLOUD = '#ffffff', GRASS = '#cfe3b4', INK = '#3b1f14', SUB = '#6b4c3b', ROPE = '#b98d5e', PEG = '#f08a6b'
export const clothesFileName = (day: string) => `lara-clothes-${day.replaceAll('-', '')}.png`

export async function makeClothesCard(c: Clothes, name: string, day: string): Promise<Blob> {
  const { w, h } = CLOTHES_CARD, words = `${name}${formatMD(day)}LaRa Cafe & Sweets Lab`
  // 字の一覧は、もう届いていることが多い。待つのは少しだけ（「共有」は、押してからすぐでないと開けない）
  await Promise.race([
    fontListReady().then(() => Promise.all([document.fonts.load(`700 84px "Shippori Mincho B1"`, words), document.fonts.load(`500 40px "Zen Kaku Gothic New"`, words)])).catch(() => []),
    new Promise((ok) => window.setTimeout(ok, 900)),
  ])
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.fillStyle = SKY; ctx.fillRect(0, 0, w, h)
  // 雲と、草のおか
  ctx.fillStyle = CLOUD
  for (const [x, y, s] of [[190, 190, 1], [880, 130, 0.8], [940, 760, 0.7], [110, 800, 0.75]] as const) for (const [dx, dy, r] of [[-70, 12, 44], [0, -10, 62], [72, 10, 48]] as const) { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); ctx.fill() }
  ctx.fillStyle = GRASS; ctx.beginPath(); ctx.moveTo(0, 1010); ctx.quadraticCurveTo(w / 2, 930, w, 1010); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill()
  // ロープ（まん中が、少したるむ）と、ふくと、せんたくばさみ
  const k = 1330, top = 300, peg = PEGS[CUTS[c.cut].id], y0 = top + (SHEET.top - peg.y) * k
  ctx.strokeStyle = ROPE; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-20, y0 - 46); ctx.quadraticCurveTo(w / 2, y0 + 40, w + 20, y0 - 46); ctx.stroke()
  const sheet = document.createElement('canvas'); sheet.width = Math.round(SHEET.w * k); sheet.height = Math.round(SHEET.h * k)
  const sc = sheet.getContext('2d'); if (sc) paintClothes(sc, k, c)
  ctx.save(); ctx.shadowColor = 'rgba(60, 40, 20, 0.25)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12; ctx.drawImage(sheet, w / 2 - sheet.width / 2, top); ctx.restore()
  ctx.fillStyle = PEG; ctx.strokeStyle = '#a4523a'; ctx.lineWidth = 3
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect?.(w / 2 + s * peg.x * k - 11, y0 - 34, 22, 66, 8); ctx.fill(); ctx.stroke() }
  ctx.textAlign = 'center'; ctx.fillStyle = INK
  ctx.font = `700 84px ${DISPLAY_FONT}`; ctx.fillText(name, w / 2, 1172, w - 120)
  ctx.fillStyle = SUB; ctx.font = `500 40px ${TEXT_FONT}`
  ctx.fillText(`${formatMD(day)}\u3000LaRa Cafe & Sweets Lab`, w / 2, 1258)
  return new Promise((ok, ng) => canvas.toBlob((b) => (b ? ok(b) : ng(new Error('png'))), 'image/png'))
}
