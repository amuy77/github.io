import type { Allergen, Ingredient, MenuItemRow, MenuSection, PublicMenuItem } from '@/lib/supabase/database.types'

/**
 * 公開メニュー（LaRa Club でお客さんに見せるメニュー）の決まり。画面は持たない（単体テストつき）。
 * お店側の「メニューに出す」シートと、お客さんの「メニュー」画面の両方で使う
 */

/** 分け方（この順に並べる）。LaRa Cafe & Sweets Lab なので、スイーツから。次に本格的なコーヒー（ドリンク）、ランチのサンドイッチ */
export const MENU_SECTIONS: readonly { key: MenuSection; label: string; emoji: string }[] = [
  { key: 'sweets', label: 'スイーツ', emoji: '🍰' },
  { key: 'drink', label: 'ドリンク', emoji: '☕' },
  { key: 'sandwich', label: 'サンドイッチ', emoji: '🥪' },
  { key: 'other', label: 'そのほか', emoji: '🍽️' },
]
export const sectionLabel = (s: MenuSection) => MENU_SECTIONS.find((x) => x.key === s)?.label ?? 'そのほか'

/**
 * 特定原材料 9 品目（食品表示基準の並び）。2026-04-01 にカシューナッツが加わって 8 → 9 になった（包装した食品の経過措置は 2028-03-31 まで）。
 * また増えたら、ここ・`Allergen` の型・`menu_items` の check（マイグレーション）の 3 か所を直す。画面の「9 品目」はこの表の数から出す
 */
export const ALLERGENS: readonly { key: Allergen; label: string }[] = [
  { key: 'shrimp', label: 'えび' },
  { key: 'cashew', label: 'カシューナッツ' },
  { key: 'crab', label: 'かに' },
  { key: 'walnut', label: 'くるみ' },
  { key: 'wheat', label: '小麦' },
  { key: 'buckwheat', label: 'そば' },
  { key: 'egg', label: '卵' },
  { key: 'milk', label: '乳' },
  { key: 'peanut', label: '落花生' },
]
/** 「9 品目」（画面の言葉） */
export const ALLERGEN_COUNT = `${ALLERGENS.length} 品目`
const ALLERGEN_ORDER = ALLERGENS.map((a) => a.key)
export const sortAllergens = (list: readonly Allergen[]) => ALLERGEN_ORDER.filter((k) => list.includes(k))

export const NAME_MAX = 30
export const BLURB_MAX = 80

/**
 * 材料の名前から「入っていそうな」特定原材料。あくまで手がかり（お店の人が必ず確かめる）。
 * まぎらわしい名前（豆乳・パンプキン・エッグプラント など）は、先に取りのぞいてから探す
 */
const HINTS: Record<Allergen, { yes: RegExp; not?: RegExp }> = {
  shrimp: { yes: /えび|エビ|海老|シュリンプ/ },
  crab: { yes: /かに|カニ|蟹/ },
  // ミックスナッツは、中に入っていることが多いので印をつけておく（お店の人が確かめて外す）
  cashew: { yes: /カシュー|ミックスナッツ|ナッツミックス/ },
  walnut: { yes: /くるみ|クルミ|胡桃|ウォルナッツ|ミックスナッツ|ナッツミックス/ },
  wheat: {
    yes: /小麦|薄力粉|強力粉|中力粉|全粒粉|パン|バゲット|ブリオッシュ|クロワッサン|ベーグル|マフィン|トルティーヤ|ピタ|パスタ|スパゲッティ|マカロニ|うどん|ラーメン|そうめん|麩|天ぷら粉|ホットケーキミックス|パンケーキミックス|クッキー|ビスケット|クラッカー|グラノーラ|ルウ|醤油|しょうゆ|しょう油|餃子の皮|ワンタン|春巻/,
    not: /パンプキン|パンチェッタ|フライパン|パンダン|パンナコッタ|グルテンフリー|米粉パン/,
  },
  buckwheat: { yes: /そば|蕎麦|ソバ/ },
  egg: { yes: /卵|たまご|玉子|タマゴ|エッグ|マヨネーズ|マヨ|メレンゲ|カスタード/, not: /エッグプラント/ },
  milk: {
    yes: /牛乳|ミルク|バター|チーズ|クリーム|ヨーグルト|練乳|脱脂粉乳|ホイップ|マスカルポーネ|モッツァレラ|リコッタ|乳製品|全粉乳|カスタード/,
    not: /豆乳|カシュー(ナッツ)?(ミルク|バター|クリーム|チーズ)|ココナッツミルク|アーモンドミルク|オーツミルク|ライスミルク|ソイミルク|ピーナッツバター|カカオバター|ココナッツクリーム|ココナッツオイル/,
  },
  peanut: { yes: /ピーナッツ|ピーナツ|落花生|ミックスナッツ|ナッツミックス/ },
}

