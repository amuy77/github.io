// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import {
  ASLEEP, BAR, DANCES, EMPTY_TUNES, KEEP, MAX, PAID, SECRETS, SEMI, SPEEDS, THINGS, TINTS, TONES, TUNE_SHELLS,
  addTone, chordsOf, finish, readTunes, sayScore, secretOf, shapeOf, tidyRows, tuneName, tuneSeconds, tunesCount, writeTunes, type Score, type TuneBook,
} from './tunes'
import { NEW_BONUS } from './shells'

const D = '2027-07-07', T = 1_800_000_000_000
const chars = (s: string) => [...s].length
const which = (s: Score) => secretOf(EMPTY_TUNES, s)?.id ?? null
const made = (b: TuneBook, s: Score, day = D, now = T, r = () => 0.3) => finish(b, day, { s, d: 'pyon', v: 1 }, now, r)!

describe('音あそび: たたく', () => {
  it('貝がらは 8 つ。左から右へ、だんだん高くなる', () => {
    expect([TONES.length, SEMI.length, TINTS.length]).toEqual([8, 8, 8])
    expect(SEMI.every((s, i) => !i || s > SEMI[i - 1])).toBe(true); expect(SEMI[7]).toBe(12); expect(new Set(TINTS).size).toBe(8)
  })
  it('たたいた順にならぶ。やすみは、はじめには入らない。いっぱいになったら、もうふえない', () => {
    expect(addTone('', null)).toBe(''); expect(addTone('', 3)).toBe('3'); expect(addTone('3', null)).toBe('3-'); expect(addTone('3-', 7)).toBe('3-7')
    const full = '0'.repeat(MAX)
    expect(addTone(full, 1)).toBe('full'); expect(addTone(full, null)).toBe('full'); expect(addTone(full.slice(1), 1)).toHaveLength(MAX)
    expect(sayScore('0-7')).toBe('ド やすみ 高いド'); expect(sayScore('')).toBe('')
  })
  it('はやさは 3 つ。はやいほど、みじかい。いちばん長い歌でも、8 秒まで', () => {
    expect(SPEEDS).toHaveLength(3)
    const long = [0, 1, 2].map((v) => tuneSeconds({ s: '0'.repeat(MAX), v }))
    expect(long[0]).toBeGreaterThan(long[1]); expect(long[1]).toBeGreaterThan(long[2]); expect(long[0]).toBeLessThan(8)
    expect(new Set(DANCES.map((d) => d.c)).size).toBe(DANCES.length)
  })
  it('伴奏の和音: 音にあうものをえらぶ。やすみだけのところは、前のまま', () => {
    expect(chordsOf('0044554')).toEqual([0, 2])   // ドドソソ → ド / ララソ → ファ
    expect(chordsOf('3553')).toEqual([2]); expect(chordsOf('4614')).toEqual([3]); expect(chordsOf('0246----0')).toEqual([0, 0, 0])
    for (const s of ['0', '7654321076543210', '3535353535353535']) { const c = chordsOf(s); expect(c).toHaveLength(Math.ceil(s.length / BAR)); for (const k of c) expect([0, 1, 2, 3]).toContain(k) }
  })
})

describe('音あそび: ひみつの歌', () => {
  it('図かんの絵のとおりにたたくと、その歌になる。手がかりの「ドレミ」は、絵とおなじ', () => {
    for (const s of SECRETS) {
      expect(which(s.art), s.name).toBe(s.id)
      expect(s.art.length).toBeLessThanOrEqual(MAX)
      if (/^[ドレミファソラシ ]+$/.test(s.clue)) expect(s.clue.replace(/ /g, '')).toBe([...s.art.replace(/-/g, '')].map((c) => TONES[Number(c)]).join(''))
    }
  })
  it('やすみを入れても、前や後ろに音がついていても、見つかる', () => {
    expect(which('00-44-554')).toBe('hoshi'); expect(which('7-0044554-3')).toBe('hoshi'); expect(which('2222222-24012')).toBe('suzu')
    expect(which('0123457')).toBeNull(); expect(which('4-3-2-1')).toBeNull()
  })
  it('かんたんな、みじかい音は、ひみつの歌にならない（LaRa が名前をつける）', () => {
    for (const s of ['0', '02', '024', '333', '0110', '2424', '35-35', '0-1-']) expect(which(s), s).toBeNull()
  })
  it('小さい子が、でたらめにいっぱいたたいても、ひとつは見つかる。見つけたあとは、いつもの名前にもどる', () => {
    const s = '351624073516240'
    let b = EMPTY_TUNES
    const a = made(b, s); expect(a.secret?.id).toBe('nakayoshi'); b = a.book
    const c = made(b, s, D, T + 1); expect(c.secret).toBeNull()
    const d = made(c.book, '3516240771532604', D, T + 2); expect(d.secret?.id).toBe('oshikura')
    expect(made(d.book, '3516240771532604', D, T + 3).secret).toBeNull()
  })
  it('いくつかに当てはまるときは、まだ見つけていないものから', () => {
    const b = made(EMPTY_TUNES, '0123210').book
    expect(b.got).toHaveProperty('kero'); expect(secretOf(b, '0123210')?.id).toBe('kagami')
    const all = { got: Object.fromEntries(SECRETS.map((s) => [s.id, { n: 1, first: D }])) }
    expect(secretOf(all, '0123210')?.id).toBe('kero')
  })
})

