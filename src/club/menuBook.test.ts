// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { monologue, setTasteLines, setVoiceGuest, type VoiceCtx } from '@/features/home/shop3d/laraVoice'
import type { MenuSection } from '@/lib/supabase/database.types'
import { ateSays, ateWord, DAYS_MAX, eatenList, EMPTY_BOOK, findingOfDay, findings, findingText, forget, readMenuBook, toggleAte, writeMenuBook, type MenuBook } from './menuBook'

const D = '2027-07-20'
/** 名前と日から、食べた記録を作る */
const book = (...rows: [name: string, section: MenuSection, ...days: string[]][]): MenuBook => ({ ate: Object.fromEntries(rows.map(([name, section, ...days]) => [name, { name, section, days }])) })
const keys = (b: MenuBook, day = D) => findings(b, day).map((f) => f.key)
const text = (b: MenuBook, day = D) => findings(b, day).map(findingText)

describe('メニュー図鑑の記録', () => {
  const pudding = { id: 'p', name: 'プリン', section: 'sweets' as const }
  it('同じ品は 1 日 1 回。その日のうちは、もう一度押すと消える。前の日の分は残る', () => {
    const one = toggleAte(EMPTY_BOOK, pudding, '2027-07-19'), two = toggleAte(one, pudding, D)
    expect(two.ate.p).toEqual({ name: 'プリン', section: 'sweets', days: ['2027-07-19', D] })
    expect(toggleAte(two, pudding, D)).toEqual(one)
    expect(toggleAte(one, pudding, '2027-07-19')).toEqual({ ate: {} })
    expect(forget(two, 'p')).toEqual({ ate: {} })
    expect(EMPTY_BOOK).toEqual({ ate: {} })
  })
  it('名前が変わったら、新しい名前でおぼえる。新しい順に並ぶ', () => {
    const b = toggleAte(book(['タルト', 'sweets', '2027-07-01'], ['レモネード', 'drink', '2027-07-19']), { id: 'タルト', name: '夏のタルト', section: 'sweets' }, D)
    expect(eatenList(b).map((e) => e.name)).toEqual(['夏のタルト', 'レモネード'])
  })
  it('覚えておく日は 200 まで。はじめての日は、いつまでも残る', () => {
    let b: MenuBook = EMPTY_BOOK
    for (let i = 0; i < DAYS_MAX + 30; i++) b = toggleAte(b, pudding, new Date(Date.UTC(2027, 3, 1 + i)).toISOString().slice(0, 10))
    expect(b.ate.p.days).toHaveLength(DAYS_MAX)
    expect([b.ate.p.days[0], b.ate.p.days.at(-1)]).toEqual(['2027-04-01', new Date(Date.UTC(2027, 3, DAYS_MAX + 30)).toISOString().slice(0, 10)])
  })
  it('書いて、読める。こわれた中身は、読めるところだけ読む', () => {
    writeMenuBook('k', toggleAte(EMPTY_BOOK, pudding, D))
    expect(readMenuBook('k').ate.p.days).toEqual([D])
    localStorage.setItem('k', JSON.stringify({ ate: { a: { name: 'A', section: 'zzz', days: [D, 'x', D, 3] }, b: { name: 'B', days: [] }, c: null, d: { days: [D] } } }))
    expect(readMenuBook('k')).toEqual({ ate: { a: { name: 'A', section: 'other', days: [D] } } })
    for (const bad of ['{', 'null', '[]', '3']) { localStorage.setItem('k', bad); expect(readMenuBook('k')).toEqual({ ate: {} }) }
    expect(readMenuBook('none')).toEqual({ ate: {} })
  })
  it('飲みものは「飲んだよ」', () => { expect([ateWord('drink'), ateWord('sweets'), ateWord('sandwich')]).toEqual(['飲んだよ', '食べたよ', '食べたよ']) })
})

