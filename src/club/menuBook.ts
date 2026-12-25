import type { MenuSection, PublicMenuItem } from '@/lib/supabase/database.types'
import type { Say } from '@/features/home/shop3d/laraVoice'
import { MENU_SECTIONS } from '@/features/publicMenu/menu'

/**
 * メニュー図鑑（LaRa Club）。お客さんが、メニューの品に自分で「食べたよ」を押して集める。日記のようなもの。
 * - 同じ品は 1 日 1 回。まちがえて押したら、その日のうちはもう一度押すと消える。前の分も、品ごと消せる
 * - お店がメニューから下げた品（季節のもの）も、名前を覚えておくので残る
 * - 集めても何ももらえない・「あと何品」とも言わない（食べることを急がせない）。アレルギーのことは書かない
 * - LaRa が、その人の好みを見つけて話す（findings）。言うのは、うれしいことだけ
 *   （食べる量・体・お金・「最近来ないね」は言わない）。この端末の中で数えるだけで、Claude は呼ばない
 * この端末に覚える（サーバーでは、本人だけが読める club_play の menu。お店の人は読めない。お店に出るのは、「何家族が食べたか」の数だけ）
 */
export interface Eaten {
  /** 押したときの名前と分け方（メニューから下げたあとも出せるように） */
  name: string
  section: MenuSection
  /** 食べた日（YYYY-MM-DD。古い順・同じ日は 1 つ） */
  days: string[]
}
export interface MenuBook { ate: Record<string, Eaten> }
/** 「食べたもの」の下に出す、お店に何がとどくかの説明（お店に出るのは、名前なしの数だけ。supabase の関数 club_menu_popular） */
export const SHOP_SEES = 'お店にとどくのは、「何家族が食べたか」の数だけ。だれが食べたかは、とどかないよ。'
export const EMPTY_BOOK: MenuBook = { ate: {} }

/** 1 品に覚えておく日の数（はじめての日と、新しいほうから） */
export const DAYS_MAX = 200
const clip = (days: string[]) => (days.length <= DAYS_MAX ? days : [days[0], ...days.slice(1 - DAYS_MAX)])
const DAY = /^\d{4}-\d{2}-\d{2}$/
const SECTIONS = MENU_SECTIONS.map((s) => s.key)

/** こわれた中身が来ても、読めるところだけ読む */
export function readMenuBook(key: string): MenuBook {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '{}') as { ate?: Record<string, Partial<Eaten>> } | null
    const ate: MenuBook['ate'] = {}
    for (const [id, e] of Object.entries(v?.ate ?? {})) {
      const days = Array.isArray(e?.days) ? [...new Set(e.days.filter((d) => typeof d === 'string' && DAY.test(d)))].sort() : []
      if (!days.length || typeof e.name !== 'string' || !e.name) continue
      ate[id] = { name: e.name, section: SECTIONS.includes(e.section as MenuSection) ? (e.section as MenuSection) : 'other', days: clip(days) }
    }
    return { ate }
  } catch { return { ate: {} } }
}
export function writeMenuBook(key: string, b: MenuBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、メニューは見られる */ }
  window.dispatchEvent(new Event('lara-menu'))
}

/** 「食べたよ」を押す・もう一度押して消す（その日の分だけ） */
export function toggleAte(b: MenuBook, item: Pick<PublicMenuItem, 'id' | 'name' | 'section'>, day: string): MenuBook {
  const was = b.ate[item.id]?.days ?? []
  const days = was.includes(day) ? was.filter((d) => d !== day) : clip([...was, day].sort())
  if (!days.length) return forget(b, item.id)
  return { ate: { ...b.ate, [item.id]: { name: item.name, section: item.section, days } } }
}
/** 品ごと消す */
export function forget(b: MenuBook, id: string): MenuBook {
  const { [id]: _gone, ...ate } = b.ate
  return { ate }
}
/** 飲みものは「飲んだよ」 */
export const ateWord = (section: MenuSection) => (section === 'drink' ? '飲んだよ' : '食べたよ')

/** 「食べたもの」に並べる順: さいごに食べた日の新しい順（同じ日なら、メニューの分け方の順） */
export function eatenList(b: MenuBook): (Eaten & { id: string })[] {
  const last = (e: Eaten) => e.days[e.days.length - 1]
  return Object.entries(b.ate).map(([id, e]) => ({ id, ...e }))
    .sort((x, y) => (last(x) < last(y) ? 1 : last(x) > last(y) ? -1 : SECTIONS.indexOf(x.section) - SECTIONS.indexOf(y.section) || (x.name < y.name ? -1 : 1)))
}

