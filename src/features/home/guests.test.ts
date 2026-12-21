// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { FISH, type FishBook } from './fishing'
import { itemById } from './shells'
import { GIFT_AT, GUESTS, GUEST_SPOTS, HEARTS_MAX, askReady, askText, chooseAsk, easyFish, emptyGuests, firstMeeting, grant, guestById, guestOfDay, guestStand, hear, heartsToGift, helloOf, openToday, readGuests, writeGuests, type AskCtx } from './guests'
import { outsideBlocked } from './shop3d/outside'

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const book = (caught: string[] = []): FishBook => ({ caught: Object.fromEntries(caught.map((id) => [id, { n: 1, best: null, first: '2027-01-01' }])), day: null, used: 0, more: 0, taught: false })
const ctx = (o: Partial<AskCtx> = {}): AskCtx => ({ month: 3, fish: book(), owned: [], placed: [], ...o })

describe('guests: who they are', () => {
  it('three originals, each with a gift that is a room item only they give, and lines that fit the sheet', () => {
    expect(GUESTS.map((g) => g.id)).toEqual(['nagi', 'kou', 'misaki'])
    for (const g of GUESTS) {
      const gift = itemById(g.gift)
      expect(gift?.gift, g.id).toBe(g.id)
      expect(gift && (gift.kind === 'furn' || gift.kind === 'art'), g.id).toBe(true)
      expect(g.say.ask.fish, g.id).toContain('{x}')
      expect(g.say.ask.room, g.id).toContain('{x}')
      expect(g.say.ask.find, g.id).not.toContain('{x}')
      for (const line of [g.say.first, ...g.say.hello, ...Object.values(g.say.ask), ...g.say.thanks, g.say.gift, ...g.say.after]) {
        expect([...line.replace('{x}', 'ヒュウガナツ')].length, `${g.id}: ${line}`).toBeLessThanOrEqual(34)
      }
    }
  })
})

describe('guests: who comes today', () => {
  it('is the same for a day, every guest comes once in each 3-day block, and nobody comes two days running', () => {
    expect(guestOfDay('2027-03-01').id).toBe(guestOfDay('2027-03-01').id)
    let prev = ''
    for (let d = 0; d < 300; d++) {
      const id = guestOfDay(addDays('2027-01-01', d)).id
      expect(id, addDays('2027-01-01', d)).not.toBe(prev)
      prev = id
    }
    // 3 日ずつの区切り（日の通し番号が 3 の倍数で始まる）で、3 びきとも 1 回ずつ
    const n0 = Math.round(Date.UTC(2027, 0, 1) / 86_400_000)
    const start = addDays('2027-01-01', (3 - (n0 % 3)) % 3)
    for (let b = 0; b < 50; b++) {
      const ids = [0, 1, 2].map((k) => guestOfDay(addDays(start, b * 3 + k)).id)
      expect(new Set(ids).size, `block ${b}`).toBe(3)
    }
  })
})

describe('guests: the daily wish', () => {
  it('easy fish exist every month, and are common fish you can catch any time of day and in any weather', () => {
    for (let m = 1; m <= 12; m++) {
      const list = easyFish(m)
      expect(list.length, `month ${m}`).toBeGreaterThanOrEqual(2)
      for (const id of list) {
        const f = FISH.find((x) => x.id === id)!
        expect(f.rarity).toBe(1)
        expect(f.parts ?? f.sky ?? f.visit).toBeFalsy()
      }
    }
  })

  it('is the same for the same day, asks for fish you have not caught yet, and only asks for room things you own', () => {
    const a = chooseAsk('nagi', '2027-03-01', ctx())
    expect(chooseAsk('nagi', '2027-03-01', ctx())).toEqual(a)
    const kinds = new Set<string>()
    for (let d = 0; d < 120; d++) {
      const date = addDays('2027-03-01', d)
      const all = easyFish(3), caught = all.slice(1)
      const x = chooseAsk('kou', date, ctx({ fish: book(caught) }))
      kinds.add(x.kind)
      if (x.kind === 'fish') expect(x.fish).toBe(all[0])
      expect(x.kind).not.toBe('room')
      // 持っているもので、しまってあるものを先に頼む
      const y = chooseAsk('misaki', date, ctx({ owned: ['lamp', 'clock'], placed: ['lamp'] }))
      if (y.kind === 'room') expect(y.item).toBe('clock')
    }
    expect([...kinds].sort()).toEqual(['chat', 'find', 'fish'])
  })

  it('reads well, and knows when it can be granted', () => {
    const g = guestById('nagi')!
    expect(askText(g, { kind: 'fish', fish: 'aji' })).not.toContain('{x}')
    expect(askText(g, { kind: 'room', item: 'lamp' })).toContain(itemById('lamp')!.name)
    const s = { fish: book(['aji']), foundToday: false, placed: ['lamp'] }
    expect(askReady({ kind: 'fish', fish: 'aji' }, s)).toBe(!!FISH.find((f) => f.id === 'aji'))
    expect(askReady({ kind: 'fish', fish: 'saba' }, s)).toBe(false)
    expect(askReady({ kind: 'find' }, s)).toBe(false)
    expect(askReady({ kind: 'find' }, { ...s, foundToday: true })).toBe(true)
    expect(askReady({ kind: 'room', item: 'lamp' }, s)).toBe(true)
    expect(askReady({ kind: 'room', item: 'clock' }, s)).toBe(false)
    expect(askReady({ kind: 'chat' }, s)).toBe(true)
  })
})

