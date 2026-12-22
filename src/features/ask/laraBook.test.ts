import { describe, expect, it } from 'vitest'
import { LOOK_CAP, makeBook, type BookClip, type BookRecipe } from '../../../supabase/functions/_shared/laraBook'

const recipe = (n: number, over: Partial<BookRecipe> = {}): BookRecipe => ({
  id: `r${n}`, title: `レシピ${n}`, genre_id: null, ingredients: [], steps: [], notes: '', rating: null, family_id: null, variant_label: '', is_main: false,
  status: 'published', purpose: 'menu', price: null, created_at: `2026-10-${String(n).padStart(2, '0')}T00:00:00Z`, ...over,
})
const clip = (n: number, over: Partial<BookClip> = {}): BookClip => ({
  id: `c${n}`, type: 'photo', title: `ネタ${n}`, note: '', shop_name: null, genre_id: null, tags: [], rating: null, purpose: 'reference', created_at: `2026-10-${String(n).padStart(2, '0')}T00:00:00Z`, ...over,
})
const genres = new Map([['g1', 'サンドイッチ']])
const book = (r: BookRecipe[], c: BookClip[] = [], served = new Map<string, string>()) => makeBook(r, c, genres, served)

describe('LaRa のノート: 目次', () => {
  it('目次には、名前・種類・★・値段・最後に出した日・材料の名前だけ。分量・手順・メモの続きは入れない', () => {
    const b = book([recipe(1, { title: 'BLT サンド', genre_id: 'g1', rating: 3, price: 680, ingredients: [{ name: 'ベーコン', amount: '40g' }, { name: 'レタス', amount: '2枚' }], steps: ['焼く'], notes: 'ひみつのメモ' })],
      [clip(1, { title: 'クロックムッシュ', shop_name: '店 A', tags: ['朝食'], rating: 4, note: `クロックムッシュ ソースが濃い${'あ'.repeat(100)}おわり` })], new Map([['r1', '2026-12-01']]))
    expect(b.index).toContain('R1 BLT サンド・お店のメニュー・サンドイッチ・★3/3・680円・最後に出した日 2026-12-01｜ベーコン、レタス')
    expect(b.index).not.toMatch(/40g|焼く|ひみつのメモ|おわり/)
    // メモの出だしは、名前のくり返しをはぶく
    expect(b.index).toContain('C1 クロックムッシュ・よそで見た・店 A・★4/5・#朝食｜ソースが濃い')
  })
  it('あとから足しても、前の記号はずれない（会話の途中で [[C1]] の意味が変わらない）。読んだ順番がちがっても、同じ目次になる', () => {
    const before = book([recipe(1), recipe(2)], [clip(1), clip(2)])
    const after = book([recipe(3), recipe(2), recipe(1)], [clip(3), clip(1), clip(2)])
    expect(after.refs.R1).toEqual(before.refs.R1)
    expect(after.refs.C2).toEqual(before.refs.C2)
    expect(after.refs.C3.id).toBe('c3')
    expect(book([recipe(2), recipe(1)], [clip(2), clip(1)]).index).toBe(before.index)
  })
  it('同じ料理の版は並べて、採用中と最新を書く（記号は入れた順のまま）', () => {
    const b = book([recipe(1, { title: 'BLT', is_main: true }), recipe(2, { title: 'スープ' }), recipe(3, { title: 'BLT', family_id: 'r1', variant_label: '試作2' })])
    const lines = b.index.split('\n').filter((l) => /^R\d/.test(l))
    expect(lines.map((l) => l.split(' ')[0])).toEqual(['R1', 'R3', 'R2'])
    expect(lines[0]).toContain('第1版（2版中・採用中）')
    expect(lines[1]).toContain('試作2（2版中・最新）')
    expect(b.refs.R3.title).toBe('BLT（試作2）')
  })
})

