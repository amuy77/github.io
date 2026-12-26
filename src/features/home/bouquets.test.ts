// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { BOUQUET_SPOTS, SHOP_BOUQUET_EVERY, SHOP_GARDEN_FULL_AT, bouquetAt, bouquetSpot, clubBouquets, readBouquetSeen, shopBouquets, writeBouquetSeen } from './bouquets'
import { clubGarden, gardenLook, shopGarden } from './garden'
import { SHOP_TERRACE_AT } from './terrace'

describe('花束（花壇がいっぱいになったあと）', () => {
  beforeEach(() => localStorage.clear())

  it('花壇がぜんぶ咲くまでは、ひとつも無い。咲いたあとは、続けた分だけふえる', () => {
    expect(gardenLook(shopGarden(SHOP_GARDEN_FULL_AT - 1))).toBe('growing')
    expect(gardenLook(shopGarden(SHOP_GARDEN_FULL_AT))).toBe('full')
    expect(gardenLook(clubGarden(11))).toBe('growing')
    expect(gardenLook(clubGarden(12))).toBe('full')
    for (let n = 0; n <= 200; n++) {
      if (gardenLook(shopGarden(n)) !== 'full') expect(shopBouquets(n), `${n} 日`).toBe(0)
      if (gardenLook(clubGarden(n)) !== 'full') expect(clubBouquets(n), `${n} 個`).toBe(0)
    }
    expect([22, 24, 25, 27, 28].map(shopBouquets)).toEqual([0, 0, 1, 1, 2])
    expect([12, 13, 14, 30].map(clubBouquets)).toEqual([0, 1, 2, 18])
  })

  it('減らない・終わりが無い。おかしな数は、無いのと同じ', () => {
    let a = 0, b = 0
    for (let n = 0; n <= 400; n++) { expect(shopBouquets(n)).toBeGreaterThanOrEqual(a); expect(clubBouquets(n)).toBeGreaterThanOrEqual(b); a = shopBouquets(n); b = clubBouquets(n) }
    expect(a).toBeGreaterThan(100)
    for (const bad of [-5, Number.NaN, 0]) { expect(shopBouquets(bad)).toBe(0); expect(clubBouquets(bad)).toBe(0) }
  })

  it('お店側では、テラスの家具が届く日とかさならない（1 日にうれしいことは、ひとつずつ）', () => {
    for (const at of SHOP_TERRACE_AT) expect(shopBouquets(at), `${at} 日`).toBe(shopBouquets(at - 1))
    expect(SHOP_BOUQUET_EVERY).toBe(3)
  })

  it('飾る場所は順番に。ぜんぶ飾ったら、いちばん前の花びんから新しくなる（空にはならない）', () => {
    const now = (count: number) => BOUQUET_SPOTS.map((_, i) => bouquetAt(i, count))
    expect(now(0)).toEqual([0, 0, 0, 0, 0])
    expect(now(1)).toEqual([1, 0, 0, 0, 0])
    expect(now(5)).toEqual([1, 2, 3, 4, 5])
    expect(now(6)).toEqual([6, 2, 3, 4, 5])
    expect(now(12)).toEqual([11, 12, 8, 9, 10])
    for (let c = 1; c <= 60; c++) {
      const was = now(c - 1), is = now(c), changed = is.flatMap((n, i) => (n !== was[i] ? [i] : []))
      expect(changed, `${c} こめ`).toEqual([BOUQUET_SPOTS.indexOf(bouquetSpot(c))])
      expect(is[changed[0]]).toBe(c)
    }
  })

  it('前に見た数を覚えている（こわれていたら、まだ見ていないのと同じ）', () => {
    expect(readBouquetSeen('k')).toBeNull()
    writeBouquetSeen('k', 7)
    expect(readBouquetSeen('k')).toBe(7)
    localStorage.setItem('k', 'x')
    expect(readBouquetSeen('k')).toBeNull()
  })
})
