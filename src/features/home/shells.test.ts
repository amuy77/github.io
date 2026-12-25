import { describe, expect, it } from 'vitest'
import { FISH, type Fish } from './fishing'
import { BAIT_PACK, CATALOG_ORDER, CATALOG_SIZE, ROOM_ORDER, YARD_ORDER, dailyRoomCatalog, dailyYardCatalog, isForSale, isRoomKind, FIND_SHELLS, ITEMS, NEW_BONUS, VISIT_SHELLS, baitOpen, buy, buyBait, catchShells, dailyCatalog, decorShown, earn, floatShown, gainFind, gainVisit, ownedCount, receive, setDecorOn, setFloat, shortBy, type ShellBook } from './shells'

const empty: ShellBook = { n: 0, owned: {}, off: [], float: null, day: null, find: false, visit: false, bait: false, seen: false }
const fish = (id: string) => FISH.find((f) => f.id === id) as Fish
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

describe('shells: the catalog', () => {
  it('every item has a name, a price, a place and a short line; ids are unique; the rotation lists each item once', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length)
    for (const i of ITEMS) {
      expect(i.name.length, i.id).toBeGreaterThan(0)
      // 前に配ったお礼の品（gift）と、来店ガチャのもの（gacha）は、買えない（値段 0）
      if (!isForSale(i)) expect(i.price, i.id).toBe(0)
      else expect(i.price, i.id).toBeGreaterThan(0)
      expect(i.where.length, i.id).toBeGreaterThan(0)
      expect(i.line.length, i.id).toBeLessThanOrEqual(22)
    }
    // 島とつりのものと、お店の中のものは、べつの棚に並ぶ（どの品も、どちらかにちょうど 1 回）
    expect([...CATALOG_ORDER].sort()).toEqual(ITEMS.filter((i) => !isRoomKind(i.kind) && i.kind !== 'yard' && isForSale(i)).map((i) => i.id).sort())
    expect([...YARD_ORDER].sort()).toEqual(ITEMS.filter((i) => i.kind === 'yard' && isForSale(i)).map((i) => i.id).sort())
    expect([...ROOM_ORDER].sort()).toEqual(ITEMS.filter((i) => isRoomKind(i.kind) && isForSale(i)).map((i) => i.id).sort())
  })

  it('shows 4 different items a day, the same for everyone, and changes the next day', () => {
    const a = dailyCatalog('2027-03-01')
    expect(a).toHaveLength(CATALOG_SIZE)
    expect(new Set(a.map((i) => i.id)).size).toBe(CATALOG_SIZE)
    expect(dailyCatalog('2027-03-01').map((i) => i.id)).toEqual(a.map((i) => i.id))
    expect(dailyCatalog('2027-03-02').map((i) => i.id)).not.toEqual(a.map((i) => i.id))
  })

  it('every item comes round within 4 days, whatever day you start', () => {
    for (let s = 0; s < 40; s++) {
      const seen = new Set<string>()
      for (let d = 0; d < 4; d++) for (const i of dailyCatalog(addDays('2027-01-01', s + d))) seen.add(i.id)
      expect(seen.size, `from day ${s}`).toBe(CATALOG_ORDER.length)
    }
  })

  it('the yard shelf shows 4 things a day for the meadow, and every one comes round within 3 days', () => {
    const a = dailyYardCatalog('2027-03-01')
    expect(a).toHaveLength(CATALOG_SIZE)
    expect(a.every((i) => i.kind === 'yard' && isForSale(i))).toBe(true)
    for (let s = 0; s < 5; s++) {
      const seen = new Set<string>()
      for (let d = 0; d < 3; d++) for (const i of dailyYardCatalog(addDays('2027-01-01', s + d))) seen.add(i.id)
      expect(seen.size, `from day ${s}`).toBe(YARD_ORDER.length)
    }
  })

  it('the room shelf shows 4 room items a day, and every one comes round within 6 days', () => {
    const a = dailyRoomCatalog('2027-03-01')
    expect(a).toHaveLength(CATALOG_SIZE)
    expect(new Set(a.map((i) => i.id)).size).toBe(CATALOG_SIZE)
    expect(a.every((i) => isRoomKind(i.kind))).toBe(true)
    expect(dailyRoomCatalog('2027-03-02').map((i) => i.id)).not.toEqual(a.map((i) => i.id))
    for (let s = 0; s < 40; s++) {
      const seen = new Set<string>()
      for (let d = 0; d < 6; d++) for (const i of dailyRoomCatalog(addDays('2027-01-01', s + d))) seen.add(i.id)
      expect(seen.size, `from day ${s}`).toBe(ROOM_ORDER.length)
    }
    // どの日も、家具やかべ飾りと、かべ紙・ゆか・ラグがまざる
    for (let d = 0; d < 6; d++) expect(new Set(dailyRoomCatalog(addDays('2027-01-01', d)).map((i) => i.kind)).size, `day ${d}`).toBeGreaterThanOrEqual(2)
  })

  it('most days offer both a float and a piece of decor', () => {
    let mixed = 0
    for (let d = 0; d < 13; d++) { const kinds = new Set(dailyCatalog(addDays('2027-01-01', d)).map((i) => i.kind)); if (kinds.size === 2) mixed++ }
    expect(mixed).toBeGreaterThanOrEqual(10)
  })
})

