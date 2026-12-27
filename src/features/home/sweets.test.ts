// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { NEW_BONUS } from './shells'
import {
  BAKE_SHELLS, BASES, CREAMS, EMPTY_SWEETS, KEEP, PAID, SECRETS, SHELF, TOPS, TOP_MAX, addTop, bake, decode, encode, heightAt, newId, nextSpot, placeOn,
  readSweets, secretOf, shelfOf, sweetName, sweetsCount, tasteOf, tidyRows, writeSweets, type BaseId, type Sweet, type SweetBook, type TopId,
} from './sweets'

const D = '2026-12-27'
const sweet = (base: BaseId, cream: Sweet['cream'], ...tops: [TopId, number, number][]): Sweet => ({ base, cream, tops: tops.map(([id, u, v]) => { const [a, b] = placeOn(base, u, v); return { id, u: a, v: b } }) })
const press = (s: Sweet, id: TopId, n: number) => { for (let i = 0; i < n; i++) s = addTop(s, id)!; return s }

describe('おかしづくりの決まり', () => {
  it('ひとことは 22 文字まで・小さい子にも読める字で。覚えておく 1 文字は重ならない', () => {
    for (const x of [...BASES, ...CREAMS, ...TOPS, ...SECRETS]) expect([...x.line].length, x.line).toBeLessThanOrEqual(22)
    for (const list of [BASES, CREAMS, TOPS]) expect(new Set(list.map((x) => x.c)).size).toBe(list.length)
  })
  it('ごっこのおかし: 味・材料・アレルギーに聞こえる言葉や、LaRa の設定に無い言い方は使わない', () => {
    for (const x of [...BASES, ...CREAMS, ...TOPS, ...SECRETS]) expect(`${x.name}${x.line}`, x.name).not.toMatch(/チョコ|バニラ|いちご|苺|ミルク|牛乳|たまご|卵|小麦|ナッツ|ピーナ|抹茶|レモン|みかん|日向夏|マンゴー|アレル|円|おまえ/)
  })
  it('のせるところ: ふちの外はふちへ、ドーナツのあなの中は輪の上へ。覚えて読んでも、同じ場所', () => {
    for (const { id } of BASES) for (const [u, v] of [[0, 0], [3, 0], [-1, -1], [0.1, 0.05], [0.3, -0.6]]) {
      const [a, b] = placeOn(id, u, v), r = Math.hypot(a, b)
      expect(r, id).toBeLessThan(0.9)
      if (id === 'donut') expect(r).toBeGreaterThan(0.38)
      expect(heightAt(id, a, b), id).toBeGreaterThan(0.25)
      const s: Sweet = { base: id, cream: 'umi', tops: [{ id: 'star', u: a, v: b }] }
      const again = decode(encode(s))!
      expect(encode(again)).toBe(encode(s))
      expect(again.tops[0].u).toBeCloseTo(a, 6); expect(again.tops[0].v).toBeCloseTo(b, 6)
    }
  })
  it('ボタンで何回押しても、重ならないように空いているところへのる。12 こまで', () => {
    for (const { id } of BASES) {
      let s: Sweet = { base: id, cream: 'tsuki', tops: [] }
      for (let i = 0; i < TOP_MAX; i++) {
        const p = nextSpot(id, s.tops)
        for (const t of s.tops) expect(Math.hypot(t.u - p[0], t.v - p[1]), `${id} ${i}`).toBeGreaterThan(id === 'pudding' ? 0.1 : 0.2)
        s = addTop(s, 'star')!
      }
      expect(addTop(s, 'star')).toBeNull()
      expect(encode(s)).toHaveLength(2 + TOP_MAX * 3)
    }
  })
  it('読めないものは、おかしにしない', () => {
    for (const c of ['', 'a', 'zz', 'aas', 'aaszz', 'aaqaa', 'aa' + 'saa'.repeat(13)]) expect(decode(c), c).toBeNull()
    expect(decode('aa')).toEqual({ base: 'cake', cream: 'tsuki', tops: [] })
  })
  it('名前は、色・いちばん多いもの・かたち', () => {
    expect(sweetName(sweet('tart', 'umi', ['star', 0, 0], ['star', 0.5, 0], ['gem', -0.5, 0]))).toBe('海いろの、星のタルト')
    expect(sweetName(sweet('cup', 'yuuyake', ['star', 0, 0], ['leaf', 0.5, 0]))).toBe('夕やけいろの、ヤシの葉のカップケーキ')
    expect(sweetName(sweet('cookie', 'sakura'))).toBe('さくらいろの、クッキー')
  })
  it('ひとことは、かたち・色・いちばん多いもののどれか', () => {
    const s = sweet('tart', 'umi', ['star', 0, 0])
    expect([0, 0.4, 0.99].map((r) => tasteOf(s, () => r).key)).toEqual(['sweets.base.tart', 'sweets.cream.umi', 'sweets.top.star'])
    expect(tasteOf(sweet('tart', 'umi'), () => 0.99).key).toBe('sweets.cream.umi')
  })
})

