import { describe, expect, it } from 'vitest'
import { QR_QUIET, qrMatrix } from '@/club/qr'
import { A6, CARD_WORDS, cardFileName, cardUrl, QR_BOX, qrCell, sheetSize } from './shopCard'

const ORIGIN = 'https://amuy77.github.io', BASE = '/github.io/'

describe('お店に置くカード', () => {
  it('QR の行き先は、LaRa Club のメニューと、会員証の入口', () => {
    expect(cardUrl('menu', ORIGIN, BASE)).toBe('https://amuy77.github.io/github.io/club/#/menu')
    expect(cardUrl('club', ORIGIN, BASE)).toBe('https://amuy77.github.io/github.io/club/')
  })
  it('QR の 1 マスは、印刷して 1mm 以上（スマホで読みやすい）', () => {
    for (const t of ['menu', 'club'] as const) {
      const n = qrMatrix(cardUrl(t, ORIGIN, BASE)).length, cell = qrCell(n)
      expect(cell / 300 * 25.4).toBeGreaterThanOrEqual(1)
      expect(cell * (n + QR_QUIET * 2)).toBeLessThanOrEqual(QR_BOX)
    }
  })
  it('A4 は、A6 がちょうど 4 枚', () => {
    expect(sheetSize('a6')).toEqual(A6)
    expect(sheetSize('a4')).toEqual({ w: 2480, h: 3496 })
    // 300dpi で A6（105 × 148mm）
    expect([A6.w, A6.h].map((px) => Math.round(px / 300 * 25.4))).toEqual([105, 148])
  })
  it('言葉と、ファイルの名前', () => {
    expect(Object.keys(CARD_WORDS)).toEqual(['menu', 'club'])
    expect(cardFileName('club', 'a6')).toBe('lara-club-card-a6.png')
  })
})
