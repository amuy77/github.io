// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import {
  ASLEEP, BLANK, EMPTY_STARS, HOWS, IN_SKY, KEEP, MAX_LINES, PAID, SECRETS, SKIES, SKY_H, SKY_W, STARS, STAR_SHELLS, THINGS,
  anyName, figureOf, finish, guessName, inSky, join, lineOf, linesOf, nameCode, readStars, renameStar, secretOf, skyFor, skyStars, starName, starNames, starsCount, tapStar, tidyRows, wordsOf, writeStars, type Draw, type StarBook,
} from './stars'
import { NEW_BONUS } from './shells'

const D = '2027-07-07', T = 1_800_000_000_000
const chars = (s: string) => [...s].length
const ok = (d: Draw | 'full'): Draw => { if (d === 'full') throw new Error('full'); return d }
/** 星を順にたどる（'ABC' = A→B→C）。'/' で、いちど手をはなす */
const trace = (s: string) => [...s].reduce<Draw>((d, ch) => (ch === '/' ? { ...d, pen: null } : ok(join(d, ch.charCodeAt(0) - 65))), BLANK)
const which = (s: string) => secretOf(EMPTY_STARS, trace(s).lines)?.id ?? null
const made = (b: StarBook, s: string, day = D, now = T, r = () => 0.3) => finish(b, day, 2, trace(s).lines, now, r)!

describe('星つなぎ: 空', () => {
  it('星の並びは、変えない（前に作った星座の形が、くずれるため）', () => {
    let h = 7
    for (let k = 0; k < SKIES; k++) for (const s of skyStars(k)) h = (Math.imul(h, 31) + s.x * 101 + s.y * 7 + s.size) >>> 0
    expect([STARS, SKY_W, SKY_H, SKIES]).toEqual([20, 100, 76, 12])
    expect(h).toBe(2400290096)
  })
  it('星は、指でおせるくらい、はなれている。大きい星も、小さい星もある', () => {
    for (let k = 0; k < SKIES; k++) {
      const s = skyStars(k)
      expect(s).toHaveLength(STARS)
      for (let i = 0; i < s.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y), `sky ${k}: ${i}-${j}`).toBeGreaterThan(11)
      for (const { x, y } of s) { expect(x).toBeGreaterThanOrEqual(7); expect(x).toBeLessThan(SKY_W - 5); expect(y).toBeGreaterThanOrEqual(8); expect(y).toBeLessThan(SKY_H - 5) }
      expect(new Set(s.map((x) => x.size)).size).toBe(3)
      expect(new Set(starNames(k)).size).toBe(STARS)
    }
  })
  it('空は、日によって・作るたびに変わって、ひとまわりすると、ぜんぶの空を見られる', () => {
    expect(skyFor(D, 0)).not.toBe(skyFor('2027-07-08', 0)); expect(skyFor(D, 0)).not.toBe(skyFor(D, 1))
    expect(new Set(Array.from({ length: SKIES }, (_, n) => skyFor(D, n))).size).toBe(SKIES)
    for (const d of ['', 'x', '1960-01-01']) for (let n = 0; n < 30; n++) { const k = skyFor(d, n); expect(k).toBeGreaterThanOrEqual(0); expect(k).toBeLessThan(SKIES) }
  })
})

describe('星つなぎ: つなぐ', () => {
  it('順にタップすると線になる。同じ星か、何もないところをタップすると、手をはなす', () => {
    let d = ok(tapStar(BLANK, 4)); expect(d).toEqual({ lines: [], pen: 4 })
    d = ok(tapStar(d, 1)); expect(d).toEqual({ lines: ['BE'], pen: 1 })
    expect(ok(tapStar(d, 1))).toEqual({ lines: ['BE'], pen: null }); expect(ok(tapStar(d, null))).toEqual({ lines: ['BE'], pen: null })
    // もうある線をなぞっても、ふえない
    expect(ok(tapStar(d, 4))).toEqual({ lines: ['BE'], pen: 4 })
    expect(lineOf(9, 2)).toBe('CJ')
  })
  it('線がいっぱいになったら、もう引けない（こわれない）', () => {
    let d: Draw = BLANK, full = false
    for (let i = 0; i < STARS && !full; i++) for (let j = 0; j < i && !full; j++) { const n = join({ ...d, pen: i }, j); if (n === 'full') full = true; else d = n }
    expect(full).toBe(true); expect(d.lines).toHaveLength(MAX_LINES)
    expect(tidyRows([{ id: '000000001', day: D, k: 0, s: d.lines.join(''), w: 'aa', t: 1 }])).toHaveLength(1)
  })
})