describe('LaRa が見つける好み', () => {
  it('少ないうちは、何も言わない', () => {
    expect(findings(EMPTY_BOOK, D)).toEqual([])
    expect(findings(book(['レモネード', 'drink', '2027-07-01', '2027-07-08']), D)).toEqual([])
  })
  it('味: 3 回目から。毎回なら「3回とも」、そうでなければ「3回目」', () => {
    expect(text(book(['日向夏レモネード', 'drink', '2027-07-01'], ['レモンケーキ', 'sweets', '2027-07-08', D]))[0]).toBe('3回ともレモンだよ。レモンの人だね。')
    expect(text(book(['レモンケーキ', 'sweets', '2027-07-08', '2027-07-15', D], ['BLT サンド', 'sandwich', '2027-07-01']))[0]).toBe('レモン、3回目だよ。レモンの人だね。')
    // 同じ日に 2 つ食べても、1 回
    expect(keys(book(['レモンケーキ', 'sweets', '2027-07-08'], ['レモンティー', 'drink', '2027-07-08', D])).filter((k) => k.startsWith('taste'))).toEqual([])
  })
  it('同じ品・いつもの組み合わせ・前の年の同じ季節', () => {
    const b = book(['BLT サンド', 'sandwich', '2027-07-01', '2027-07-08', D], ['クッキー', 'sweets', '2027-07-01', D], ['かき氷', 'sweets', '2026-08-03'])
    expect(text(b)).toEqual(['BLT サンド、3回目だね。もう、ともだちだとおもう。', 'クッキーとBLT サンド。いつもいっしょだね。なかよしだ。', '前の夏も、来てくれたよね。かき氷だった。おぼえてる。'])
    // 冬は 12 月から 2 月で 1 つ
    expect(keys(book(['ココア', 'drink', '2026-12-30']), '2028-01-05')).toEqual(['season:2028冬'])
    expect(keys(book(['ココア', 'drink', '2027-12-30']), '2028-01-05')).toEqual([])
  })
  it('いつもちがうもの・あまいもの・のみもの', () => {
    expect(keys(book(...['A', 'B', 'C', 'D', 'E'].map((n, i): [string, MenuSection, string] => [n, i % 2 ? 'drink' : 'sweets', `2027-07-0${i + 1}`])))).toEqual(['all-new'])
    expect(keys(book(['A', 'sweets', '2027-07-01', '2027-07-02'], ['B', 'sweets', D]))).toEqual(['sweet'])
    expect(keys(book(['A', 'drink', '2027-07-01', '2027-07-02'], ['B', 'drink', D]))).toEqual(['drink'])
  })
  it('どんなに長い名前でも、吹き出しは 22 文字まで。食べすぎ・体・お金・来ない話は言わない', () => {
    const long = 'とてもとても長い名前の季節限定スペシャルレモンケーキセット'
    const says = [
      ...findings(book([long, 'sweets', '2026-07-01', '2027-07-08', D], [`${long}2`, 'drink', '2027-07-08', D], [`${long}3`, 'sandwich', '2027-07-08', D]), D),
      ...findings(book(...Array.from({ length: 6 }, (_, i): [string, MenuSection, string] => [`${long}${i}`, 'other', `2026-07-0${i + 1}`])), D),
    ].flatMap((f) => f.say)
    expect(says.length).toBeGreaterThan(6)
    for (const s of says) expect([...s].length, s).toBeLessThanOrEqual(22)
    expect(says.join('')).not.toMatch(/すぎ|ばっかり|また食べ|ふと|円|来ない|ひさしぶり/)
  })
  it('日ごとに順ぐり。押したときは、新しく見つけたことを言う', () => {
    const list = findings(book(['レモンケーキ', 'sweets', '2027-07-01', '2027-07-08', D]), D)
    expect(list.length).toBeGreaterThan(1)
    expect(new Set(['2027-07-20', '2027-07-21', '2027-07-22'].map((d) => findingOfDay(list, d)?.key)).size).toBe(Math.min(3, list.length))
    expect(findingOfDay([], D)).toBeNull()
    const item = { id: 'l', name: 'レモンケーキ', section: 'sweets' as const }
    const a = toggleAte(EMPTY_BOOK, item, '2027-07-01'), b = toggleAte(a, item, '2027-07-08'), c = toggleAte(b, item, D)
    expect([ateSays(EMPTY_BOOK, a, 'l', D), ateSays(a, b, 'l', D), ateSays(b, c, 'l', D)]).toEqual(['はじめてだね。おいしかった？', '2回目だね。おぼえたよ', '3回ともレモンだよ。レモンの人だね。'])
  })
})

