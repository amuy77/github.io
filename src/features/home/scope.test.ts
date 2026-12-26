// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import type { DayPart } from '@/lib/dates'
import type { FishSky } from './fishing'
import { EMPTY_SCOPE, SCOPE_RANGE, SCOPE_START, THINGS, find, foundShells, readScope, scopeAt, scopeCount, spotOf, thingById, thingNow, thingsFor, writeScope, type ScopeBook, type ScopeCtx } from './scope'
import { LENS_DEG, lensView, scopeLens } from './shop3d/scopeLens'

const PARTS: DayPart[] = ['morning', 'day', 'evening', 'night'], SKIES: FishSky[] = ['clear', 'cloudy', 'rain', 'snow']
const EVERY: ScopeCtx[] = PARTS.flatMap((part) => SKIES.flatMap((sky) => Array.from({ length: 12 }, (_, i) => i + 1).flatMap((month) => [true, false].map((moon) => ({ part, sky, month, moon })))))
const DAYS = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2027, 3, 1 + i)).toISOString().slice(0, 10))
const noon: ScopeCtx = { part: 'day', sky: 'clear', month: 5, moon: false }

describe('ぼうえんきょうで見えるもの', () => {
  it('いつ・どんな天気でも、何か見える。どれも、いつかは見える', () => {
    for (const c of EVERY) expect(thingsFor(c).length, JSON.stringify(c)).toBeGreaterThan(0)
    // 雪でなければ、いつでも 2 つ以上（毎日同じ、にならないように）
    for (const c of EVERY) if (c.sky !== 'snow') expect(thingsFor(c).length, JSON.stringify(c)).toBeGreaterThan(1)
    for (const t of THINGS) expect(EVERY.some((c) => thingsFor(c).includes(t)), t.name).toBe(true)
  })
  it('ことば: ひとことは 22 文字まで。同じ名前・同じ id は無い', () => {
    for (const t of THINGS) {
      expect([...t.line].length, `${t.name}: 「${t.line}」 is too long`).toBeLessThanOrEqual(22)
      expect(t.note.length, t.name).toBeGreaterThan(20); expect(t.when.length, t.name).toBeGreaterThan(0)
      expect(thingById(t.id)).toBe(t)
      // 見えるときの言い方に、季節や月の決まりが入っている
      if (t.months) expect(t.when, t.name).toMatch(/夏|秋|冬|春/)
      if (t.moon) expect(t.when, t.name).toContain('月')
    }
    expect(new Set(THINGS.map((t) => t.id)).size).toBe(THINGS.length); expect(new Set(THINGS.map((t) => t.name)).size).toBe(THINGS.length)
  })
  it('同じ時間帯なら、いつのぞいても同じもの。時間帯や日がかわると、かわっていく', () => {
    const at = scopeAt('2027-05-12', 'day')
    expect(thingNow('shop', at, noon, EMPTY_SCOPE)).toBe(thingNow('shop', at, noon, EMPTY_SCOPE))
    expect(new Set(DAYS.map((d) => thingNow('shop', scopeAt(d, 'day'), noon, EMPTY_SCOPE).id)).size).toBe(thingsFor(noon).length)
    expect(['morning', 'day', 'evening', 'night'].map((p) => scopeAt('2027-05-12', p as DayPart))).toEqual(['2027-05-12.1', '2027-05-12.2', '2027-05-12.3', '2027-05-12.4'])
  })
  it('まだ見ていないものが、出やすい。続けて同じものには、しない', () => {
    // 毎日のぞく人は、2 週間のうちに、その時間に見えるものが全部見つかる（どの人も）
    for (const seed of ['shop', 'club/7', 'club/1001']) {
      let book: ScopeBook = EMPTY_SCOPE, days = 0, prev = ''
      for (const d of DAYS) {
        const at = scopeAt(d, 'day'), t = thingNow(seed, at, noon, book)
        expect(t.id, d).not.toBe(prev); prev = t.id
        book = find(book, at, d, t.id)!.book
        if (thingsFor(noon).some((x) => !book.seen[x.id])) days++
      }
      expect(days, seed).toBeLessThanOrEqual(20)
    }
  })
  it('見つけたものは、その時間帯のあいだ、そこにいる（天気がかわっても）。次の時間帯は、べつのもの', () => {
    const at = scopeAt('2027-05-12', 'day'), book = find(EMPTY_SCOPE, at, '2027-05-12', 'kikyu')!.book
    expect(thingNow('shop', at, { ...noon, sky: 'rain' }, book).id).toBe('kikyu')
    for (const d of DAYS) expect(thingNow('shop', scopeAt(d, 'morning'), { ...noon, part: 'morning' }, book).id).not.toBe('kikyu')
  })
})