describe('星つなぎ: ひみつの星座', () => {
  it('図かんの絵のとおりにつなぐと、その星座になる', () => {
    for (const s of SECRETS) {
      expect(secretOf(EMPTY_STARS, linesOf(s.art.s))?.id, s.name).toBe(s.id)
      for (const l of linesOf(s.art.s)) for (const c of l) expect(s.art.at[c.charCodeAt(0) - 65], `${s.id} ${l}`).toBeDefined()
      for (const [x, y] of s.art.at) { expect(x).toBeGreaterThan(4); expect(x).toBeLessThan(96); expect(y).toBeGreaterThan(4); expect(y).toBeLessThan(SKY_H - 4) }
    }
  })
  it('どの星をつかっても・どこから書いても、つなぎ方が同じなら見つかる', () => {
    expect(which('ABCA')).toBe('boushi'); expect(which('TKDT')).toBe('boushi')
    expect(which('AB/CD')).toBe('hashi'); expect(which('BDECB/EB')).toBe(null)
    expect(which('ABCDA/BEC')).toBe('ie'); expect(which('ABCDA/BE')).toBe('tako')
    expect(which('ABCDEA/BF')).toBe('fusen'); expect(which('ABCDA/BFG')).toBe('tako')
    expect(which('ABCA/DEFD/CD')).toBe('megane'); expect(which('ABCA/DEAD')).toBe('chou'); expect(which('AB/AC/AD/AE/AF/AG')).toBe('hanabi')
    expect(which('AB/CD/EF/GH/IJ')).toBe('ame'); expect(which('ABCDEFGHIJ')).toBe('michi'); expect(which('ABCDEFGHI')).toBe(null)
    expect(which('ABCDEFGHIJKLMNOPQRST')).toBe('zenbu')
  })
  it('かんたんな線や形は、ひみつの星座にならない（LaRa が名前をつける）', () => {
    for (const s of ['AB', 'ABC', 'ABCD', 'ABCDA', 'AB/AC/AD', 'ABCDEA', 'ABCA/AD']) expect(which(s), s).toBeNull()
  })
  it('いくつかに当てはまるときは、まだ見つけていないものから', () => {
    const l = trace('ABCDEFGHIJ').lines, b = { got: Object.fromEntries(SECRETS.map((s) => [s.id, { n: 1, first: D }])) }
    expect(secretOf(b, l)?.id).toBe('michi')
  })
})

describe('星つなぎ: 名前', () => {
  it('覚えておく記号は、かさならない。言葉はみじかく、ひみつの星座と同じ名前にならない', () => {
    for (const list of [HOWS, THINGS, SECRETS]) { expect(new Set(list.map((x) => x.c)).size).toBe(list.length); expect(new Set(list.map((x) => x.id)).size).toBe(list.length); expect(new Set(list.map((x) => x.name)).size).toBe(list.length) }
    const secret = new Set(SECRETS.map((s) => s.name))
    for (const h of HOWS) for (const t of THINGS) { const n = starName(nameCode(h, t)); expect(secret.has(n)).toBe(false); expect(chars(n), n).toBeLessThanOrEqual(14) }
    for (const s of SECRETS) expect(starName(`*${s.c}`)).toBe(s.name)
    expect(starName('zz')).toBe('星座'); expect(starName('*q')).toBe('星座'); expect(wordsOf('*h')).toBeNull()
  })
  it('LaRa の思いつきは、形にあう。「おまかせ」は、いまの名前とは、言葉が 2 つともちがう', () => {
    let seed = 5
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 60; i++) {
      expect(wordsOf(guessName(trace('ABCDA').lines, r))!.thing.like).toBe('loop')
      expect(wordsOf(guessName(trace('AB/AC/AD').lines, r))!.thing.like).toBe('tree')
      expect(wordsOf(guessName(trace('ABCD').lines, r))!.thing.like).toBe('long')
      const now = guessName(trace('AB').lines, r), next = anyName(now, r)
      expect(next[0]).not.toBe(now[0]); expect(next[1]).not.toBe(now[1]); expect(wordsOf(next)).not.toBeNull()
    }
    expect(wordsOf(anyName('*h', () => 0.999999))).not.toBeNull(); expect(wordsOf(guessName(['AB'], () => 1))).not.toBeNull()
  })
  it('LaRa のひとことは、22 文字まで', () => {
    for (const x of [...THINGS, ...SECRETS, ASLEEP]) expect(chars(x.line), x.line).toBeLessThanOrEqual(22)
  })
})