export function guessAllergens(ingredients: readonly Pick<Ingredient, 'name'>[]): Allergen[] {
  const found = new Set<Allergen>()
  for (const ing of ingredients) {
    const name = ing.name.normalize('NFKC')
    for (const key of ALLERGEN_ORDER) {
      const h = HINTS[key]
      if (h.yes.test(h.not ? name.replace(new RegExp(h.not.source, 'g'), '') : name)) found.add(key)
    }
  }
  return sortAllergens([...found])
}

/** 材料が変わって、確かめ直しを待っている品（お客さんには「お店の人に聞いてね」と出ている） */
export const needsRecheck = (item: Pick<MenuItemRow, 'allergens' | 'allergens_before'>) => item.allergens == null && item.allergens_before != null

/** シートを開いたときの、はじめの印。確かめ直しのときは、前の印に、いまの材料から見つかったものを足す */
export function startAllergens(item: Pick<MenuItemRow, 'allergens' | 'allergens_before'> | null, guessed: readonly Allergen[]): Allergen[] {
  return sortAllergens(item?.allergens ?? [...(item?.allergens_before ?? []), ...guessed])
}

/** 出している品を、同じ料理のべつの版に替えるときの、はじめの形。材料がちがうかもしれないので、アレルギーはもう一度確かめるところから */
export const forOtherVersion = (item: MenuItemRow): MenuItemRow => ({ ...item, allergens: null, allergens_before: item.allergens ?? item.allergens_before })

/** 確かめたアレルギーが同じか（まだ確かめていない null と、確かめて何も使っていない [] は、べつのもの） */
export const sameAllergens = (a: readonly Allergen[] | null, b: readonly Allergen[] | null) => (a && b ? sortAllergens([...a]).join() === sortAllergens([...b]).join() : a === b)

/** シートの説明のひとこと */
export function allergenHint(item: Pick<MenuItemRow, 'allergens' | 'allergens_before'> | null, guessed: readonly Allergen[], hasIngredients: boolean, swap = false): string {
  if (swap) return '版が変わると、材料も変わっているかも。前の版の印に、この版の材料から見つかったものを足したよ。もう一度、かならず確かめてね。'
  if (item && needsRecheck(item)) {
    const added = sortAllergens(guessed.filter((k) => !item.allergens_before?.includes(k))).map((k) => ALLERGENS.find((a) => a.key === k)?.label ?? k)
    return `レシピに新しい材料が入ったよ。${added.length ? `${added.join('・')} がふえたみたい（印をつけたよ）。` : ''}もう一度、かならず確かめてね。`
  }
  if (item || !hasIngredients) return '使っているものに、印をつけてね。'
  return guessed.length ? '材料から、入っていそうなものに印をつけたよ。かならず確かめてね。' : '材料からは見つからなかったよ。かならず確かめてね。'
}

/**
 * 名前（とジャンル）から分け方を当てる。外れたら、お店の人が選び直す。
 * 「抹茶ケーキ」はスイーツ、「抹茶ラテ」はドリンク、「ミルクレープ」はスイーツ（飲みものだと分かる言葉があるときだけドリンク）
 */
