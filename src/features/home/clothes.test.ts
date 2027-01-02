import { beforeEach, describe, expect, it } from 'vitest'
import { addDays } from '@/lib/dates'
import { ASK, ASLEEP, CLOTHES_SHELLS, COLORS, CUTS, EMPTY_CLOTHES, FIRST_CLOTHES, HUNG, KEEP, MAX_CODE, PAID, PAINTS, PICTURE_COUNT, PRINTS, ROOM, SECRETS, WHERES, clothesCount, clothesName, decode, encode, goTo, hungOn, randomOps, readClothes, remarkOf, secretOf, sew, startWith, tidyRows, tidyWear, trimmings, wearIt, wornOn, writeClothes, type Clothes, type ClothesBook } from './clothes'
import { GRID, STAMPS, costOf, encodeOps, fromGrid, type Op } from './latte'
import { NEW_BONUS } from './shells'

const D = '2027-01-02', Y = '2027-01-01'
/** 0〜1 を、順番に返す（同じ並びなら、いつも同じ結果） */
const seq = (seed: number) => { let x = seed; return () => (x = (x * 16807) % 2147483647) / 2147483647 }
const line = (c: number, n: number, m: 0 | 1 | 2 = 0): Op => ({ k: 'line', c, m, p: Array.from({ length: n }, (_, i) => [(10 + i * 7) % GRID, (40 + i * 3) % GRID]).flat() })
const by = (cut: string, color: string, print: string, ops: readonly Op[] = []): Clothes => ({ cut: CUTS.findIndex((x) => x.id === cut), color: COLORS.findIndex((x) => x.id === color), print: PRINTS.findIndex((x) => x.id === print), ops })
const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }, window: { dispatchEvent: () => true } })
})

describe('おようふくづくり: ふくを文字で覚える', () => {
  it('どのふくも、文字にして、もどすと同じ。長さは 3 ＋ costOf の合計', () => {
    const all: Clothes[] = [...FIRST_CLOTHES, ...SECRETS.map((s) => s.sample), ...CUTS.map((_, i) => startWith(i)),
      ...CUTS.flatMap((_, cut) => COLORS.flatMap((_, color) => PRINTS.map((_, print) => ({ cut, color, print, ops: randomOps({ color }, seq(cut * 97 + color * 31 + print + 1)) })))),
      by('overall', 'kon', 'hoshi', [line(PAINTS.length - 1, 60, 2), { k: 'stamp', s: STAMPS.length - 1, m: 1, p: [0, GRID - 1] }])]
    for (const c of all) {
      const s = encode(c)
      expect(decode(s)).toEqual(c)
      expect(s.length).toBe(3 + c.ops.reduce((n, o) => n + costOf(o), 0))
      // JSON にしても、長くならない文字だけ（サーバーの大きさの決まりのため）
      expect(JSON.stringify(s).length).toBe(s.length + 2)
      expect(tidyRows([{ id: '000000001aa', day: D, s }])).toHaveLength(1)
    }
  })
  it('こわれた文字は、読まない。「のばす」は、ラテだけ', () => {
    const ok = encode(by('shirt', 'shiro', 'muji', [line(0, 5)]))
    for (const s of ['', 'a', 'aa', 'zaa', 'aza', 'aaz', 'aaa"', 'aaaあ', ok.slice(0, -1), `aaa${encodeOps([{ k: 'pull', m: 0, p: [1, 1, 9, 9] }])}`]) expect(decode(s), s).toBeNull()
    expect(decode('aaa')).toEqual(by('shirt', 'shiro', 'muji'))
  })
})

describe('おようふくづくり: ひみつのふく', () => {
  it('見本のふくで、ちゃんと見つかる（ほかのひみつと、まちがえない）', () => {
    expect(Object.fromEntries(SECRETS.map((s) => [s.id, secretOf(s.sample)?.id]))).toEqual(Object.fromEntries(SECRETS.map((s) => [s.id, s.id])))
  })
  it('いくつもあてはまるときは、まだ見つけていないものから', () => {
    const paws = SECRETS.find((s) => s.id === 'nyanko')!.sample, both: Clothes = { ...by('onepiece', 'kon', 'hoshi'), ops: paws.ops }
    const a = secretOf(both)!, b = secretOf(both, { [a.id]: 1 })!
    expect([a.id, b.id].sort()).toEqual(['nyanko', 'yozora'])
    expect(secretOf(both, { [a.id]: 1, [b.id]: 1 })?.id).toBe(a.id)
  })
  it('はじめのぬのに、ちょっとかいただけでは、ひみつにならない', () => {
    for (let i = 0; i < CUTS.length; i++) for (const ops of [[], [line(0, 5), line(1, 6)]]) expect(secretOf({ ...startWith(i), ops }), CUTS[i].id).toBeNull()
  })
  it('言葉の長さ: ひとこと 22 文字・名前 14 文字まで。同じ番号は無い', () => {
    for (const s of [...SECRETS, ...WHERES, ASK, ASLEEP]) expect(s.line.length, s.line).toBeLessThanOrEqual(22)
    for (const s of SECRETS) expect(s.name.length, s.id).toBeLessThanOrEqual(14)
    for (const list of [SECRETS.map((s) => s.id), WHERES.map((w) => w.c), WHERES.map((w) => w.id), CUTS.map((c) => c.id), COLORS.map((c) => c.id), PRINTS.map((p) => p.id), PAINTS.map((p) => p.id)]) expect(new Set(list).size).toBe(list.length)
    for (const c of CUTS) for (const w of WHERES) expect(`${w.name}の${c.name}`.length).toBeLessThanOrEqual(14)
  })
})