describe('shells: earning', () => {
  it('rarer catches give more; a big one gives half as much again; a first meeting adds a bonus; odd things give a little', () => {
    expect(catchShells(fish('aji'), 20, false)).toBe(2)
    expect(catchShells(fish('madai'), 30, false)).toBe(5)
    expect(catchShells(fish('kue'), 70, false)).toBe(12)
    expect(catchShells(fish('kajiki'), 200, false)).toBe(30)
    expect(catchShells(fish('aji'), 32, false)).toBe(3)            // 大物（上から 15%）
    expect(catchShells(fish('aji'), 20, true)).toBe(2 + NEW_BONUS)
    expect(catchShells(fish('nagagutsu'), null, false)).toBe(1)
    expect(catchShells(fish('bottle'), null, false)).toBe(3)
    for (const f of FISH) expect(catchShells(f, f.size ? f.size[0] : null, false), f.id).toBeGreaterThan(0)
  })

  it('the beach find and the visit bonus are once a day each, and come back the next day', () => {
    const a = gainFind(empty, '2027-03-01')!
    expect(a.n).toBe(FIND_SHELLS)
    expect(gainFind(a, '2027-03-01')).toBeNull()
    const b = gainVisit(a, '2027-03-01')!
    expect(b.n).toBe(FIND_SHELLS + VISIT_SHELLS)
    expect(gainVisit(b, '2027-03-01')).toBeNull()
    const c = gainFind(b, '2027-03-02')!
    expect(c.n).toBe(FIND_SHELLS * 2 + VISIT_SHELLS)
    expect(gainVisit(c, '2027-03-02')!.n).toBe(FIND_SHELLS * 2 + VISIT_SHELLS * 2)
  })

  it('earning never takes shells away', () => {
    expect(earn({ ...empty, n: 7 }, -5).n).toBe(7)
    expect(earn({ ...empty, n: 7 }, 2.9).n).toBe(9)
  })
})