describe('見つける', () => {
  it('はじめては貝がらが多い。同じ時間帯に 2 回めは、数えない', () => {
    const at = scopeAt('2027-05-12', 'day'), a = find(EMPTY_SCOPE, at, '2027-05-12', 'iruka')!
    expect(a).toMatchObject({ isNew: true, shells: foundShells(true), book: { seen: { iruka: { n: 1, first: '2027-05-12' } }, last: { at, id: 'iruka' } } })
    expect(find(a.book, at, '2027-05-12', 'iruka')).toBeNull()
    const b = find(a.book, scopeAt('2027-05-14', 'morning'), '2027-05-14', 'iruka')!
    expect(b).toMatchObject({ isNew: false, shells: foundShells(false), book: { seen: { iruka: { n: 2, first: '2027-05-12' } } } })
    expect(foundShells(true)).toBeGreaterThan(foundShells(false))
    expect(scopeCount(b.book)).toEqual({ got: 1, all: THINGS.length })
  })
  it('いる場所: 見わたせる範囲の中で、のぞきはじめのレンズには、まだ入っていない', () => {
    const sides = new Set<number>()
    for (const d of DAYS) for (const p of PARTS) for (const t of THINGS) {
      const s = spotOf('club/7', scopeAt(d, p), t)
      expect(Math.abs(s.az)).toBeLessThan(SCOPE_RANGE.az); expect(s.up).toBeLessThan(SCOPE_RANGE.up); expect(s.up).toBeGreaterThan(SCOPE_RANGE.down)
      expect(Math.hypot(s.az - SCOPE_START.az, s.up - SCOPE_START.up), t.name).toBeGreaterThan(LENS_DEG * 1.6)
      sides.add(Math.sign(s.az))
    }
    expect(sides).toEqual(new Set([-1, 1]))
  })
})

describe('記録', () => {
  beforeEach(() => localStorage.clear())
  it('書いて、読める。変わったことを知らせる', () => {
    let told = 0
    const on = () => { told++ }
    window.addEventListener('lara-scope', on)
    const book: ScopeBook = { seen: { niji: { n: 2, first: '2027-05-01' } }, last: { at: '2027-05-03.2', id: 'niji' } }
    writeScope('k', book)
    window.removeEventListener('lara-scope', on)
    expect(readScope('k')).toEqual(book); expect(told).toBe(1)
  })
  it('こわれていても、遊べる', () => {
    expect(readScope('none')).toEqual(EMPTY_SCOPE)
    for (const s of ['{', 'null', '[]', '"x"', '{"seen":[1],"last":3}']) { localStorage.setItem('k', s); expect(readScope('k'), s).toEqual(EMPTY_SCOPE) }
    // 知らないものが混じっていても、それだけ数えない（消さない: 新しいアプリが足したものかもしれない）
    localStorage.setItem('k', JSON.stringify({ seen: { nazo: { n: 1, first: '' }, iruka: { n: 0 }, niji: { n: 1.5 } }, last: { at: '2027-05-03.2', id: 'nazo' } }))
    const b = readScope('k')
    expect(b.seen).toEqual({ nazo: { n: 1, first: '' }, niji: { n: 1, first: '' } }); expect(scopeCount(b).got).toBe(1)
    expect(thingsFor(noon)).toContain(thingNow('shop', '2027-05-03.2', noon, b))
  })
})

describe('レンズ', () => {
  const RIM = 18
  it('画面の中に、わくごと入る。上のボタンと下のパネルの間に、おさまる', () => {
    for (const [w, h] of [[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [1280, 800], [1440, 900], [844, 390], [667, 375], [390, 760]]) {
      const l = scopeLens(w, h), name = `${w}x${h}`
      expect(l.cx - l.r - RIM, name).toBeGreaterThanOrEqual(0); expect(l.cx + l.r + RIM, name).toBeLessThanOrEqual(w)
      expect(l.cy - l.r - RIM, name).toBeGreaterThanOrEqual(0); expect(l.cy + l.r + RIM, name).toBeLessThanOrEqual(h)
      expect(l.r, name).toBeGreaterThanOrEqual(100)
      // 横向きのスマホは、パネルが右
      if (h < 560 && w >= 600) expect(l.cx + l.r + RIM, name).toBeLessThanOrEqual(w - 16 - Math.min(320, w * 0.45))
      else expect(l.cy + l.r, name).toBeLessThanOrEqual(h - 200)
    }
  })
  it('レンズの半径が、決まった角度になる。まん中からのずれも、角度にして返す', () => {
    const l = { cx: 200, cy: 300, r: 150 }, v = lensView(l, 400, 800), px = 400 / Math.tan((v.fov / 2 / 180) * Math.PI)
    expect((Math.atan(l.r / px) * 180) / Math.PI).toBeCloseTo(LENS_DEG, 6)
    expect(v.off).toBeGreaterThan(0); expect(v.side).toBe(0)
    expect((Math.atan(100 / px) * 180) / Math.PI).toBeCloseTo(v.off, 6)
    expect(lensView({ ...l, cx: 100 }, 400, 800).side).toBeLessThan(0)
  })
})
