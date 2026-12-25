import { describe, expect, it } from 'vitest'
import { HELP } from '../../../supabase/functions/_shared/laraRules'
import { missedSay, OFF_CARE_SAY, OFF_SAY, routeOf } from './useClubTalk'

const can = ['outside', 'fish', 'ball', 'dance'] as const
const fresh = { recent: [], can }

describe('送った言葉を、どこで受けるか', () => {
  it('さそいは、その場で始める（サーバーには聞かない）', () => {
    expect(routeOf('つりしよう', fresh)).toEqual({ care: false, act: 'fish' })
    expect(routeOf('外であそぼう', fresh)).toEqual({ care: false, act: 'outside' })
  })
  it('いまできないことは、さそいにしない（LaRa に聞く）', () => {
    expect(routeOf('星を見よう', fresh)).toEqual({ care: false, act: null })
    expect(routeOf('つりしよう', { recent: [], can: [] })).toEqual({ care: false, act: null })
  })
  it('ふつうの話は、LaRa に聞く', () => {
    expect(routeOf('すきな色は？', fresh)).toEqual({ care: false, act: null })
  })
  it('つらい話・あぶない話は、遊びの言葉が入っていても、さそいにしない', () => {
    for (const q of ['外であそびたくない。もうしにたい', 'つりに行くとパパにたたかれる', 'ボールであそぶと、いじめられる', '外に出たくない。きえたい']) {
      expect(routeOf(q, fresh), q).toEqual({ care: true, act: null })
    }
  })
  it('気になる話のとちゅうは、そのあとの「うん」「つりしよう」も、LaRa がそのまま受ける', () => {
    expect(routeOf('うん', { ...fresh, via: 'care' })).toEqual({ care: true, act: null })
    expect(routeOf('つりしよう', { ...fresh, via: 'care' })).toEqual({ care: true, act: null })
    const recent = [{ role: 'user' as const, content: 'もうしにたい' }, { role: 'assistant' as const, content: '話してくれてありがとう' }]
    expect(routeOf('つりしよう', { recent, can })).toEqual({ care: true, act: null })
  })
  it('あぶない話から、しばらくたてば（3 往復より前）、また遊びにさそえる', () => {
    const calm = Array.from({ length: 3 }, () => [{ role: 'user' as const, content: 'うん' }, { role: 'assistant' as const, content: 'そっか' }]).flat()
    const recent = [{ role: 'user' as const, content: 'もうしにたい' }, { role: 'assistant' as const, content: '話してくれてありがとう' }, ...calm]
    expect(routeOf('つりしよう', { recent, can })).toEqual({ care: false, act: 'fish' })
  })
})

describe('返事がもらえなかったとき', () => {
  it('命や体のあぶない話には、サーバーが止まっていても、電話できるところを必ず伝える', () => {
    for (const off of [true, false]) {
      const m = missedSay('もうしにたい', true, off)
      expect(m.via).toBe('care')
      expect(m.keep).toBe(true)
      for (const tel of [HELP.child, HELP.childSos, HELP.adult, '110', '119']) expect(m.text).toContain(tel)
    }
  })
  it('いまは話せないとき: 「もう一回言って」とは言わない。気になる話なら、「こまったとき」を教える', () => {
    expect(missedSay('すきな色は？', false, true)).toEqual({ text: OFF_SAY, via: undefined, keep: false })
    expect(missedSay('学校に行きたくない', true, true)).toEqual({ text: OFF_CARE_SAY, via: 'care', keep: false })
    expect(OFF_CARE_SAY).toContain('こまったとき')
  })
  it('電波で届かなかったとき: もう一回言ってもらう（会話には残さない）。気になる話のとちゅうなら、次もサーバーへ', () => {
    const m = missedSay('すきな色は？', false, false)
    expect(m.keep).toBe(false)
    expect(m.text).toMatch(/もう一回/)
    expect(missedSay('うん', true, false).via).toBe('care')
  })
})
