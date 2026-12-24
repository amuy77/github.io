// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import {
  DRIFT, DRIFT_SPOTS, SKY_BUTTON, STAMPS, STAMP_SHELLS, TSUKIMI, WISH_SHELLS, dayEventOf, driftLeft, driftOf, emptyEvents, eventGift, isFull, moonAt, moonName, nightOf,
  noteStorm, pickDrift, readEvents, skyKind, skyOpen, skyShowOf, skyWords, skyWorthWatching, stamp, stampsOfSky, stormBefore, summerFireworksDay, wish, writeEvents,
} from './events'
import { OBSTACLES, PIER, SAND, SHORE_Z } from './shop3d/outside'

const at = (y: number, m: number, d: number, h = 21, mi = 0) => new Date(y, m - 1, d, h, mi)

describe('events: the real moon', () => {
  it('is full and new on the real dates (within a day)', () => {
    // 満月 2025-01-14 07:27（日本時間）、新月 2025-01-29 21:36、満月 2026-12-24 10:28
    expect(moonAt(new Date(Date.UTC(2025, 0, 13, 22, 27))).lit).toBeGreaterThan(0.97)
    expect(moonAt(new Date(Date.UTC(2025, 0, 29, 12, 36))).lit).toBeLessThan(0.03)
    expect(isFull(moonAt(new Date(Date.UTC(2026, 11, 24, 1, 28))))).toBe(true)
  })
  it('waxes, then wanes', () => {
    const half = moonAt(new Date(Date.UTC(2025, 0, 6, 23, 56)))   // 上弦 2025-01-07 08:56
    expect(half.waxing).toBe(true)
    expect(half.lit).toBeGreaterThan(0.4)
    expect(half.lit).toBeLessThan(0.6)
    expect(moonAt(new Date(Date.UTC(2025, 0, 21, 20, 31))).waxing).toBe(false)   // 下弦 2025-01-22 05:31
  })
  it('knows the harvest moon of each year, and it is near full', () => {
    for (const [y, d] of Object.entries(TSUKIMI)) {
      expect(d.startsWith(y)).toBe(true)
      const [yy, mm, dd] = d.split('-').map(Number)
      expect(moonAt(new Date(yy, mm - 1, dd, 21)).lit, d).toBeGreaterThan(0.9)
    }
  })
})

