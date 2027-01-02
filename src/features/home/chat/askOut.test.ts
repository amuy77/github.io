import { beforeEach, describe, expect, it } from 'vitest'
import { answerOf, ASK_GAP, ASK_PER_DAY, ASK_REST, mayAsk, noteAsk, noteAskNo, pickAsk, readAsk } from './askOut'
import { LARA_ACTS, type LaraAct } from './acts'

const all = Object.keys(LARA_ACTS) as LaraAct[], K = 'lara.test.ask', D = '2026-12-24', T = 1_800_000_000_000
const many = (at: Parameters<typeof pickAsk>[1], can = all) => new Set(Array.from({ length: 200 }, (_, i) => pickAsk(can, at, () => i / 200)))

describe('LaRa のほうからさそう', () => {
  beforeEach(() => {
    const m = new Map<string, string>()
    globalThis.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 }
  })

  it('たまにだけ: 続けてはさそわない・1 日の回数まで・次の日はまた', () => {
    expect(mayAsk(readAsk(K), D, T)).toBe(true)
    let now = T
    for (let i = 0; i < ASK_PER_DAY; i++) {
      expect(mayAsk(readAsk(K), D, now)).toBe(true)
      noteAsk(K, 'fish', D, now)
      expect(mayAsk(readAsk(K), D, now + ASK_GAP - 1)).toBe(false)
      now += ASK_GAP
    }
    expect(mayAsk(readAsk(K), D, now)).toBe(false)
    expect(mayAsk(readAsk(K), '2026-12-25', now)).toBe(true)
  })
  it('「あとでね」と言われたら、しばらくそっとしておく', () => {
    noteAsk(K, 'sky', D, T); noteAskNo(K, T)
    expect(mayAsk(readAsk(K), D, T + ASK_GAP)).toBe(false)
    expect(mayAsk(readAsk(K), D, T + ASK_REST)).toBe(true)
    expect(readAsk(K).last).toBe('sky')
  })
  it('覚えが壊れていても、さそえる', () => {
    localStorage.setItem(K, '{"day":3,"n":"x","last":"money"}')
    expect(readAsk(K)).toEqual({ day: '', n: 0, rest: 0, last: null })
  })

  it('できることの中から、時間と天気に合うことを。前と同じことは続けない', () => {
    expect(many({ hour: 14, wet: false, last: null })).toEqual(new Set(['outside', 'fish', 'sky', 'treasure', 'friend', 'dance', 'ball', 'farm', 'lookout', 'isle', 'hide', 'sweets', 'castle', 'stars', 'tunes', 'kites', 'rolls', 'latte', 'clothes']))
    expect(many({ hour: 14, wet: true, last: null })).toEqual(new Set(['inside', 'friend', 'dance', 'ball', 'sweets', 'latte']))
    const night = many({ hour: 21, wet: false, last: null })
    for (const a of ['outside', 'treasure', 'farm', 'lookout', 'isle', 'hide', 'castle'] as const) expect(night.has(a)).toBe(false)
    expect(night.has('sky')).toBe(true)
    expect(many({ hour: 14, wet: false, last: 'fish' }).has('fish')).toBe(false)
    expect(many({ hour: 14, wet: false, last: null }, ['fish'])).toEqual(new Set(['fish']))
    expect(pickAsk(['fish'], { hour: 14, wet: false, last: 'fish' })).toBeNull()
    expect(pickAsk([], { hour: 14, wet: false, last: null })).toBeNull()
  })

  it('文字での返事: うん・あとでね。ほかの話は、いつもの返事へ', () => {
    for (const q of ['うん', 'うん！', 'いいよー', 'いいね、いこう！', 'OK', 'しよう', '見たい！', 'ぜひ', 'うん、いいよ']) expect(answerOf(q), q).toBe(true)
    for (const q of ['あとでね', 'ううん', '今はいいかな', 'また今度ね', 'ごめん、あとで', 'やめとく']) expect(answerOf(q), q).toBe(false)
    for (const q of ['うーん、どうしようかな', '今日の予定は？', 'つりってなに？', 'いいお店しってる？', 'うんちくを教えて', '見て、この写真']) expect(answerOf(q), q).toBeNull()
  })
})
