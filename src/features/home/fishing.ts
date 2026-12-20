/**
 * つり: 桟橋から釣り糸をたらして、うきが沈んだら「ひく」。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - 釣れるものは、時間帯・宮崎の本物の天気・季節で変わる（FISH の parts / sky / months）。条件が合う日は、その魚が出やすい
 * - 「来た日だけ」の生きもの（visit）: LaRa Club ではお店でスタンプを押した日、お店側では今日の記録をつけた日にだけまじる
 * - えさは 1 日 BAIT_PER_DAY 個（来た日・記録した日は +BAIT_BONUS）。減るのは釣れたときだけ（逃げられても減らない）
 * - 図鑑（FishBook）は端末に覚える。減らない・釣らない日があっても何も失わない
 * 絵は FishArt.tsx、3D（桟橋・うき）は shop3d/shopScene.ts、進め方は useFishing.ts
 */
import type { DayPart } from '@/lib/dates'

export type FishSky = 'clear' | 'cloudy' | 'rain' | 'snow'
/** いまの海のようす（何が釣れるかを決める） */
export interface FishCtx { part: DayPart; sky: FishSky; month: number; visited: boolean }
/** めずらしさ: 1 よくいる / 2 ときどき / 3 めずらしい / 4 まぼろし */
export type FishRarity = 1 | 2 | 3 | 4
/** fish: 魚 / other: 魚じゃないもの / cafe: 来た日だけの、ふしぎな生きもの / friend: 会えるだけ（釣らずに見送る） */
export type FishKind = 'fish' | 'other' | 'cafe' | 'friend'

export interface Fish {
  id: string
  name: string
  kind: FishKind
  rarity: FishRarity
  /** 大きさの幅（cm）。大きさを言わないもの（ながぐつ など）は null */
  size: [number, number] | null
  parts?: readonly DayPart[]
  sky?: readonly FishSky[]
  months?: readonly number[]
  /** 来た日（スタンプを押した日・記録した日）だけ */
  visit?: true
  /** 図鑑の影絵に添える手がかり（visit のものは visitHint で出す） */
  hint: string
  /** 釣れたときの LaRa のひとこと（吹き出し 1 つ。22 文字まで） */
  line: string
  /** 図鑑のメモ（釣ったあとに読める） */
  note: string
}

