// @vitest-environment happy-dom
import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it } from 'vitest'
import { PUBLIC_MENU_KEY } from '@/features/publicMenu/api'
import { PUBLIC_CALENDAR_KEY } from '@/features/shopCalendar/api'
import { CLUB_CACHE_KEY, forgetKept, OPEN_TO_ALL, SHOP_CACHE_KEY } from './queryCache'

const kept = (keys: string[]) => JSON.stringify({ buster: 'v1', timestamp: 5, clientState: { mutations: [], queries: keys.map((k) => ({ queryKey: [k], queryHash: k, state: { data: `${k} の中身` } })) } })

describe('forgetKept: ログアウトしたら、端末に残した中身も、その場で消す', () => {
  beforeEach(() => localStorage.clear())
  it('お店のアプリ: 全部消える', () => {
    const qc = new QueryClient(); qc.setQueryData(['recipes'], 'x')
    localStorage.setItem(SHOP_CACHE_KEY, kept(['recipes', 'clips']))
    forgetKept(qc, SHOP_CACHE_KEY)
    expect([qc.getQueryCache().getAll().length, localStorage.getItem(SHOP_CACHE_KEY)]).toEqual([0, null])
  })
  it('LaRa Club: 会員証の合言葉のもとは消えて、だれでも見られるメニューとカレンダーだけ残る', () => {
    const qc = new QueryClient(); qc.setQueryData(['club-secret'], 'x'); qc.setQueryData(['public-menu'], 'm'); qc.setQueryData(['public-calendar'], 'c')
    localStorage.setItem(CLUB_CACHE_KEY, kept(['club-secret', 'public-menu', 'club-member', 'public-calendar']))
    forgetKept(qc, CLUB_CACHE_KEY, OPEN_TO_ALL)
    expect(qc.getQueryCache().getAll().map((q) => q.queryKey[0])).toEqual(['public-menu', 'public-calendar'])
    expect(JSON.parse(localStorage.getItem(CLUB_CACHE_KEY)!)).toEqual(JSON.parse(kept(['public-menu', 'public-calendar'])))
  })
  it('残すものの名前は、読むときの名前と同じ', () => {
    expect(OPEN_TO_ALL).toEqual([PUBLIC_MENU_KEY[0], PUBLIC_CALENDAR_KEY[0]])
  })
  it('こわれた中身でも止まらず、消す', () => {
    localStorage.setItem(CLUB_CACHE_KEY, '{')
    forgetKept(new QueryClient(), CLUB_CACHE_KEY, OPEN_TO_ALL)
    expect(localStorage.getItem(CLUB_CACHE_KEY)).toBeNull()
  })
})
