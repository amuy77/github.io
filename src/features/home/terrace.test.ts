// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { CLUB_TERRACE_AT, SHOP_TERRACE_AT, TERRACE_ITEMS, clubTerrace, readTerraceSeen, shopTerrace, terraceNews, terraceStep, writeTerraceSeen, type TerraceMoment } from './terrace'
import { GARDEN_PLOTS, clubGarden, shopGarden } from './garden'
import { WORLD_DECOR_AT } from '@/club/world'

describe('テラスの家具が増える', () => {
  beforeEach(() => localStorage.clear())

  it('starts as it is today (nothing new), and one piece arrives at each step — in order, never more than five', () => {
    expect(shopTerrace(0)).toBe(0)
    expect(clubTerrace(0)).toBe(0)
    expect(SHOP_TERRACE_AT).toHaveLength(TERRACE_ITEMS.length)
    expect(CLUB_TERRACE_AT).toHaveLength(TERRACE_ITEMS.length)
    SHOP_TERRACE_AT.forEach((at, i) => { expect(shopTerrace(at - 1)).toBe(i); expect(shopTerrace(at)).toBe(i + 1) })
    CLUB_TERRACE_AT.forEach((at, i) => { expect(clubTerrace(at - 1)).toBe(i); expect(clubTerrace(at)).toBe(i + 1) })
    expect(shopTerrace(9999)).toBe(5)
    expect(clubTerrace(9999)).toBe(5)
  })

  it('never shrinks as the count goes up, and odd numbers are treated as nothing', () => {
    let prev = 0
    for (let d = 0; d <= 80; d++) { const n = shopTerrace(d); expect(n).toBeGreaterThanOrEqual(prev); prev = n }
    prev = 0
    for (let s = 0; s <= 40; s++) { const n = clubTerrace(s); expect(n).toBeGreaterThanOrEqual(prev); prev = n }
    expect(shopTerrace(-3)).toBe(0)
    expect(shopTerrace(Number.NaN)).toBe(0)
    expect(clubTerrace(2.9)).toBe(1)
  })

  it('the steps are spread out: the first comes early, the last after the flowerbed is full, and no two arrive together', () => {
    for (const at of [SHOP_TERRACE_AT, CLUB_TERRACE_AT]) for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1])
    // はじめのひとつは、1 週間 / 2 回目の来店までに
    expect(SHOP_TERRACE_AT[0]).toBeLessThanOrEqual(7)
    expect(CLUB_TERRACE_AT[0]).toBeLessThanOrEqual(2)
    // 花壇がいっぱいになったあとにも、届くものが残っている
    const full = (g: (n: number) => number[]) => { for (let n = 0; n < 99; n++) if (g(n).every((s) => s >= 3)) return n; return 99 }
    expect(shopGarden(0)).toHaveLength(GARDEN_PLOTS)
    expect(SHOP_TERRACE_AT.filter((at) => at > full(shopGarden)).length).toBeGreaterThanOrEqual(2)
    expect(CLUB_TERRACE_AT.filter((at) => at > full(clubGarden)).length).toBeGreaterThanOrEqual(2)
    // お客さん側: お店の中の飾りが増える日（3・10・20 個）とは重ねない（1 回の来店で、うれしいことはひとつずつ）
    for (const at of CLUB_TERRACE_AT) expect(WORLD_DECOR_AT as readonly number[]).not.toContain(at)
  })

  it('news: what arrived since last time, in order (nothing when it did not grow)', () => {
    expect(terraceNews(0, 0)).toEqual([])
    expect(terraceNews(0, 1)).toEqual(['lantern'])
    expect(terraceNews(1, 2)).toEqual(['plant'])
    expect(terraceNews(2, 5)).toEqual(['bench', 'table', 'hammock'])
    expect(terraceNews(3, 3)).toEqual([])
    expect(terraceNews(4, 2)).toEqual([])
    expect(terraceNews(0, 99)).toEqual([...TERRACE_ITEMS])
  })

  it('remembers what was seen on this device (and survives a broken value)', () => {
    expect(readTerraceSeen('t.seen')).toBeNull()
    writeTerraceSeen('t.seen', 3)
    expect(readTerraceSeen('t.seen')).toBe(3)
    writeTerraceSeen('t.seen', 42)
    expect(readTerraceSeen('t.seen')).toBe(5)
    localStorage.setItem('t.seen', 'こわれた')
    expect(readTerraceSeen('t.seen')).toBeNull()
  })

  it('shows a new piece where it can be seen: at once inside if it is on screen, a hint if not, and outside only after LaRa has walked there', () => {
    const at = (over: Partial<TerraceMoment>): TerraceMoment => ({ area: 'inside', inView: false, quiet: true, led: false, arrived: true, near: false, canHint: true, ...over })
    // お店の中: 見えていれば見せる。見えていなければ、1 日 1 回だけ教える（出さない）
    expect(terraceStep(at({ inView: true }))).toBe('show')
    expect(terraceStep(at({}))).toBe('hint')
    expect(terraceStep(at({ canHint: false }))).toBe('wait')
    // LaRa の手があいていない間（吹き出し・話している・寝ている）は、見せも教えもしない
    expect(terraceStep(at({ inView: true, quiet: false }))).toBe('wait')
    expect(terraceStep(at({ quiet: false }))).toBe('wait')
    // 出入りの途中は待つ（カメラが動いていて、たまたま画面に入っても出さない）
    for (const area of ['going-out', 'going-in'] as const) for (const inView of [true, false]) expect(terraceStep(at({ area, inView }))).toBe('wait')
    // 外: たまたま画面に入っていても、先に LaRa に歩いてもらう。吹き出しが出ていても、歩きはじめる
    for (const inView of [true, false]) for (const quiet of [true, false]) expect(terraceStep(at({ area: 'outside', inView, quiet }))).toBe('lead')
    // 歩いている間は待つ。着いたら（家具のそばにいる）見せる
    expect(terraceStep(at({ area: 'outside', led: true, arrived: false, inView: true }))).toBe('wait')
    expect(terraceStep(at({ area: 'outside', led: true, near: true }))).toBe('show')
    expect(terraceStep(at({ area: 'outside', led: true, near: true, quiet: false }))).toBe('wait')
    // 途中で別の場所へ呼ばれた: 着いた所から家具が見えていれば見せる。見えなければ、もう一度歩いてもらう
    expect(terraceStep(at({ area: 'outside', led: true, inView: true }))).toBe('show')
    expect(terraceStep(at({ area: 'outside', led: true }))).toBe('again')
    // 外では「届いたよ」は言わない（案内するので）
    for (const led of [true, false]) for (const arrived of [true, false]) expect(terraceStep(at({ area: 'outside', led, arrived }))).not.toBe('hint')
  })
})