export const FISH: readonly Fish[] = [
  // ---------- よくいる ----------
  { id: 'aji', name: 'アジ', kind: 'fish', rarity: 1, size: [15, 32], hint: 'いつでも会える', line: 'アジだ！フライにしたいな', note: '朝も夜も元気に泳いでいる、海の人気者。' },
  { id: 'kusafugu', name: 'クサフグ', kind: 'fish', rarity: 1, size: [8, 16], hint: 'いつでも会える', line: 'ぷくーっ。おこってる？', note: 'おどろくと、水をのんで丸くふくらむ。食べちゃだめ。' },
  { id: 'iwashi', name: 'イワシ', kind: 'fish', rarity: 1, size: [10, 22], parts: ['morning', 'day'], hint: '明るいうちに', line: 'イワシ！きらきらしてる', note: 'いつも大きな群れで泳ぐ。明るい時間が好き。' },
  { id: 'kisu', name: 'シロギス', kind: 'fish', rarity: 1, size: [12, 26], parts: ['morning', 'day'], sky: ['clear'], hint: '晴れた日の、明るいうちに', line: 'キスだ。砂浜の女王さま', note: '晴れた日の砂浜の近くにいる。すきとおるような白い体。' },
  { id: 'kasago', name: 'カサゴ', kind: 'fish', rarity: 1, size: [14, 28], parts: ['evening', 'night'], hint: '暗くなると出てくる', line: 'カサゴ！とげとげ注意', note: '昼は岩かげでじっとして、暗くなると動きだす。' },
  { id: 'bora', name: 'ボラ', kind: 'fish', rarity: 1, size: [30, 60], sky: ['cloudy'], hint: 'くもりの日に', line: 'ボラだ。はねるの上手', note: '水の上へ、ぴょんとはねる。くもりの日によく見かける。' },
  { id: 'haze', name: 'マハゼ', kind: 'fish', rarity: 1, size: [8, 18], months: [7, 8, 9, 10, 11], hint: '夏から秋に', line: 'ハゼ。とぼけた顔だね', note: '夏に育って、秋に大きくなる。砂の底が好き。' },
  { id: 'saba', name: 'サバ', kind: 'fish', rarity: 1, size: [25, 45], months: [9, 10, 11, 12], hint: '秋から冬のはじめに', line: 'サバだ。背中のもよう！', note: '背中に、波のようなもようがある。秋に脂がのる。' },
  { id: 'mejina', name: 'メジナ', kind: 'fish', rarity: 1, size: [20, 42], months: [11, 12, 1, 2, 3], hint: '寒い季節に', line: 'メジナ！冬のごちそう', note: '寒くなるほどおいしくなる。引きが強い。' },
  // ---------- ときどき ----------
  { id: 'madai', name: 'マダイ', kind: 'fish', rarity: 2, size: [28, 70], months: [3, 4, 5], hint: '桜のころに', line: 'タイだ！めでたいね', note: '春のタイは、桜色になるので「桜鯛」と呼ばれる。' },
  { id: 'katsuo', name: 'カツオ', kind: 'fish', rarity: 2, size: [40, 75], months: [3, 4, 5, 6], parts: ['day'], hint: '春から初夏の、まひるに', line: 'カツオ！宮崎の自慢だよ', note: '宮崎は、近海かつお一本釣りの水あげが日本一。' },
  { id: 'isaki', name: 'イサキ', kind: 'fish', rarity: 2, size: [22, 40], months: [5, 6, 7], hint: '梅雨のころに', line: 'イサキ！梅雨のお楽しみ', note: '梅雨のころが、いちばんおいしいと言われる。' },
  { id: 'tobiuo', name: 'トビウオ', kind: 'fish', rarity: 2, size: [22, 35], months: [5, 6, 7, 8], parts: ['morning'], hint: '初夏の朝に', line: 'とんだ！トビウオだよ', note: '大きな胸びれを広げて、海の上をすべるように飛ぶ。' },
  { id: 'shiira', name: 'シイラ', kind: 'fish', rarity: 2, size: [60, 120], months: [7, 8, 9], sky: ['clear'], hint: '夏の晴れた日に', line: 'シイラ！虹みたいな色', note: '釣れたときは金色と青にかがやく、夏の海の魚。' },
  { id: 'aoriika', name: 'アオリイカ', kind: 'fish', rarity: 2, size: [18, 45], months: [4, 5, 6, 9, 10, 11], parts: ['night'], hint: '春と秋の夜に', line: 'イカだ！すみ、はかないで', note: '体の色を、気分でくるくる変える。' },
  { id: 'tachiuo', name: 'タチウオ', kind: 'fish', rarity: 2, size: [70, 120], months: [7, 8, 9, 10, 11, 12], parts: ['night'], hint: '夏から冬の夜に', line: 'タチウオ。銀の刀みたい', note: '頭を上にして、立ったまま泳ぐ。' },
  { id: 'hirame', name: 'ヒラメ', kind: 'fish', rarity: 2, size: [30, 75], months: [11, 12, 1, 2, 3], parts: ['morning', 'evening'], hint: '寒い季節の、朝か夕方に', line: 'ヒラメ！ぺったんこだ', note: '砂の底にかくれている。目が左によっているのがヒラメ。' },
  { id: 'suzuki', name: 'スズキ', kind: 'fish', rarity: 2, size: [40, 90], sky: ['rain'], hint: '雨の日に', line: 'スズキ！雨の日の大物', note: '雨で海がにごると、岸の近くまでやってくる。' },
  // ---------- めずらしい ----------
  { id: 'unagi', name: 'ウナギ', kind: 'fish', rarity: 3, size: [40, 80], months: [6, 7, 8, 9], parts: ['night'], sky: ['rain'], hint: '夏の、雨の夜に', line: 'ウナギ！ぬるぬるする〜', note: '雨の夜に動きだす。川と海を行き来する旅人。' },
  { id: 'iseebi', name: 'イセエビ', kind: 'fish', rarity: 3, size: [18, 35], months: [9, 10, 11, 12, 1, 2, 3], parts: ['night'], hint: '秋から冬の夜に', line: 'イセエビ！ごちそうだ', note: '宮崎の伊勢えび漁は、毎年 9 月に始まる。' },
  { id: 'kanpachi', name: 'カンパチ', kind: 'fish', rarity: 3, size: [50, 100], months: [6, 7, 8, 9], parts: ['morning'], hint: '夏の朝に', line: 'カンパチ！力もちだね', note: '目の上に、漢字の「八」のようなもようがある。' },
  { id: 'ishidai', name: 'イシダイ', kind: 'fish', rarity: 3, size: [28, 60], months: [6, 7, 8, 9, 10], parts: ['day'], sky: ['clear'], hint: '夏から秋の、晴れた昼に', line: 'イシダイ。しましまだ', note: '白と黒のしまもよう。貝もかみくだく、強い歯を持つ。' },
  { id: 'mambo', name: 'マンボウ', kind: 'fish', rarity: 3, size: [100, 250], months: [6, 7, 8], parts: ['day'], sky: ['clear'], hint: '夏の晴れた昼に', line: 'マンボウ！のんびり屋さん', note: '晴れた日に、海の上で横になってひなたぼっこをする。' },
  { id: 'kue', name: 'クエ', kind: 'fish', rarity: 3, size: [60, 120], months: [11, 12, 1, 2], parts: ['night'], hint: '冬の夜に', line: 'クエ！？まぼろしの魚だよ', note: 'めったに会えない、冬の大物。' },
  { id: 'umigame', name: 'アカウミガメ', kind: 'friend', rarity: 3, size: [70, 100], months: [5, 6, 7, 8], parts: ['night'], hint: '夏の夜に', line: 'ウミガメさんだ。またね', note: '宮崎の砂浜には、夏の夜に卵を産みにやってくる。そっと見送ろう。' },
  // ---------- まぼろし ----------
  { id: 'kajiki', name: 'カジキ', kind: 'fish', rarity: 4, size: [180, 350], months: [7, 8, 9], parts: ['day'], sky: ['clear'], hint: '真夏の、晴れた昼に', line: 'カ、カジキ！？すごい！', note: '長い角のような口で、海をすごい速さで泳ぐ。' },
  { id: 'ryugu', name: 'リュウグウノツカイ', kind: 'fish', rarity: 4, size: [300, 500], months: [12, 1, 2], parts: ['night'], sky: ['rain', 'snow'], hint: '冬の夜、雨か雪の日に', line: 'りゅうぐうのおつかい！？', note: '深い海にすむ、銀色の長い魚。会えたら、とても運がいい。' },
  // ---------- 魚じゃないもの ----------
  { id: 'wakame', name: 'ワカメ', kind: 'other', rarity: 1, size: null, hint: 'ときどき、ひっかかる', line: 'ワカメだった。おみそ汁？', note: '魚じゃないけど、これはこれでうれしい。' },
  { id: 'nagagutsu', name: 'ながぐつ', kind: 'other', rarity: 1, size: null, hint: 'ときどき、ひっかかる', line: 'ながぐつ…だれの？', note: 'かたほうだけ。もうかたほうも、どこかにあるのかな。' },
  { id: 'bottle', name: 'てがみのびん', kind: 'other', rarity: 2, size: null, hint: 'たまに、流れつく', line: 'びんに、お手紙が入ってる', note: '遠くのだれかが流した手紙。「いい日になりますように」と書いてあった。' },
  // ---------- 来た日だけの、ふしぎな生きもの ----------
  { id: 'latte', name: 'ラテウオ', kind: 'cafe', rarity: 2, size: [20, 36], visit: true, hint: '', line: 'ラテのもようの魚だ！', note: 'ミルクとコーヒーが、まざりきらないもよう。' },
  { id: 'soda', name: 'ソーダウオ', kind: 'cafe', rarity: 2, size: [16, 30], visit: true, hint: '', line: 'しゅわしゅわ泳いでる！', note: '泳ぐと、小さなあわがしゅわしゅわ出る。' },
  { id: 'purin', name: 'プリンクラゲ', kind: 'cafe', rarity: 3, size: [10, 24], visit: true, hint: '', line: 'ぷるぷる。プリンみたい', note: '波にゆられて、ぷるぷるふるえる。' },
] as const