describe('events: the night sky', () => {
  it('a night runs from 19:00 to 5:00 and belongs to the evening it started', () => {
    expect(nightOf(at(2026, 12, 13, 17))).toBeNull()
    expect(nightOf(at(2026, 12, 13, 18))).toBe('2026-12-13') // 冬は、6 時にはもう暗い
    expect(nightOf(at(2026, 6, 21, 18))).toBeNull()
    expect(nightOf(at(2026, 6, 21, 4, 50))).toBeNull() // 夏は、5 時の前に明るくなる
    expect(nightOf(at(2026, 12, 13, 19))).toBe('2026-12-13')
    expect(nightOf(at(2026, 12, 14, 3))).toBe('2026-12-13')
    expect(nightOf(at(2026, 12, 14, 5))).toBeNull()
    expect(nightOf(at(2027, 1, 1, 0, 10))).toBe('2026-12-31')
  })
  it('nothing in the daytime', () => {
    expect(skyShowOf(at(2026, 8, 12, 12), 'clear')).toEqual({ moon: null, meteors: null, shower: null, fireworks: null, milkyWay: false, stars: false })
  })
  it('shooting stars only on clear nights from 20:00; many on a shower night', () => {
    expect(skyShowOf(at(2026, 12, 13, 21), 'clear')).toMatchObject({ meteors: 'shower', shower: 'ふたご座流星群' })
    expect(skyShowOf(at(2026, 12, 14, 2), 'clear')).toMatchObject({ meteors: 'shower' })   // 13 日の夜のつづき
    expect(skyShowOf(at(2026, 12, 13, 19, 30), 'clear').meteors).toBeNull()
    expect(skyShowOf(at(2026, 12, 13, 21), 'cloudy').meteors).toBeNull()
    expect(skyShowOf(at(2026, 12, 2, 21), 'clear')).toMatchObject({ meteors: 'some', shower: null })
  })
  it('the moon shows on clear nights unless it is new', () => {
    expect(skyShowOf(at(2026, 12, 24, 21), 'clear').moon?.lit).toBeGreaterThan(0.97)
    expect(skyShowOf(at(2026, 12, 24, 21), 'rain').moon).toBeNull()
    expect(skyShowOf(at(2026, 12, 9, 21), 'clear').moon).toBeNull()   // 新月 2026-12-09
  })
  it('summer fireworks on Saturdays from July 18 through August, 19:30 to 21:00, even when cloudy', () => {
    expect(summerFireworksDay('2027-07-24')).toBe(true)
    expect(summerFireworksDay('2027-07-17')).toBe(false)   // 土曜でも、まだ
    expect(summerFireworksDay('2027-07-25')).toBe(false)   // 日曜
    expect(summerFireworksDay('2027-09-04')).toBe(false)
    expect(skyShowOf(at(2027, 7, 24, 19, 30), 'cloudy').fireworks).toBe('summer')
    expect(skyShowOf(at(2027, 7, 24, 20, 59), 'clear').fireworks).toBe('summer')
    expect(skyShowOf(at(2027, 7, 24, 21, 0), 'clear').fireworks).toBeNull()
    expect(skyShowOf(at(2027, 7, 24, 19, 29), 'clear').fireworks).toBeNull()
    expect(skyShowOf(at(2027, 7, 24, 20), 'rain').fireworks).toBeNull()
  })
  it('new year fireworks from 23:30 on New Year\'s Eve to 0:30', () => {
    expect(skyShowOf(at(2026, 12, 31, 23, 30), 'clear').fireworks).toBe('newyear')
    expect(skyShowOf(at(2027, 1, 1, 0, 29), 'cloudy').fireworks).toBe('newyear')
    expect(skyShowOf(at(2027, 1, 1, 0, 30), 'clear').fireworks).toBeNull()
    expect(skyShowOf(at(2026, 12, 31, 23, 0), 'clear').fireworks).toBeNull()
    expect(skyShowOf(at(2026, 12, 31, 23, 40), 'snow').fireworks).toBeNull()
  })
  it('the milky way on a clear Tanabata night', () => {
    expect(skyShowOf(at(2027, 7, 7, 21), 'clear').milkyWay).toBe(true)
    expect(skyShowOf(at(2027, 7, 8, 1), 'clear').milkyWay).toBe(true)
    expect(skyShowOf(at(2027, 7, 7, 21), 'cloudy').milkyWay).toBe(false)
    expect(skyShowOf(at(2027, 7, 8, 21), 'clear').milkyWay).toBe(false)
  })
  it('the sky button only shows on special nights', () => {
    expect(skyWorthWatching(skyShowOf(at(2026, 12, 2, 21), 'clear'), '2026-12-02')).toBe(false)   // ふつうの晴れた夜
    expect(skyWorthWatching(skyShowOf(at(2026, 12, 13, 21), 'clear'), '2026-12-13')).toBe(true)   // 流星群
    expect(skyWorthWatching(skyShowOf(at(2026, 12, 24, 21), 'clear'), '2026-12-24')).toBe(true)   // 満月
    expect(skyWorthWatching(skyShowOf(at(2027, 9, 15, 21), 'clear'), '2027-09-15')).toBe(true)   // お月見
    expect(skyWorthWatching(skyShowOf(at(2027, 7, 24, 20), 'cloudy'), '2027-07-24')).toBe(true)   // 花火
  })
  it('what a look at the sky stamps', () => {
    expect(stampsOfSky(skyShowOf(at(2026, 12, 24, 21), 'clear'))).toEqual(['fullmoon'])
    expect(stampsOfSky(skyShowOf(at(2027, 7, 24, 20), 'cloudy'))).toEqual(['fireworks'])
    expect(stampsOfSky(skyShowOf(at(2026, 12, 31, 23, 45), 'clear'))).toContain('newyear-fw')
    expect(stampsOfSky(skyShowOf(at(2027, 7, 7, 22), 'clear'))).toContain('milkyway')
    expect(stampsOfSky(skyShowOf(at(2026, 12, 13, 21), 'clear'))).toContain('shower')
    expect(stampsOfSky(skyShowOf(at(2026, 12, 2, 21), 'clear'))).toEqual([])
  })
})

