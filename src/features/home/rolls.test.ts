import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ASLEEP, BALLS, EMPTY_ROLLS, FIRST_COURSE, KEEP, PAID, PIECES, ROLL_SHELLS, SECRETS, ballAfter, courseName, courseOf, decode, encode, mostOf, nextPiece, randomCourse, readRolls, remarkOf, roll, rollsCount, secretOf, setRow, tidyRows, writeRolls, type Course, type RollBook } from './rolls'
import { RUNS } from './rollPath'
import { NEW_BONUS } from './shells'

const D = '2026-12-31'
/** しかけの、ぜんぶの組み合わせ（8^5 = 32,768 とおり） */
const rows: Course['rows'][] = Array.from({ length: PIECES.length ** RUNS }, (_, i) => Array.from({ length: RUNS }, (_, j) => PIECES[Math.floor(i / PIECES.length ** j) % PIECES.length].id))
const dice = (...list: number[]) => { let i = 0; return () => list[i++ % list.length] }

describe('コースを作る', () => {
  it('6 文字で覚えて、元にもどる。知らない部品のものは、読まない', () => {
    for (const [i, r] of rows.entries()) { if (i % 37) continue; const c: Course = { ball: BALLS[i % BALLS.length].id, rows: r }; expect(decode(encode(c))).toEqual(c) }
    for (const c of ['', 'dskjb', 'dskjbsk', 'zskjbs', 'dskjbz', 'DSKJBS']) expect(decode(c), c).toBeNull()
    for (const list of [PIECES, BALLS]) { expect(new Set(list.map((x) => x.c)).size).toBe(list.length); for (const x of list) { expect(x.c).toMatch(/^[a-z]$/); expect(x.name.length, x.name).toBeLessThanOrEqual(4) } }
    expect(FIRST_COURSE.rows).toHaveLength(RUNS)
  })
  it('段をひとつかえても、ほかの段はそのまま。つぎのしかけは、ひとまわりする', () => {
    expect(setRow(FIRST_COURSE, 2, 'tonneru')).toEqual({ ball: 'donguri', rows: ['saka', 'kaidan', 'tonneru', 'jump', 'kane'] })
    let p = PIECES[0].id; const seen = new Set([p]); for (let i = 1; i < PIECES.length; i++) { p = nextPiece(p); seen.add(p) }
    expect(seen.size).toBe(PIECES.length); expect(nextPiece(p)).toBe(PIECES[0].id)
  })
  it('トンネルを通るたびに、玉がかわる', () => {
    expect([0, 1, 5, 6].map((n) => ballAfter('donguri', n))).toEqual(['donguri', 'ki', 'yuki', 'donguri'])
  })
  it('おまかせは、いまのコースと、同じにはならない', () => {
    for (let i = 0; i < 40; i++) expect(encode(randomCourse(FIRST_COURSE))).not.toBe(encode(FIRST_COURSE))
    expect(encode(randomCourse({ ball: 'donguri', rows: ['saka', 'saka', 'saka', 'saka', 'saka'] }, () => 0))).toBe('dnssss')
  })
  it('ひみつのコース: 図かんの絵のとおりにならべると、見つかる。どれも、だれかが見つけられる', () => {
    for (const s of SECRETS) expect(secretOf(s.sample)?.id, s.id).toBe(s.id)
    // はじめのコースは、ひみつではない
    expect(secretOf(FIRST_COURSE)).toBeNull()
    const found = rows.filter((r) => secretOf({ ball: 'garasu', rows: r })).length / rows.length
    expect(found).toBeGreaterThan(0.1); expect(found).toBeLessThan(0.3)
    // どんなならべ方も、名前がつく。小さい子の画面でも、入る長さ
    for (const r of rows) for (const b of BALLS) { const n = courseName(encode({ ball: b.id, rows: r })); if (n.length > 14 || n.length < 5) expect.fail(n) }
  })
  it('名前は、玉と、いちばん多いしかけから。同じ数なら、上にあるほう', () => {
    expect(courseName(encode(FIRST_COURSE))).toBe('どんぐりの、すいすいコース')
    expect(courseName('hnksnk')).toBe('日向夏の、ゆらゆらコース'); expect(courseName('ykkkkk')).toBe('木きんの、大えんそう'); expect(courseName('zzzzzz')).toBe('ころころコース')
    expect(mostOf({ ball: 'ki', rows: ['kane', 'jump', 'jump', 'kane', 'saka'] }).id).toBe('kane')
  })
  it('LaRa のひとことは、22 文字まで。となえる形・あぶないことは言わない', () => {
    const lines = [...PIECES.map((p) => p.line), ...SECRETS.map((s) => s.line), ASLEEP.line]
    for (const l of lines) { expect(l.length, l).toBeLessThanOrEqual(22); expect(l).not.toMatch(/[ \u3000]/) }
    expect(new Set(lines).size).toBe(lines.length)
    expect(remarkOf(FIRST_COURSE)).toEqual({ key: 'rolls.as.saka', line: PIECES[0].line })
    expect(remarkOf(SECRETS[0].sample)).toEqual({ key: 'rolls.mokkin', line: SECRETS[0].line })
  })
})