export const fishById = (id: string): Fish | undefined => FISH.find((f) => f.id === id)

/** 来た日だけの生きものの手がかり（お客さん: お店に来た日 / お店の人: 記録をつけた日） */
export const visitHint = (guest: boolean) => (guest ? 'お店に来た日だけ' : '記録をつけた日だけ')
/** 図鑑の影絵に添える手がかり */
export const hintOf = (f: Fish, guest: boolean) => (f.visit ? visitHint(guest) : f.hint)

/** いま、その魚の条件が合っているか */
export function fishNow(f: Fish, ctx: FishCtx): boolean {
  if (f.visit && !ctx.visited) return false
  if (f.parts && !f.parts.includes(ctx.part)) return false
  if (f.sky && !f.sky.includes(ctx.sky)) return false
  if (f.months && !f.months.includes(ctx.month)) return false
  return true
}
/** いま釣れるもの */
export const fishAvailable = (ctx: FishCtx): Fish[] => FISH.filter((f) => fishNow(f, ctx))

const BASE_WEIGHT: Record<FishRarity, number> = { 1: 50, 2: 20, 3: 6, 4: 2.5 }
/**
 * 出やすさ。めずらしさが基本で、条件（時間帯・天気・季節・来た日）がきびしい魚ほど、条件が合った日には出やすくする
 * （せっかくの雨の夜に、いつもの魚ばかりにならないように）。まだ図鑑にいない魚は少し出やすい。魚じゃないものは控えめ
 */
