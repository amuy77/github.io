// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { BEDS_MAX, CROPS, EMPTY_FARM, ODD_IN, bedsOpen, cropById, cropShells, daysLeft, farmCount, farmView, harvest, isOdd, nextBeds, readFarm, seedsFor, sow, stageOf, totalGot, writeFarm, type FarmBook } from './farm'
import { FARM, bedAt, bedNear, outsideBlocked } from './shop3d/outside'

const D = (n: number) => new Date(Date.UTC(2027, 4, 1 + n)).toISOString().slice(0, 10)   // 2027-05-01 から n 日
const with_ = (total: number): FarmBook => ({ ...EMPTY_FARM, got: total ? { ninjin: { n: total, first: D(0) } } : {} })

describe('はたけの決まり', () => {
  it('まいた日から決まった日数でとれる。何日ほうっておいても、かれずに待っている', () => {
    let b = sow(EMPTY_FARM, 0, 'ninjin', D(0))!
    const nin = cropById('ninjin')!
    expect([0, 1, 2, 3, 60].map((n) => stageOf(nin, D(0), D(n)))).toEqual([1, 2, 2, 3, 3])
    expect([0, 1, 2, 3, 60].map((n) => daysLeft(nin, D(0), D(n)))).toEqual([3, 2, 1, 0, 0])
    // スマホの時計がもどっていても、おかしくならない
    expect([stageOf(nin, D(5), D(0)), daysLeft(nin, D(5), D(0))]).toEqual([1, 3])
    // できる前は、とれない・上からまけない
    expect(harvest(b, 0, D(2), 'x')).toBeNull()
    expect(sow(b, 0, 'piman', D(1))).toBeNull()
    const h = harvest(b, 0, D(60), 'x')!
    expect(h.crop.id).toBe('ninjin')
    expect(h.isNew).toBe(true)
    expect(h.shells).toBe(cropShells(nin, true, h.odd))
    b = h.book
    expect(b.beds).toEqual({})
    expect(b.got.ninjin).toEqual({ n: 1, first: D(60) })
    // 2 回目は「はじめて」ではない。はじめてとれた日は、そのまま
    const h2 = harvest(sow(b, 0, 'ninjin', D(61))!, 0, D(64), 'x')!
    expect(h2.isNew).toBe(false)
    expect(h2.book.got.ninjin).toEqual({ n: 2, first: D(60) })
  })
  it('うねは 4 → 6 → 8 とふえる（とれた数だけで決まる）。ひらいていないうねには、まけない', () => {
    expect([0, 7, 8, 23, 24, 999].map(bedsOpen)).toEqual([4, 4, 6, 6, 8, 8])
    expect([nextBeds(0), nextBeds(7), nextBeds(8), nextBeds(24)]).toEqual([{ left: 8, more: 2 }, { left: 1, more: 2 }, { left: 16, more: 2 }, null])
    expect(farmView(with_(0), D(0))).toHaveLength(4)
    expect(farmView(with_(30), D(0))).toHaveLength(BEDS_MAX)
    expect(sow(with_(0), 4, 'ninjin', D(0))).toBeNull()
    expect(sow(with_(8), 4, 'ninjin', D(0))).not.toBeNull()
    const h = harvest(sow(with_(7), 0, 'piman', D(0))!, 0, D(2), 'x')!
    expect([totalGot(h.book), h.more]).toEqual([8, 2])
  })
  it('いつでも、まけるたねが 5 つある。きせつのたねは、その月だけ', () => {
    for (let m = 1; m <= 12; m++) expect(seedsFor(m), `${m} 月`).toHaveLength(5)
    expect(sow(EMPTY_FARM, 0, 'ichigo', '2027-05-31')).not.toBeNull()
    expect(sow(EMPTY_FARM, 0, 'ichigo', '2027-06-01')).toBeNull()
    expect(sow(EMPTY_FARM, 0, 'nothing', D(0))).toBeNull()
    // 春にまいたいちごは、夏になってもとれる
    expect(harvest(sow(EMPTY_FARM, 0, 'ichigo', '2027-05-31')!, 0, '2027-07-20', 'x')!.crop.id).toBe('ichigo')
  })
  it('おもしろい形は、だいたい決まった割合で出る。まいたときに決まっていて、変わらない', () => {
    let n = 0, all = 0
    for (let s = 0; s < 40; s++) for (let bed = 0; bed < 8; bed++) for (let d = 0; d < 20; d++) { all++; if (isOdd(`club/${s}`, bed, 'ninjin', D(d))) n++ }
    expect(n / all).toBeGreaterThan(0.75 / ODD_IN); expect(n / all).toBeLessThan(1.25 / ODD_IN)
    // 出るまで、まけば出る。出たら、図かんのもう 1 つのところに残る
    const day = Array.from({ length: 200 }, (_, i) => D(i)).find((d) => isOdd('shop', 0, 'piman', d))!
    const h = harvest(sow(EMPTY_FARM, 0, 'piman', day)!, 0, '2028-01-01', 'shop')!
    expect([h.odd, h.oddNew]).toEqual([true, true])
    expect(h.shells).toBe(cropShells(cropById('piman')!, true, false) + 3)
    expect(farmCount(h.book)).toEqual({ got: 1, odd: 1, all: 8 })
    // まだとっていない間は、おもしろい形だとは分からない（とってからのお楽しみ）
    expect(farmView(sow(EMPTY_FARM, 0, 'piman', day)!, '2028-01-01')[0]).toEqual({ crop: 'piman', stage: 3, left: 0 })
  })
  it('LaRa のひとことは 22 文字まで。むずかしい漢字の「野菜・種・畑」は使わない', () => {
    for (const c of CROPS) for (const t of [c.line, c.odd.line]) expect([...t].length, t).toBeLessThanOrEqual(22)
    for (const c of CROPS) for (const t of [c.name, c.line, c.note, c.odd.name, c.odd.line]) expect(t).not.toMatch(/野菜|種|畑/)
    // 待たせる野菜ほど、貝がらが多い
    expect(cropShells(cropById('tomato')!, false, false)).toBeGreaterThan(cropShells(cropById('piman')!, false, false))
  })
})

