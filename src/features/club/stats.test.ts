import { describe, expect, it } from 'vitest'
import { bandCounts, HOUR_BANDS, SAY_FROM, statsFindings, statsOf, statsSay, type ClubStats } from './stats'

const hours = (at: Record<number, number>) => Array.from({ length: 24 }, (_, h) => at[h] ?? 0)
const raw = (over: Record<string, unknown> = {}) => ({
  min: 5, days: { recent: 30, week: 84, again: 90, ate: 90 }, families: 12, joined: 3,
  recent: { visits: 20, families: 9 }, before: { visits: 14, families: 8 },
  weekday: [1, 0, 2, 1, 3, 9, 4], hours: hours({ 10: 2, 12: 3, 14: 6, 15: 5, 18: 4 }),
  again: { families: 10, twice: 6 }, ate_families: 8, sections: [{ section: 'sweets', families: 7 }, { section: 'drink', families: 5 }], ...over,
})
const stats = (over: Record<string, unknown> = {}) => statsOf(raw(over)) as ClubStats

describe('お客さんのようす: データベースの返事を読む', () => {
  it('数だけを、そのまま受け取る', () => {
    const s = stats()
    expect(s.families).toBe(12)
    expect(s.recent).toEqual({ visits: 20, families: 9 })
    expect(s.weekday).toHaveLength(7)
    expect(s.hours).toHaveLength(24)
    expect(s.sections).toEqual([{ section: 'sweets', label: 'スイーツ', families: 7 }, { section: 'drink', label: 'ドリンク', families: 5 }])
  })
  it('形がちがえば、何も出さない', () => {
    expect(statsOf(null)).toBeNull()
    expect(statsOf({})).toBeNull()
    expect(statsOf(raw({ weekday: [1, 2, 3] }))).toBeNull()
    expect(statsOf(raw({ hours: 'x' }))).toBeNull()
    expect(statsOf(raw({ recent: { visits: -1, families: 0 } }))).toBeNull()
    expect(statsOf(raw({ families: null }))).toBeNull()
  })
  it('少なすぎる分け方・知らない分け方は、ここでも落とす', () => {
    const s = stats({ ate_families: 4, sections: [{ section: 'sweets', families: 4 }, { section: 'だれかの名前', families: 9 }, { section: 'drink', families: 5 }] })
    expect(s.ateFamilies).toBe(0)
    expect(s.sections).toEqual([{ section: 'drink', label: 'ドリンク', families: 5 }])
  })
})

describe('お客さんのようす: 時間のまとまり', () => {
  it('24 時間を、朝・昼・午後・夕方に分ける（もれも、重なりも無い）', () => {
    expect(HOUR_BANDS[0].from).toBe(0)
    expect(HOUR_BANDS[HOUR_BANDS.length - 1].to).toBe(24)
    HOUR_BANDS.slice(1).forEach((b, i) => expect(b.from).toBe(HOUR_BANDS[i].to))
    expect(bandCounts(hours({ 10: 2, 11: 1, 13: 3, 14: 6, 16: 5, 17: 4, 23: 1 }))).toEqual([2, 4, 11, 5])
  })
})

describe('お客さんのようす: LaRa が気づいたこと', () => {
  it('数から言えることを、短く言う', () => {
    expect(statsFindings(stats())).toEqual([
      'さいきん 30 日の来店は、20 回。その前の 30 日より、6 回多いよ。',
      'いちばん多いのは、土曜日だよ。',
      '時間は、午後（14〜17 時）が多いよ。',
      'さいきん 90 日に来た 10 家族のうち、6 家族が、また来てくれたよ。',
      '「食べたよ」は、スイーツを押した家族が多いよ。',
    ])
  })
  it('へったときも、同じときも、そのまま言う（せめない）', () => {
    expect(statsFindings(stats({ recent: { visits: 10, families: 5 } }))[0]).toBe('さいきん 30 日の来店は、10 回。その前の 30 日より、4 回少ないよ。')
    expect(statsFindings(stats({ recent: { visits: 14, families: 5 } }))[0]).toBe('さいきん 30 日の来店は、14 回。その前の 30 日と、同じだよ。')
    expect(statsFindings(stats({ before: { visits: 0, families: 0 } }))[0]).toBe('さいきん 30 日の来店は、20 回だよ。')
  })
  it('並んだら 2 つまで言う。3 つより多く並んだら、言わない', () => {
    expect(statsFindings(stats({ weekday: [0, 0, 0, 0, 0, 5, 5] }))).toContain('いちばん多いのは、土曜日と日曜日だよ。')
    expect(statsFindings(stats({ weekday: [3, 3, 3, 0, 0, 0, 0] })).some((f) => f.includes('曜日'))).toBe(false)
  })
  it('少ないうちは、たまたまを決まりのように言わない', () => {
    const few = stats({ recent: { visits: 2, families: 2 }, before: { visits: 0, families: 0 }, weekday: [0, 0, 0, 0, 0, 2, 0], hours: hours({ 14: 2 }), again: { families: 2, twice: 1 }, ate_families: 0, sections: [] })
    expect(SAY_FROM).toBe(5)
    expect(statsFindings(few)).toEqual(['さいきん 30 日の来店は、2 回だよ。'])
  })
  it('何も無ければ、何も言わない', () => {
    const none = stats({ families: 0, joined: 0, recent: { visits: 0, families: 0 }, before: { visits: 0, families: 0 }, weekday: [0, 0, 0, 0, 0, 0, 0], hours: hours({}), again: { families: 0, twice: 0 }, ate_families: 0, sections: [] })
    expect(statsFindings(none)).toEqual([])
    expect(statsSay(none)).toBe('まだ、会員さんがいないよ。来てくれたら、ここに数がたまっていくよ。')
    expect(statsSay({ ...none, families: 3 })).toBe('まだ、数えるものがないよ。会員証を読むと、ここにたまっていくよ。')
  })
  it('言葉に、人の名前や「AI」を入れない', () => {
    expect(statsSay(stats())).toBe('ここに出るのは、数だけだよ。だれが来たか・だれが食べたかは、出ないよ。')
    for (const f of statsFindings(stats())) expect(f).not.toMatch(/AI|さん/)
  })
})
