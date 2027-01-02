import { describe, expect, it } from 'vitest'
import { STAMPS as EVENTS } from '@/features/home/events'
import { CROPS, BEDS_MAX } from '@/features/home/farm'
import { FISH } from '@/features/home/fishing'
import { SPOTS } from '@/features/home/hide'
import { RELICS } from '@/features/home/isle'
import { THINGS } from '@/features/home/scope'
import { ITEMS } from '@/features/home/shells'
import { TREASURES } from '@/features/home/album'
import { OUTFITS } from '@/features/home/shop3d/outfit'
import * as castle from '@/features/home/castle'
import * as kites from '@/features/home/kites'
import * as latte from '@/features/home/latte'
import * as clothes from '@/features/home/clothes'
import * as rolls from '@/features/home/rolls'
import * as stars from '@/features/home/stars'
import * as sweets from '@/features/home/sweets'
import * as tunes from '@/features/home/tunes'
import { PLAY_ROOM, fitPlay, jsonbBytes, mergePlay, samePlay, type PlayData } from './playBook'

/** サーバーの表の決まり（supabase の shop_play・club_play・club_family_play）。こえると保存をことわられて、遊んだ記録がサーバーに残らなくなる */
const LIMIT = 60_000
const D = '2027-12-31', T = 1_830_000_000_000
const got = (list: readonly { id: string }[]) => Object.fromEntries(list.map((x) => [x.id, { n: 9999, first: D }]))
const rows = <X extends object>(n: number, x: X) => Array.from({ length: n }, (_, i) => ({ id: `0${(T + i).toString(36)}zz`, day: D, ...x }))
/** 全部の遊びを、しまえるだけいっぱいに遊んだ記録 */
const full: PlayData = {
  v: 1,
  by: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`device-${i}-abcdefghij`, 99999])),
  finds: { treasures: Object.fromEntries(TREASURES.map((t) => [t.id, { n: 9999, first: D }])), outfits: Object.fromEntries(OUTFITS.map((o) => [String(o), D])), pickedOn: D },
  fish: { caught: Object.fromEntries(FISH.map((f) => [f.id, { n: 9999, best: 123.4, first: D }])), day: D, used: 9, more: 9, taught: true },
  shells: { n: 99999, owned: Object.fromEntries(ITEMS.map((i) => [i.id, D])), off: ITEMS.map((i) => i.id), float: 'float-hyuganatsu', day: D, find: true },
  room: { wall: 'wall-xxxxxxxx', floor: 'floor-xxxxxxxx', rug: 'rug-xxxxxxxx', spots: Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`spot-name-${i}`, 'furniture-name'])) },
  events: { seen: Object.fromEntries(EVENTS.map((e) => [e.id, D])), wishes: 9999, wishNight: D, gifts: Object.fromEntries(EVENTS.flatMap((e) => [2027, 2028, 2029].map((y) => [`${e.id}-${y}`, D]))), drift: {}, driftDay: D, driftTaken: [], said: Object.fromEntries(EVENTS.map((e) => [e.id, D])) },
  gacha: { n: 9999, dup: false, recent: Array(6).fill('yard-xxxxxxxxxx') },
  yard: { put: Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`${i % 10},${Math.floor(i / 10)}`, ['yard-hibiscus', 3]])) },
  farm: { beds: Object.fromEntries(Array.from({ length: BEDS_MAX }, (_, i) => [i, ['kabocha-xx', D]])), got: got(CROPS), odd: Object.fromEntries(CROPS.map((c) => [c.id, D])) },
  scope: { seen: got(THINGS), last: { at: `${D}.4`, id: 'xxxxxxxxxx' } },
  isle: { day: D, found: [0, 1, 2, 3], got: got(RELICS) },
  hide: { day: D, n: 9, got: got(SPOTS) },
  sweets: { day: D, n: 9, all: 9999, list: rows(sweets.KEEP, { s: `aa${'azz'.repeat(sweets.TOP_MAX)}` }), got: got(sweets.SECRETS) },
  castle: { day: D, n: 9, cur: '0abcdefghizz', curT: T, list: rows(castle.KEEP, { s: 'Aabcdef'.repeat(20), t: T, paid: D }), got: got(castle.SECRETS) },
  stars: { day: D, n: 9, list: rows(stars.KEEP, { k: 11, s: 'AB'.repeat(stars.MAX_LINES), w: '*a', t: T }), got: got(stars.SECRETS) },
  tunes: { day: D, n: 9, list: rows(tunes.KEEP, { s: '0'.repeat(tunes.MAX), d: 'kururin', v: 1, w: '*a' }), got: got(tunes.SECRETS) },
  kites: { day: D, n: 9, list: rows(kites.KEEP, { k: 'abcd' }), got: got(kites.SECRETS), met: got(kites.MEETS) },
  rolls: { day: D, n: 9, list: rows(rolls.KEEP, { c: 'abcdef' }), got: got(rolls.SECRETS) },
  lattes: { day: D, n: 9, list: rows(latte.KEEP, { s: 'a'.repeat(Math.floor(latte.ROOM / latte.KEEP)), w: 'l' }), got: got(latte.SECRETS) },
  clothes: { day: D, n: 9, list: rows(clothes.KEEP, { s: 'a'.repeat(Math.floor(clothes.ROOM / clothes.KEEP)), w: 'f' }), got: got(clothes.SECRETS), wear: { id: '000000001aa', day: D, at: T } },
}

