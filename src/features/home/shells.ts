/**
 * 貝がらとカタログ（お買いもの）。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - **貝がら**は、ゲームの中だけのお金。釣り（catchShells）・浜辺のたからもの（FIND_SHELLS）・
 *   来た日のおまけ（VISIT_SHELLS。LaRa Club ではお店でスタンプを押した日、お店側では今日の記録をつけた日）でたまる。
 *   本物のお金では買えない・減るのは自分で使ったときだけ・期限は無い
 * - **カタログ**は毎日 4 つ（dailyCatalog）。日付だけで決まるので、だれが見ても同じ。4 日あれば、ぜんぶの品がいちどは並ぶ
 * - 買ったもの（owned）は無くならない。飾り（decor）は島の決まった場所に置かれて、しまうこともできる。うき（float）は釣りのうきが替わる
 * - えさのおかわり（BAIT_PACK）は 1 日 1 回
 * この端末に覚える（サーバーには送らない）。絵は ShopArt.tsx、3D は shop3d/shopScene.ts（setDecor / setFloat）、画面は ShellsUI.tsx
 */
import { isBig, type Fish, type FishRarity } from './fishing'

/** decor: 島に置く飾り / float: 釣りのうき */
export type ItemKind = 'decor' | 'float'
export interface ShopItem {
  id: string
  name: string
  kind: ItemKind
  /** 貝がらの数 */
  price: number
  /** 置かれる場所（「桟橋」「砂浜」「海」「つりのうき」） */
  where: string
  /** 買ったときの LaRa のひとこと（吹き出し 1 つ。22 文字まで） */
  line: string
  note: string
}

export const ITEMS: readonly ShopItem[] = [
  // ---------- 釣りのうき ----------
  { id: 'float-hyuganatsu', name: '日向夏のうき', kind: 'float', price: 12, where: 'つりのうき', line: '日向夏の色だね。いい香り', note: '宮崎生まれのくだもの、日向夏の色のうき。' },
  { id: 'float-duck', name: 'あひるのうき', kind: 'float', price: 20, where: 'つりのうき', line: 'ぷかぷか、あひるさん', note: 'うきの代わりに、あひるが浮かぶ。' },
  { id: 'float-star', name: 'ほしのうき', kind: 'float', price: 25, where: 'つりのうき', line: '海に、星がひとつ', note: '暗い海でも、よく見える。' },
  { id: 'float-moon', name: '三日月のうき', kind: 'float', price: 40, where: 'つりのうき', line: 'LaRa のしるしのうきだよ', note: 'LaRa のしるし、三日月のかたち。' },
  // ---------- 島の飾り ----------
  { id: 'ring', name: 'うきわ', kind: 'decor', price: 15, where: '桟橋', line: 'うきわ、桟橋にかけたよ', note: 'しましまのうきわ。桟橋の杭にかけておく。' },
  { id: 'castle', name: '砂のお城', kind: 'decor', price: 20, where: '砂浜', line: '砂のお城、できた！', note: '波が来ても、くずれないお城。' },
  { id: 'buoy', name: 'ブイ', kind: 'decor', price: 25, where: '海', line: '沖に、ブイを浮かべたよ', note: '波にゆられて、暗くなると小さく光る。' },
  { id: 'deckchair', name: 'デッキチェア', kind: 'decor', price: 30, where: '砂浜', line: 'ここで、ひとやすみしよう', note: '海を見ながら、ひとやすみ。LaRa も、ときどき寝ころぶ。' },
  { id: 'flag', name: '三日月の旗', kind: 'decor', price: 35, where: '桟橋', line: '旗、かっこいいでしょ', note: '桟橋の入口に立つ、LaRa のしるしの旗。' },
  { id: 'campfire', name: 'たき火', kind: 'decor', price: 45, where: '砂浜', line: '暗くなったら、火をつけるね', note: '夕方から夜に、火がともる。LaRa も、あたりに来る。' },
  { id: 'lights', name: '桟橋のあかり', kind: 'decor', price: 60, where: '桟橋', line: '夜の桟橋が、明るくなるよ', note: '夕方になると、ぽつぽつ灯る。' },
  { id: 'boat', name: '小さなボート', kind: 'decor', price: 80, where: '海', line: 'ボートだ！どこへ行こう', note: '桟橋のそばに、つないである。' },
  { id: 'lighthouse', name: '小さな灯台', kind: 'decor', price: 150, where: '海', line: '灯台だ！夜が楽しみだね', note: '夜になると、海をゆっくり照らす。' },
] as const

