/**
 * ぼうえんきょうの丸いレンズの、画面の中の場所と大きさ（px）。画面のまわりを暗くする絵（ScopeUI.tsx）と、
 * レンズのまん中を向けるカメラ（shopScene.ts）が、同じ数字を使う。上のボタンと、下のパネルを、よけて置く
 */
export interface Lens { cx: number; cy: number; r: number }
export function scopeLens(w: number, h: number): Lens {
  if (h < 560 && w >= 600) {
    // 横向きのスマホ: レンズは左、パネルは右（幅は ScopeUI.tsx の SIDE と同じ）
    const panel = Math.min(320, w * 0.45), r = Math.round(Math.max(84, Math.min(h / 2 - RIM - 8, (w - panel - 40 - RIM * 2) / 2)))
    return { cx: Math.round(w - panel - 28 - RIM - r), cy: Math.round(h / 2), r }
  }
  const low = h < 560, top = low ? 14 : 112, bottom = low ? 190 : 264, room = h - top - bottom
  const r = Math.round(Math.min(300, Math.max(low ? 84 : 110, Math.min(w / 2 - RIM - 8, room / 2))))
  return { cx: Math.round(w / 2), cy: Math.round(Math.max(top + r, top + room / 2)), r }
}
/** レンズのわくの太さ（px） */
const RIM = 18
/** レンズの半径に入る角度（度）。ふだんの画面の 3 倍くらいに見える */
export const LENS_DEG = 8.5
/** 画面のたての画角（度）と、レンズのまん中が画面のまん中からずれている角度（度。off は上が +、side は右が +） */
export function lensView(l: Lens, w: number, h: number): { fov: number; off: number; side: number } {
  const px = Math.tan((LENS_DEG * Math.PI) / 180) / l.r, deg = (n: number) => (Math.atan(n * px) * 180) / Math.PI
  return { fov: deg(h / 2) * 2, off: deg(h / 2 - l.cy), side: deg(l.cx - w / 2) }
}
