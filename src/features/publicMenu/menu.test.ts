import { describe, expect, it } from 'vitest'
import { allergenHint, ALLERGENS, allergenLine, forOtherVersion, groupMenu, guessAllergens, guessSection, moveInSection, needsRecheck, nextSort, priceLabel, sameAllergens, sortAllergens, startAllergens } from './menu'
import type { Allergen, MenuItemRow } from '@/lib/supabase/database.types'

const ing = (...names: string[]) => names.map((name) => ({ name, amount: '' }))

describe('guessAllergens', () => {
  it('finds the 9 items from ingredient names, in the official order', () => {
    expect(guessAllergens(ing('食パン', 'ベーコン', 'レタス', 'トマト', 'マヨネーズ'))).toEqual(['wheat', 'egg'])
    expect(guessAllergens(ing('むきエビ', 'カニカマ', 'くるみ', 'そば粉', 'ピーナッツバター', '生クリーム'))).toEqual(['shrimp', 'crab', 'walnut', 'buckwheat', 'milk', 'peanut'])
    expect(guessAllergens(ing('バター', 'チーズ'))).toEqual(['milk'])
    expect(guessAllergens(ing('カシューナッツ', 'ミックスナッツ'))).toEqual(['cashew', 'walnut', 'peanut'])
    // 醤油には小麦が入っている
    expect(guessAllergens(ing('しょうゆ'))).toEqual(['wheat'])
  })
  it('does not mistake look-alike names', () => {
    expect(guessAllergens(ing('豆乳', 'ココナッツミルク', 'アーモンドミルク', 'オーツミルク'))).toEqual([])
    // カシューミルクは乳ではない（カシューナッツ）
    expect(guessAllergens(ing('カシューミルク', 'カシューナッツバター'))).toEqual(['cashew'])
    expect(guessAllergens(ing('パンプキン', 'パンチェッタ', 'エッグプラント'))).toEqual([])
    // ピーナッツバターは乳ではない（落花生）
    expect(guessAllergens(ing('ピーナッツバター'))).toEqual(['peanut'])
    // まぎらわしい言葉といっしょでも、ほんものは見つける
    expect(guessAllergens(ing('豆乳と牛乳'))).toEqual(['milk'])
  })
  it('reads full-width and half-width the same', () => {
    expect(guessAllergens(ing('ﾏﾖﾈｰｽﾞ'))).toEqual(['egg'])
  })
  it('finds nothing for plain vegetables and drinks', () => {
    expect(guessAllergens(ing('レタス', 'トマト', '日向夏', '炭酸水', 'はちみつ'))).toEqual([])
    expect(guessAllergens([])).toEqual([])
  })
})

describe('guessSection', () => {
  it('sorts by the name', () => {
    expect(guessSection('BLT サンド')).toBe('sandwich')
    expect(guessSection('フルーツサンド')).toBe('sandwich')
    expect(guessSection('アイスコーヒー')).toBe('drink')
    expect(guessSection('抹茶ラテ')).toBe('drink')
    expect(guessSection('日向夏レモネード')).toBe('drink')
    expect(guessSection('ホットミルク')).toBe('drink')
    expect(guessSection('抹茶ケーキ')).toBe('sweets')
    expect(guessSection('ミルクレープ')).toBe('sweets')
    expect(guessSection('バニラアイス')).toBe('sweets')
    expect(guessSection('冬のスープ')).toBe('other')
  })
  it('uses the genre when the name says nothing', () => {
    expect(guessSection('LaRa ブレンド', 'ドリンク')).toBe('drink')
    expect(guessSection('きょうの一皿', '焼き菓子')).toBe('sweets')
    // 名前のほうを先に見る
    expect(guessSection('たまごサンド', 'スイーツ')).toBe('sandwich')
  })
})

describe('allergenLine', () => {
  it('says to ask when not checked yet, and never claims "none" by itself', () => {
    expect(allergenLine(null)).toEqual({ kind: 'unknown', text: 'アレルギーは、お店の人に聞いてね' })
    expect(allergenLine([]).kind).toBe('none')
    expect(allergenLine(['milk', 'wheat', 'egg'])).toEqual({ kind: 'some', text: '小麦・卵・乳 を使っているよ' })
  })
  it('counts the mandatory items as the law does since 2026-04-01 (9, with cashew)', () => {
    expect(ALLERGENS.map((a) => a.label).join('・')).toBe('えび・カシューナッツ・かに・くるみ・小麦・そば・卵・乳・落花生')
    expect(allergenLine([]).text).toBe('特定原材料（9 品目）は使っていないよ')
  })
  it('asks the staff when the list has an item this version does not know', () => {
    expect(allergenLine(['future'] as never)).toEqual({ kind: 'unknown', text: 'アレルギーは、お店の人に聞いてね' })
    expect(allergenLine(['egg', 'future'] as never).text).toBe('卵 を使っているよ。ほかにもあるので、お店の人に聞いてね')
  })
  it('keeps the official order', () => {
    expect(sortAllergens(['peanut', 'shrimp', 'milk'])).toEqual(['shrimp', 'milk', 'peanut'])
  })
})

