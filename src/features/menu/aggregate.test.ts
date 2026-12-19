import { describe, expect, it } from 'vitest'
import { genreShares, grossProfit, lastWeekCompare, notServedRecently, prepForecast, recipeFrequency, salesSummary, soldOn, rainEffect, weatherAverages, weekdayAverages } from './aggregate'
import type { MenuLogWithItems } from './api'
import type { GenreRow, RecipeRow } from '@/lib/supabase/database.types'
import { addDays, today } from '@/lib/dates'

const genre = (id: string, name: string): GenreRow => ({ id, user_id: 'u', name, color: 'brick', emoji: '', sort_order: 1, created_at: '', updated_at: '' } as GenreRow)
const recipe = (id: string, genre_id: string | null, purpose: RecipeRow['purpose'] = 'menu'): RecipeRow => ({ id, title: id, genre_id, status: 'published', purpose, ingredients: [], steps: [] } as unknown as RecipeRow)
const log = (date: string, items: [string, number | null][]): MenuLogWithItems => ({ id: date, user_id: 'u', log_date: date, note: '', created_at: '', updated_at: '', menu_log_items: items.map(([recipe_id, sold_count]) => ({ id: `${date}-${recipe_id}`, user_id: 'u', menu_log_id: date, recipe_id, sold_count, created_at: '' })) } as unknown as MenuLogWithItems)

const G = [genre('g1', 'サンド'), genre('g2', 'コーヒー')]
const R = [recipe('blt', 'g1'), recipe('egg', 'g1'), recipe('drip', 'g2'), recipe('old', 'g1'), recipe('ref', 'g1', 'reference')]
const t = today()
const L = [log(t, [['blt', 8], ['drip', 20]]), log(addDays(t, -1), [['blt', 10], ['egg', null]]), log(addDays(t, -30), [['old', 1]])]

describe('aggregate', () => {
  it('genreShares はジャンルごとの割合（合計 1、多い順）', () => {
    const s = genreShares(L, R, G)
    expect(s.map((x) => x.key)).toEqual(['g1', 'g2'])
    expect(s.reduce((a, b) => a + b.share, 0)).toBeCloseTo(1)
    expect(s[0].count).toBe(4)
  })
  it('知らないジャンルは「ジャンルなし」にまとめる', () => {
    const s = genreShares([log(t, [['x', null]])], [recipe('x', 'nope')], G)
    expect(s).toEqual([expect.objectContaining({ key: 'none', count: 1 })])
  })
  it('recipeFrequency は売数の多い順、売数が無ければ日数順', () => {
    const f = recipeFrequency(L, R)
    expect(f[0].recipe.id).toBe('drip')
    expect(f.find((x) => x.recipe.id === 'blt')).toMatchObject({ days: 2, sold: 18, lastServed: t })
    expect(f.find((x) => x.recipe.id === 'egg')).toMatchObject({ days: 1, sold: null })
  })
  it('notServedRecently はお店のメニューで、しばらく出していないものだけ', () => {
    const n = notServedRecently(L, R)
    expect(n.map((x) => x.recipe.id)).toEqual(['old'])
    expect(n[0].daysSince).toBe(30)
    // 一度も出していないお店のメニューは先頭に来る
    const n2 = notServedRecently(L, [...R, recipe('never', 'g1')])
    expect(n2[0].recipe.id).toBe('never')
    expect(n2[0].daysSince).toBeNull()
  })
  it('notServedRecently は同じ料理の版を 1 品として数える', () => {
    const v1 = { ...recipe('blt1', 'g1'), created_at: '2026-01-01' } as RecipeRow
    const v2 = { ...recipe('blt2', 'g1'), family_id: 'blt1', is_main: true, created_at: '2026-02-01' } as RecipeRow
    // 新しい版（blt2）だけ出していても、古い版（blt1）を「まだ一度も」と言わない
    const n = notServedRecently([log(t, [['blt2', 3]])], [v1, v2])
    expect(n).toEqual([])
    // しばらく出していなければ、代表の版で 1 回だけ出る
    const m = notServedRecently([log(addDays(t, -20), [['blt1', 1]])], [v1, v2])
    expect(m.map((x) => x.recipe.id)).toEqual(['blt2'])
    expect(m[0].daysSince).toBe(20)
  })
})