describe('shells: buying', () => {
  const rich = { ...empty, n: 100 }

  it('buying takes the price once; the same thing cannot be bought twice; too few shells buys nothing', () => {
    const a = buy(rich, 'ring', '2027-03-01')!
    expect(a.n).toBe(85)
    expect(a.owned.ring).toBe('2027-03-01')
    expect(buy(a, 'ring', '2027-03-02')).toBeNull()
    expect(buy({ ...empty, n: 14 }, 'ring', '2027-03-01')).toBeNull()
    expect(buy(rich, 'no-such-thing', '2027-03-01')).toBeNull()
    expect(shortBy({ ...empty, n: 14 }, 15)).toBe(1)
    expect(shortBy(rich, 15)).toBe(0)
  })

  it('decor is put out at once and can be put away and back; a float is used at once and can be swapped back', () => {
    let b = buy(rich, 'castle', '2027-03-01')!
    b = buy(b, 'ring', '2027-03-01')!
    expect(decorShown(b)).toEqual(['ring', 'castle'])
    b = setDecorOn(b, 'castle', false)
    expect(decorShown(b)).toEqual(['ring'])
    expect(b.owned.castle).toBeTruthy()            // しまっても、無くならない
    b = setDecorOn(b, 'castle', true)
    expect(decorShown(b)).toEqual(['ring', 'castle'])
    expect(setDecorOn(b, 'boat', true)).toBe(b)    // 持っていないものは置けない
    b = buy(b, 'float-duck', '2027-03-01')!
    expect(floatShown(b)).toBe('float-duck')
    b = setFloat(b, null)
    expect(floatShown(b)).toBeNull()
    expect(setFloat(b, 'float-moon')).toBe(b)      // 持っていないうきには替えない
    expect(ownedCount(b)).toEqual({ got: 3, all: ITEMS.filter((i) => !i.gacha && !i.starter).length })
  })

  it('more bait can be had once a day', () => {
    const a = buyBait(rich, '2027-03-01')!
    expect(a.n).toBe(100 - BAIT_PACK.price)
    expect(baitOpen(a, '2027-03-01')).toBe(false)
    expect(buyBait(a, '2027-03-01')).toBeNull()
    expect(baitOpen(a, '2027-03-02')).toBe(true)
    expect(buyBait({ ...empty, n: BAIT_PACK.price - 1 }, '2027-03-01')).toBeNull()
  })

  it('all of it can be bought with what a few weeks of play brings in (the island first, then the room and the meadow)', () => {
    const sum = (room: boolean) => ITEMS.filter((i) => i.kind !== 'yard' && isRoomKind(i.kind) === room).reduce((s, i) => s + i.price, 0)
    expect(sum(false)).toBeGreaterThan(300)
    expect(sum(false)).toBeLessThan(800)
    expect(sum(true)).toBeGreaterThan(500)
    expect(sum(true)).toBeLessThan(1100)
    // 原っぱのものは、1 回買えばいくつも置けるので、全部で 500 こ
    expect(ITEMS.filter((i) => i.kind === 'yard').reduce((s, i) => s + i.price, 0)).toBe(500)
    // お店の中のものを買っても、うきは替わらない
    const b = buy({ ...empty, n: 500, float: null }, 'cushion', '2027-03-01')!
    expect(b.owned.cushion).toBe('2027-03-01')
    expect(b.float).toBeNull()
    expect(decorShown(b)).toEqual([])
  })
})

describe('shells: thank-you gifts handed out before', () => {
  it('a gift cannot be bought, only received once, and lands in your things (not on the shelves)', () => {
    const gifts = ITEMS.filter((i) => i.gift)
    expect(gifts.map((i) => i.id).sort()).toEqual(['cape-art', 'imo-basket', 'turtle-stool'])
    for (const g of gifts) {
      expect(isRoomKind(g.kind), g.id).toBe(true)
      expect(buy(earn(empty, 999), g.id, '2027-03-01'), g.id).toBeNull()
      expect(CATALOG_ORDER as readonly string[]).not.toContain(g.id)
      expect(ROOM_ORDER as readonly string[]).not.toContain(g.id)
    }
    const b = receive(empty, 'turtle-stool', '2027-03-01')
    expect(b.owned['turtle-stool']).toBe('2027-03-01')
    expect(b.n).toBe(0)
    // 2 回目は、そのまま（日付も変わらない）。買える品は receive では手に入らない
    expect(receive(b, 'turtle-stool', '2027-03-05')).toBe(b)
    expect(receive(empty, 'deckchair', '2027-03-01')).toBe(empty)
  })
})
