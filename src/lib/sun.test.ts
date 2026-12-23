import { describe, expect, it } from 'vitest'
import { dayPart } from './dates'
import { sunTimes } from './sun'

const at = (mo: number, d: number, h: number, mi = 0) => new Date(2026, mo - 1, d, h, mi)
const near = (min: number, h: number, mi: number) => expect(Math.abs(min - (h * 60 + mi))).toBeLessThanOrEqual(3)

describe('宮崎の日の出・日の入り', () => {
  it('夏至・冬至・春分のころの時刻と合う', () => {
    const summer = sunTimes(at(6, 21, 0)), winter = sunTimes(at(12, 22, 0)), spring = sunTimes(at(3, 21, 0))
    near(summer.rise, 5, 9); near(summer.set, 19, 23)
    near(winter.rise, 7, 11); near(winter.set, 17, 16)
    near(spring.rise, 6, 18); near(spring.set, 18, 26)
  })
  it('1 年じゅう、朝 → 昼 → 夕 → 夜 の順に 1 回ずつ。夜は 8 時までに来る', () => {
    for (let i = 0; i < 365; i += 3) {
      const seq: string[] = []
      for (let m = 0; m < 1440; m += 5) { const p = dayPart(new Date(2026, 0, 1 + i, 0, m)); if (seq.at(-1) !== p) seq.push(p) }
      expect(seq).toEqual(['night', 'morning', 'day', 'evening', 'night'])
      expect(dayPart(new Date(2026, 0, 1 + i, 20, 0))).toBe('night')
      expect(dayPart(new Date(2026, 0, 1 + i, 12, 0))).toBe('day')
    }
  })
  it('冬の夕方 6 時は、もう夜。夏の夕方 6 時は、まだ昼のあかるさ', () => {
    expect(dayPart(at(12, 24, 16, 40))).toBe('evening')
    expect(dayPart(at(12, 24, 18))).toBe('night')
    expect(dayPart(at(6, 21, 18))).toBe('day')
    expect(dayPart(at(6, 21, 19, 30))).toBe('evening')
    expect(dayPart(at(12, 24, 6, 30))).toBe('night')
    expect(dayPart(at(6, 21, 5))).toBe('morning')
  })
})