/** 「食べたもの」の記録。30 品を、days 日ずつ */
const eaten = (days: number) => ({ ate: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`0a1b2c3d-0000-4000-8000-00000000${1000 + i}`, { name: 'ひゅうがなつのチーズケーキ', section: 'sweets', days: Array.from({ length: days }, (_, k) => `2027-01-${10 + (k % 20)}`) }])) })
const menu = eaten(35)
const listOf = (d: PlayData, p: 'castle' | 'sweets' | 'lattes' | 'rolls') => (d[p] as { list: { id: string }[] }).list

describe('遊んだ記録の大きさ', () => {
  it('Postgres の jsonb と同じ数え方（すき間・日本語は 3 バイト）', () => {
    const v = { b: [1, 'あ', null, { c: '\\"' }], a: {}, d: [], u: undefined }
    expect(jsonbBytes(v)).toBe(new TextEncoder().encode('{"b": [1, "あ", null, {"c": "\\\\\\""}], "a": {}, "d": []}').length)
  })
  it('全部の遊びをいっぱいまで遊んでも、サーバーの決まりをこえない。へるのは、古い作品だけ', () => {
    const all: PlayData = { ...full, menu }
    expect(jsonbBytes(full)).toBeGreaterThan(LIMIT)
    const fit = fitPlay(all)
    expect(jsonbBytes(fit)).toBeLessThanOrEqual(PLAY_ROOM)
    // 2 日に 1 回、4 品ずつ、3 年食べつづけた人でも、保存はできる
    expect(jsonbBytes(fitPlay({ ...full, menu: eaten(70) }))).toBeLessThan(LIMIT)
    // 図かん・貝がら・食べたものは、そのまま
    for (const p of ['finds', 'fish', 'shells', 'room', 'events', 'yard', 'farm', 'menu'] as const) expect(fit[p]).toEqual(all[p])
    for (const p of ['sweets', 'castle', 'stars', 'tunes', 'kites', 'rolls', 'lattes', 'clothes'] as const) {
      const a = all[p] as { list: { id: string }[]; got: object }, b = fit[p] as { list: { id: string }[]; got: object }
      expect(b.got).toEqual(a.got)
      expect(b.list.length).toBeGreaterThanOrEqual(6)
      // 残っているのは、あたらしいほうから
      if (p !== 'castle') expect(b.list).toEqual(a.list.slice(-b.list.length))
    }
  })
  it('いま浜辺に立っているお城は、いちばん古くても、外さない', () => {
    const cur = listOf(full, 'castle')[0].id, fit = fitPlay({ ...full, menu, castle: { ...full.castle, cur } })
    expect(listOf(fit, 'castle').length).toBeLessThan(castle.KEEP)
    expect(listOf(fit, 'castle')[0].id).toBe(cur)
  })
  it('ふつうに遊んだ大きさなら、なにも外さない。何度合わせても、同じ答え', () => {
    const half: PlayData = { ...full, sweets: { ...full.sweets, list: listOf(full, 'sweets').slice(0, 50) }, castle: { ...full.castle, list: listOf(full, 'castle').slice(0, 15) }, stars: { day: D, n: 1, list: [], got: {} } }
    expect(fitPlay(half)).toBe(half)
    const { v: _v, by: _by, ...mine } = full, once = mergePlay(mine, null, null)
    expect(jsonbBytes(once)).toBeLessThanOrEqual(PLAY_ROOM)
    // 外したものを、まだ持っているスマホで合わせなおしても、行ったり来たりしない
    expect(samePlay(mergePlay(mine, once, once), once)).toBe(true)
  })
})
