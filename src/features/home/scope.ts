/**
 * 見はらし台（公園の奥の、おかの上）。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - ぼうえんきょうをタップすると、丸いレンズで、奥の海と空を見わたす。指で引っぱって、「いま見えるもの」をさがす
 * - 見えるものは、時間帯ごとに 1 つ（朝・昼・夕方・夜）。時間・本物の天気・きせつで変わる。まだ見ていないものが、出やすい
 * - 見つけると、貝がらと、「見つけたもの」の記録になる。同じ時間帯の間は、同じところにいるので、何度でも見られる（貝がらは 1 回だけ）
 * - さがす時間に、かぎりは無い。むずかしくなりすぎないように、LaRa が「もっと右」と教えてくれる
 * - **来なくても、何もなくならない**（見のがしたものは、また出てくる）。来るように、LaRa から何度も言わない
 * 記録はこの端末に覚える（LaRa Club はサーバーにも。play/playBook.ts の scope）。
 * 3D は shop3d/scopePieces.ts（見えるもの）と hillPieces.ts（おかと台）、絵は ScopeArt.tsx、画面は ScopeUI.tsx、場所は shop3d/outside.ts の HILL・LOOKOUT
 */
import type { DayPart } from '@/lib/dates'
import type { FishSky } from './fishing'
import { NEW_BONUS } from './shells'

