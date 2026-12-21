import { describe, expect, it } from 'vitest'
import type { DayPart } from '@/lib/dates'
import {
  BAIT_BONUS, BAIT_PER_DAY, BOOK_GROUPS, FISH, WINDOW_STILL, addBait, baitLeft, bookCount, castPlan, fishAvailable, fishById, fishNow, fishWeight, hintOf, isBig,
  recordCatch, rollFish, rollSize, sizeText, type FishBook, type FishCtx, type FishSky,
} from './fishing'

const EMPTY: FishBook = { caught: {}, day: null, used: 0, more: 0, taught: false }
const PARTS: DayPart[] = ['morning', 'day', 'evening', 'night']
const SKIES: FishSky[] = ['clear', 'cloudy', 'rain', 'snow']
/** 決まった並びの乱数（テストが毎回同じになるように） */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 }
}

describe('fishing', () => {
  it('every fish has a unique id, a name, a short line for one bubble, a hint and a note', () => {
    expect(new Set(FISH.map((f) => f.id)).size).toBe(FISH.length)
    for (const f of FISH) {
      expect(f.name.length, f.id).toBeGreaterThan(0)
      expect([...f.line].length, `${f.id}: 「${f.line}」 is too long for a bubble`).toBeLessThanOrEqual(22)
      expect(f.note.length, f.id).toBeGreaterThan(0)
      // 来た日だけのものは、手がかりを相手に合わせて言う
      expect(hintOf(f, true).length, f.id).toBeGreaterThan(0)
      expect([...hintOf(f, true)].length, f.id).toBeLessThanOrEqual(16)
      expect([...hintOf(f, false)].length, f.id).toBeLessThanOrEqual(16)
      if (f.size) expect(f.size[1], f.id).toBeGreaterThan(f.size[0])
      for (const m of f.months ?? []) { expect(m).toBeGreaterThanOrEqual(1); expect(m).toBeLessThanOrEqual(12) }
    }
    expect(hintOf(fishById('latte')!, true)).toBe('お店に来た日だけ')
    expect(hintOf(fishById('latte')!, false)).toBe('記録をつけた日だけ')
    // 図鑑の並びは、ぜんぶの種類を 1 回ずつ
    expect(BOOK_GROUPS.flatMap((g) => g.kinds).sort()).toEqual([...new Set(FISH.map((f) => f.kind))].sort())
  })

  it('something always bites: every month, time of day and weather has at least five catches, with or without a visit', () => {
    for (let month = 1; month <= 12; month++) for (const part of PARTS) for (const sky of SKIES) for (const visited of [false, true]) {
      const pool = fishAvailable({ part, sky, month, visited })
      expect(pool.length, `${month} ${part} ${sky}`).toBeGreaterThanOrEqual(5)
      // 来た日だけの生きものは、来た日にしかまじらない
      expect(pool.some((f) => f.visit)).toBe(visited)
    }
  })

  it('every fish can be caught at some point in the year', () => {
    for (const f of FISH) {
      let ok = false
      for (let month = 1; month <= 12 && !ok; month++) for (const part of PARTS) for (const sky of SKIES) if (fishNow(f, { part, sky, month, visited: true })) ok = true
      expect(ok, f.id).toBe(true)
    }
  })

  it('conditions: rain at night in summer brings the eel, a clear noon does not; winter rain at night can bring the oarfish', () => {
    const ids = (ctx: FishCtx) => fishAvailable(ctx).map((f) => f.id)
    expect(ids({ part: 'night', sky: 'rain', month: 7, visited: false })).toContain('unagi')
    expect(ids({ part: 'day', sky: 'clear', month: 7, visited: false })).not.toContain('unagi')
    expect(ids({ part: 'day', sky: 'clear', month: 7, visited: false })).toEqual(expect.arrayContaining(['kajiki', 'mambo', 'shiira', 'kisu']))
    expect(ids({ part: 'night', sky: 'rain', month: 1, visited: false })).toContain('ryugu')
    expect(ids({ part: 'night', sky: 'clear', month: 1, visited: false })).not.toContain('ryugu')
    // 春のひるのカツオ、夏の夜のウミガメ
    expect(ids({ part: 'day', sky: 'cloudy', month: 4, visited: false })).toContain('katsuo')
    expect(ids({ part: 'night', sky: 'clear', month: 6, visited: false })).toContain('umigame')
  })

  it('weights: rare fish are rare, a fish whose strict conditions are met shows up more, new ones a little more, junk a little less', () => {
    const aji = fishById('aji')!, kisu = fishById('kisu')!, ryugu = fishById('ryugu')!, boot = fishById('nagagutsu')!
    expect(fishWeight(kisu, true)).toBeGreaterThan(fishWeight(aji, true))
    expect(fishWeight(aji, false)).toBeGreaterThan(fishWeight(aji, true))
    expect(fishWeight(ryugu, false)).toBeLessThan(fishWeight(aji, true) / 3)
    expect(fishWeight(boot, true)).toBeLessThan(fishWeight(aji, true) / 2)
  })

  it('rolling: only fish that fit the sea right now come up, common ones most often, and the legend rarely but really', () => {
    const ctx: FishCtx = { part: 'night', sky: 'rain', month: 1, visited: false }
    const ok = new Set(fishAvailable(ctx).map((f) => f.id))
    const rand = seeded(7), n: Record<string, number> = {}
    for (let i = 0; i < 4000; i++) { const f = rollFish(ctx, EMPTY, rand); expect(ok.has(f.id)).toBe(true); n[f.id] = (n[f.id] ?? 0) + 1 }
    expect(Object.keys(n).length).toBe(ok.size)
    expect(n.ryugu).toBeGreaterThan(10)
    expect(n.ryugu).toBeLessThan(160)
    expect(n.kasago).toBeGreaterThan(n.iseebi * 2)
    // 乱数の端（0 と 1 のすぐ手前）でも、ちゃんと何かを返す
    expect(ok.has(rollFish(ctx, EMPTY, () => 0).id)).toBe(true)
    expect(ok.has(rollFish(ctx, EMPTY, () => 0.999999).id)).toBe(true)
  })

  it('sizes stay inside the range, lean small, and the top of the range counts as a big one', () => {
    const aji = fishById('aji')!, rand = seeded(3)
    const sizes = Array.from({ length: 500 }, () => rollSize(aji, rand)!)
    for (const s of sizes) { expect(s).toBeGreaterThanOrEqual(15); expect(s).toBeLessThanOrEqual(32); expect(Math.round(s * 10)).toBeCloseTo(s * 10, 6) }
    expect(sizes.filter((s) => s < 23.5).length).toBeGreaterThan(250)
    expect(isBig(aji, 31)).toBe(true)
    expect(isBig(aji, 20)).toBe(false)
    expect(rollSize(fishById('nagagutsu')!)).toBeNull()
    expect(isBig(fishById('nagagutsu')!, null)).toBe(false)
    expect(sizeText(24.3)).toBe('24.3 cm')
    expect(sizeText(182)).toBe('1.82 m')
  })

  it('the float: nibbles come before the bite, the window is kinder for common fish and grows after each miss; reduced motion skips the wait', () => {
    const aji = fishById('aji')!, ryugu = fishById('ryugu')!
    for (let seed = 1; seed < 60; seed++) {
      const p = castPlan(aji, 0, seeded(seed))
      expect(p.nibbles.length).toBeLessThanOrEqual(3)
      expect([...p.nibbles].sort((a, b) => a - b)).toEqual(p.nibbles)
      for (const t of p.nibbles) expect(t).toBeLessThan(p.biteAt)
      expect(p.biteAt).toBeGreaterThan(1.5)
      expect(p.biteAt).toBeLessThan(12)
    }
    expect(castPlan(aji, 0, seeded(1)).window).toBeGreaterThan(castPlan(ryugu, 0, seeded(1)).window)
    expect(castPlan(ryugu, 0, seeded(1)).window).toBeGreaterThanOrEqual(1.1)
    expect(castPlan(ryugu, 2, seeded(1)).window).toBeCloseTo(castPlan(ryugu, 0, seeded(1)).window + 1, 6)
    // どれだけ逃げられても、長くなるのはここまで
    expect(castPlan(ryugu, 99, seeded(1)).window).toBeCloseTo(castPlan(ryugu, 0, seeded(1)).window + 1.6, 6)
    expect(castPlan(ryugu, 0, seeded(1), true)).toEqual({ nibbles: [], biteAt: 1.2, window: WINDOW_STILL })
  })

  it('bait and the book: a catch uses one bait and enters the book; a new day refills; a visit adds bonus bait; a bigger one is a new best', () => {
    const aji = fishById('aji')!
    expect(baitLeft(EMPTY, '2027-03-01', false)).toBe(BAIT_PER_DAY)
    expect(baitLeft(EMPTY, '2027-03-01', true)).toBe(BAIT_PER_DAY + BAIT_BONUS)
    const a = recordCatch(EMPTY, aji, 20, '2027-03-01')
    expect(a.isNew).toBe(true); expect(a.isBest).toBe(false)
    expect(a.book.caught.aji).toEqual({ n: 1, best: 20, first: '2027-03-01' })
    expect(baitLeft(a.book, '2027-03-01', false)).toBe(BAIT_PER_DAY - 1)
    const b = recordCatch(a.book, aji, 18, '2027-03-01')
    expect(b.isNew).toBe(false); expect(b.isBest).toBe(false)
    expect(b.book.caught.aji).toEqual({ n: 2, best: 20, first: '2027-03-01' })
    const c = recordCatch(b.book, aji, 27.5, '2027-03-02')
    expect(c.isBest).toBe(true)
    expect(c.book.caught.aji).toEqual({ n: 3, best: 27.5, first: '2027-03-01' })
    // 次の日は、えさが戻る（きのう使った分は数えない）
    expect(c.book.used).toBe(1)
    expect(baitLeft(b.book, '2027-03-02', false)).toBe(BAIT_PER_DAY)
    // 使い切ったら 0（マイナスにならない）。あとから来店すると、その分だけ増える
    let book = EMPTY
    for (let i = 0; i < BAIT_PER_DAY + 2; i++) book = recordCatch(book, aji, 20, '2027-03-05').book
    expect(baitLeft(book, '2027-03-05', false)).toBe(0)
    expect(baitLeft(book, '2027-03-05', true)).toBe(BAIT_BONUS - 2)
    // 大きさのないもの
    const boot = recordCatch(EMPTY, fishById('nagagutsu')!, null, '2027-03-01')
    expect(boot.book.caught.nagagutsu).toEqual({ n: 1, best: null, first: '2027-03-01' })
    expect(recordCatch(boot.book, fishById('nagagutsu')!, null, '2027-03-01').isBest).toBe(false)
    expect(bookCount(c.book)).toEqual({ got: 1, all: FISH.length })
  })

  it('more bait (traded for shells) adds to today only, and an old book without the field still reads', () => {
    const aji = fishById('aji')!
    let book = EMPTY
    for (let i = 0; i < BAIT_PER_DAY; i++) book = recordCatch(book, aji, 20, '2027-03-05').book
    expect(baitLeft(book, '2027-03-05', false)).toBe(0)
    book = addBait(book, '2027-03-05', 3)
    expect(baitLeft(book, '2027-03-05', false)).toBe(3)
    book = recordCatch(book, aji, 20, '2027-03-05').book
    expect(baitLeft(book, '2027-03-05', false)).toBe(2)
    // 次の日には持ちこさない（いつもの数に戻る）
    expect(baitLeft(book, '2027-03-06', false)).toBe(BAIT_PER_DAY)
    expect(recordCatch(book, aji, 20, '2027-03-06').book.more).toBe(0)
    // まだ今日は釣っていない日におかわりしても、きのう使った分は数えない
    expect(baitLeft(addBait(book, '2027-03-06', 3), '2027-03-06', false)).toBe(BAIT_PER_DAY + 3)
    // おかわりの数を持たない、前の形の図鑑
    const old = { caught: {}, day: '2027-03-05', used: 2, taught: true } as unknown as FishBook
    expect(baitLeft(old, '2027-03-05', false)).toBe(BAIT_PER_DAY - 2)
    expect(baitLeft(addBait(old, '2027-03-05', 3), '2027-03-05', false)).toBe(BAIT_PER_DAY + 1)
  })
})