describe('ひみつのおかし', () => {
  it('図かんの絵のとおりに作ると、そのおかしになる', () => {
    expect(SECRETS).toHaveLength(12)
    for (const s of SECRETS) expect(s.is(s.art), s.name).toBe(true)
  })
  it('手がかりのとおり、ボタンだけでも作れる（顔と輪は、タップして置く）', () => {
    const plain = (base: BaseId, cream: Sweet['cream']): Sweet => ({ base, cream, tops: [] })
    for (const { id } of BASES) {
      expect(secretOf(EMPTY_SWEETS, press(plain(id, 'yozora'), 'star', 5))?.id, id).toBe('yozora')
      expect(secretOf(EMPTY_SWEETS, press(plain(id, 'umi'), 'shell', 4))?.id, id).toBe('hama')
      expect(secretOf(EMPTY_SWEETS, press(plain(id, 'sakura'), 'heart', 3))?.id, id).toBe('heart')
      expect(secretOf(EMPTY_SWEETS, press(plain(id, 'tsuki'), 'moon', 1))?.id, id).toBe('tsukimi')
      expect(secretOf(EMPTY_SWEETS, plain(id, 'umi'))?.id, id).toBe('mama')
    }
    // 顔: 目、目、口の順に押しても、顔になるかたちがある
    expect(secretOf(EMPTY_SWEETS, sweet('cake', 'tsuki', ['heart', -0.4, -0.2], ['heart', 0.42, -0.25], ['moon', 0.05, 0.4]))?.id).toBe('kao')
    expect(secretOf(EMPTY_SWEETS, sweet('cake', 'tsuki', ['heart', -0.4, 0.5], ['heart', 0.42, 0.5], ['moon', 0.05, 0.4]))).toBeNull()
  })
  it('ふつうのおかしは、ひみつのおかしにならない', () => {
    for (const s of [sweet('cake', 'umi', ['star', 0, 0]), sweet('tart', 'tsuki', ['gem', 0, 0], ['gem', 0.4, 0]), sweet('donut', 'umi', ...Array.from({ length: 9 }, (_, i): [TopId, number, number] => ['star', Math.sin(i * 0.7), Math.cos(i * 0.7)]))]) expect(secretOf(EMPTY_SWEETS, s)).toBeNull()
  })
  it('いくつかに当てはまるときは、まだ作っていないほう', () => {
    const s = press({ base: 'cake', cream: 'yozora', tops: [] }, 'star', 12)
    expect(secretOf(EMPTY_SWEETS, s)?.id).toBe('tenko')
    expect(secretOf({ got: { tenko: { n: 1, first: D } } }, s)?.id).toBe('yozora')
    expect(secretOf({ got: { tenko: { n: 1, first: D }, yozora: { n: 1, first: D } } }, s)?.id).toBe('tenko')
  })
})

