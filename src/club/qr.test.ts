import { describe, expect, it } from 'vitest'
import jsQR from 'jsqr'
import { clubQrText, parseClubCode } from './code'
import { QR_QUIET, qrMatrix } from './qr'

/** マス目を、1 マス px ピクセルの絵（RGBA）にする。会員証の画面と同じく、まわりに白い余白を付ける */
function raster(m: boolean[][], px: number) {
  const side = (m.length + QR_QUIET * 2) * px
  const data = new Uint8ClampedArray(side * side * 4).fill(255)
  m.forEach((row, r) => row.forEach((dark, c) => {
    if (!dark) return
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const i = (((r + QR_QUIET) * px + y) * side + (c + QR_QUIET) * px + x) * 4
      data[i] = data[i + 1] = data[i + 2] = 0
    }
  }))
  return { data, side }
}

describe('member card QR', () => {
  it('is read back by the scanner the shop app ships, as the same member number and code', () => {
    for (const [no, code] of [[1001, '012345'], [1, '000000'], [987654321, '999999']] as const) {
      const { data, side } = raster(qrMatrix(clubQrText(no, code)), 4)
      const read = jsQR(data, side, side, { inversionAttempts: 'dontInvert' })
      expect(read?.data).toBe(`LARACLUB:${no}:${code}`)
      expect(parseClubCode(read!.data)).toEqual({ memberNo: no, code })
    }
  })
  it('stays small enough to read easily (version 2 or lower)', () => {
    // 25 マス = バージョン 2。マスが少ないほど、暗いお店や小さい画面でも読みやすい
    expect(qrMatrix(clubQrText(987654321, '999999')).length).toBeLessThanOrEqual(25)
  })
})