describe('帳面', () => {
  let now = 1_800_000_000_000
  const go = (b: RollBook, c: Course, day = D) => roll(b, day, c, (now += 1000), () => 0.5)
  const course = (i: number): Course => setRow(FIRST_COURSE, 1 + (i % 3), PIECES[i % PIECES.length].id)
  it('ころがすと記録される。貝がらは 1 日 3 回まで、はじめてのひみつは、いつでも少し多い', () => {
    const first = go(EMPTY_ROLLS, FIRST_COURSE); let b = first.book
    expect(first).toMatchObject({ secret: null, isNew: false, shells: ROLL_SHELLS }); expect(b).toMatchObject({ day: D, n: 1 }); expect(b.list.map((x) => x.c)).toEqual(['dsksjb'])
    for (let i = 1; i < PAID; i++) { const r = go(b, { ...FIRST_COURSE, ball: BALLS[i].id }); expect(r.shells).toBe(ROLL_SHELLS); b = r.book }
    expect(go(b, FIRST_COURSE).shells).toBe(0)
    const s = go(b, SECRETS[4].sample); expect(s).toMatchObject({ isNew: true, shells: NEW_BONUS }); expect(s.book.got).toEqual({ umi: { n: 1, first: D } })
    const again = go(s.book, SECRETS[4].sample, '2027-01-01'); expect(again).toMatchObject({ isNew: false, shells: ROLL_SHELLS }); expect(again.book).toMatchObject({ day: '2027-01-01', n: 1, got: { umi: { n: 2, first: D } } })
    expect(rollsCount(again.book)).toEqual({ got: 1, all: SECRETS.length })
  })
  it('浜べの板は、いちばんあたらしいコース。同じコースは 1 つだけ。いっぱいになったら、古いものから', () => {
    expect(courseOf(EMPTY_ROLLS)).toEqual(FIRST_COURSE)
    let b = go(EMPTY_ROLLS, SECRETS[0].sample).book; b = go(b, SECRETS[1].sample).book; b = go(b, SECRETS[0].sample).book
    expect(courseOf(b)).toEqual(SECRETS[0].sample); expect(b.list).toHaveLength(2)
    for (let i = 0; i < KEEP + 9; i++) b = go(b, { ball: BALLS[i % 6].id, rows: rows[i * 7] }).book
    expect(b.list).toHaveLength(KEEP)
  })
  it('スマホの時計がもどっていても、いま作ったコースが、いちばんあたらしい', () => {
    const a = roll(EMPTY_ROLLS, D, FIRST_COURSE, 1_900_000_000_000, dice(0.1)), b = roll(a.book, D, course(4), 1_700_000_000_000, dice(0.1))
    expect(courseOf(b.book)).toEqual(course(4))
  })

  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) })
    vi.stubGlobal('window', new EventTarget())
  })
  afterEach(() => { vi.unstubAllGlobals() })
  it('書いて、読む。こわれた記録・知らない形は、外す', () => {
    const b = go(EMPTY_ROLLS, SECRETS[2].sample).book
    let told = 0; window.addEventListener('lara-rolls', () => told++)
    writeRolls('k', b); expect(readRolls('k')).toEqual(b); expect(told).toBe(1)
    for (const v of ['{broken', '[]', 'null', '3', '{"list":3,"got":[]}']) { store.set('k', v); expect(readRolls('k'), v).toEqual(EMPTY_ROLLS) }
    store.set('k', JSON.stringify({ day: '12/31', n: 4, list: [{ id: '000000001aa', day: D, c: 'dsksjb' }, { id: 'x', day: D, c: 'dsksjb' }, { id: '000000002aa', day: 'x', c: 'dsksjb' }, { id: '000000003aa', day: D, c: 'DSKSJB' }, null], got: { umi: { n: 2, first: 'x' }, risu: { n: 0 }, x: 3 } }))
    expect(readRolls('k')).toEqual({ day: null, n: 0, list: [{ id: '000000001aa', day: D, c: 'dsksjb' }], got: { umi: { n: 2, first: '' } } })
    // この版が知らない部品のコースは、残しておく（板につけるのは、知っているものだけ）
    expect(tidyRows([{ id: '000000001aa', day: D, c: 'zzzzzz' }])).toHaveLength(1); expect(courseOf({ ...EMPTY_ROLLS, list: [{ id: '000000001aa', day: D, c: 'zzzzzz' }] })).toEqual(FIRST_COURSE)
  })
})