describe('menu order', () => {
  const items = [
    { id: 'a', name: 'たまごサンド', section: 'sandwich' as const, sort: 1 },
    { id: 'b', name: 'BLT サンド', section: 'sandwich' as const, sort: 0 },
    { id: 'c', name: 'レモネード', section: 'drink' as const, sort: 0 },
    { id: 'd', name: 'ハムサンド', section: 'sandwich' as const, sort: 1 },
  ]
  it('groups in the fixed section order (sweets first) and skips empty sections', () => {
    const g = groupMenu(items)
    expect(g.map((s) => s.key)).toEqual(['drink', 'sandwich'])
    expect(g[1].items.map((i) => i.id)).toEqual(['b', 'a', 'd'])
    expect(groupMenu([...items, { id: 'e', name: 'チーズケーキ', section: 'sweets' as const, sort: 0 }]).map((s) => s.key)).toEqual(['sweets', 'drink', 'sandwich'])
  })
  it('adds new items at the end of their section', () => {
    expect(nextSort(items, 'sandwich')).toBe(2)
    expect(nextSort(items, 'sweets')).toBe(0)
  })
  it('moves within a section and renumbers only what changed', () => {
    // 同じ番号（a と d が 1）があっても、並べ直すと 0, 1, 2 になる
    expect(moveInSection(items, 'a', -1)).toEqual([{ id: 'a', sort: 0 }, { id: 'b', sort: 1 }, { id: 'd', sort: 2 }])
    expect(moveInSection(items, 'd', -1)).toEqual([{ id: 'a', sort: 2 }])
    expect(moveInSection(items, 'b', -1)).toEqual([])
    expect(moveInSection(items, 'c', 1)).toEqual([])
    expect(moveInSection(items, 'zz', 1)).toEqual([])
  })
  it('labels the price', () => {
    expect(priceLabel(680)).toBe('¥680')
    expect(priceLabel(1200)).toBe('¥1,200')
    expect(priceLabel(null)).toBeNull()
  })
})

describe('材料が変わったあとの、確かめ直し', () => {
  const waiting = { allergens: null, allergens_before: ['wheat', 'walnut'] as Allergen[] }
  it('見直し待ちは、「まだ確かめていない」とは別', () => {
    expect(needsRecheck(waiting)).toBe(true)
    expect(needsRecheck({ allergens: null, allergens_before: null })).toBe(false)
    expect(needsRecheck({ allergens: null })).toBe(false) // データベースの更新の前（列が無い）
    expect(needsRecheck({ allergens: [], allergens_before: null })).toBe(false)
    expect(needsRecheck({ allergens: null, allergens_before: [] })).toBe(true) // 「どれも使っていない」と確かめた品に、材料が増えた
  })
  it('前の印を残して、いまの材料から見つかったものを足す', () => {
    expect(startAllergens(waiting, ['wheat', 'milk'])).toEqual(['walnut', 'wheat', 'milk'])
    expect(startAllergens({ allergens: ['egg'], allergens_before: null }, ['milk'])).toEqual(['egg']) // 確かめたものは変えない
    expect(startAllergens(null, ['milk'])).toEqual(['milk'])
  })
  it('べつの版に替えるときは、前の印を残して、確かめ直すところから', () => {
    const item = { id: 'a', allergens: ['wheat'], allergens_before: null } as unknown as MenuItemRow
    expect(forOtherVersion(item)).toMatchObject({ id: 'a', allergens: null, allergens_before: ['wheat'] })
    expect(startAllergens(forOtherVersion(item), ['walnut'])).toEqual(['walnut', 'wheat'])
    expect(forOtherVersion({ ...item, allergens: null, allergens_before: ['egg'] }).allergens_before).toEqual(['egg'])
    expect(allergenHint(forOtherVersion(item), [], true, true)).toMatch(/^版が変わると/)
  })
  it('アレルギーに触ったかどうか: 並びのちがいは同じ、「まだ」と「使っていない」はべつ', () => {
    expect(sameAllergens(['egg', 'wheat'], ['wheat', 'egg'])).toBe(true)
    expect(sameAllergens(['egg'], ['egg', 'milk'])).toBe(false)
    expect(sameAllergens([], null)).toBe(false)
    expect(sameAllergens(null, null)).toBe(true)
  })
  it('ふえたものを名前で言う', () => {
    expect(allergenHint(waiting, ['wheat', 'milk'], true)).toBe('レシピに新しい材料が入ったよ。乳 がふえたみたい（印をつけたよ）。もう一度、かならず確かめてね。')
    expect(allergenHint(waiting, ['wheat'], true)).toBe('レシピに新しい材料が入ったよ。もう一度、かならず確かめてね。')
    expect(allergenHint({ allergens: ['egg'] }, ['egg'], true)).toBe('使っているものに、印をつけてね。')
    expect(allergenHint(null, ['egg'], true)).toMatch(/^材料から、入っていそうなものに/)
    expect(allergenHint(null, [], true)).toMatch(/^材料からは見つからなかったよ/)
    expect(allergenHint(null, [], false)).toBe('使っているものに、印をつけてね。')
  })
})
