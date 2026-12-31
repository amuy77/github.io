import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ASLEEP, COLORS, EMPTY_KITES, FIRST_KITE, FLYING, KEEP, KITE_SHELLS, MEETS, MEET_SHELLS, PAID, PRINTS, SECRETS, SHAPES, STOPS, TAILS, decode, encode, flyingOf, kiteName, kitesCount, launch, meet, meetsFor, randomKite, readKites, remarkOf, secretOf, stopsFor, tidyRows, windOf, writeKites, type Kite, type KiteBook } from './kites'
import { faceOf, tailMarks } from './kiteFace'
import { NEW_BONUS } from './shells'

const D = '2026-12-31', every: Kite[] = SHAPES.flatMap((s) => COLORS.flatMap((c) => PRINTS.flatMap((p) => TAILS.map((t) => ({ shape: s.id, color: c.id, print: p.id, tail: t.id })))))
const dice = (...list: number[]) => { let i = 0; return () => list[i++ % list.length] }

describe('たこを作る', () => {
  it('4 文字で覚えて、元にもどる。知らない部品のものは、読まない', () => {
    expect(every).toHaveLength(5 * 9 * 6 * 5)
    expect(new Set(every.map(encode)).size).toBe(every.length)
    for (const k of every) expect(decode(encode(k))).toEqual(k)
    for (const c of ['', 'hak', 'hakrr', 'zakr', 'hzkr', 'hazr', 'hakz']) expect(decode(c), c).toBeNull()
    for (const list of [SHAPES, COLORS, PRINTS, TAILS]) { expect(new Set(list.map((x) => x.c)).size).toBe(list.length); for (const x of list) { expect(x.c).toMatch(/^[a-z]$/); expect(x.name.length, x.name).toBeLessThanOrEqual(4) } }
  })
  it('おまかせは、いまのたこと、同じにはならない', () => {
    for (let i = 0; i < 40; i++) expect(encode(randomKite(FIRST_KITE))).not.toBe(encode(FIRST_KITE))
    expect(encode(randomKite({ shape: 'hishi', color: 'aka', print: 'muji', tail: 'ribon' }, () => 0))).toBe('hdmr')
  })
  it('ひみつのたこ: 絵のとおりに作ると見つかる。ひとつのたこが、ふたつのひみつになることは無い', () => {
    for (const s of SECRETS) expect(secretOf(s.art)?.id, s.id).toBe(s.id)
    for (const k of every) expect(SECRETS.filter((s) => s.is(k)).length, encode(k)).toBeLessThanOrEqual(1)
    // はじめのたこは、ひみつではない。ひみつは、見つけにくすぎない（どれも、えらび方が 1 つより多いか、手がかりで分かる）
    expect(secretOf(FIRST_KITE)).toBeNull()
    expect(secretOf({ shape: 'sakana', color: 'aka', print: 'shima', tail: 'hira' })?.id).toBe('koi')
    expect(every.filter((k) => secretOf(k)).length / every.length).toBeLessThan(0.12)
  })
  it('名前は、かたち・色・もようから。小さい子の画面でも、入る長さ', () => {
    expect(kiteName('hakr')).toBe('にこにこの、ひしだこ'); expect(kiteName('kgmr')).toBe('みどりの、四角だこ'); expect(kiteName('maka')).toBe('タコのたこ'); expect(kiteName('zzzz')).toBe('たこ')
    for (const k of every) expect(kiteName(encode(k)).length).toBeLessThanOrEqual(13)
  })
  it('どのたこも、絵にかける', () => {
    for (const k of every) {
      const f = faceOf(k)
      for (const d of [f.outline, ...f.marks.map((m) => m.d), ...f.over.map((m) => m.d)]) { expect(d).toMatch(/^M/); expect(d).not.toMatch(/NaN|undefined/) }
    }
    for (const t of TAILS) expect(tailMarks(t.id, ['#111111', '#222222']).length, t.id).toBeGreaterThan(0)
  })
  it('LaRa のひとことは、22 文字まで。となえる形・あぶないことは言わない', () => {
    const lines = [...PRINTS.map((p) => p.line), ...SECRETS.map((s) => s.line), ...MEETS.map((m) => m.line), ASLEEP.line]
    for (const l of lines) { expect(l.length, l).toBeLessThanOrEqual(22); expect(l).not.toMatch(/[ \u3000]/) }
    expect(new Set(lines).size).toBe(lines.length)
    expect(remarkOf(FIRST_KITE)).toEqual({ key: 'kites.as.kao', line: PRINTS.find((p) => p.id === 'kao')!.line })
    expect(remarkOf(SECRETS[0].art)).toEqual({ key: 'kites.tako', line: SECRETS[0].line })
  })
})