export const itemById = (id: string): ShopItem | undefined => ITEMS.find((i) => i.id === id)

// ---------- 貝がらのたまり方 ----------
const CATCH_SHELLS: Record<FishRarity, number> = { 1: 2, 2: 5, 3: 12, 4: 30 }
/** はじめて会えた生きものの、おまけ */
export const NEW_BONUS = 5
/** 浜辺のたからものを拾った日 */
export const FIND_SHELLS = 5
/** 来た日（スタンプを押した日・記録をつけた日）のおまけ */
export const VISIT_SHELLS = 10
/** えさのおかわり（1 日 1 回） */
export const BAIT_PACK = { n: 3, price: 10 }

/** 釣れたときにもらえる貝がら。めずらしいほど多い。大物は 1.5 倍、はじめては +NEW_BONUS。魚じゃないものは少し */
export function catchShells(f: Fish, size: number | null, isNew: boolean): number {
  const base = f.kind === 'other' ? (f.rarity >= 2 ? 3 : 1) : CATCH_SHELLS[f.rarity]
  return Math.ceil(base * (isBig(f, size) ? 1.5 : 1)) + (isNew ? NEW_BONUS : 0)
}

// ---------- 日替わりのカタログ ----------
/** 並ぶ順（うきと飾り、安いものと高いものが、毎日まざるように） */
export const CATALOG_ORDER = ['ring', 'float-hyuganatsu', 'deckchair', 'lights', 'castle', 'float-duck', 'flag', 'boat', 'buoy', 'float-star', 'campfire', 'lighthouse', 'float-moon'] as const
export const CATALOG_SIZE = 4
const dayNo = (date: string) => { const [y, m, d] = date.split('-').map(Number); return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000) }
/** その日のカタログ（4 つ）。日付だけで決まる。並ぶ順を 4 つずつ進むので、4 日あればぜんぶの品がいちどは並ぶ */
export function dailyCatalog(date: string): ShopItem[] {
  const n = CATALOG_ORDER.length, start = (((dayNo(date) * CATALOG_SIZE) % n) + n) % n
  return Array.from({ length: CATALOG_SIZE }, (_, k) => itemById(CATALOG_ORDER[(start + k) % n])!)
}

// ---------- 持ちもの（端末に覚える） ----------
export interface ShellBook {
  /** いま持っている貝がら */
  n: number
  /** 買ったもの（id → 買った日） */
  owned: Record<string, string>
  /** しまってある飾り */
  off: string[]
  /** 使っているうき（null = いつもの赤と白） */
  float: string | null
  /** 「今日のぶん」を数えている日 */
  day: string | null
  /** 今日: たからものの貝がらをもらった / 来た日のおまけをもらった / えさのおかわりをした */
  find: boolean
  visit: boolean
  bait: boolean
  /** カタログを開いたことがある（まだなら、貝がらがたまったときに LaRa が 1 回だけ教える） */
  seen: boolean
}
const EMPTY: ShellBook = { n: 0, owned: {}, off: [], float: null, day: null, find: false, visit: false, bait: false, seen: false }

export function readShells(key: string): ShellBook {
  try {
    const v = { ...EMPTY, ...(JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<ShellBook>) }
    return { ...v, n: Math.max(0, Math.floor(Number(v.n)) || 0), owned: v.owned && typeof v.owned === 'object' ? v.owned : {}, off: Array.isArray(v.off) ? v.off : [] }
  } catch { return { ...EMPTY } }
}
export function writeShells(key: string, b: ShellBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new Event('lara-shells'))
}