// ---------- LaRa が好みを見つける ----------
/** 品の名前から分かる味（LaRa の言い方 → 名前の中の言葉）。宮崎のものを先に */
const TASTES: readonly [word: string, find: RegExp][] = [
  ['日向夏', /日向夏/], ['マンゴー', /マンゴー/], ['きんかん', /きんかん|金柑/], ['へべす', /へべす|平兵衛酢/],
  ['レモン', /レモン|レモネード/], ['いちご', /いちご|イチゴ|苺|ストロベリー/], ['チョコ', /チョコ|ショコラ|カカオ|ガトーショコラ/], ['まっ茶', /抹茶/],
  ['バナナ', /バナナ/], ['チーズ', /チーズ/], ['プリン', /プリン/], ['りんご', /りんご|リンゴ|アップル/], ['きなこ', /きなこ|黄粉/],
  ['ほうじ茶', /ほうじ茶/], ['キャラメル', /キャラメル/], ['くるみ', /くるみ|クルミ/], ['かぼちゃ', /かぼちゃ|パンプキン/], ['おいも', /さつまいも|スイートポテト|焼き?いも|紫いも/],
  ['もも', /もも|桃|ピーチ/], ['ぶどう', /ぶどう|葡萄|マスカット/], ['ブルーベリー', /ブルーベリー/], ['あんこ', /あんこ|あずき|小豆|どらやき/], ['はちみつ', /はちみつ|ハニー/],
  ['コーヒー', /コーヒー|珈琲|ブレンド|ラテ(?!ア)|エスプレッソ|カプチーノ|アメリカーノ|ドリップ/], ['こう茶', /紅茶|アールグレイ|ダージリン|チャイ/],
]
const SEASON = ['冬', '冬', '春', '春', '春', '夏', '夏', '夏', '秋', '秋', '秋', '冬']
const seasonOf = (day: string) => SEASON[Number(day.slice(5, 7)) - 1]
/** 季節の年（冬は 12 月から 2 月までで 1 つ） */
const seasonYear = (day: string) => Number(day.slice(0, 4)) + (day.slice(5, 7) === '12' ? 1 : 0)
/** 吹き出しは 22 文字まで。長い名前は、分け方で言う */
const SAY_MAX = 22
const SHORT: Record<MenuSection, string> = { sweets: 'あまいの', drink: 'のみもの', sandwich: 'サンド', other: 'それ' }

export interface Finding {
  /** 何を見つけたか（同じものを、もう一度「見つけた」と言わないため） */
  key: string
  /** 3D の LaRa の吹き出し（22 文字まで）。画面では、つなげて 1 つの文にする */
  say: Say
}
/** 何回から「好み」と言うか */
const OFTEN = 3
/** 見つけたことの言い方。LaRa と、LuRu（宮崎弁。お店で LuRu を選んだ人に） */
const WORDS = {
  lara: {
    tasteAll: (w: string, n: number) => `${n}回とも${w}だよ`, tasteN: (w: string, n: number) => `${w}、${n}回目だよ`, tasteIs: (w: string) => `${w}の人だね`,
    again: (x: string, n: number) => `${x}、${n}回目だね`, friend: 'もう、ともだちだとおもう', pair: 'いつもいっしょだね。なかよしだ',
    season: (s: string) => `前の${s}も、来てくれたよね`, was: (x: string) => `${x}だった。おぼえてる`,
    allNew: ['いつも、ちがうのにするんだね', 'ぜんぶ気になるんだ。ララもだよ'], sweet: ['あまいの、すきでしょ', 'ララも。きが合うね'], drink: ['いつも、のみものだね', 'のどが、げんきなんだね'],
  },
  luru: {
    tasteAll: (w: string, n: number) => `${n}回とも${w}やじ`, tasteN: (w: string, n: number) => `${w}、${n}回目やじ`, tasteIs: (w: string) => `${w}の人やね`,
    again: (x: string, n: number) => `${x}、${n}回目やね`, friend: 'もう、ともだちやっちゃが', pair: 'いつもいっしょやね。なかよしや',
    season: (s: string) => `前の${s}も、来てくれたね`, was: (x: string) => `${x}やった。おぼえちょる`,
    allNew: ['いつも、ちがうのにするとね', 'ぜんぶ気になると？おれもやじ'], sweet: ['あまいの、すきやろ', 'おれも。気が合うね'], drink: ['いつも、のみものやね', 'プリンも、のみものやじ'],
  },
} as const
export type FindingVoice = keyof typeof WORDS