describe('空で会うもの', () => {
  const parts = ['morning', 'day', 'evening', 'night'] as const, skies = ['clear', 'cloudy', 'rain', 'snow'] as const
  it('いつあげても、1 回分より多い。どれも、いつかは会える', () => {
    const seen = new Set<string>()
    for (const part of parts) for (const sky of skies) for (let month = 1; month <= 12; month++) { const m = meetsFor({ part, sky, month }); expect(m.length, `${part} ${sky} ${month}`).toBeGreaterThan(STOPS); m.forEach((x) => seen.add(x.id)) }
    expect(seen.size).toBe(MEETS.length)
  })
  it('季節と、天気と、時間で変わる', () => {
    const at = (part: (typeof parts)[number], sky: (typeof skies)[number], month: number) => meetsFor({ part, sky, month }).map((m) => m.id)
    expect(at('day', 'clear', 4)).toContain('watage'); expect(at('day', 'clear', 12)).toContain('yuki'); expect(at('day', 'clear', 12)).not.toContain('watage')
    expect(at('day', 'rain', 12)).toContain('amatsubu'); expect(at('day', 'clear', 12)).not.toContain('amatsubu')
    expect(at('night', 'clear', 12)).toEqual(expect.arrayContaining(['ichiban', 'oyasumi'])); expect(at('day', 'clear', 12)).not.toContain('ichiban')
  })
  it('1 回に 3 つ。同じものは出ない。まだ会っていないものが、出やすい', () => {
    const c = { part: 'day', sky: 'clear', month: 12 } as const
    for (let i = 0; i < 60; i++) { const s = stopsFor(c, EMPTY_KITES); expect(s).toHaveLength(STOPS); expect(new Set(s).size).toBe(STOPS) }
    const known = { met: Object.fromEntries(meetsFor(c).slice(1).map((m) => [m.id, { n: 1, first: D }])) }, rare = meetsFor(c)[0].id
    let r = 7; const rand = () => { r = (r * 16807) % 2147483647; return r / 2147483647 }
    let hit = 0, plain = 0
    for (let i = 0; i < 400; i++) { if (stopsFor(c, known, rand).includes(rare)) hit++; if (stopsFor(c, EMPTY_KITES, rand).includes(rare)) plain++ }
    expect(hit).toBeGreaterThan(plain * 1.3)
    // はしの数でも、こわれない
    for (const v of [0, 0.999999]) expect(stopsFor(c, EMPTY_KITES, () => v)).toHaveLength(STOPS)
  })
})