describe('guests: friendship and gifts', () => {
  it('meets, hears, grants once a day, and gives the gift once at GIFT_AT hearts', () => {
    let b = emptyGuests(), day = '2027-03-01'
    const g = guestOfDay(day)
    b = openToday(b, day, ctx())
    expect(b.today).toMatchObject({ day, guest: g.id, heard: false, done: false })
    expect(firstMeeting(b, g.id, day)).toBe(true)
    expect(helloOf(g, b, day)).toBe(g.say.first)
    // 同じ日に開き直しても、作り直さない
    expect(openToday(b, day, ctx({ month: 9 }))).toBe(b)
    b = hear(b, day)
    expect(b.today?.heard).toBe(true)
    expect(hear(b, day)).toBe(b)
    const got = grant(b, day)!
    expect(got.hearts).toBe(1)
    expect(got.gift).toBeNull()
    expect(got.book.today?.done).toBe(true)
    expect(grant(got.book, day)).toBeNull()
    expect(firstMeeting(got.book, g.id, day)).toBe(false)
    expect(heartsToGift(got.book, g.id)).toBe(GIFT_AT - 1)

    // その子が来る日ごとに、かなえていく → GIFT_AT こ目でお礼の品（1 回だけ）
    b = got.book
    let gifts = 0
    for (let d = 1; d < 60; d++) {
      day = addDays('2027-03-01', d)
      b = openToday(b, day, ctx())
      if (b.today!.guest !== g.id) continue
      const r = grant(b, day)!
      if (r.gift) { gifts++; expect(r.gift.id).toBe(g.gift); expect(r.hearts).toBe(GIFT_AT) }
      b = r.book
    }
    expect(gifts).toBe(1)
    expect(b.hearts[g.id]).toBeLessThanOrEqual(HEARTS_MAX)
    expect(heartsToGift(b, g.id)).toBe(0)
  })

  it('a missed day costs nothing: the next day is a new guest with a new wish', () => {
    let b = openToday(emptyGuests(), '2027-03-01', ctx())
    b = openToday(b, '2027-03-02', ctx())
    expect(b.today).toMatchObject({ day: '2027-03-02', heard: false, done: false })
    expect(Object.values(b.hearts)).toEqual([])
  })
})

describe('guests: saved on this phone', () => {
  beforeEach(() => localStorage.clear())
  it('round-trips, and survives broken or strange data', () => {
    const b = grant(hear(openToday(emptyGuests(), '2027-03-01', ctx()), '2027-03-01'), '2027-03-01')!.book
    writeGuests('t', b)
    expect(readGuests('t')).toEqual(b)
    localStorage.setItem('t', '{broken')
    expect(readGuests('t')).toEqual(emptyGuests())
    localStorage.setItem('t', JSON.stringify({ hearts: { nagi: 99, kou: -1, who: 3, misaki: 2.7 }, met: { nagi: 1, kou: '2027-03-01' }, gifts: [], today: { day: '2027-03-01', guest: 'who', ask: { kind: 'chat' } } }))
    expect(readGuests('t')).toEqual({ hearts: { nagi: HEARTS_MAX, misaki: 2 }, met: { kou: '2027-03-01' }, gifts: {}, today: null })
    localStorage.setItem('t', JSON.stringify({ today: { day: '2027-03-01', guest: 'kou', ask: { kind: 'fish', fish: 'nope' } } }))
    expect(readGuests('t').today).toBeNull()
  })
})

describe('guests: where they stand on the island', () => {
  it('stands where LaRa never walks, and LaRa can stand next to them to say hello', () => {
    for (const at of GUEST_SPOTS) {
      expect(outsideBlocked(...at), `${at}`).toBe(true)
      expect(outsideBlocked(...guestStand(at)), `${guestStand(at)}`).toBe(false)
    }
  })
})