describe('できた！', () => {
  const s = sweet('tart', 'umi', ['star', 0, 0])
  it('貝がらは 1 日 3 回まで。ひみつのおかしにはじめてなったら、いつでも少し多い。次の日は、また 1 回目から', () => {
    let b: SweetBook = EMPTY_SWEETS
    for (let i = 0; i < PAID; i++) { const r = bake(b, D, s); expect(r.shells).toBe(BAKE_SHELLS); b = r.book }
    expect(bake(b, D, s).shells).toBe(0)
    const plain = bake(b, D, sweet('cake', 'umi'))
    expect(plain).toMatchObject({ isNew: true, shells: NEW_BONUS, name: 'そのまんま', taste: { key: 'sweets.mama' } })
    expect(bake(plain.book, D, sweet('tart', 'umi'))).toMatchObject({ isNew: false, shells: 0 })
    expect(bake(plain.book, '2026-12-28', s).shells).toBe(BAKE_SHELLS)
    expect(plain.book).toMatchObject({ n: 4, all: 4, got: { mama: { n: 1, first: D } } })
    expect(sweetsCount(plain.book)).toEqual({ got: 1, all: 12 })
  })
  it('作った順に、ショーケースの 12 か所へ。いっぱいになったら、いちばん古いものの場所に入る（ほかは動かない）', () => {
    let b: SweetBook = EMPTY_SWEETS, t = 1_800_000_000_000
    expect(shelfOf(b)).toEqual({ at: Array(SHELF).fill(null), fresh: -1 })
    const make = (x: Sweet) => { b = bake(b, D, x, newId(t++, () => 0)).book }
    make(s); expect(shelfOf(b).fresh).toBe(0)
    for (let i = 1; i < SHELF; i++) make(sweet('cake', CREAMS[i % 6].id))
    expect(shelfOf(b).fresh).toBe(11); expect(shelfOf(b).at.every(Boolean)).toBe(true)
    const was = shelfOf(b).at
    make(sweet('donut', 'sakura'))
    expect(shelfOf(b).fresh).toBe(0); expect(shelfOf(b).at[0]?.base).toBe('donut'); expect(shelfOf(b).at.slice(1)).toEqual(was.slice(1))
    for (let i = 0; i < 100; i++) make(sweet('cookie', 'umi'))
    expect(b.list).toHaveLength(KEEP); expect(b.all).toBe(113); expect(shelfOf(b).fresh).toBe(112 % 12)
  })
  it('いっぱいまでしまっても、記録は小さい', () => {
    let b: SweetBook = EMPTY_SWEETS
    const full = press({ base: 'cake', cream: 'yozora', tops: [] }, 'star', 12)
    for (let i = 0; i < KEEP + 5; i++) b = bake(b, D, full, newId(1_800_000_000_000 + i, () => 0)).book
    expect(JSON.stringify(b).length).toBeLessThan(11_000)
  })
})

describe('端末に覚える', () => {
  beforeEach(() => localStorage.clear())
  it('書いて読むと同じ。こわれたところは外す・知らないかたちは消さない', () => {
    const b = bake(bake(EMPTY_SWEETS, D, sweet('cake', 'umi')).book, D, sweet('cup', 'tsuki', ['moon', 0, 0])).book
    writeSweets('k', b)
    expect(readSweets('k')).toEqual(b)
    localStorage.setItem('k', '{broken'); expect(readSweets('k')).toEqual(EMPTY_SWEETS)
    localStorage.setItem('k', JSON.stringify({ day: 'x', n: 3, all: 'a', list: [{ id: 'abcdefg', day: D, s: 'zz' }, { id: 'abcdefg', day: D, s: 'aa' }, { id: '!', day: D, s: 'aa' }, 3, { id: 'abcdeff', day: D, s: 'zz' }], got: { kao: { n: 2, first: D }, mama: { n: -1 }, later: { n: 1, first: D } } }))
    expect(readSweets('k')).toEqual({ day: null, n: 0, all: 2, list: [{ id: 'abcdeff', day: D, s: 'zz' }, { id: 'abcdefg', day: D, s: 'aa' }], got: { kao: { n: 2, first: D }, later: { n: 1, first: D } } })
    expect(tidyRows('x')).toEqual([])
  })
  it('書いたら、ほかの画面にも知らせる', () => {
    let n = 0; const on = () => { n++ }
    window.addEventListener('lara-sweets', on); writeSweets('k', EMPTY_SWEETS); window.removeEventListener('lara-sweets', on)
    expect(n).toBe(1)
  })
})