describe('3D の LaRa のひとりごと', () => {
  afterEach(() => { setTasteLines([]); setVoiceGuest(null) })
  it('好みの話は、その人の LaRa Club でだけ言う', () => {
    const ctx: VoiceCtx = { activity: 'window', life: 'day', hour: 14, sleeping: false, waking: false, worried: false, outfit: 'moon', month: 6, weekday: 2, inbox: 0, answers: 0, recipes: 0, clips: 0, streak: 0, menuToday: false }
    const said = () => { const s = new Set<string>(); for (let i = 0; i < 300; i++) monologue(ctx).forEach((x) => s.add(x)); return s }
    setTasteLines([['3回ともレモンだよ', 'レモンの人だね']])
    expect(said().has('レモンの人だね')).toBe(false)
    setVoiceGuest('はな')
    expect(said().has('レモンの人だね')).toBe(true)
    setTasteLines([])
    expect(said().has('レモンの人だね')).toBe(false)
  })
})

describe('LuRu が見つけたこと（お店で LuRu を選んだ人に。見つけるものは LaRa と同じで、言い方だけ宮崎弁）', () => {
  const says = (b: MenuBook, day = D) => findings(b, day, 'luru')
  it('同じ記録から、同じものを見つける。LuRu の言い方で、吹き出しは 22 文字まで', () => {
    const books = [
      book(['レモンタルト', 'sweets', '2027-07-01', '2027-07-08', D]),
      book(['プリン', 'sweets', '2027-07-01', '2027-07-08'], ['カフェラテ', 'drink', '2027-07-01', '2027-07-08', D]),
      book(['かき氷', 'sweets', '2026-07-30'], ['プリン', 'sweets', D]),
      book(['A', 'sweets', '2027-07-01'], ['B', 'drink', '2027-07-02'], ['C', 'sandwich', '2027-07-03'], ['D', 'other', '2027-07-04'], ['E', 'sweets', '2027-07-05']),
      book(['ケーキ', 'sweets', '2027-07-01'], ['タルト', 'sweets', '2027-07-08'], ['パフェ', 'sweets', D]),
      book(['ソーダ', 'drink', '2027-07-01'], ['ジュース', 'drink', '2027-07-08'], ['ミルク', 'drink', D]),
    ]
    for (const b of books) {
      expect(says(b).map((f) => f.key)).toEqual(keys(b))
      expect(says(b).length).toBeGreaterThan(0)
      for (const f of says(b)) for (const t of f.say) {
        expect([...t].length, t).toBeLessThanOrEqual(22)
        expect(t, t).not.toMatch(/ララも|(だよ|だね|でしょ|なんだね)$|おもう$|しね/)
      }
    }
    expect(says(books[0]).map(findingText)).toEqual(['3回ともレモンやじ。レモンの人やね。', 'レモンタルト、3回目やね。もう、ともだちやっちゃが。', 'あまいの、すきやろ。オレも。気が合うね。'])
    expect(says(books[2]).map(findingText)).toContain('前の夏も、来てくれたね。かき氷やった。おぼえちょる。')
    expect(says(books[5]).map(findingText)).toContain('いつも、のみものやね。プリンも、のみものやじ。')
  })
})
