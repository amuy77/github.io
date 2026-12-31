import { beforeEach, describe, expect, it } from 'vitest'
import { EMPTY_LATTES, FIRST_LATTE, GRID, KEEP, LATTE_SHELLS, MAX_CODE, PAID, PATTERN_COUNT, ROOM, SAUCES, SECRETS, STAMPS, WHATS, DRINKS, decode, encode, encodeOps, costOf, fromGrid, latteName, latteOf, lattesCount, lengthOf, nameRow, randomOps, readLattes, remarkOf, secretOf, serve, tidyRows, toGrid, trimmings, writeLattes, type Latte, type LatteBook, type Op } from './latte'
import { NEW_BONUS } from './shells'

const D = '2026-12-31', Y = '2026-12-30'
/** 0〜1 を、順番に返す（同じ並びなら、いつも同じ結果） */
const seq = (seed: number) => { let x = seed; return () => (x = (x * 16807) % 2147483647) / 2147483647 }
const line = (c: number, n: number, m: 0 | 1 | 2 = 0): Op => ({ k: 'line', c, m, p: Array.from({ length: n }, (_, i) => [(10 + i * 7) % GRID, (40 + i * 3) % GRID]).flat() })
const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }, window: { dispatchEvent: () => true } })
})

describe('お絵かきラテ: 絵を文字で覚える', () => {
  it('どの絵も、文字にして、もどすと同じ。長さは costOf の合計', () => {
    const all: Latte[] = [FIRST_LATTE, ...SECRETS.map((s) => s.sample), ...DRINKS.flatMap((d) => Array.from({ length: 24 }, (_, i) => ({ drink: d.id, ops: randomOps(d.id, seq(i * 97 + 1)) }))),
      { drink: 'cocoa', ops: [line(5, 60, 2), { k: 'pull', m: 1, p: [0, 0, GRID - 1, GRID - 1] }, { k: 'stamp', s: STAMPS.length - 1, m: 2, p: [45, 0] }] }]
    for (const l of all) {
      const s = encode(l)
      expect(decode(s)).toEqual(l)
      expect(s.length).toBe(1 + l.ops.reduce((n, o) => n + costOf(o), 0))
      // JSON にしても、長くならない文字だけ（サーバーの大きさの決まりのため）
      expect(JSON.stringify(s).length).toBe(s.length + 2)
      expect(s).toMatch(/^[\x20-\x7e]*$/)
    }
  })
  it('まん中・ふちは、ちょうどに乗る', () => {
    for (const v of [-1, 0, 1]) expect(fromGrid(toGrid(v))).toBe(v)
    expect(toGrid(9)).toBe(GRID - 1); expect(toGrid(-9)).toBe(0)
  })
  it('こわれた文字は、読まない', () => {
    for (const s of ['', 'z', 'a"', 'aあ', encode({ drink: 'milk', ops: [line(0, 5)] }).slice(0, -1), `a${encodeOps([{ k: 'stamp', s: 0, m: 0, p: [1, 1] }]).slice(0, 2)}`]) expect(decode(s), s).toBeNull()
  })
})

describe('お絵かきラテ: ひみつのラテ', () => {
  it('見本の絵で、ちゃんと見つかる（ほかのひみつと、まちがえない）', () => {
    const found = Object.fromEntries(SECRETS.map((s) => [s.id, secretOf(s.sample)?.id]))
    expect(found).toEqual(Object.fromEntries(SECRETS.map((s) => [s.id, s.id])))
  })
  it('いくつもあてはまるときは、まだ見つけていないものから', () => {
    const l = SECRETS.find((s) => s.id === 'heart')!.sample, more: Latte = { drink: 'cocoa', ops: [...l.ops, ...SECRETS.find((s) => s.id === 'hoshizora')!.sample.ops] }
    const a = secretOf(more)!, b = secretOf(more, { [a.id]: 1 })!
    expect(a.id).not.toBe(b.id)
    expect(secretOf(more, { [a.id]: 1, [b.id]: 1 })).not.toBeNull()
  })
  it('ふつうの絵は、ひみつではない', () => {
    expect(secretOf({ drink: 'milk', ops: [line(0, 5), line(1, 6)] })).toBeNull()
    expect(secretOf(FIRST_LATTE)).toBeNull()
  })
  it('言葉の長さ: ひとこと 22 文字・名前 14 文字まで。同じ番号は無い', () => {
    for (const s of [...SECRETS, ...WHATS]) expect(s.line.length, s.id).toBeLessThanOrEqual(22)
    for (const s of SECRETS) { expect(s.name.length, s.id).toBeLessThanOrEqual(14); expect(s.name).toMatch(/ラテ$/) }
    for (const list of [SECRETS.map((s) => s.id), WHATS.map((w) => w.c), WHATS.map((w) => w.id), DRINKS.map((d) => d.c), SAUCES.map((s) => s.id), STAMPS.map((s) => s.id)]) expect(new Set(list).size).toBe(list.length)
  })
})

