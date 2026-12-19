import { describe, expect, it } from 'vitest'
import { clubGarden, gardenLook, gardenNews, gardenPlotAt, GARDEN_FULL, GARDEN_PLOTS, shopGarden } from './garden'

const sum = (a: number[]) => a.reduce((s, n) => s + n, 0)

describe('shopGarden', () => {
  it('starts with one flower in bloom and a sprout next to it', () => {
    expect(shopGarden(0)).toEqual([3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  })
  it('grows somewhere on every recorded day: a bud one day, a bloom and the next sprout the day after', () => {
    for (let d = 0; d < 21; d++) expect(sum(shopGarden(d + 1)) - sum(shopGarden(d))).toBe(d % 2 === 0 ? 1 : 2)
    // 最後の日は、最後のマスが咲くだけ（次の芽を出すマスはもう無い）
    expect(sum(shopGarden(22)) - sum(shopGarden(21))).toBe(1)
    expect(shopGarden(1)).toEqual([3, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(shopGarden(2)).toEqual([3, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(shopGarden(2).filter((s) => s === GARDEN_FULL).length).toBe(2)
    expect(shopGarden(4).filter((s) => s === GARDEN_FULL).length).toBe(3)
  })
  it('is full after 22 recorded days and stays full', () => {
    expect(gardenLook(shopGarden(21))).toBe('growing')
    expect(gardenLook(shopGarden(22))).toBe('full')
    expect(shopGarden(500)).toEqual(shopGarden(22))
  })
  it('never shrinks, and survives odd numbers', () => {
    for (let d = 0; d < 30; d++) shopGarden(d + 1).forEach((s, i) => expect(s).toBeGreaterThanOrEqual(shopGarden(d)[i]))
    expect(shopGarden(-4)).toEqual(shopGarden(0))
    expect(shopGarden(NaN)).toEqual(shopGarden(0))
    expect(shopGarden(3.9)).toEqual(shopGarden(3))
  })
})

describe('clubGarden', () => {
  it('before the first stamp there is only a sprout waiting', () => {
    expect(clubGarden(0)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(gardenLook(clubGarden(0))).toBe('bare')
  })
  it('every stamp brings one plot into bloom, with the next sprout beside it', () => {
    expect(clubGarden(1)).toEqual([3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(clubGarden(5)).toEqual([3, 3, 3, 3, 3, 1, 0, 0, 0, 0, 0, 0])
    for (let n = 0; n <= GARDEN_PLOTS; n++) expect(clubGarden(n).filter((s) => s === GARDEN_FULL).length).toBe(n)
  })
  it('twelve stamps fill the bed, and more keep it full', () => {
    expect(gardenLook(clubGarden(11))).toBe('growing')
    expect(gardenLook(clubGarden(12))).toBe('full')
    expect(clubGarden(40)).toEqual(clubGarden(12))
    expect(clubGarden(-2)).toEqual(clubGarden(0))
  })
})

describe('gardenPlotAt', () => {
  it('fills from the right column to the left, the flower in front before the vegetable behind it', () => {
    expect(gardenPlotAt(0)).toEqual({ col: 5, flower: true })
    expect(gardenPlotAt(1)).toEqual({ col: 5, flower: false })
    expect(gardenPlotAt(2)).toEqual({ col: 4, flower: true })
    expect(gardenPlotAt(11)).toEqual({ col: 0, flower: false })
  })
  it('gives every plot its own place', () => {
    const seen = new Set(Array.from({ length: GARDEN_PLOTS }, (_, i) => { const p = gardenPlotAt(i); return `${p.col}:${p.flower}` }))
    expect(seen.size).toBe(GARDEN_PLOTS)
  })
})

describe('gardenNews', () => {
  it('is nothing when nothing grew (or the bed is behind what was seen)', () => {
    expect(gardenNews(shopGarden(4), shopGarden(4))).toBeNull()
    expect(gardenNews(shopGarden(6), shopGarden(2))).toBeNull()
  })
  it('tells a flower from a vegetable from a bud', () => {
    // 1 日目: 野菜の芽が若い葉に（まだ何も咲ききっていない）
    expect(gardenNews(shopGarden(0), shopGarden(1))).toBe('grow')
    // 2 日目: 野菜が育ちきって、次の花の芽が出る
    expect(gardenNews(shopGarden(1), shopGarden(2))).toBe('veg')
    // 4 日目: 2 つ目の花が咲く
    expect(gardenNews(shopGarden(3), shopGarden(4))).toBe('flower')
    // 何日ぶんかまとめて: 花が咲いていれば、花の話
    expect(gardenNews(shopGarden(0), shopGarden(9))).toBe('flower')
    expect(gardenNews(clubGarden(0), clubGarden(1))).toBe('flower')
    expect(gardenNews(clubGarden(1), clubGarden(2))).toBe('veg')
  })
  it('says so when the last plot comes into bloom', () => {
    expect(gardenNews(shopGarden(21), shopGarden(22))).toBe('full')
    expect(gardenNews(clubGarden(11), clubGarden(12))).toBe('full')
    expect(gardenNews(clubGarden(12), clubGarden(13))).toBeNull()
  })
  it('treats a bed never seen before as bare soil', () => {
    expect(gardenNews([], clubGarden(1))).toBe('flower')
  })
})