describe('LaRa のノート: ふたりの分がいっしょ', () => {
  const names = new Map([['yu', 'ゆま'], ['ha', 'はな']])
  const both = (n = names) => makeBook([recipe(1, { user_id: 'yu' }), recipe(2, { user_id: 'ha' }), recipe(3, { user_id: 'yu' })], [clip(1, { user_id: 'yu' }), clip(2, { user_id: 'ha' })], genres, new Map(), n)
  it('多く書いた人の名前は頭に 1 回だけ。もう 1 人のものには、1 つずつ名前を付ける（毎回送る文字を増やさない）', () => {
    const { index } = both()
    expect(index.split('\n')[0]).toContain('書いていないものは、「ゆま」が書いたもの')
    expect(index.match(/はなが書いた/g)).toHaveLength(2)
    expect(index).toMatch(/R2 .*はなが書いた/); expect(index).toMatch(/C2 .*はなが書いた/)
    expect(index).not.toContain('ゆまが書いた')
  })
  it('開いた中身には、だれが書いたかがいつも入る', () => {
    expect(both().look({ codes: ['R1'] })).toContain('書いた人: ゆま')
    expect(both().look({ codes: ['C2'] })).toContain('書いた人: はな')
  })
  it('名前の並びが変わっても、同じ目次（ふたりのどちらが話しても、キャッシュが効く）', () => {
    expect(both(new Map([...names].reverse())).index).toBe(both().index)
  })
  it('ひとりのお店では、だれのかは書かない', () => {
    expect(both(new Map([['yu', 'ゆま']])).index).not.toMatch(/書いた|みんな/)
  })
})

describe('LaRa のノート: 開く（look）', () => {
  const long = 'メモ'.repeat(700) + 'おわり'
  const b = book([recipe(1, { title: 'BLT サンド', ingredients: [{ name: 'ベーコン', amount: '40g' }], steps: ['焼く', 'はさむ'], notes: '黒胡椒が合う' }), recipe(2, { title: 'レモネード', ingredients: [{ name: 'レモン', amount: '1個' }] })],
    [clip(1, { title: '長いネタ', note: long }), clip(2, { title: 'れもんタルト' })])
  it('記号で開くと、分量・手順・メモが全部読める。長いメモも切らない（前は 300 文字で切れていた）', () => {
    const r = b.look({ codes: ['R1', '[[c1]]'] })
    expect(r).toContain('材料: ベーコン 40g')
    expect(r).toContain('手順: 1.焼く 2.はさむ')
    expect(r).toContain('メモ: 黒胡椒が合う')
    expect(r).toContain(long)
  })
  it('言葉で探すと、中身からも見つかる。ひらがな・カタカナのちがいは気にしない', () => {
    expect(b.look({ words: ['黒胡椒'] })).toContain('[[R1]]')
    const lemon = b.look({ words: ['レモン'] })
    expect(lemon).toContain('2 件')
    expect(lemon).toContain('[[R2]]'); expect(lemon).toContain('[[C2]]')
    expect(b.look({ words: ['ドリアン'] })).toContain('見つからなかった')
  })
  it('変な渡され方をしても落ちない。無い記号は、無いと言う', () => {
    for (const bad of [null, undefined, 'R1', {}, { codes: 5 }, { codes: [1, null, ''] }]) expect(b.look(bad)).toContain('渡してね')
    expect(b.look({ codes: ['R99'] })).toContain('[[R99]] は無い')
    expect(b.look({ codes: 'R1' })).toContain('BLT サンド')
  })
  it('1 回に開ける数には上限があって、残りは何が残ったかを言う', () => {
    const many = book(Array.from({ length: 28 }, (_, i) => recipe(i + 1, { notes: '共通の言葉' })))
    const byCode = many.look({ codes: Array.from({ length: 14 }, (_, i) => `R${i + 1}`) })
    expect(byCode.match(/\]\] レシピ/g)).toHaveLength(LOOK_CAP)
    expect(byCode).toContain('R13 R14')
    const byWord = many.look({ words: ['共通'] })
    expect(byWord).toContain('28 件')
    expect(byWord.match(/\]\] レシピ/g)).toHaveLength(LOOK_CAP)
    expect(byWord).toContain('ほかに: ')
  })
})
