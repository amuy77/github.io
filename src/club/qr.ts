import qrcode from 'qrcode-generator'

/** QR のまわりに空ける白い余白（マス）。これが無いと読み取れない */
export const QR_QUIET = 4

/** 文字から QR のマス目を作る（true = 黒）。誤り訂正は M（少し汚れても読める） */
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount()
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)))
}