describe('events: looking up at the sky', () => {
  it('names the moon by its phase', () => {
    expect(moonName(moonAt(new Date(Date.UTC(2026, 11, 24, 1, 28))))).toBe('満月')
    expect(moonName(moonAt(new Date(Date.UTC(2025, 1, 1, 10))))).toBe('三日月')   // 新月（1/29）の 3 日あと
    expect(moonName(moonAt(new Date(Date.UTC(2025, 0, 6, 23, 56))))).toBe('上弦の月')
    expect(moonName(moonAt(new Date(Date.UTC(2025, 0, 21, 20, 31))))).toBe('下弦の月')
  })
  it('the sky can be watched on clear nights and on fireworks nights only', () => {
    expect(skyOpen(skyShowOf(at(2026, 12, 2, 21), 'clear'))).toBe(true)
    expect(skyOpen(skyShowOf(at(2026, 12, 2, 21), 'cloudy'))).toBe(false)
    expect(skyOpen(skyShowOf(at(2026, 12, 2, 21), 'rain'))).toBe(false)
    expect(skyOpen(skyShowOf(at(2026, 12, 2, 14), 'clear'))).toBe(false)   // 昼
    expect(skyOpen(skyShowOf(at(2027, 7, 24, 20), 'cloudy'))).toBe(true)   // くもりでも花火
    expect(skyOpen(null)).toBe(false)
  })
  it('the button and LaRa\'s words follow the kind of night', () => {
    const cases: [Date, string, string, string][] = [
      [at(2026, 12, 24, 21), '2026-12-24', 'fullmoon', '満月を見る'],
      [at(2026, 12, 13, 21), '2026-12-13', 'shower', '流れ星を見る'],
      [at(2027, 7, 24, 20), '2027-07-24', 'fireworks', '花火を見る'],
      [at(2026, 12, 31, 23, 45), '2026-12-31', 'newyear-fw', '花火を見る'],
      [at(2027, 7, 7, 22), '2027-07-07', 'milkyway', '天の川を見る'],
      [at(2027, 9, 15, 21), '2027-09-15', 'tsukimi', 'お月見をする'],
      [at(2026, 12, 2, 21), '2026-12-02', 'stars', '夜空を見る'],
    ]
    for (const [when, date, kind, label] of cases) {
      const s = skyShowOf(when, kind === 'fireworks' ? 'cloudy' : 'clear')
      expect(skyKind(s, date), date).toBe(kind)
      expect(SKY_BUTTON[skyKind(s, date)], date).toBe(label)
      const [line, sub] = skyWords(s, date)
      expect(line.length, date).toBeGreaterThan(0)
      // パネルの大きい字は 1 行（スマホの幅で）に収まる長さ
      expect(line.length, line).toBeLessThanOrEqual(16)
      if (sub) expect(sub.length, sub).toBeLessThanOrEqual(30)
    }
    expect(skyWords(skyShowOf(at(2026, 12, 13, 21), 'clear'), '2026-12-13')[0]).toBe('今夜はふたご座流星群')
    // ふつうの晴れた夜は、今夜の月の名前を教えてくれる
    expect(skyWords(skyShowOf(at(2026, 12, 2, 19, 30), 'clear'), '2026-12-02')[1]).toMatch(/^今夜の月は、/)
  })
})

describe('events: days', () => {
  it('each event falls on its days', () => {
    expect(['2027-01-01', '2027-01-03'].map(dayEventOf)).toEqual(['newyear', 'newyear'])
    expect(dayEventOf('2027-01-04')).toBeNull()
    expect(['2027-07-01', '2027-07-07'].map(dayEventOf)).toEqual(['tanabata', 'tanabata'])
    expect(dayEventOf('2027-09-15')).toBe('tsukimi')
    expect(dayEventOf('2027-09-16')).toBeNull()
    expect(dayEventOf('2026-10-31')).toBe('halloween')
    expect(['2026-12-24', '2026-12-25'].map(dayEventOf)).toEqual(['christmas', 'christmas'])
    expect(dayEventOf('2026-12-26')).toBeNull()
  })
  it('a gift once a year, only on gift days', () => {
    let b = emptyEvents()
    const g = eventGift(b, 'christmas', '2026-12-24')!
    expect(g).toMatchObject({ shells: 20, what: 'クリスマスのプレゼント' })
    b = g.book
    expect(eventGift(b, 'christmas', '2026-12-25')).toBeNull()
    expect(eventGift(b, 'christmas', '2027-12-24')).not.toBeNull()
    expect(eventGift(b, 'tanabata', '2027-07-07')).toBeNull()
  })
})