describe('星つなぎ: できた！と、帳面', () => {
  it('線が無ければ、できあがらない。貝がらは 1 日 3 回まで。はじめてのひみつは、いつでも少し多い', () => {
    expect(finish(EMPTY_STARS, D, 0, [], T)).toBeNull()
    let b = EMPTY_STARS
    const got: number[] = []
    for (let i = 0; i < PAID + 1; i++) { const f = made(b, 'ABCD', D, T + i); got.push(f.shells); expect(f.secret).toBeNull(); b = f.book }
    expect(got).toEqual([STAR_SHELLS, STAR_SHELLS, STAR_SHELLS, 0])
    const f = made(b, 'ABCA', D, T + 9)
    expect(f).toMatchObject({ isNew: true, shells: NEW_BONUS, remark: { key: 'stars.boushi' }, row: { w: '*b', k: 2, day: D } })
    expect(made(f.book, 'ABCA', D, T + 10)).toMatchObject({ isNew: false, shells: 0 })
    // つぎの日は、また
    expect(made(f.book, 'ABCA', '2027-07-08', T + 11)).toMatchObject({ isNew: false, shells: STAR_SHELLS, book: { n: 1, got: { boushi: { n: 2, first: D } } } })
  })
  it('時計がずれていても、作った順にならぶ。いちばん古いものから、しまえなくなる', () => {
    let b = made(EMPTY_STARS, 'AB', D, T).book
    b = made(b, 'BC', D, T - 90_000).book
    expect(b.list.map((x) => x.s)).toEqual(['AB', 'BC']); expect(b.list[1].id > b.list[0].id).toBe(true)
    for (let i = 0; i < KEEP; i++) b = made(b, 'CD', D, T + i * 1000).book
    expect(b.list).toHaveLength(KEEP); expect(b.list.every((x) => x.s === 'CD')).toBe(true)
  })
  it('本物の夜空に出るのは、あたらしいもの 3 つ。名前は、つけなおせる', () => {
    let b = EMPTY_STARS
    for (const [i, s] of ['AB', 'BC', 'CD', 'DE'].entries()) b = made(b, s, D, T + i).book
    expect(inSky(b).map((x) => x.s)).toEqual(['DE', 'CD', 'BC']); expect(inSky(b)).toHaveLength(IN_SKY)
    const id = b.list[0].id, c = renameStar(b, id, 'ba', T + 50)
    expect(starName(c.list[0].w)).toBe('はらぺこくつした座'); expect(c.list[0].t).toBe(T + 50); expect(c.list.slice(1)).toEqual(b.list.slice(1))
    expect(renameStar(c, id, 'ba', T + 99).list[0].t).toBe(T + 50)
    expect(figureOf(b.list[0])).toMatchObject({ lines: [[0, 1]] }); expect(figureOf(b.list[0]).at).toHaveLength(STARS)
  })
  beforeEach(() => localStorage.clear())
  it('端末に覚えて、読みもどせる。こわれた記録は、外す', () => {
    let b = EMPTY_STARS, rang = 0
    const on = () => rang++
    window.addEventListener('lara-stars', on)
    for (const s of ['ABCA', 'AB/CD', 'ABCDEFG']) b = made(b, s, D, T + rang).book
    writeStars('k', b); window.removeEventListener('lara-stars', on)
    expect(rang).toBe(1); expect(readStars('k')).toEqual(b); expect(starsCount(b)).toEqual({ got: 2, all: SECRETS.length })
    const row = b.list[0]
    localStorage.setItem('k', JSON.stringify({ day: 'きのう', n: 9, list: [row, { ...row, id: 'x' }, { ...row, id: '00000000aa', s: 'ABC' }, { ...row, id: '00000000ab', s: 'AZ' }, { ...row, id: '00000000ac', w: '<b>' }, { ...row, id: '00000000ad', k: -1 }, null, 4], got: { ie: { n: 'a' }, ki: { n: 2, first: '?' } } }))
    expect(readStars('k')).toEqual({ day: null, n: 0, list: [row], got: { ki: { n: 2, first: '' } } })
    localStorage.setItem('k', '{'); expect(readStars('k')).toEqual(EMPTY_STARS)
    // 同じ星座は、あとから名前をつけたほう
    expect(tidyRows([{ ...row, w: 'bb', t: row.t + 5 }, row])).toEqual([{ ...row, w: 'bb', t: row.t + 5 }])
  })
})