describe('おようふくづくり: おまかせ', () => {
  const inside = (o: Op) => { for (const v of o.p) expect(Math.abs(fromGrid(v))).toBeLessThan(0.95) }
  it('どの絵も、ふくの中におさまって、短い。ぬのと同じ色では、かかない', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 300; i++) for (const [color, c] of COLORS.entries()) {
      const ops = randomOps({ color }, seq(i * 31 + 7))
      seen.add(ops.map((o) => o.k + o.m + o.p.length).join())
      expect(ops.length).toBeGreaterThan(0)
      expect(encodeOps(ops).length).toBeLessThan(MAX_CODE / 2)
      for (const o of ops) { inside(o); if (o.k === 'line') expect(PAINTS[o.c].id).not.toBe(c.id) }
    }
    expect(seen.size).toBe(PICTURE_COUNT)
  })
  it('自分の絵へのかざりは、四すみにだけ（絵のじゃまをしない）', () => {
    for (let i = 0; i < 200; i++) for (const o of trimmings(seq(i * 13 + 3))) { inside(o); expect(o.k).toBe('stamp'); for (const v of o.p) expect(Math.abs(fromGrid(v))).toBeGreaterThan(0.6) }
  })
})

describe('おようふくづくり: できあがり', () => {
  const plain = by('shirt', 'pink', 'check', [line(0, 5), line(1, 6)])
  it(`貝がらは 1 日 ${PAID} 回まで。はじめてのひみつは、いつでも少し多い`, () => {
    let b: ClothesBook = EMPTY_CLOTHES
    for (let i = 0; i < PAID + 2; i++) { const r = sew(b, D, plain, i); expect(r.shells).toBe(i < PAID ? CLOTHES_SHELLS : 0); expect(r.secret).toBeNull(); b = r.book }
    const first = sew(b, D, SECRETS[0].sample, 99)
    expect(first).toMatchObject({ isNew: true, shells: NEW_BONUS, secret: { id: SECRETS[0].id } })
    const again = sew(first.book, D, SECRETS[0].sample, 100)
    expect(again).toMatchObject({ isNew: false, shells: 0 }); expect(again.book.got[SECRETS[0].id]).toEqual({ n: 2, first: D })
    expect(sew(again.book, '2027-01-03', plain, 101).shells).toBe(CLOTHES_SHELLS)
    expect(clothesCount(again.book)).toEqual({ got: 1, all: SECRETS.length })
  })
  it('作ったら、その日はずっときている。行き先が、ふくの名前になる（答えなくても、のこる）', () => {
    const r = sew(EMPTY_CLOTHES, D, plain, 1)
    expect(wornOn(r.book, D)).toMatchObject({ row: { id: r.row.id }, own: false })
    expect(clothesName(r.row)).toBe('ピンクのシャツ')
    const named = goTo(r.book, r.row.id, WHERES.find((w) => w.id === 'umi')!)
    expect(clothesName(named.list[0])).toBe('うみのシャツ')
    // つぎの日は、いつものふく（1 まいしか無いうちは、自分ではえらばない）
    for (let i = 1; i < 30; i++) expect(wornOn(named, addDays(D, i))).toBeNull()
  })
  it('図かんから、もう一度きる・いつものふくにもどす（あとからえらんだほう）', () => {
    const a = sew(EMPTY_CLOTHES, Y, plain, 1000), b = sew(a.book, D, startWith(1), 2000).book
    expect(wornOn(b, D)!.row.id).not.toBe(a.row.id)
    const back = wearIt(b, D, a.row.id, 1500)   // スマホの時計が遅れていても、あとからえらんだことになる
    expect(back.wear!.at).toBeGreaterThan(b.wear!.at); expect(wornOn(back, D)!.row.id).toBe(a.row.id)
    const usual = wearIt(back, D, null, 3000)
    expect(wornOn(usual, D)).toBeNull(); expect(usual.list).toEqual(b.list)
    // しまいきれなくて、もう無いふくなら、いつものふく
    expect(wornOn({ ...b, wear: { id: '00000zzzzaa', day: D, at: 9 } }, D)).toBeNull()
  })
  it('2 まいになったら、LaRa が自分でえらぶ日もある。どのスマホでも同じふく・着せ替えを決めてある日は、えらばない', () => {
    let b = sew(EMPTY_CLOTHES, Y, plain, 1).book
    for (let i = 1; i < 5; i++) b = sew(b, Y, startWith(i % 4), i * 10).book
    const days = Array.from({ length: 120 }, (_, i) => addDays(D, i + 1)), on = days.filter((d) => wornOn(b, d))
    expect(on.length).toBeGreaterThan(120 / 6); expect(on.length).toBeLessThan(120 / 2)
    expect(new Set(on.map((d) => wornOn(b, d)!.row.id)).size).toBeGreaterThan(2)
    for (const d of days) { expect(wornOn(b, d)).toEqual(wornOn({ ...b, wear: null }, d)); expect(wornOn(b, d, false)).toBeNull() }
    for (const d of on) expect(wornOn(b, d)!.own).toBe(true)
  })
  it('ロープには、あたらしい 3 まい。きているふくは、ほしていない。まだ無ければ、はじめの 1 まい', () => {
    expect(hungOn(EMPTY_CLOTHES)).toEqual(FIRST_CLOTHES)
    let b: ClothesBook = EMPTY_CLOTHES
    for (let i = 0; i < 4; i++) b = sew(b, D, startWith(i), i * 10).book
    expect(hungOn(b)).toEqual([3, 2, 1].map(startWith)); expect(hungOn(b)).toHaveLength(HUNG)
    expect(hungOn(b, wornOn(b, D)!.row.id)).toEqual([2, 1, 0].map(startWith))
    const one = sew(EMPTY_CLOTHES, D, plain, 1)
    expect(hungOn(one.book, one.row.id)).toEqual(FIRST_CLOTHES)
  })
  it('LaRa の返事: はじめてのひみつ → その言葉。二度目からは、行き先への返事', () => {
    const s = SECRETS[2], w = WHERES[0]
    expect(remarkOf(s, true, w)).toEqual({ key: `clothes.${s.id}`, line: s.line })
    expect(remarkOf(s, false, w)).toEqual({ key: `clothes.go.${w.id}`, line: w.line })
    expect(remarkOf(null, false, w).key).toBe(`clothes.go.${w.id}`)
  })
})