describe('帳面', () => {
  let now = 1_800_000_000_000
  const fly = (b: KiteBook, k: Kite, day = D) => launch(b, day, k, (now += 1000), () => 0.5)
  it('あげると記録される。貝がらは 1 日 3 回まで、はじめてのひみつは、いつでも少し多い', () => {
    let b = EMPTY_KITES
    const first = fly(b, FIRST_KITE); b = first.book
    expect(first).toMatchObject({ secret: null, isNew: false, shells: KITE_SHELLS }); expect(b).toMatchObject({ day: D, n: 1 }); expect(b.list.map((x) => x.k)).toEqual(['hakr'])
    for (let i = 1; i < PAID; i++) { const r = fly(b, { ...FIRST_KITE, color: COLORS[i].id }); expect(r.shells).toBe(KITE_SHELLS); b = r.book }
    expect(fly(b, { ...FIRST_KITE, tail: 'wa' }).shells).toBe(0)
    const s = fly(b, SECRETS[0].art); expect(s).toMatchObject({ isNew: true, shells: NEW_BONUS }); expect(s.book.got).toEqual({ tako: { n: 1, first: D } })
    const again = fly(s.book, SECRETS[0].art, '2027-01-01'); expect(again).toMatchObject({ isNew: false, shells: KITE_SHELLS }); expect(again.book).toMatchObject({ day: '2027-01-01', n: 1, got: { tako: { n: 2, first: D } } })
  })
  it('空で会うと、その場で記録される。はじめて会ったものは、貝がらがもらえる', () => {
    const a = meet(EMPTY_KITES, D, 'wata'); expect(a).toMatchObject({ isNew: true, shells: MEET_SHELLS })
    const b = meet(a.book, '2027-01-02', 'wata'); expect(b).toMatchObject({ isNew: false, shells: 0 }); expect(b.book.met).toEqual({ wata: { n: 2, first: D } })
    expect(kitesCount(b.book)).toEqual({ got: 1, all: SECRETS.length + MEETS.length })
  })
  it('島の空には、あたらしい 3 つ。同じたこは 1 つだけ（あたらしいほう）。いっぱいになったら、古いものから', () => {
    let b = EMPTY_KITES
    for (const c of COLORS) b = fly(b, { ...FIRST_KITE, color: c.id }).book
    expect(flyingOf(b).map((k) => k.color)).toEqual(['shiro', 'momo', 'murasaki']); expect(flyingOf(b)).toHaveLength(FLYING)
    b = fly(b, { ...FIRST_KITE, color: 'aka' }).book
    expect(flyingOf(b)[0].color).toBe('aka'); expect(b.list).toHaveLength(COLORS.length)
    for (const k of every.slice(0, KEEP + 9)) b = fly(b, k).book
    expect(b.list).toHaveLength(KEEP); expect(b.list[KEEP - 1].k).toBe(encode(every[KEEP + 8]))
  })
  it('スマホの時計がもどっていても、いまあげたたこが、いちばんあたらしい', () => {
    const a = launch(EMPTY_KITES, D, FIRST_KITE, 1_900_000_000_000, dice(0.1)), b = launch(a.book, D, { ...FIRST_KITE, color: 'ao' }, 1_700_000_000_000, dice(0.1))
    expect(flyingOf(b.book)[0].color).toBe('ao')
  })

  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) })
    vi.stubGlobal('window', new EventTarget())
  })
  afterEach(() => { vi.unstubAllGlobals() })
  it('書いて、読む。こわれた記録・知らない形は、外す', () => {
    const b = meet(fly(EMPTY_KITES, SECRETS[2].art).book, D, 'kutsu').book
    let told = 0; window.addEventListener('lara-kites', () => told++)
    writeKites('k', b); expect(readKites('k')).toEqual(b); expect(told).toBe(1)
    for (const v of ['{broken', '[]', 'null', '3', '{"list":3,"got":[],"met":"x"}']) { store.set('k', v); expect(readKites('k'), v).toEqual(EMPTY_KITES) }
    store.set('k', JSON.stringify({ day: '12/31', n: 4, list: [{ id: '000000001aa', day: D, k: 'hakr' }, { id: 'x', day: D, k: 'hakr' }, { id: '000000002aa', day: 'x', k: 'hakr' }, { id: '000000003aa', day: D, k: 'HAKR' }, null], got: { tako: { n: 0 }, koi: { n: 2, first: 9 } }, met: { wata: 4 } }))
    expect(readKites('k')).toEqual({ day: null, n: 0, list: [{ id: '000000001aa', day: D, k: 'hakr' }], got: { koi: { n: 2, first: '' } }, met: {} })
    // この版が知らない部品のたこは、残しておく（浮かべるのは、知っているものだけ）
    expect(tidyRows([{ id: '000000001aa', day: D, k: 'zzzz' }])).toHaveLength(1); expect(flyingOf({ ...EMPTY_KITES, list: [{ id: '000000001aa', day: D, k: 'zzzz' }] })).toEqual([])
  })
  it('本物の風の言い方。分からないときは「いい風」', () => {
    expect([null, undefined, NaN, 0, 1.4, 3, 7, 12].map((v) => windOf(v).name)).toEqual(['いい風', 'いい風', 'いい風', 'そよそよの風', 'そよそよの風', 'いい風', '元気な風', 'びゅうびゅうの風'])
  })
})
