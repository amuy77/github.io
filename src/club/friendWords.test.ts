import { describe, expect, it } from 'vitest'
import { entryOf, lineOf, linesOf, NOTE_MAX_WORDS, noteOf, splitEntry, WORD_DRAWERS, wordById, wordsNow, type FillNames } from './friendWords'

const MENU_ID = '0a1b2c3d-0000-4000-8000-00000000000a'
const names: FillNames = (kind, id) => (kind === 'menu' && id === MENU_ID ? 'いちごのタルト' : kind === 'fish' && id === 'aji' ? 'アジ' : null)
const all = WORD_DRAWERS.flatMap((d) => d.words)

describe('the words', () => {
  it('have numbers the server accepts, and no number twice', () => {
    for (const w of all) expect(w.id).toMatch(/^[a-z0-9_]{1,24}$/)
    expect(new Set(all.map((w) => w.id)).size).toBe(all.length)
  })
  it('are six to a drawer (plus the words of the season), twelve from Miyazaki', () => {
    for (const d of WORD_DRAWERS.filter((x) => x.id !== 'miya')) expect(wordsNow(d, 3)).toHaveLength(6)
    expect(WORD_DRAWERS.find((d) => d.id === 'miya')!.words).toHaveLength(12)
    expect(wordsNow(WORD_DRAWERS[0], 12).map((w) => w.id)).toContain('xmas')
    expect(wordsNow(WORD_DRAWERS[0], 11).map((w) => w.id)).not.toContain('xmas')
  })
  it('have a blank exactly where something is chosen in, in both ways of speaking', () => {
    for (const w of all) {
      expect(w.text.includes('〇〇')).toBe(!!w.fill)
      if (w.miya) expect(w.miya.includes('〇〇')).toBe(!!w.fill)
    }
  })
  it('never use the forms the shop ruled out (docs/miyazaki-ben.md)', () => {
    for (const w of all) for (const t of [w.text, w.miya ?? '', w.means ?? '']) expect(t).not.toMatch(/しね|げな|どげん|ばい|おまえ|むじい/)
  })
  it('keep the feelings that must not be misread out of the dialect', () => {
    for (const id of ['sorry', 'sad']) expect(wordById(id)!.miya).toBeUndefined()
  })
})

describe('noteOf', () => {
  it('reads word numbers, and whether to say it the Miyazaki way', () => {
    expect(noteOf({ w: ['yaho', `ate:${MENU_ID}`], m: true })).toEqual({ w: ['yaho', `ate:${MENU_ID}`], m: true })
    expect(noteOf({ w: ['yaho'] })).toEqual({ w: ['yaho'], m: false })
    // 絵は、知っている番号のときだけ。絵だけの伝言も、出す
    expect(noteOf({ w: ['yaho'], s: 'smile' })).toEqual({ w: ['yaho'], m: false, s: 'smile' })
    expect(noteOf({ w: [], s: 'banzai', m: true })).toEqual({ w: [], m: true, s: 'banzai' })
    for (const s of ['でんわして', 'call_me', 'Smile', 5, null, ['smile']]) expect(noteOf({ w: ['yaho'], s })).toEqual({ w: ['yaho'], m: false })
    expect(noteOf({ w: [], s: 'call_me' })).toBeNull()
    expect(noteOf({ w: [] })).toBeNull()
    expect(noteOf({ s: 'smile' })).toBeNull()
  })
  it('drops what it does not know — text never gets through', () => {
    expect(noteOf({ w: ['yaho', 'でんわして', 'call_me_090', 'Yaho', 5, null] })).toEqual({ w: ['yaho'], m: false })
    expect(noteOf({ w: ['a', 'b'] })).toBeNull()
    for (const v of [null, undefined, 'yaho', [], { w: 'yaho' }, { text: 'やっほー' }]) expect(noteOf(v)).toBeNull()
    expect(noteOf({ w: ['yaho', 'again', 'bye', 'fun', 'ok'] })!.w).toHaveLength(NOTE_MAX_WORDS)
  })
})

describe('reading a note', () => {
  it('splits and joins the number of the word and of what goes in the blank', () => {
    expect(splitEntry('yaho')).toEqual({ id: 'yaho', fill: null })
    expect(splitEntry(`ate:${MENU_ID}`)).toEqual({ id: 'ate', fill: MENU_ID })
    expect(entryOf('ate', MENU_ID)).toBe(`ate:${MENU_ID}`)
    expect(entryOf('yaho', null)).toBe('yaho')
  })
  it('puts the chosen thing in the blank, by its name on this phone', () => {
    expect(lineOf(`ate:${MENU_ID}`, false, names)).toEqual({ text: 'いちごのタルト食べたよ' })
    expect(lineOf(`ate:${MENU_ID}`, true, names)).toEqual({ text: 'いちごのタルト食べたじ' })
    expect(lineOf('caught:aji', false, names)).toEqual({ text: 'アジつれたよ' })
  })
  it('says あれ / さかな when the thing is not known here — never the number itself', () => {
    expect(lineOf('ate:call-me-090-1234', false, names)).toEqual({ text: 'あれ食べたよ' })
    expect(lineOf('ate', false, names)).toEqual({ text: 'あれ食べたよ' })
    expect(lineOf('caught:nessie', false, names)).toEqual({ text: 'さかなつれたよ' })
  })
  it('uses the dialect only where the word has one, and tells what a Miyazaki word means', () => {
    expect(linesOf({ w: ['genki', 'sorry', 'jaga'], m: true }, names)).toEqual([{ text: 'さいきん、どんげ？' }, { text: 'この前はごめんね' }, { text: 'じゃがじゃが', means: 'そうそう！' }])
    expect(linesOf({ w: ['genki'], m: false }, names)).toEqual([{ text: '元気？' }])
  })
  it('skips a word it does not know', () => {
    expect(linesOf({ w: ['yaho', 'no_such_word'], m: false }, names)).toEqual([{ text: 'やっほー' }])
  })
})