describe('はたけを覚える', () => {
  beforeEach(() => localStorage.clear())
  it('書いて読める。こわれた中身でも動く。この版が知らない野菜は、消さない', () => {
    const b = harvest(sow(sow(EMPTY_FARM, 0, 'piman', D(0))!, 1, 'tomato', D(0))!, 0, D(2), 'x')!.book
    writeFarm('f', b)
    expect(readFarm('f')).toEqual(b)
    for (const bad of ['{', '[]', 'null', '7', '{"beds":[],"got":3,"odd":"x"}', '{"beds":{"0":["ninjin"],"1":"x","x":["ninjin","2027-05-01"],"2":["ninjin","きのう"]},"got":{"a":{"n":0},"b":{"n":"3"},"c":null}}']) {
      localStorage.setItem('f', bad)
      expect(readFarm('f'), bad).toEqual(EMPTY_FARM)
    }
    localStorage.setItem('f', JSON.stringify({ beds: { 0: ['kabocha', D(0)] }, got: { kabocha: { n: 2, first: D(0) } }, odd: {} }))
    expect(readFarm('f').got.kabocha).toEqual({ n: 2, first: D(0) })
    // 知らない野菜のうねは、土だけに見えて、まきなおせる
    expect(farmView(readFarm('f'), D(9))[0]).toBeNull()
    expect(sow(readFarm('f'), 0, 'ninjin', D(9))!.beds[0]).toEqual(['ninjin', D(9)])
  })
})

describe('はたけの場所', () => {
  it('8 つのうねは、重ならずに畑の中に並ぶ。押した点から、そのうねが分かる', () => {
    const spots = Array.from({ length: BEDS_MAX }, (_, i) => bedAt(i))
    expect(new Set(spots.map(String)).size).toBe(BEDS_MAX)
    spots.forEach(([x, z], i) => {
      expect(bedNear(x, z, BEDS_MAX)).toBe(i)
      expect(bedNear(x + FARM.w * 0.45, z - FARM.d * 0.45, BEDS_MAX)).toBe(i)
      expect(bedNear(x, z, i), 'まだひらいていないうね').toBe(-1)
    })
    expect(bedNear(FARM.x0 - 0.1, FARM.z0 + 0.1, BEDS_MAX)).toBe(-1)
  })
  it('うねの上は歩かない。LaRa が見ている所には立てる', () => {
    for (let i = 0; i < BEDS_MAX; i++) expect(outsideBlocked(...bedAt(i)), `${i}`).toBe(true)
    expect(outsideBlocked(...FARM.watch)).toBe(false)
  })
})
