// @vitest-environment happy-dom
import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it } from 'vitest'
import { CLUB_CACHE_KEY, forgetKept, SHOP_CACHE_KEY } from './queryCache'

const kept = (keys: string[]) => JSON.stringify({ buster: 'v1', timestamp: 5, clientState: { mutations: [], queries: keys.map((k) => ({ queryKey: [k], queryHash: k, state: { data: `${k} の中身` } })) } })

describe('forgetKept: ログアウトしたら、端末に残した中身も、その場で消す', () => {
  beforeEach(() => localStorage.clear())
  it('お店のアプリ: 全部消える', () => {
    const qc = new QueryClient(); qc.setQueryData(['recipes'], 'x')
    localStorage.setItem(SHOP_CACHE_KEY, kept(['recipes', 'clips']))
    forgetKept(qc, SHOP_CACHE_KEY)
    expect([qc.getQueryCache().getAll().length, localStorage.getItem(SHOP_CACHE_KEY)]).toEqual([0, null])
  })
  it('LaRa Club: 会員証の合言葉のもとは消えて、だれでも見られるメニューだけ残る', () => {
    const qc = new QueryClient(); qc.setQueryData(['club-secret'], 'x'); qc.setQueryData(['public-menu'], 'm')
    localStorage.setItem(CLUB_CACHE_KEY, kept(['club-secret', 'public-menu', 'club-member']))
    forgetKept(qc, CLUB_CACHE_KEY, 'public-menu')
    expect(qc.getQueryCache().getAll().map((q) => q.queryKey[0])).toEqual(['public-menu'])
    expect(JSON.parse(localStorage.getItem(CLUB_CACHE_KEY)!)).toEqual(JSON.parse(kept(['public-menu'])))
  })
  it('こわれた中身でも止まらず、消す', () => {
    localStorage.setItem(CLUB_CACHE_KEY, '{')
    forgetKept(new QueryClient(), CLUB_CACHE_KEY, 'public-menu')
    expect(localStorage.getItem(CLUB_CACHE_KEY)).toBeNull()
  })
})
