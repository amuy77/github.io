/**
 * 3D のお店を「どの細かさで描くか」と「1 コマでどれだけ時間を進めるか」の決めごと。
 *
 * - ふつうの端末（GPU あり）: 端末の画素の細かさのまま。ただし 1.75 倍まで（それ以上は電池を使うだけで見分けがつかない）
 * - GPU を使えず CPU で描いている環境（SwiftShader・llvmpipe など。GPU が無効な PC や、GitHub の画面テスト）:
 *   1 コマが画素の数にほぼ比例して重くなる（全画面で 0.3 秒以上）ので、描く画素の数を SOFT_PIXELS までに抑える
 */
export const MAX_PIXEL_RATIO = 1.75
/** CPU で描くときの上限（約 22 万画素 = 縦長スマホの等倍より少し粗いくらい） */
export const SOFT_PIXELS = 220_000
/** CPU で描くときも、これより粗くはしない（文字や小物がつぶれる） */
export const MIN_PIXEL_RATIO = 0.4
/**
 * 1 コマで進める時間の上限（秒）。コマが落ちても LaRa の歩く速さは変えない（4 コマ/秒までは実時間どおり）。
 * タブを離れて戻ったときなどの長い空白は、ここで切って飛ばさない
 */
export const MAX_FRAME_DT = 0.25

/** WebGL の「描いている装置の名前」が CPU 描画のものか */
export function isSoftwareRenderer(name: string | null | undefined): boolean {
  return !!name && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
}

/** 描く細かさ（CSS の 1px を何画素で描くか）。w, h は 3D を置く場所の CSS の大きさ */
export function renderPixelRatio(devicePixelRatio: number, w: number, h: number, software: boolean): number {
  const full = Math.min(devicePixelRatio > 0 ? devicePixelRatio : 1, MAX_PIXEL_RATIO)
  if (!software) return full
  const area = Math.max(1, w) * Math.max(1, h)
  return Math.max(Math.min(full, MIN_PIXEL_RATIO), Math.min(full, Math.sqrt(SOFT_PIXELS / area)))
}