const SANDWICH = /サンド|バーガー|ホットドッグ|トースト|ベーグル|パニーニ|クロックムッシュ|ピタ|ラップ/
const DRINK = /コーヒー|珈琲|ラテ|カフェオレ|エスプレッソ|アメリカーノ|カプチーノ|紅茶|緑茶|ほうじ茶|麦茶|ティー|ソーダ|ジュース|レモネード|スムージー|シェイク|フラッペ|ドリンク|ココア|チャイ|ミルク$|水$/
const SWEETS = /ケーキ|タルト|プリン|パフェ|クッキー|スコーン|マフィン|ドーナツ|パンケーキ|ワッフル|ゼリー|アイス|ジェラート|ブラウニー|シフォン|マカロン|焼き菓子|スイーツ|デザート|クレープ|ティラミス|チーズケーキ|フィナンシェ|マドレーヌ|ガトー/
export function guessSection(title: string, genreName = ''): MenuSection {
  const t = title.normalize('NFKC')
  const g = genreName.normalize('NFKC')
  // フルーツサンドはサンドイッチの仲間（お店が「スイーツ」にしたければ選び直せる）
  if (SANDWICH.test(t)) return 'sandwich'
  if (DRINK.test(t)) return 'drink'
  if (SWEETS.test(t)) return 'sweets'
  if (SANDWICH.test(g)) return 'sandwich'
  if (DRINK.test(g)) return 'drink'
  if (SWEETS.test(g)) return 'sweets'
  return 'other'
}

/** お客さんに見せるアレルギーのひとこと */
export function allergenLine(list: readonly Allergen[] | null): { kind: 'unknown' | 'none' | 'some'; text: string } {
  if (list == null) return { kind: 'unknown', text: 'アレルギーは、お店の人に聞いてね' }
  if (list.length === 0) return { kind: 'none', text: `特定原材料（${ALLERGEN_COUNT}）は使っていないよ` }
  const labels = sortAllergens(list).map((k) => ALLERGENS.find((a) => a.key === k)?.label ?? k)
  // この版のアプリが知らない品目（あとから増えたもの）が入っていたら、言い切らずに聞いてもらう
  const more = list.length > labels.length
  if (labels.length === 0) return { kind: 'unknown', text: 'アレルギーは、お店の人に聞いてね' }
  return { kind: 'some', text: `${labels.join('・')} を使っているよ${more ? '。ほかにもあるので、お店の人に聞いてね' : ''}` }
}

export const priceLabel = (price: number | null) => (price == null ? null : `¥${price.toLocaleString('ja-JP')}`)

/** 分け方ごとにまとめる（品の無い分け方は出さない）。中は sort → 名前の順 */
export function groupMenu<T extends Pick<PublicMenuItem, 'section' | 'sort' | 'name'>>(items: readonly T[]): { key: MenuSection; label: string; emoji: string; items: T[] }[] {
  return MENU_SECTIONS.map((s) => ({
    ...s,
    items: items.filter((i) => i.section === s.key).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'ja')),
  })).filter((s) => s.items.length > 0)
}

/** 新しく足す品の並び（その分け方のいちばん後ろ） */
export function nextSort(items: readonly Pick<PublicMenuItem, 'section' | 'sort'>[], section: MenuSection): number {
  const inSection = items.filter((i) => i.section === section)
  return inSection.length ? Math.max(...inSection.map((i) => i.sort)) + 1 : 0
}

/**
 * 1 つ上・下へ動かす。同じ分け方の中で並べ直して、0, 1, 2… と付け直す。変わった品だけ返す（書き込みを少なく）
 */
export function moveInSection<T extends Pick<PublicMenuItem, 'id' | 'section' | 'sort' | 'name'>>(items: readonly T[], id: string, dir: -1 | 1): { id: string; sort: number }[] {
  const me = items.find((i) => i.id === id)
  if (!me) return []
  const list = groupMenu(items).find((s) => s.key === me.section)?.items ?? []
  const i = list.findIndex((x) => x.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return []
  const order = [...list]
  ;[order[i], order[j]] = [order[j], order[i]]
  return order.map((x, k) => ({ id: x.id, sort: k })).filter((x, k) => order[k].sort !== x.sort)
}