export function fishWeight(f: Fish, caught: boolean): number {
  const conds = (f.parts ? 1 : 0) + (f.sky ? 1 : 0) + (f.months ? 1 : 0) + (f.visit ? 1 : 0)
  return BASE_WEIGHT[f.rarity] * (1 + 0.6 * conds) * (caught ? 1 : 1.5) * (f.kind === 'other' ? 0.35 : 1)
}

/** 島のお客さん（guests.ts）に「見せて」と頼まれている魚は、その日は出やすい */
export const WISH_BOOST = 4
/** 次にかかる魚を選ぶ（rand は 0〜1 の乱数。wish: 島のお客さんに頼まれている魚） */
export function rollFish(ctx: FishCtx, book: FishBook, rand: () => number = Math.random, wish: string | null = null): Fish {
  const pool = fishAvailable(ctx)
  const weights = pool.map((f) => fishWeight(f, !!book.caught[f.id]) * (f.id === wish ? WISH_BOOST : 1))
  let r = rand() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) return pool[i] }
  return pool[pool.length - 1]
}
/** 大きさ（cm、0.1 きざみ）。小さめが多く、たまに大物 */
export function rollSize(f: Fish, rand: () => number = Math.random): number | null {
  if (!f.size) return null
  const [a, b] = f.size
  return Math.round((a + (b - a) * rand() ** 1.7) * 10) / 10
}
/** 大物（その魚の大きさの幅の、上から 15% に入る） */
export const isBig = (f: Fish, size: number | null) => !!f.size && size !== null && size >= f.size[0] + (f.size[1] - f.size[0]) * 0.85

// ---------- うきの動き ----------
export interface CastPlan {
  /** ちょんちょん（まだ引かない）が来る時刻（投げてからの秒） */
  nibbles: number[]
  /** うきが沈む時刻（投げてからの秒） */
  biteAt: number
  /** 沈んでから「ひく」が間に合う秒数 */
  window: number
}
/** 「ひく」が間に合う秒数（めずらしさごと）。逃げられるたびに長くする（上手じゃなくても、そのうち釣れる） */
const WINDOW: Record<FishRarity, number> = { 1: 1.8, 2: 1.5, 3: 1.3, 4: 1.15 }
export const WINDOW_STILL = 4
/**
 * うきの予定を決める。misses = 続けて逃げられた回数。
 * still（動きを減らす設定）: ちょんちょんは無し、すぐ沈んで、ゆっくり待ってくれる
 */
