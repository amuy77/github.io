// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { markSeason, seasonOf, seasonTurned, treeLookOf } from './fourSeasons'

describe('島の四季', () => {
  beforeEach(() => localStorage.clear())

  it('季節は、月で決まる。桜と紅葉は、宮崎の暦で', () => {
    expect(['2027-02-28', '2027-03-01', '2027-05-31', '2027-06-01', '2027-08-31', '2027-09-01', '2027-11-30', '2027-12-01'].map(seasonOf))
      .toEqual(['winter', 'spring', 'spring', 'summer', 'summer', 'autumn', 'autumn', 'winter'])
    expect(['2027-03-19', '2027-03-20', '2027-04-10', '2027-04-11', '2027-05-31', '2027-06-01', '2027-11-14', '2027-11-15', '2027-12-15', '2027-12-16'].map(treeLookOf))
      .toEqual(['green', 'blossom', 'blossom', 'fresh', 'fresh', 'green', 'green', 'red', 'red', 'green'])
  })

  it('はじめて開いた日は言わない。変わったら 1 回だけ言う', () => {
    expect(seasonTurned('shop', '2027-02-10')).toBeNull()
    expect(seasonTurned('shop', '2027-02-28')).toBeNull()
    expect(seasonTurned('shop', '2027-03-02')).toBe('spring')
    expect(seasonTurned('shop', '2027-03-02'), '話すまでは、覚えない（言いそびれても、次に言える）').toBe('spring')
    markSeason('shop', 'spring')
    expect(seasonTurned('shop', '2027-03-03')).toBeNull()
    expect(seasonTurned('shop', '2027-03-25')).toBe('blossom')
    markSeason('shop', 'blossom')
    // 桜が散っただけなら言わない。次の年の桜は、また言う
    expect(seasonTurned('shop', '2027-04-15')).toBeNull()
    expect(seasonTurned('shop', '2028-04-01')).toBe('blossom')
    // お客さんの島は、べつに覚える
    expect(seasonTurned('club', '2027-06-01')).toBeNull()
  })

  it('桜や紅葉と、花壇の植えかえが重なったら、ひとつずつ', () => {
    expect(seasonTurned('shop', '2027-11-01')).toBeNull()
    expect(seasonTurned('shop', '2027-12-05')).toBe('red')
    markSeason('shop', 'red')
    expect(seasonTurned('shop', '2027-12-06')).toBe('winter')
    markSeason('shop', 'winter')
    expect(seasonTurned('shop', '2027-12-07')).toBeNull()
    expect(seasonTurned('shop', '2027-12-20')).toBeNull()
  })

  it('長く来ていなかった人にも、いまの季節をひとつだけ', () => {
    seasonTurned('club', '2027-01-10')
    expect(seasonTurned('club', '2027-10-01')).toBe('autumn')
  })
})
