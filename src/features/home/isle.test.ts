// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { A_DAY, DIG_COLS, DIG_ROWS, EMPTY_ISLE, FIND_R, RELICS, SHIP_PARTS, buriedOn, cellSpot, digAt, digCells, foundOn, isleCount, nextPart, partsOn, readIsle, relicShells, totalFound, unearth, writeIsle, type IsleBook } from './isle'
import { NEW_BONUS } from './shells'
import { inDig } from './shop3d/outside'

const D = '2027-05-12'
const DAYS = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2027, 3, 1 + i)).toISOString().slice(0, 10))
const all = (b: IsleBook, day: string, seed: string) => { let c = b; for (let i = 0; i < A_DAY; i++) c = unearth(c, day, seed, i)!.book; return c }

describe('小島の宝もの', () => {
  it('名前とひとことがそろっている。ひとことは 22 文字まで', () => {
    expect(new Set(RELICS.map((r) => r.id)).size).toBe(RELICS.length); expect(new Set(RELICS.map((r) => r.name)).size).toBe(RELICS.length)
    for (const x of [...RELICS, ...SHIP_PARTS]) { expect([...x.line].length, x.line).toBeLessThanOrEqual(22); expect(x.name.length).toBeGreaterThan(0) }
    for (const often of [1, 2, 3]) expect(RELICS.some((r) => r.often === often)).toBe(true)
  })
  it('うまっている所: 毎日 3 つ・砂の中・はなれている・同じ日に同じものは無い。同じ日なら、何回見ても同じ', () => {
    for (const seed of ['shop', 'club/1001', 'club/f7']) for (const day of DAYS) {
      const list = buriedOn(day, seed)
      expect(list).toHaveLength(A_DAY); expect(buriedOn(day, seed)).toEqual(list)
      expect(new Set(list.map((o) => o.relic)).size).toBe(A_DAY)
      list.forEach((o, i) => { expect(inDig(o.x, o.z), day).toBe(true); for (const p of list.slice(i + 1)) expect(Math.hypot(o.x - p.x, o.z - p.z), `${seed} ${day}`).toBeGreaterThan(FIND_R * 2) })
    }
    expect(buriedOn(D, 'shop')).not.toEqual(buriedOn(DAYS[0], 'shop')); expect(buriedOn(D, 'shop')).not.toEqual(buriedOn(D, 'club/7'))
  })
  it('出やすさ: よく出るものほど多く、めったに出ないものも、いつかは出る。1 年で、ぜんぶに会える', () => {
    const n = Object.fromEntries(RELICS.map((r) => [r.id, 0]))
    for (const day of DAYS) for (const o of buriedOn(day, 'shop')) n[o.relic]++
    const avg = (often: number) => { const l = RELICS.filter((r) => r.often === often); return l.reduce((s, r) => s + n[r.id], 0) / l.length }
    expect(avg(3)).toBeGreaterThan(avg(2)); expect(avg(2)).toBeGreaterThan(avg(1) * 1.5)
    for (const r of RELICS) expect(n[r.id], r.name).toBeGreaterThan(3)
  })
})