export function castPlan(f: Fish, misses: number, rand: () => number = Math.random, still = false): CastPlan {
  if (still) return { nibbles: [], biteAt: 1.2, window: WINDOW_STILL }
  const n = Math.floor(rand() * 3.2)   // 0〜3 回
  const nibbles: number[] = []
  let t = 1.6 + rand() * 2.2
  for (let i = 0; i < n; i++) { nibbles.push(t); t += 0.9 + rand() * 1.3 }
  return { nibbles, biteAt: t + (n ? 0.3 : 0), window: WINDOW[f.rarity] + Math.min(1.6, Math.max(0, misses) * 0.5) }
}

// ---------- えさ・図鑑（端末に覚える） ----------
export const BAIT_PER_DAY = 6
export const BAIT_BONUS = 4
export interface FishRecord { n: number; best: number | null; first: string }
export interface FishBook {
  /** 釣ったもの（id → 回数・いちばん大きかった大きさ・はじめて釣った日） */
  caught: Record<string, FishRecord>
  /** えさを数えている日 */
  day: string | null
  /** その日に使ったえさ */
  used: number
  /** その日におかわりしたえさ（貝がらと取りかえた分。features/home/shells.ts） */
  more: number
  /** やり方を教わった */
  taught: boolean
}
const EMPTY: FishBook = { caught: {}, day: null, used: 0, more: 0, taught: false }

export function readFishBook(key: string): FishBook {
  try { return { ...EMPTY, ...(JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<FishBook>) } } catch { return { ...EMPTY } }
}
export function writeFishBook(key: string, b: FishBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new Event('lara-fish'))
}
/** 今日のえさの数（来た日・記録した日は多い） */
export const baitTotal = (visited: boolean) => BAIT_PER_DAY + (visited ? BAIT_BONUS : 0)
/** 今日のえさの残り */
export function baitLeft(b: FishBook, day: string, visited: boolean): number {
  return Math.max(0, baitTotal(visited) + (b.day === day ? b.more || 0 : 0) - (b.day === day ? b.used : 0))
}
/** えさのおかわり: 今日のえさを n 個ふやす（次の日には持ちこさない） */
export function addBait(b: FishBook, day: string, n: number): FishBook {
  return { ...b, day, used: b.day === day ? b.used : 0, more: (b.day === day ? b.more || 0 : 0) + Math.max(0, Math.floor(n) || 0) }
}
export interface CatchResult { book: FishBook; isNew: boolean; isBest: boolean }
/** 釣れた: 図鑑に入れて、えさを 1 つ使う。はじめて（isNew）・自己ベスト（isBest。2 回目から）も返す */
export function recordCatch(b: FishBook, f: Fish, size: number | null, day: string): CatchResult {
  const old = b.caught[f.id]
  const isBest = !!old && size !== null && old.best !== null && size > old.best
  const best = size === null ? old?.best ?? null : Math.max(size, old?.best ?? 0)
  return {
    book: { ...b, day, used: (b.day === day ? b.used : 0) + 1, more: b.day === day ? b.more || 0 : 0, caught: { ...b.caught, [f.id]: { n: (old?.n ?? 0) + 1, best, first: old?.first ?? day } } },
    isNew: !old, isBest,
  }
}
/** 図鑑がどこまで埋まったか */
export const bookCount = (b: FishBook) => ({ got: FISH.filter((f) => b.caught[f.id]).length, all: FISH.length })
/** 図鑑の並び: 魚（めずらしさの順）→ 魚じゃないもの → 来た日だけの生きもの */
export const BOOK_GROUPS: { title: string; kinds: FishKind[] }[] = [
  { title: '海の生きもの', kinds: ['fish', 'friend'] },
  { title: 'そのほか', kinds: ['other'] },
  { title: 'ふしぎな生きもの', kinds: ['cafe'] },
]

/** 大きさの書き方（1 m をこえたら m でも言う） */
export const sizeText = (cm: number) => (cm >= 100 ? `${(cm / 100).toFixed(2)} m` : `${cm.toFixed(1)} cm`)
