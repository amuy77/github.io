/** canvas に、アプリと同じ字で書くための道具（お店の QR カード・お絵かきラテの画像） */
export const DISPLAY_FONT = '"Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", serif'
export const TEXT_FONT = '"Zen Kaku Gothic New", "Hiragino Sans", "Noto Sans JP", sans-serif'

/** 絵を読みこむ */
export const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, ng) => {
  const img = new Image()
  img.onload = () => ok(img)
  img.onerror = () => ng(new Error('logo'))
  img.src = src
})

/** 字の一覧（Google Fonts の CSS）が届くのを待つ。届く前に字を頼むと「その字は無いよ」とすぐ返ってきて、端末の字で描いてしまう。届かなければ 4 秒であきらめる */
let fontList: Promise<void> | null = null
export const fontListReady = () => (fontList ??= new Promise<void>((ok) => {
  const link = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href*="fonts.googleapis.com"]')
  if (!link || link.sheet) return ok()
  for (const e of ['load', 'error']) link.addEventListener(e, () => ok(), { once: true })
  window.setTimeout(ok, 4000)
}))