describe('おようふくづくり: しまっておく', () => {
  it(`${KEEP} まい・${ROOM} 文字まで（古いものから、しまう）`, () => {
    let b: ClothesBook = EMPTY_CLOTHES
    for (let i = 0; i < 40; i++) b = sew(b, D, { ...startWith(i % 4), ops: [line(i % 6, 5)] }, i * 1000).book
    expect(b.list).toHaveLength(KEEP)
    const big: Clothes = { ...startWith(0), ops: [line(0, 380)] }
    expect(encode(big).length).toBeLessThanOrEqual(MAX_CODE)
    for (let i = 0; i < 20; i++) b = sew(b, D, big, 1e6 + i * 1000).book
    expect(b.list.reduce((n, r) => n + r.s.length, 0)).toBeLessThanOrEqual(ROOM)
    expect(b.list.length).toBeGreaterThanOrEqual(6)
    expect(wornOn(b, D)!.row).toEqual(b.list.at(-1))
  })
  it('読めない行は、すてる。同じふくなら、行き先があるほう。こわれた記録でも、とまらない', () => {
    const row = { id: '000000001aa', day: D, s: encode(FIRST_CLOTHES[0]) }
    expect(tidyRows([row, null, 3, { id: 1 }, { ...row, id: '000000002aa', s: '9' }, { ...row, id: '000000003aa', w: 'zz' }]).map((r) => [r.id, r.w])).toEqual([['000000001aa', undefined], ['000000003aa', undefined]])
    for (const two of [[row, { ...row, w: 'b' }], [{ ...row, w: 'b' }, row]]) expect(tidyRows(two)).toEqual([{ ...row, w: 'b' }])
    for (const bad of [null, 3, {}, { id: 'x', day: D, at: 1 }, { id: '', day: 'あした', at: 1 }]) expect(tidyWear(bad)).toBeNull()
    expect(tidyWear({ id: '', day: D, at: 5, more: 1 })).toEqual({ id: '', day: D, at: 5 })
    for (const bad of ['{', '3', '{"list":5,"got":[],"wear":7}']) { store.set('k', bad); expect(readClothes('k')).toEqual(EMPTY_CLOTHES) }
    // 知らないひみつ（もっと新しいアプリで見つけたもの）は、消さずに残す。数には入れない
    store.set('k', '{"got":{"nope":{"n":1,"first":"2026-12-01"}}}')
    expect(readClothes('k').got).toEqual({ nope: { n: 1, first: '2026-12-01' } }); expect(clothesCount(readClothes('k')).got).toBe(0)
    const b = goTo(sew(EMPTY_CLOTHES, Y, SECRETS[0].sample, 5).book, '', WHERES[0])
    writeClothes('k', b); expect(readClothes('k')).toEqual(b)
  })
})
