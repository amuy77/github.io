import { describe, expect, it } from 'vitest'
import { monthOver } from '../../../supabase/functions/_shared/laraClub'
import { talkMonthOf, talkMonthSay } from './talkMonth'

describe('お客さんが LaRa と話した分（今月）', () => {
  it('まだだれも話していない', () => {
    const m = talkMonthOf({ usd: 0, replies: 0, people: 0 })!
    expect(m).toEqual({ yen: 0, replies: 0, people: 0, state: 'ok' })
    expect(talkMonthSay(m)).toEqual({ value: '約 0 円', sub: '今月は、まだだれも話していないよ。上限は 5,000 円' })
  })
  it('ふつうの月: お金・人数・回数（数字で届いても、文字で届いても）', () => {
    for (const usd of [0.03012, '0.03012']) {
      const m = talkMonthOf({ usd, replies: 4, people: 2 })!
      expect(m).toEqual({ yen: 5, replies: 4, people: 2, state: 'ok' })
      expect(talkMonthSay(m)).toEqual({ value: '約 5 円', sub: '今月は 2 人と、4 回。上限は 5,000 円' })
    }
  })
  it('上限（5,000 円）の 8 割から「もうすぐ」、こえたら「こえた」。サーバーが止める所と、同じ', () => {
    expect(talkMonthOf({ usd: 26.6, replies: 900, people: 40 })!.state).toBe('ok')      // 3,990 円
    expect(talkMonthOf({ usd: 26.67, replies: 900, people: 40 })!.state).toBe('near')   // 4,000 円
    expect(talkMonthOf({ usd: 33.3, replies: 900, people: 40 })!.state).toBe('near')    // 4,995 円
    for (const usd of [33.3, 33.33, 33.34, 40]) expect(talkMonthOf({ usd, replies: 1, people: 1 })!.state === 'over', String(usd)).toBe(monthOver({ month_usd: usd }))
    expect(talkMonthSay(talkMonthOf({ usd: 28, replies: 900, people: 40 })!).sub).toContain('もうすぐ今月の上限（5,000 円）')
    const over = talkMonthSay(talkMonthOf({ usd: 40, replies: 1200, people: 55 })!)
    expect(over.value).toBe('約 6,000 円')
    // 止めないものを、言っておく
    expect(over.sub).toContain('こまった話への返事は、止めていないよ')
  })
  it('形がちがう返事は、出さない', () => {
    for (const v of [null, undefined, 'x', 3, {}, { usd: 'たくさん', replies: 1, people: 1 }, { usd: -1, replies: 1, people: 1 }, { usd: 1, replies: 1 }]) expect(talkMonthOf(v), JSON.stringify(v)).toBeNull()
  })
})
