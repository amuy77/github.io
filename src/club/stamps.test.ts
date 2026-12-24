import { describe, expect, it } from 'vitest'
import { cardLine, jstDay, stampCard } from './stamps'

describe('stamp card', () => {
  it('shows the full card on the day of the tenth stamp, a new one from the next', () => {
    expect(stampCard(0)).toEqual({ cardNo: 1, filled: 0 })
    expect(stampCard(1)).toEqual({ cardNo: 1, filled: 1 })
    expect(stampCard(10)).toEqual({ cardNo: 1, filled: 10 })
    expect(stampCard(11)).toEqual({ cardNo: 2, filled: 1 })
    expect(stampCard(20)).toEqual({ cardNo: 2, filled: 10 })
    expect(stampCard(-3)).toEqual({ cardNo: 1, filled: 0 })
  })
  it('counts days in Japan time', () => {
    expect(jstDay(Date.parse('2027-03-01T14:59:59Z'))).toBe('2027-03-01')
    expect(jstDay(Date.parse('2027-03-01T15:00:00Z'))).toBe('2027-03-02')
  })
  it('LaRa says something that fits', () => {
    expect(cardLine({ total: 0, stampedToday: false })).toContain('見せてね')
    expect(cardLine({ total: 5, stampedToday: true })).toContain('はんぶん')
    expect(cardLine({ total: 15, stampedToday: true })).toContain('はんぶん')
    expect(cardLine({ total: 5, stampedToday: false })).toBe('あと 5 個で、このカードがいっぱいだよ。')
    expect(cardLine({ total: 3, stampedToday: true })).toBe('今日も来てくれて、ありがとう。')
    expect(cardLine({ total: 3, stampedToday: false })).toBe('あと 7 個で、このカードがいっぱいだよ。')
    expect(cardLine({ total: 10, stampedToday: true })).toContain('いっぱい')
    expect(cardLine({ total: 10, stampedToday: false })).toContain('新しいカード')
  })
})
