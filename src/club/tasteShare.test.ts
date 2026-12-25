import { describe, expect, it } from 'vitest'
import { shareOf, SHARE_NOTE, SHARED_SEES } from './tasteShare'
import { SHOP_SEES } from './menuBook'
import { tasteLine, tasteOf, TASTE_TOP } from '@/features/club/taste'

describe('「お店の人に教える」の印', () => {
  it('はじめは、だれの分も教えていない', () => {
    expect(shareOf([], 'me')).toEqual({ me: false, kids: [] })
  })
  it('自分の分と、子どもの分を、分けて読む', () => {
    expect(shareOf([{ kid_id: null, user_id: 'me' }, { kid_id: 'k1', user_id: 'me' }, { kid_id: 'k2', user_id: 'papa' }], 'me')).toEqual({ me: true, kids: ['k1', 'k2'] })
  })
  it('家族のほかの大人の分は、自分の分に数えない', () => {
    expect(shareOf([{ kid_id: null, user_id: 'papa' }], 'me')).toEqual({ me: false, kids: [] })
  })
  it('言葉は、見える範囲を正しく言う（3 つ・読んでもらった日・日付や回数は見えない・やめられる・子どもの分はおうちの人）', () => {
    expect(SHARE_NOTE).toContain('会員証を読んでもらった日に、よく食べる 3 つが、お店の人に見えるよ')
    expect(SHARE_NOTE).toContain('日付や回数は見えないよ')
    expect(SHARE_NOTE).toContain('いつでもオフにできるよ')
    expect(SHARE_NOTE).toContain('子どもの分は、おうちの人が決めてね')
    // オンのときは、「だれが食べたかは、とどかない」とは言わない
    expect(SHARED_SEES).not.toContain('とどかない')
    expect(SHOP_SEES).toContain('だれが食べたかは、とどかないよ')
  })
})

describe('お店の画面の「よく食べるもの」', () => {
  it('選んでいない・今日読んでいない・形がちがうときは、何も出さない', () => {
    expect(tasteOf(null)).toBeNull()
    expect(tasteOf('x')).toBeNull()
    expect(tasteOf({ ok: false, reason: 'not_today' })).toBeNull()
    expect(tasteOf({ ok: true, me: null, kids: [] })).toBeNull()
    expect(tasteOf({ ok: true, me: [], kids: [{ name: 'そら', top: [] }] })).toBeNull()
  })
  it('本人の分と、選ばれた子の分を、名前だけで受け取る', () => {
    expect(tasteOf({ ok: true, me: ['プリン', 'ココア'], kids: [{ name: 'そら', top: ['クッキー'] }] })).toEqual({ me: ['プリン', 'ココア'], kids: [{ name: 'そら', top: ['クッキー'] }] })
    expect(tasteOf({ ok: true, me: null, kids: [{ name: 'そら', top: ['クッキー'] }] })).toEqual({ me: [], kids: [{ name: 'そら', top: ['クッキー'] }] })
  })
  it('3 つより多く来ても、3 つまで。名前でないものは捨てる', () => {
    const t = tasteOf({ ok: true, me: ['a', 'b', 3, '', 'c', 'd', 'e'], kids: [{ name: '', top: ['x'] }, { top: ['x'] }] })
    expect(t).toEqual({ me: ['a', 'b', 'c'], kids: [] })
    expect(TASTE_TOP).toBe(3)
  })
  it('1 行にするときは「・」でつなぐ', () => {
    expect(tasteLine(['プリン', 'ココア', 'クッキー'])).toBe('プリン・ココア・クッキー')
  })
})