describe('sales and forecasts', () => {
  const priced = (id: string, price: number | null, extra: Partial<RecipeRow> = {}) => ({ ...recipe(id, 'g1'), price, family_id: null, is_main: false, created_at: '2026-01-01', ...extra } as RecipeRow)
  it('salesSummary multiplies sold by price and lists items without a price', () => {
    const rs = [priced('blt', 900), priced('egg', null), priced('drip', 500)]
    const s = salesSummary([log('2026-09-28', [['blt', 3], ['egg', 2], ['drip', null]]), log('2026-09-29', [['blt', 1]])], rs)
    expect(s.total).toBe(3600)
    expect(s.items).toBe(4)
    // 価格の無い egg の 2 個も、売れた数には入れる（正直に「6 個のうち 4 個ぶん」と言えるように）
    expect(s.soldAll).toBe(6)
    expect(s.days).toBe(2)
    expect(s.missingPrice.map((r) => r.id)).toEqual(['egg'])
  })
  it('soldOn sums the day, and is null when no counts were recorded', () => {
    const logs = [log('2026-09-28', [['a', 4], ['b', null]]), log('2026-09-29', [['a', null]])]
    expect(soldOn(logs, '2026-09-28')).toBe(4)
    expect(soldOn(logs, '2026-09-29')).toBeNull()
    expect(soldOn(logs, '2026-09-30')).toBeNull()
  })
  it('lastWeekCompare compares the latest counted day with the same weekday a week before', () => {
    const logs = [log('2026-09-21', [['a', 6]]), log('2026-09-28', [['a', 4], ['b', 5]]), log('2026-09-29', [['a', null]])]
    // 9/29 は数を記録していないので、直近の 9/28（月）と 9/21（月）をくらべる
    expect(lastWeekCompare(logs, '2026-09-29')).toEqual({ date: '2026-09-28', sold: 9, prevDate: '2026-09-21', prevSold: 6 })
    expect(lastWeekCompare(logs, '2026-09-28')).toMatchObject({ sold: 9, prevSold: 6 })
    // 先週の同じ曜日に記録が無ければ、くらべない
    expect(lastWeekCompare(logs, '2026-09-21')).toBeNull()
    expect(lastWeekCompare([], '2026-09-28')).toBeNull()
    // 未来の日は見ない
    expect(lastWeekCompare(logs, '2026-09-20')).toBeNull()
  })
  it('salesSummary uses the current version\'s price for days recorded with an older version', () => {
    const rs = [priced('v1', null), priced('v2', 1000, { family_id: 'v1', is_main: true } as Partial<RecipeRow>)]
    expect(salesSummary([log('2026-09-28', [['v1', 2]])], rs).total).toBe(2000)
  })
  it('weekdayAverages averages sold per day by weekday (Monday first)', () => {
    // 2026-09-28 と 10-05 は月曜、09-29 は火曜
    const w = weekdayAverages([log('2026-09-28', [['a', 4], ['b', 2]]), log('2026-10-05', [['a', 2]]), log('2026-09-29', [['a', null]])])
    expect(w[0]).toEqual({ day: '月', days: 2, avgSold: 4 })
    expect(w[1].avgSold).toBeNull()
  })
  it('weatherAverages averages sold per day by sky, only for days with both a sold count and weather', () => {
    const sky: Record<string, 'clear' | 'cloudy' | 'rain' | 'snow'> = { '2026-09-28': 'clear', '2026-09-29': 'rain', '2026-09-30': 'clear', '2026-10-01': 'rain' }
    const logs = [log('2026-09-28', [['a', 10]]), log('2026-09-29', [['a', 4], ['b', 2]]), log('2026-09-30', [['a', 20]]), log('2026-10-01', [['a', null]]), log('2026-10-02', [['a', 9]])]
    // 10-01 は売数なし、10-02 は天気なし → どちらも数えない
    expect(weatherAverages(logs, (d) => sky[d])).toEqual([{ sky: 'clear', days: 2, avgSold: 15 }, { sky: 'rain', days: 1, avgSold: 6 }])
    expect(weatherAverages([], () => 'clear')).toEqual([])
  })
  it('rainEffect compares wet days with dry days only once both have enough days', () => {
    expect(rainEffect([{ sky: 'clear', days: 5, avgSold: 20 }, { sky: 'rain', days: 2, avgSold: 10 }])).toBeNull()
    const e = rainEffect([{ sky: 'clear', days: 4, avgSold: 22 }, { sky: 'cloudy', days: 2, avgSold: 16 }, { sky: 'rain', days: 2, avgSold: 12 }, { sky: 'snow', days: 1, avgSold: 6 }])
    // 降らない日: (22×4 + 16×2) / 6 = 20、降る日: (12×2 + 6) / 3 = 10
    expect(e).toEqual({ ratio: 0.5, wetDays: 3, dryDays: 6 })
    expect(rainEffect([{ sky: 'clear', days: 3, avgSold: 0 }, { sky: 'rain', days: 3, avgSold: 0 }])).toBeNull()
  })
  it('prepForecast uses the same weekday and puts versions of a dish together', () => {
    const rs = [priced('v1', 900), priced('v2', 900, { family_id: 'v1', is_main: true, title: 'BLT' } as Partial<RecipeRow>), priced('egg', 500)]
    const logs = [log('2026-09-21', [['v1', 6], ['egg', 1]]), log('2026-09-28', [['v2', 4]]), log('2026-09-29', [['egg', 99]])]
    const f = prepForecast(logs, rs, '2026-10-05')
    expect(f[0]).toMatchObject({ avg: 5, samples: 2 })
    expect(f[0].recipe.id).toBe('v2')
    expect(f[1]).toMatchObject({ avg: 0.5 })
    expect(prepForecast(logs, rs, '2026-10-07')).toEqual([])
  })
})

describe('grossProfit', () => {
  const r = (id: string, price: number | null) => ({ ...recipe(id, 'g1'), price, family_id: null, is_main: false, created_at: '2026-01-01' } as RecipeRow)
  it('counts only dishes with a price and a fully known cost', () => {
    const rs = [r('a', 1000), r('b', 500), r('c', null)]
    const costs: Record<string, number | null> = { a: 300, b: null, c: 100 }
    const g = grossProfit([log('2026-09-28', [['a', 2], ['b', 5], ['c', 3]])], rs, (x) => costs[x.id])
    expect(g).toEqual({ profit: 1400, sales: 2000, items: 2 })
  })
})