export type ThingId = 'kujira' | 'iruka' | 'gyosen' | 'yotto' | 'surfer' | 'kikyu' | 'softkumo' | 'niji' | 'tobiuo' | 'umigame' | 'wataridori' | 'ferry' | 'toudai' | 'ikatsuri' | 'tsuki'
export interface ScopeThing {
  id: ThingId
  name: string
  parts: readonly DayPart[]
  sky: readonly FishSky[]
  /** 見える月（無ければ、一年じゅう） */
  months?: readonly number[]
  /** 月が明るい夜だけ */
  moon?: true
  /** 空にいる（無ければ、海の上） */
  high?: true
  /** 見えるときの言い方（「見つけたもの」の手がかり） */
  when: string
  /** 見つけたときの、LaRa のひとこと（22 文字まで） */
  line: string
  /** メモ（本当のこと） */
  note: string
}
const LIGHT: readonly DayPart[] = ['morning', 'day', 'evening'], DARK: readonly DayPart[] = ['evening', 'night']
const ANY: readonly FishSky[] = ['clear', 'cloudy', 'rain', 'snow'], DRY: readonly FishSky[] = ['clear', 'cloudy']
/** 並びは「見つけたもの」の順（昼間の海 → 空 → きせつ → 夕方と夜） */
export const THINGS: readonly ScopeThing[] = [
  { id: 'kujira', name: 'くじら', parts: LIGHT, sky: ANY, when: '明るいうち', line: 'でっかいふんすいだねぇ', note: 'くじらは、さかなじゃなくて、人とおなじように、いきをする生きもの。しおをふくのは、いきをはいたところだよ。' },
  { id: 'iruka', name: 'イルカ', parts: LIGHT, sky: DRY, when: '明るいうち・雨じゃない日', line: 'いま、こっち見てわらったよ〜', note: 'なかまといっしょに、およぐのがすき。ときどき、海の上まで、とび出してくるよ。' },
  { id: 'gyosen', name: 'さかなとりの船', parts: ['morning'], sky: ANY, when: '朝', line: 'カモメも、おなかすいてるねぇ', note: '朝はやくから、さかなをとりに行く船。帰るころには、カモメがあつまってくるよ。' },
  { id: 'yotto', name: 'ヨット', parts: ['day', 'evening'], sky: DRY, when: '昼と夕方・雨じゃない日', line: '風さんに、おしてもらってるよ〜', note: '大きなぬのに風をうけて、すすむ船。エンジンがなくても、海をわたれるよ。' },
  { id: 'surfer', name: 'サーファー', parts: ['morning', 'day'], sky: DRY, when: '朝と昼・雨じゃない日', line: 'なみに、のっかってる〜。いいなぁ', note: '宮崎の海は、サーフィンでゆうめい。一年じゅう、いいなみが来るよ。' },
  { id: 'kikyu', name: '気きゅう', parts: ['morning', 'day'], sky: ['clear'], high: true, when: '朝と昼・はれの日', line: 'あの中、おやつもあるかなぁ', note: 'あたためた空気は、かるくなって上にのぼる。その力で、空にうかんでいるよ。' },
  { id: 'softkumo', name: 'ソフトクリームぐも', parts: ['day', 'evening'], sky: DRY, high: true, when: '昼と夕方・雨じゃない日', line: 'のびたら、なめられそう〜', note: 'もくもくと、上へのびていく雲。夏に大きくなるのは、入道雲というよ。' },
  { id: 'niji', name: 'にじ', parts: LIGHT, sky: ['cloudy', 'rain'], when: '明るいうち・雨かくもり', line: 'わたれるかなぁ。足、すべるかな', note: 'おひさまの、はんたいがわに出るよ。雨がやんだら、さがしてみてね。' },
  { id: 'tobiuo', name: 'とびうお', parts: ['morning', 'day'], sky: DRY, months: [5, 6, 7, 8], when: '夏の朝と昼', line: 'さかなだけど、とりみたい〜', note: 'むねの大きなひれを広げて、海の上をとぶ。100 メートルより、とおくまでとぶこともあるよ。' },
  { id: 'umigame', name: 'うみがめ', parts: DARK, sky: ANY, months: [5, 6, 7, 8], when: '夏の夕方と夜', line: 'いそいでないねぇ。えらいねぇ', note: '夏の夜、宮崎のすなはまに、たまごをうみに来るよ。見かけても、そっとしておいてね。' },
  { id: 'wataridori', name: 'わたりどり', parts: LIGHT, sky: DRY, months: [10, 11, 12, 1, 2, 3], high: true, when: '秋と冬の、明るいうち', line: 'みんなで『く』の字、書いてる〜', note: 'さむい国から、冬をすごしにとんでくるよ。「く」の字にならぶと、らくにとべるんだって。' },
  { id: 'ferry', name: '大きなフェリー', parts: DARK, sky: ANY, when: '夕方と夜', line: 'まどが、おほしさまみたい〜', note: '宮崎には、夜の海を走って、神戸まで行くフェリーがあるよ。ねているうちに、つくんだって。' },
  { id: 'toudai', name: 'とうだい', parts: DARK, sky: ANY, when: '夕方と夜', line: '『ここだよ〜』って、言ってるね', note: '夜の海で、船がまよわないように、光で場所を教えるたてもの。くるくる回って見えるよ。' },
  { id: 'ikatsuri', name: 'いかつりの船', parts: ['night'], sky: DRY, when: '夜・雨じゃない日', line: '海にも、町があるのかなぁ', note: '明るいあかりで、イカをあつめる船。夜の海に、ほしがならんだみたいに見えるよ。' },
  { id: 'tsuki', name: '月の道', parts: ['night'], sky: ['clear'], moon: true, when: '月が明るい、はれの夜', line: 'あるいたら、月まで行けるかな', note: '月の光が、海にうつってできる道。自分のほうへ、まっすぐのびて見えるよ。' },
]
export const thingById = (id: string): ScopeThing | undefined => THINGS.find((t) => t.id === id)

/** いまのようす（魚と同じ、画面の時間帯・本物の天気・月） */
export interface ScopeCtx { part: DayPart; sky: FishSky; month: number; /** 月が明るいか（半分より光っている） */ moon: boolean }
export const thingsFor = (c: ScopeCtx): ScopeThing[] =>
  THINGS.filter((t) => t.parts.includes(c.part) && t.sky.includes(c.sky) && (!t.months || t.months.includes(c.month)) && (!t.moon || c.moon))