/** 日付が変わっていたら、「今日のぶん」を新しくする */
const onDay = (b: ShellBook, day: string): ShellBook => (b.day === day ? b : { ...b, day, find: false, visit: false, bait: false })
/** 貝がらをもらう */
export const earn = (b: ShellBook, n: number): ShellBook => ({ ...b, n: b.n + Math.max(0, Math.floor(n) || 0) })
/** 浜辺のたからものを拾った: 1 日 1 回。もうもらっていれば null */
export function gainFind(b: ShellBook, day: string): ShellBook | null {
  const t = onDay(b, day)
  return t.find ? null : { ...earn(t, FIND_SHELLS), find: true }
}
/** 浜辺のたからものを拾ったときに呼ぶ: 今日まだなら貝がらを足して覚える。もらえた数（0 か FIND_SHELLS）を返す */
export function takeFindShells(key: string, day: string): number {
  const next = gainFind(readShells(key), day)
  if (!next) return 0
  writeShells(key, next)
  return FIND_SHELLS
}
/** 来た日のおまけ: 1 日 1 回。もうもらっていれば null */
export function gainVisit(b: ShellBook, day: string): ShellBook | null {
  const t = onDay(b, day)
  return t.visit ? null : { ...earn(t, VISIT_SHELLS), visit: true }
}
/** あといくつ足りないか（足りていれば 0） */
export const shortBy = (b: ShellBook, price: number) => Math.max(0, price - b.n)
/** 買う。もう持っている・貝がらが足りないときは null。飾りはすぐ置かれ、うきはすぐ使う */
export function buy(b: ShellBook, id: string, day: string): ShellBook | null {
  const item = itemById(id)
  if (!item || b.owned[id] || b.n < item.price) return null
  return { ...b, n: b.n - item.price, owned: { ...b.owned, [id]: day }, off: b.off.filter((x) => x !== id), float: item.kind === 'float' ? id : b.float }
}
/** 今日は、えさのおかわりができるか */
export const baitOpen = (b: ShellBook, day: string) => !onDay(b, day).bait
/** えさのおかわり（1 日 1 回）。今日はもうした・貝がらが足りないときは null */
export function buyBait(b: ShellBook, day: string): ShellBook | null {
  const t = onDay(b, day)
  if (t.bait || t.n < BAIT_PACK.price) return null
  return { ...t, n: t.n - BAIT_PACK.price, bait: true }
}
/** 飾りを置く（on）/ しまう */
export function setDecorOn(b: ShellBook, id: string, on: boolean): ShellBook {
  if (!b.owned[id] || itemById(id)?.kind !== 'decor') return b
  const off = b.off.filter((x) => x !== id)
  return { ...b, off: on ? off : [...off, id] }
}
/** うきを替える（null = いつもの赤と白）。持っていないうきには替えない */
export const setFloat = (b: ShellBook, id: string | null): ShellBook => (id === null || (b.owned[id] && itemById(id)?.kind === 'float') ? { ...b, float: id } : b)
/** いま島に置いてある飾り（カタログの順） */
export const decorShown = (b: ShellBook): string[] => ITEMS.filter((i) => i.kind === 'decor' && b.owned[i.id] && !b.off.includes(i.id)).map((i) => i.id)
/** いま使っているうき（持っていなければ、いつものうき） */
export const floatShown = (b: ShellBook): string | null => (b.float && b.owned[b.float] ? b.float : null)
/** 持っているもの（カタログの順） */
export const ownedItems = (b: ShellBook): ShopItem[] => ITEMS.filter((i) => b.owned[i.id])
/** カタログがどこまでそろったか */
export const ownedCount = (b: ShellBook) => ({ got: ownedItems(b).length, all: ITEMS.length })