describe('音あそび: 名前', () => {
  it('音の形から、それらしい言葉を思いつく', () => {
    expect(shapeOf('0124')).toBe('up'); expect(shapeOf('7531')).toBe('down'); expect(shapeOf('0707')).toBe('jump')
    expect(shapeOf('6567')).toBe('high'); expect(shapeOf('0101')).toBe('low'); expect(shapeOf('3434')).toBe('wave'); expect(shapeOf('3')).toBe('wave')
    for (const like of ['up', 'down', 'jump', 'high', 'low', 'wave']) expect(THINGS.filter((x) => x.like === like)).toHaveLength(3)
  })
  it('覚えておく記号は、かさならない。名前はみじかく、ひみつの歌と同じ名前にならない', () => {
    for (const list of [THINGS, SECRETS]) for (const f of ['c', 'id', 'name'] as const) expect(new Set(list.map((x) => x[f])).size).toBe(list.length)
    const secret = new Set(SECRETS.map((s) => s.name))
    for (const d of DANCES) for (const t of THINGS) { const n = tuneName({ w: t.c, d: d.id }); expect(secret.has(n)).toBe(false); expect(chars(n), n).toBeLessThanOrEqual(14) }
    for (const s of SECRETS) expect(tuneName({ w: `*${s.c}`, d: 'yura' })).toBe(s.name)
    expect(tuneName({ w: 'a', d: 'pyon' })).toBe('ぴょんぴょんたけのこの歌'); expect(tuneName({ w: 'z', d: 'kuru' })).toBe('くるくるの歌'); expect(tuneName({ w: '*x', d: 'kuru' })).toBe('ひみつの歌')
  })
  it('LaRa のひとことは、22 文字まで', () => {
    for (const x of [...THINGS, ...SECRETS, ASLEEP]) expect(chars(x.line), x.line).toBeLessThanOrEqual(22)
  })
})

describe('音あそび: できた！と、帳面', () => {
  it('音が無ければ、できあがらない。貝がらは 1 日 3 回まで。はじめてのひみつは、いつでも少し多い', () => {
    expect(finish(EMPTY_TUNES, D, { s: '', d: 'kuru', v: 0 }, T)).toBeNull()
    let b = EMPTY_TUNES
    const got: number[] = []
    for (let i = 0; i < PAID + 1; i++) { const f = made(b, '024', D, T + i); got.push(f.shells); expect(f.secret).toBeNull(); b = f.book }
    expect(got).toEqual([TUNE_SHELLS, TUNE_SHELLS, TUNE_SHELLS, 0])
    const f = made(b, '0044554', D, T + 9)
    expect(f).toMatchObject({ isNew: true, shells: NEW_BONUS, remark: { key: 'tunes.hoshi' }, row: { w: '*h', s: '0044554', d: 'pyon', v: 1, day: D } })
    expect(made(f.book, '0044554', D, T + 10)).toMatchObject({ isNew: false, shells: 0 })
    expect(made(f.book, '0044554', '2027-07-08', T + 11)).toMatchObject({ isNew: false, shells: TUNE_SHELLS, book: { n: 1, got: { hoshi: { n: 2, first: D } } } })
  })
  it('さいごの「やすみ」は、とってしまう（「やすみのほうが多い」は、とる前の形で見る）', () => {
    expect(made(EMPTY_TUNES, '024--').row.s).toBe('024')
    const f = made(EMPTY_TUNES, '2-----'); expect(f.secret?.id).toBe('nebosuke'); expect(f.row.s).toBe('2'); expect(tidyRows([f.row])).toEqual([f.row])
  })
  it('時計がずれていても、作った順にならぶ。いちばん古いものから、しまえなくなる', () => {
    let b = made(EMPTY_TUNES, '02', D, T).book
    b = made(b, '03', D, T - 90_000).book
    expect(b.list.map((x) => x.s)).toEqual(['02', '03']); expect(b.list[1].id > b.list[0].id).toBe(true)
    for (let i = 0; i < KEEP; i++) b = made(b, '04', D, T + i * 1000).book
    expect(b.list).toHaveLength(KEEP); expect(b.list.every((x) => x.s === '04')).toBe(true)
  })
  beforeEach(() => localStorage.clear())
  it('端末に覚えて、読みもどせる。こわれた記録は、外す', () => {
    let b = EMPTY_TUNES, rang = 0
    const on = () => rang++
    window.addEventListener('lara-tunes', on)
    for (const s of ['0044554', '3', '0-7'.padEnd(MAX - 1, '-') + '2']) b = made(b, s, D, T + b.list.length).book
    writeTunes('k', b); window.removeEventListener('lara-tunes', on)
    expect(rang).toBe(1); expect(readTunes('k')).toEqual(b); expect(tunesCount(b)).toEqual({ got: 2, all: SECRETS.length })
    const row = b.list[0], bad = [{ id: 'x' }, { s: '' }, { s: '0-' }, { s: '-0' }, { s: '089' }, { s: '0'.repeat(MAX + 1) }, { d: 'x' }, { v: 3 }, { v: '1' }, { w: '<b>' }, { day: 'きのう' }]
    localStorage.setItem('k', JSON.stringify({ day: 'きのう', n: 9, list: [row, row, ...bad.map((x, i) => ({ ...row, id: `0000000${10 + i}`, ...x })), null, 4], got: { hoshi: { n: 2 }, taki: { n: 0 }, x: 1 } }))
    expect(readTunes('k')).toEqual({ day: null, n: 0, list: [row], got: { hoshi: { n: 2, first: '' } } })
    localStorage.setItem('k', '{'); expect(readTunes('k')).toEqual(EMPTY_TUNES)
  })
})