export interface ScopeBook {
  /** 見つけたもの → 見つけた数と、はじめての日 */
  seen: Record<string, { n: number; first: string }>
  /** さいごに見つけたもの（at = 日付と時間帯。同じ時間帯の間は、同じものが、まだそこにいる） */
  last: { at: string; id: string } | null
}
export const EMPTY_SCOPE: ScopeBook = { seen: {}, last: null }

/** 「いま」の名前（日付と時間帯）。日付が先なので、文字の順 = 日の順。夜中（0 時すぎ〜）は、新しい日の夜 */
export const scopeAt = (day: string, part: DayPart) => `${day}.${{ morning: 1, day: 2, evening: 3, night: 4 }[part]}`

/** 文字から、0 以上 1 未満の数（同じ文字なら、いつも同じ） */
function roll(s: string): number {
  let h = 2166136261
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** まだ見ていないものの、出やすさ（見たことのあるものは 1） */
const UNSEEN_W = 3
/** いま見えているもの。同じ時間帯に見つけたものは、そのまま。前のとつづけて同じには、なるべくしない */
export function thingNow(seed: string, at: string, c: ScopeCtx, book: ScopeBook): ScopeThing {
  const { last } = book, kept = last?.at === at ? thingById(last.id) : undefined
  if (kept) return kept
  const can = thingsFor(c), other = can.filter((t) => t.id !== last?.id), list = other.length ? other : can
  const w = list.map((t) => (book.seen[t.id] ? 1 : UNSEEN_W)), sum = w.reduce((a, b) => a + b, 0)
  let r = roll(`${seed}|${at}`) * sum
  return list.find((_, i) => (r -= w[i]) < 0) ?? list[list.length - 1]
}

/** ぼうえんきょうの向きの範囲（度。az: まん中 = まっすぐ奥の海、右が + / up: 水平線が 0、上が +） */
export const SCOPE_RANGE = { az: 52, down: -9, up: 17 } as const
/** のぞきはじめの向き */
export const SCOPE_START = { az: 0, up: 1 } as const
/** その時間帯に、どこにいるか（度）。はじめのレンズの中には、いない。右か左か・どのくらい先かは、時間帯ごとに変わる */
export function spotOf(seed: string, at: string, t: ScopeThing): { az: number; up: number } {
  const r = roll(`${seed}|${at}|az`), side = roll(`${seed}|${at}|side`) < 0.5 ? -1 : 1
  return { az: side * (17 + r * 26), up: t.high ? 8 + roll(`${seed}|${at}|up`) * 4 : 0 }
}

/** 見つけたときの貝がら（はじめては、ほかの遊びと同じだけ多い） */
const FOUND_SHELLS = 2
export const foundShells = (isNew: boolean) => FOUND_SHELLS + (isNew ? NEW_BONUS : 0)
export interface Found { book: ScopeBook; isNew: boolean; shells: number }
/** 見つけた。同じ時間帯に、もう見つけていたら null（記録も貝がらも、ふえない） */
export function find(book: ScopeBook, at: string, day: string, id: ThingId): Found | null {
  if (book.last?.at === at) return null
  const was = book.seen[id], isNew = !was
  return { book: { seen: { ...book.seen, [id]: { n: (was?.n ?? 0) + 1, first: was?.first || day } }, last: { at, id } }, isNew, shells: foundShells(isNew) }
}
export const scopeCount = (b: ScopeBook) => ({ got: THINGS.filter((t) => b.seen[t.id]).length, all: THINGS.length })

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
export function readScope(key: string): ScopeBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}')), l = obj(v.last)
    const seen = Object.entries(obj(v.seen)).flatMap(([k, g]): [string, { n: number; first: string }][] => {
      const { n, first } = obj(g)
      return typeof n === 'number' && Number.isFinite(n) && n >= 1 ? [[k, { n: Math.floor(n), first: typeof first === 'string' ? first : '' }]] : []
    })
    return { seen: Object.fromEntries(seen), last: typeof l.at === 'string' && typeof l.id === 'string' ? { at: l.at, id: l.id } : null }
  } catch { return EMPTY_SCOPE }
}
export function writeScope(key: string, b: ScopeBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-scope'))
}