describe('events: stamps and wishes', () => {
  it('the first look stamps and pays; later looks do not', () => {
    const a = stamp(emptyEvents(), 'fullmoon', '2026-12-24')
    expect(a.shells).toBe(STAMP_SHELLS)
    expect(a.book.seen.fullmoon).toBe('2026-12-24')
    expect(stamp(a.book, 'fullmoon', '2027-01-23').shells).toBe(0)
    expect(new Set(STAMPS.map((s) => s.id)).size).toBe(STAMPS.length)
  })
  it('a wish pays once a night, and wishes are counted', () => {
    const a = wish(emptyEvents(), '2026-12-13')
    const b = wish(a.book, '2026-12-13')
    const c = wish(b.book, '2026-12-14')
    expect([a.shells, b.shells, c.shells]).toEqual([WISH_SHELLS, 0, WISH_SHELLS])
    expect(c.book.wishes).toBe(3)
  })
})

describe('events: after a storm', () => {
  it('remembers the wettest and windiest of each day, for three days', () => {
    let log = noteStorm({}, '2026-12-18', 5, 3)
    log = noteStorm(log, '2026-12-18', 2, 11)
    expect(log['2026-12-18']).toEqual({ rain: 5, wind: 11 })
    log = noteStorm(log, '2026-12-21', null, null)
    expect(Object.keys(log).sort()).toEqual(['2026-12-21'])
  })
  it('things wash up the day after (or the same day once the rain stops), and typhoons are named in late summer', () => {
    const log = { '2026-12-19': { rain: 42, wind: 6 } }
    expect(stormBefore(log, '2026-12-20', 'clear')).toBe('storm')
    expect(stormBefore(log, '2026-12-20', 'rain')).toBeNull()
    expect(stormBefore(log, '2026-12-21', 'clear')).toBeNull()
    expect(stormBefore({ '2026-12-20': { rain: 0, wind: 12 } }, '2026-12-20', 'cloudy')).toBe('storm')
    expect(stormBefore({ '2027-09-01': { rain: 80, wind: 18 } }, '2027-09-02', 'clear')).toBe('typhoon')
    expect(stormBefore({ '2026-12-19': { rain: 29, wind: 9 } }, '2026-12-20', 'clear')).toBeNull()
  })
  it('three different things a day, on separate spots on the wet sand away from the pier', () => {
    for (const d of ['2026-12-20', '2027-03-01', '2027-08-15']) {
      const list = driftOf(d)
      expect(list).toHaveLength(3)
      expect(new Set(list.map((x) => x.id)).size).toBe(3)
      expect(new Set(list.map((x) => x.at.join())).size).toBe(3)
      expect(driftOf(d)).toEqual(list)
    }
    for (const [x, z] of DRIFT_SPOTS) {
      expect(z).toBeLessThan(SAND.z1)
      expect(z).toBeGreaterThan(SHORE_Z - 0.6)
      expect(x < PIER.x0 - 0.6 || x > PIER.x1 + 0.6, `${x}`).toBe(true)
      for (const o of OBSTACLES) if (o.kind === 'circle') expect(Math.hypot(x - o.x, z - o.z), `${x},${z}`).toBeGreaterThan(o.r + 0.2)
    }
    expect(DRIFT.length).toBe(4)
  })
  it('each thing can be picked once a day', () => {
    const d = '2026-12-20', [first, second] = driftOf(d)
    const a = pickDrift(emptyEvents(), first.id, d)!
    expect(a.shells).toBeGreaterThan(0)
    expect(pickDrift(a.book, first.id, d)).toBeNull()
    expect(driftLeft(a.book, d)).toHaveLength(2)
    const b = pickDrift(a.book, second.id, d)!
    expect(b.book.drift[second.id]).toBe(1)
    // 次の日は、また拾える
    const next = driftOf('2026-12-21')[0]
    expect(pickDrift(b.book, next.id, '2026-12-21')).not.toBeNull()
  })
})

describe('events: storage', () => {
  it('round-trips and drops what it does not know', () => {
    const b = { ...emptyEvents(), seen: { fullmoon: '2026-12-24' }, wishes: 2, wishNight: '2026-12-13', drift: { driftwood: 2 } }
    writeEvents('t.events', b)
    expect(readEvents('t.events')).toEqual(b)
    localStorage.setItem('t.events', JSON.stringify({ seen: { nope: 'x', meteor: '2026-12-01' }, wishes: -3, drift: { rock: 3, coconut: 'a', seaglass: 1 }, driftTaken: ['seaglass', 'rock'] }))
    expect(readEvents('t.events')).toMatchObject({ seen: { meteor: '2026-12-01' }, wishes: 0, drift: { seaglass: 1 }, driftTaken: ['seaglass'] })
    localStorage.setItem('t.events', '{oops')
    expect(readEvents('t.events')).toEqual(emptyEvents())
  })
})