/**
 * その人の好みを、食べた記録から見つける（見つけやすいものから順に）。少ないうちは、何も言わない。
 * today: 今日（前の年の同じ季節の話をするため）。who: だれの言い方で言うか（見つけるものは同じ）
 */
export function findings(b: MenuBook, today: string, who: FindingVoice = 'lara'): Finding[] {
  const list = eatenList(b), W = WORDS[who]
  const out: Finding[] = []
  /** 長い名前のときは短い言い方にして、吹き出しに収める */
  const add = (key: string, ...say: string[]) => { if (say.every((s) => [...s].length <= SAY_MAX)) out.push({ key, say }) }
  const call = (e: Eaten, room: number) => ([...e.name].length <= room ? e.name : SHORT[e.section])
  const days = [...new Set(list.flatMap((e) => e.days))].sort()

  // 味: 食べた日のうち、その味があった日の数。いちばん多いものだけ（同じ数なら、一覧の先のもの）
  let taste: { word: string; n: number } | null = null
  for (const [word, find] of TASTES) {
    const n = new Set(list.filter((e) => find.test(e.name)).flatMap((e) => e.days)).size
    if (n >= OFTEN && n > (taste?.n ?? 0)) taste = { word, n }
  }
  if (taste) add(`taste:${taste.word}`, taste.n === days.length ? W.tasteAll(taste.word, taste.n) : W.tasteN(taste.word, taste.n), W.tasteIs(taste.word))

  // 同じ品を何回も
  const top = [...list].sort((x, y) => y.days.length - x.days.length)[0]
  if (top && top.days.length >= OFTEN) add(`again:${top.id}`, W.again(call(top, 13), top.days.length), W.friend)

  // いつもいっしょの 2 つ（同じ日に 2 回から）
  let pair: { a: Eaten & { id: string }; b: Eaten & { id: string }; n: number } | null = null
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const n = list[i].days.filter((d) => list[j].days.includes(d)).length
    if (n >= 2 && n > (pair?.n ?? 0)) pair = { a: list[i], b: list[j], n }
  }
  if (pair && pair.a.name !== pair.b.name) {
    const [x, y] = [call(pair.a, 10), call(pair.b, 10)]
    if (x !== y) add(`pair:${[pair.a.id, pair.b.id].sort().join('+')}`, `${x}と${y}`, W.pair)
  }

  // 前の年の、同じ季節
  const old = list.find((e) => e.days.some((d) => seasonOf(d) === seasonOf(today) && seasonYear(d) === seasonYear(today) - 1))
  if (old) add(`season:${seasonYear(today)}${seasonOf(today)}`, W.season(seasonOf(today)), W.was(call(old, 13)))

  // いつもちがうもの・あまいもの・のみもの
  if (list.length >= 5 && list.every((e) => e.days.length === 1)) add('all-new', ...W.allNew)
  else if (days.length >= OFTEN && list.every((e) => e.section === 'sweets')) add('sweet', ...W.sweet)
  else if (days.length >= OFTEN && list.every((e) => e.section === 'drink')) add('drink', ...W.drink)
  return out
}
/** 画面に出すとき: 吹き出しをつなげて 1 つの文に */
export const findingText = (f: Finding) => `${f.say.join('。')}。`
/** 今日の 1 つ（日ごとに順ぐり） */
export function findingOfDay(list: Finding[], day: string): Finding | null {
  return list.length ? list[Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000) % list.length] : null
}

/** 押したときの LaRa のひとこと。新しく好みが見つかったら、それを言う */
export function ateSays(before: MenuBook, after: MenuBook, id: string, day: string): string {
  const known = new Set(findings(before, day).map((f) => f.key)), fresh = findings(after, day).find((f) => !known.has(f.key))
  if (fresh) return findingText(fresh)
  const n = after.ate[id]?.days.length ?? 0
  return n <= 1 ? 'はじめてだね。おいしかった？' : `${n}回目だね。おぼえたよ`
}