describe('お絵かきラテ: おまかせ', () => {
  it('どのもようも、カップの中におさまって、短い', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 300; i++) for (const d of DRINKS) {
      const ops = randomOps(d.id, seq(i * 31 + 7))
      seen.add(ops.map((o) => o.k + o.m).join())
      expect(ops.length).toBeGreaterThan(0)
      expect(encodeOps(ops).length).toBeLessThan(MAX_CODE / 2)
      for (const o of ops) for (let j = 0; j < o.p.length; j += 2) expect(Math.hypot(fromGrid(o.p[j]), fromGrid(o.p[j + 1]))).toBeLessThan(1)
    }
    expect(seen.size).toBeGreaterThanOrEqual(PATTERN_COUNT - 1)
  })
  it('自分の絵へのかざりは、ふちのほうにだけ（絵のじゃまをしない）', () => {
    for (let i = 0; i < 200; i++) for (const o of trimmings({ drink: 'milk', ops: [line(0, 5)] }, seq(i * 13 + 3))) {
      expect(o.m).toBe(2)
      for (let j = 0; j < o.p.length; j += 2) expect(Math.hypot(fromGrid(o.p[j]), fromGrid(o.p[j + 1]))).toBeGreaterThan(0.6)
    }
  })
  it('線の長さ', () => { expect(lengthOf([toGrid(-1), toGrid(0), toGrid(1), toGrid(0)])).toBeCloseTo(2, 1) })
})

describe('お絵かきラテ: できあがり', () => {
  const plain: Latte = { drink: 'milk', ops: [line(0, 5), line(1, 6)] }
  it(`貝がらは 1 日 ${PAID} 回まで。はじめてのひみつは、いつでも少し多い`, () => {
    let b: LatteBook = EMPTY_LATTES
    for (let i = 0; i < PAID + 2; i++) { const r = serve(b, D, plain, i); expect(r.shells).toBe(i < PAID ? LATTE_SHELLS : 0); expect(r.secret).toBeNull(); b = r.book }
    const first = serve(b, D, SECRETS[0].sample, 99)
    expect(first).toMatchObject({ isNew: true, shells: NEW_BONUS, secret: { id: SECRETS[0].id } })
    const again = serve(first.book, D, SECRETS[0].sample, 100)
    expect(again).toMatchObject({ isNew: false, shells: 0 }); expect(again.book.got[SECRETS[0].id]).toEqual({ n: 2, first: D })
    expect(serve(again.book, '2027-01-01', plain, 101).shells).toBe(LATTE_SHELLS)
    expect(lattesCount(again.book)).toEqual({ got: 1, all: SECRETS.length })
  })
  it('かいた絵は、すぐカウンターへ。答えると名前がつく（答えなくても、のこる）', () => {
    const r = serve(EMPTY_LATTES, D, plain, 1)
    expect(latteOf(EMPTY_LATTES)).toEqual(FIRST_LATTE)
    expect(latteOf(r.book)).toEqual(plain)
    expect(latteName(r.row)).toBe('ミルク')
    const named = nameRow(r.book, r.row.id, WHATS.find((w) => w.id === 'obake')!)
    expect(latteName(named.list[0])).toBe('おばけのラテ')
    expect(latteName(serve(EMPTY_LATTES, D, { drink: 'milk', ops: [] }, 1).row)).toBe('すっぴんラテ')
  })
  it('LaRa の返事: はじめてのひみつ → その言葉。二度目からは、答えへの返事', () => {
    const s = SECRETS[2], w = WHATS[0]
    expect(remarkOf(s, true, w).key).toBe(`latte.${s.id}`)
    expect(remarkOf(s, false, w).key).toBe(`latte.what.${w.id}`)
    expect(remarkOf(null, false, w).line).toBe(w.line)
    expect(remarkOf(SECRETS[0], false, null).key).toBe('latte.suppin')
  })
})

describe('お絵かきラテ: しまっておく', () => {
  const big: Latte = { drink: 'milk', ops: [line(0, 400)] }
  it(`${KEEP} まい・${ROOM} 文字まで（古いものから、しまう）`, () => {
    let b: LatteBook = EMPTY_LATTES
    for (let i = 0; i < 40; i++) b = serve(b, D, { drink: 'milk', ops: [line(i % 6, 5)] }, i * 1000).book
    expect(b.list).toHaveLength(KEEP)
    for (let i = 0; i < 20; i++) b = serve(b, D, big, 1e6 + i * 1000).book
    expect(b.list.reduce((n, r) => n + r.s.length, 0)).toBeLessThanOrEqual(ROOM)
    expect(b.list.length).toBeGreaterThanOrEqual(7)
    expect(latteOf(b)).toEqual(big)
  })
  it('読めない行は、すてる。こわれた記録でも、とまらない', () => {
    const row = { id: '000000001aa', day: D, s: encode(FIRST_LATTE) }
    expect(tidyRows([row, null, 3, { id: 1 }, { ...row, id: '000000002aa', s: '9' }, { ...row, id: '000000003aa', w: 'zz' }]).map((r) => [r.id, r.w])).toEqual([['000000001aa', undefined], ['000000003aa', undefined]])
    for (const bad of ['{', '3', '{"list":5,"got":[]}']) { store.set('k', bad); expect(readLattes('k')).toEqual(EMPTY_LATTES) }
    // 知らないひみつ（もっと新しいアプリで見つけたもの）は、消さずに残す。数には入れない
    store.set('k', '{"got":{"nope":{"n":1,"first":"2026-12-01"}}}')
    expect(readLattes('k').got).toEqual({ nope: { n: 1, first: '2026-12-01' } }); expect(lattesCount(readLattes('k')).got).toBe(0)
    const b = serve(EMPTY_LATTES, Y, SECRETS[0].sample, 5).book
    writeLattes('k', b); expect(readLattes('k')).toEqual(b)
  })
})
