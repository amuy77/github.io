import { QR_QUIET, qrMatrix } from '@/club/qr'

/**
 * お店に置くカード（QR）の絵。印刷用の大きさ（300dpi）で描く。
 * A6 は A4 のちょうど 4 分の 1 なので、「A4 に 4 枚」は同じ絵を 4 つ並べて、切る線を足すだけ
 */
export type CardTarget = 'menu' | 'club'
export type CardSheet = 'a6' | 'a4'

export const A6 = { w: 1240, h: 1748 }
export const sheetSize = (s: CardSheet) => (s === 'a6' ? A6 : { w: A6.w * 2, h: A6.h * 2 })

/** QR に入れるアドレス。メニューは会員でなくても見られる。会員証は LaRa Club の入口（LINE でログインするところ） */
export function cardUrl(target: CardTarget, origin: string, base: string): string {
  return new URL(`${base}club/${target === 'menu' ? '#/menu' : ''}`, origin).href
}

export const CARD_WORDS: Record<CardTarget, { title: string; how: string; more: string }> = {
  menu: { title: 'メニューは、ここだよ', how: 'スマホのカメラで よんでね', more: 'ねだんも、アレルギーも見られるよ' },
  club: { title: '会員証は、ここだよ', how: 'スマホのカメラで よんでね', more: '来てくれた日に、スタンプをおすよ' },
}
/** 保存するときのファイル名 */
export const cardFileName = (target: CardTarget, sheet: CardSheet) => `lara-${target}-card-${sheet}.png`

/** ロゴの絵（public/brand/logo-full.png）の、使うところ。まわりの色とカードの地の色は同じ */
const LOGO = { x: 119, y: 199, w: 400, h: 568 }
const PAPER = '#fef4eb', INK = '#3b1f14', SUB = '#7a5a48'
export const DISPLAY_FONT = '"Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", serif'
export const TEXT_FONT = '"Zen Kaku Gothic New", "Hiragino Sans", "Noto Sans JP", sans-serif'

/** QR の 1 マスの大きさ（きっちり割り切れる大きさにして、ふちをぼかさない） */
export const QR_BOX = 560
export const qrCell = (modules: number) => Math.floor(QR_BOX / (modules + QR_QUIET * 2))

function drawOne(ctx: CanvasRenderingContext2D, x: number, y: number, target: CardTarget, url: string, logo: CanvasImageSource) {
  const { w, h } = A6, mid = x + w / 2, words = CARD_WORDS[target]
  ctx.fillStyle = PAPER
  ctx.fillRect(x, y, w, h)
  const lh = 676, lw = (lh * LOGO.w) / LOGO.h
  ctx.drawImage(logo, LOGO.x, LOGO.y, LOGO.w, LOGO.h, mid - lw / 2, y + 72, lw, lh)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = INK
  ctx.font = `700 88px ${DISPLAY_FONT}`
  ctx.fillText(words.title, mid, y + 880)
  // QR は白地に黒。まわりの白い余白（4 マス）も入れて、白い角丸の札にのせる
  const m = qrMatrix(url), cell = qrCell(m.length), side = cell * (m.length + QR_QUIET * 2)
  const qx = Math.round(mid - side / 2), qy = y + 958
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  // 角丸を描く命令は iOS 16 から。無い端末では、四角のまま描く
  if (typeof ctx.roundRect === 'function') ctx.roundRect(qx - 14, qy - 14, side + 28, side + 28, 36)
  else ctx.rect(qx - 14, qy - 14, side + 28, side + 28)
  ctx.fill()
  ctx.strokeStyle = '#e6d5c3'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = '#000'
  m.forEach((row, r) => row.forEach((dark, c) => { if (dark) ctx.fillRect(qx + (c + QR_QUIET) * cell, qy + (r + QR_QUIET) * cell, cell, cell) }))
  ctx.fillStyle = INK
  ctx.font = `700 46px ${TEXT_FONT}`
  ctx.fillText(words.how, mid, y + 1594)
  ctx.fillStyle = SUB
  ctx.font = `500 36px ${TEXT_FONT}`
  ctx.fillText(words.more, mid, y + 1656)
}

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, ng) => {
  const img = new Image()
  img.onload = () => ok(img)
  img.onerror = () => ng(new Error('logo'))
  img.src = src
})

/** 字の一覧（Google Fonts の CSS）が届くのを待つ。届く前に字を頼むと「その字は無いよ」とすぐ返ってきて、端末の字で描いてしまう。届かなければ 4 秒であきらめる */
let fontList: Promise<void> | null = null
const fontListReady = () => (fontList ??= new Promise<void>((ok) => {
  const link = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href*="fonts.googleapis.com"]')
  if (!link || link.sheet) return ok()
  for (const e of ['load', 'error']) link.addEventListener(e, () => ok(), { once: true })
  window.setTimeout(ok, 4000)
}))

/** カードを PNG にする。字の形がそろってから描く（読めなければ、端末の字で描く） */
export async function makeCard(target: CardTarget, sheet: CardSheet, url: string, logoSrc: string): Promise<Blob> {
  const words = Object.values(CARD_WORDS[target]).join('')
  await fontListReady()
  const [logo] = await Promise.all([
    loadImage(logoSrc),
    document.fonts.load(`700 88px "Shippori Mincho B1"`, words).catch(() => []),
    document.fonts.load(`700 46px "Zen Kaku Gothic New"`, words).catch(() => []),
    document.fonts.load(`500 36px "Zen Kaku Gothic New"`, words).catch(() => []),
  ])
  const { w, h } = sheetSize(sheet)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const spots = sheet === 'a6' ? [[0, 0]] : [[0, 0], [A6.w, 0], [0, A6.h], [A6.w, A6.h]]
  for (const [x, y] of spots) drawOne(ctx, x, y, target, url, logo)
  if (sheet === 'a4') {
    // 切る線
    ctx.strokeStyle = '#d8c4b0'
    ctx.lineWidth = 2
    ctx.setLineDash([18, 14])
    ctx.beginPath()
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h)
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2)
    ctx.stroke()
  }
  return new Promise((ok, ng) => canvas.toBlob((b) => (b ? ok(b) : ng(new Error('png'))), 'image/png'))
}
