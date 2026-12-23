import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LaraMemoryRow } from '@/lib/supabase/database.types'
import { isPrivateTalk, isSecretLike, MEMORY_CHARS, MEMORY_MAX } from '../../../supabase/functions/_shared/laraMemory'
import { knownLines, noteInto, noteQuizAnswer, noteQuizAsked, pickQuiz, QUIZZES, quizText, readQuiz, SECRET_LABEL, type QuizBook } from './quiz'

const row = (text: string, over: Partial<LaraMemoryRow> = {}): LaraMemoryRow => ({ id: text, shop_id: 's', user_id: 'u', kind: 'person', text, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...over })
const none: QuizBook = { day: '', a: {} }
const DAY = '2026-12-23'

describe('what LaRa wants to know about the family', () => {
  beforeEach(() => {
    const box = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) })
  })

  it('every question reads well in a bubble and is safe to remember', () => {
    expect(new Set(QUIZZES.map((q) => q.id)).size).toBe(QUIZZES.length)
    const notes = QUIZZES.flatMap((q) => q.choices.map((c) => c.note))
    expect(new Set(notes).size).toBe(notes.length)
    for (const q of QUIZZES) {
      expect(q.choices.length, q.id).toBeGreaterThanOrEqual(2)
      expect(q.choices.length, q.id).toBeLessThanOrEqual(4)
      for (const c of q.choices) {
        expect([...c.label].length, c.label).toBeLessThanOrEqual(8)
        expect(c.label).not.toBe(SECRET_LABEL)
        // 1 件にまとめるときの区切りと、ぶつからない
        expect(c.note, c.note).not.toMatch(/[・:]|\{you\}/)
        expect(isSecretLike(c.note) || isPrivateTalk(c.note), c.note).toBe(false)
        expect(c.reply + q.ask).not.toMatch(/AI|ジョブ/)
        expect(c.reply, c.reply).not.toContain('{')
        expect(c.later, `${c.later}: they hear their own name`).toContain('{you}')
        expect([...c.later.replaceAll('{you}', 'ゆうま')].length, c.later).toBeLessThanOrEqual(22)
      }
    }
  })

  it('an answer settles its own question and no other one', () => {
    for (const q of QUIZZES) for (const c of q.choices) {
      const left = QUIZZES.filter((x) => Array.from({ length: QUIZZES.length }, (_, i) => pickQuiz(none, DAY, '侑磨', [row(`侑磨のこと: ${c.note}`)], () => i / QUIZZES.length)).includes(x))
      expect(QUIZZES.filter((x) => !left.includes(x)).map((x) => x.id), c.note).toEqual([q.id])
    }
  })

  it('asks one a day, only when she knows your name and has room to remember', () => {
    expect(pickQuiz(none, DAY, '侑磨', [])).not.toBeNull()
    expect(pickQuiz(none, DAY, '', [])).toBeNull()
    expect(pickQuiz(none, DAY, '侑磨', Array.from({ length: MEMORY_MAX - 29 }, (_, i) => row(`${i}`)))).toBeNull()
    noteQuizAsked(DAY)
    expect(pickQuiz(readQuiz(), DAY, '侑磨', [])).toBeNull()
    expect(pickQuiz(readQuiz(), '2026-12-24', '侑磨', [])).not.toBeNull()
    // 「ひみつ」も答え。同じことは、もう聞かない
    for (const q of QUIZZES) noteQuizAnswer(q.id, DAY)
    expect(pickQuiz(readQuiz(), '2026-12-24', '侑磨', [])).toBeNull()
    // もう 1 人のことは、その人に聞く
    const them = [row('彩加のこと: 朝型')], ids = () => new Set(Array.from({ length: 400 }, () => pickQuiz(none, DAY, '侑磨', them)?.id))
    expect(ids().has('clock')).toBe(true)
    // 会話で覚えていたことは聞かない
    expect(Array.from({ length: 400 }, () => pickQuiz(none, DAY, '侑磨', [row('侑磨は深煎りの苦いコーヒーが好き')])?.id)).not.toContain('coffee')
    expect(quizText(QUIZZES.find((q) => q.id === 'clock')!, '侑磨')).toBe('侑磨って、朝と夜、どっちが元気？')
  })

  it('keeps all answers in one line per person, and starts a new one before it gets too long', () => {
    expect(noteInto([], '侑磨', '朝型')).toEqual({ text: '侑磨のこと: 朝型' })
    const mine = row('侑磨のこと: 朝型', { id: 'm' })
    expect(noteInto([row('彩加のこと: 夜型'), mine], '侑磨', '海派')).toEqual({ id: 'm', before: '侑磨のこと: 朝型', text: '侑磨のこと: 朝型・海派' })
    expect(noteInto([row('彩加のこと: 夜型')], '侑磨', '海派')).toEqual({ text: '侑磨のこと: 海派' })
    // 全部答えても、数件におさまる
    let rows: LaraMemoryRow[] = []
    for (const q of QUIZZES) {
      const to = noteInto(rows, '侑磨', q.choices[0].note)
      expect([...to.text].length).toBeLessThanOrEqual(MEMORY_CHARS)
      rows = to.id ? rows.map((r) => (r.id === to.id ? { ...r, text: to.text } : r)) : [...rows, row(to.text, { id: `n${rows.length}` })]
    }
    expect(rows.length).toBeLessThanOrEqual(4)
    expect(rows.flatMap((r) => r.text.replace('侑磨のこと: ', '').split('・'))).toHaveLength(QUIZZES.length)
  })

  it('says it back from the next day, tells you about the other one, and stops once it is forgotten', () => {
    const rows = [row('侑磨のこと: 朝型・海派'), row('彩加のこと: 甘いもの派・いつも眠い・自分で書き足したこと'), row('席は 24 席', { kind: 'shop' })]
    const family = ['侑磨', '彩加']
    expect(knownLines(rows, '侑磨', family, none, DAY)).toEqual([
      ['朝の侑磨、きらきらしてるよね'], ['波の音、侑磨もすきなんだよね'], ['彩加はね', '甘いもの派なんだって'], ['彩加はね', 'いつも眠いんだって'],
    ])
    expect(knownLines(rows, '侑磨', family, { day: DAY, a: { clock: DAY } }, DAY)).not.toContainEqual(['朝の侑磨、きらきらしてるよね'])
    expect(knownLines(rows, '彩加', family, none, DAY)).toContainEqual(['侑磨はね', '朝型なんだって'])
    expect(knownLines([], '侑磨', family, none, DAY)).toEqual([])
    expect(knownLines(rows, '', ['', ''], none, DAY)).toEqual([])
  })
})