describe('ほる', () => {
  it('近いほど、玉がふえる。すぐそばなら見つかる', () => {
    const [o] = buriedOn(D, 'shop')
    expect(digAt(EMPTY_ISLE, D, 'shop', o.x, o.z)).toEqual({ hit: 0 })
    expect(digAt(EMPTY_ISLE, D, 'shop', o.x + FIND_R - 0.02, o.z)).toEqual({ hit: 0 })
    // その宝だけがのこっているとき
    const only: IsleBook = { day: D, found: [1, 2], got: {} }
    expect(digAt(only, D, 'shop', o.x + 1, o.z)).toEqual({ near: 3 }); expect(digAt(only, D, 'shop', o.x + 2, o.z)).toEqual({ near: 2 }); expect(digAt(only, D, 'shop', o.x + 3, o.z)).toEqual({ near: 1 })
    expect(digAt({ day: D, found: [0, 1, 2], got: {} }, D, 'shop', o.x, o.z)).toEqual({ near: 1 })
  })
  it('見つけると、図かんと貝がらがふえる。同じ番号は 1 回だけ。日がかわると、また 3 つ', () => {
    const a = unearth(EMPTY_ISLE, D, 'shop', 0)!
    expect(a).toMatchObject({ isNew: true, left: 2, shells: relicShells(a.relic, true), part: { id: 'ita' } })
    expect(a.book).toEqual({ day: D, found: [0], got: { [a.relic.id]: { n: 1, first: D } } })
    expect(unearth(a.book, D, 'shop', 0)).toBeNull(); expect(unearth(a.book, D, 'shop', 9)).toBeNull()
    const b = all(EMPTY_ISLE, D, 'shop')
    expect(b.found).toEqual([0, 1, 2]); expect(totalFound(b)).toBe(3); expect(isleCount(b)).toEqual({ got: 3, all: RELICS.length })
    expect(foundOn(b, '2027-05-13')).toEqual([])
    expect(unearth(b, '2027-05-13', 'shop', 1)!.book).toMatchObject({ day: '2027-05-13', found: [1] })
  })
  it('貝がら: めずらしいほど多く、たからばこは 20 こ', () => {
    const by = (id: string) => RELICS.find((r) => r.id === id)!
    expect([by('coin'), by('haniwa'), by('oukan'), by('takarabako')].map((r) => relicShells(r, false))).toEqual([2, 4, 10, 20])
    expect(relicShells(by('coin'), true)).toBe(2 + NEW_BONUS)
  })
  it('船は、見つけた数でなおっていく。毎日ぜんぶ見つけると 2 週間で。ぶひんは、とばさず 1 つずつ', () => {
    let b = EMPTY_ISLE
    const seen: string[] = []
    for (const [i, day] of DAYS.slice(0, 14).entries()) for (let k = 0; k < A_DAY; k++) {
      const u = unearth(b, day, 'shop', k)!; b = u.book
      if (u.part) { seen.push(u.part.id); expect(partsOn(totalFound(b))).toBe(seen.length) }
      if (!i && k === A_DAY - 1) expect(seen).toEqual(['ita', 'mast'])
    }
    expect(seen).toEqual(SHIP_PARTS.map((p) => p.id)); expect(nextPart(totalFound(b))).toBeNull()
    expect([nextPart(0), nextPart(1), nextPart(39)]).toEqual([1, 2, 1])
  })
})

describe('指を使わないとき', () => {
  it('ますは 12 こ、名前はぜんぶちがう。ますをぜんぶほれば、かならず 3 つとも見つかる', () => {
    expect(digCells()).toHaveLength(DIG_COLS * DIG_ROWS); expect(new Set(digCells().map((c) => c.name)).size).toBe(DIG_COLS * DIG_ROWS)
    for (const c of digCells()) expect(inDig(c.x, c.z), c.name).toBe(true)
    for (const day of DAYS) {
      let b = EMPTY_ISLE
      // 1 ますに 2 つ入っている日は、同じますを 2 回
      for (const c of [...digCells(), ...digCells()]) { const r = digAt(b, day, 'club/7', ...cellSpot(b, day, 'club/7', c.i)); if ('hit' in r) b = unearth(b, day, 'club/7', r.hit)!.book }
      expect(b.found, day).toEqual([0, 1, 2])
    }
  })
})

describe('記録', () => {
  beforeEach(() => localStorage.clear())
  it('書いて、読める。変わったことを知らせる', () => {
    let told = 0
    const on = () => { told++ }
    window.addEventListener('lara-isle', on)
    const book = all(EMPTY_ISLE, D, 'shop')
    writeIsle('k', book)
    window.removeEventListener('lara-isle', on)
    expect(readIsle('k')).toEqual(book); expect(told).toBe(1)
  })
  it('こわれていても、遊べる。知らないものは、消さずに残す', () => {
    expect(readIsle('none')).toEqual(EMPTY_ISLE)
    for (const s of ['{', 'null', '[]', '"x"', '{"got":[1],"day":3,"found":"x"}']) { localStorage.setItem('k', s); expect(readIsle('k'), s).toEqual(EMPTY_ISLE) }
    localStorage.setItem('k', JSON.stringify({ day: D, found: [2, 0, 2, 9, -1, 'x'], got: { nazo: { n: 1, first: '' }, coin: { n: 0 }, kagi: { n: 2.5, first: 3 } } }))
    const b = readIsle('k')
    expect(b).toEqual({ day: D, found: [0, 2], got: { nazo: { n: 1, first: '' }, kagi: { n: 2, first: '' } } }); expect(isleCount(b).got).toBe(1)
  })
})
