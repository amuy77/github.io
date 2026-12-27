/**
 * LaRa とおかしづくり。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - かたち（BASES）→ クリームの色（CREAMS）→ のせるもの（TOPS）の順に選ぶ。のせるものは、ボタンを押すとひとつのり、
 *   おかしをタップすると、タップしたところにのる（12 こまで。ひとつずつ取れる）
 * - できたら、LaRa がひとくち食べて、ひとこと。おかしは、カウンターの下のショーケースに並んで、のこる
 * - **正解も失敗も、時間の決まりも無い。何回作ってもいい**。途中でおわっても、つづきから作れる
 * - 作ると貝がら（1 日 PAID 回まで）。「ひみつのおかし」（SECRETS）にはじめてなったら、いつでも少し多い
 * - 作ったおかしは、へらない（あたらしい順に KEEP こまで、しまっておける。ショーケースには SHELF こ）
 * **ごっこのおかし**: お店の本物のメニューやアレルギーの話と、まちがえられないように、クリームは味でなく「色」で呼び、
 * のせるものは星や貝がらのかざり。本物の商品の名前・味・材料は、書かない（図かんにも「お店のメニューとは、べつのもの」と書く）。
 * 記録はこの端末に覚える（サーバーにも。play/playBook.ts の sweets）。
 * 3D は shop3d/sweetPieces.ts と shopScene.ts（setSweets・setSweetsOn・setSweet・eatSweet・showSweets）、進め方は useSweets.ts、画面は SweetsUI.tsx、絵は SweetArt.tsx
 */
import { NEW_BONUS } from './shells'

export type BaseId = 'cake' | 'cup' | 'tart' | 'donut' | 'cookie' | 'pudding'
export type CreamId = 'tsuki' | 'yuuyake' | 'umi' | 'wakaba' | 'sakura' | 'yozora'
export type TopId = 'star' | 'moon' | 'sun' | 'flower' | 'heart' | 'shell' | 'leaf' | 'gem'
interface Choice<T> {
  id: T
  name: string
  /** 食べたときの、LaRa のひとこと（22 文字まで） */
  line: string
  /** 覚えておくときの 1 文字（変えない） */
  c: string
}
export const BASES: readonly Choice<BaseId>[] = [
  { id: 'cake', name: 'ケーキ', line: 'まるいのは、わらってるみたい', c: 'a' },
  { id: 'cup', name: 'カップケーキ', line: 'ふわふわ〜。雲、食べたみたい', c: 'b' },
  { id: 'tart', name: 'タルト', line: 'さくさくの音、もう一回きかせて', c: 'c' },
  { id: 'donut', name: 'ドーナツ', line: 'まんなかは、どこいったの？', c: 'd' },
  { id: 'cookie', name: 'クッキー', line: 'ぱりん。あ、半分こできたねぇ', c: 'e' },
  { id: 'pudding', name: 'プリン', line: 'ぷるぷるしてるね。さむいの？', c: 'f' },
]
/** hex: 画面の絵と 3D の色 */
export const CREAMS: readonly (Choice<CreamId> & { hex: string })[] = [
  { id: 'tsuki', name: '月いろ', hex: '#fbe49b', line: 'お月さまって、こんな味かあ', c: 'a' },
  { id: 'yuuyake', name: '夕やけいろ', hex: '#f59f73', line: '夕やけって、あったかい味だねぇ', c: 'b' },
  { id: 'umi', name: '海いろ', hex: '#86cbd6', line: 'しょっぱくないね。…海なのに', c: 'c' },
  { id: 'wakaba', name: 'わかばいろ', hex: '#b2d684', line: '草の上で、ねころびたくなった', c: 'd' },
  { id: 'sakura', name: 'さくらいろ', hex: '#f7bccb', line: '春って、食べられるんだねぇ', c: 'e' },
  { id: 'yozora', name: '夜空いろ', hex: '#5f679f', line: '口の中、夜になったかも', c: 'f' },
]
export const TOPS: readonly Choice<TopId>[] = [
  { id: 'star', name: '星', line: '星、食べちゃった。おこるかな', c: 's' },
  { id: 'moon', name: '三日月', line: 'お月さま、かじっちゃった', c: 'm' },
  { id: 'sun', name: 'お日さま', line: 'お日さまで、おなかぽかぽか', c: 'n' },
  { id: 'flower', name: 'お花', line: 'いいにおい。ちょうちょの気分', c: 'w' },
  { id: 'heart', name: 'ハート', line: 'なんだか、にこにこしちゃう', c: 'h' },
  { id: 'shell', name: '貝がら', line: '耳にあてたら、海の音がするよ', c: 'k' },
  { id: 'leaf', name: 'ヤシの葉', line: 'ゆらゆらしてる。南の島だねぇ', c: 'l' },
  { id: 'gem', name: 'ほうせき', line: 'きらきら。…かたくないねぇ', c: 'r' },
]
export const baseById = (id: BaseId) => BASES.find((b) => b.id === id)!
export const creamById = (id: CreamId) => CREAMS.find((c) => c.id === id)!
export const topById = (id: TopId) => TOPS.find((t) => t.id === id)!

/** のせたもの。u, v はおかしを上から見た場所（まん中が 0、ふちが 1。v は手前がプラス） */
export interface Top { id: TopId; u: number; v: number }
export interface Sweet { base: BaseId; cream: CreamId; tops: readonly Top[] }
/** のせられる数 */
export const TOP_MAX = 12
/** 作っている途中のおかし。まだ決めていないところは null */
export interface Draft { base: BaseId | null; cream: CreamId | null; tops: readonly Top[] }
export const EMPTY_DRAFT: Draft = { base: null, cream: null, tops: [] }

// ---------- かたち（3D と絵で同じ。ふちまでの長さを 1 とする） ----------
/** のせられるところ（まん中からの近さ・遠さ）と、まん中からの長さ r のところの高さ */
const SHAPE: Record<BaseId, { from: number; to: number; y: (r: number) => number }> = {
  cake: { from: 0, to: 0.82, y: () => 0.92 },
  cup: { from: 0, to: 0.84, y: (r) => 0.74 + 0.78 * Math.sqrt(Math.max(0, 1 - (r / 1.06) ** 2)) },
  tart: { from: 0, to: 0.74, y: () => 0.42 },
  donut: { from: 0.44, to: 0.86, y: (r) => 0.36 + Math.sqrt(Math.max(0, 0.39 ** 2 - (r - 0.64) ** 2)) },
  cookie: { from: 0, to: 0.78, y: () => 0.32 },
  pudding: { from: 0, to: 0.56, y: () => 0.92 },
}
/** そこの高さ（のせるものの底が来るところ） */
export const heightAt = (base: BaseId, u: number, v: number) => SHAPE[base].y(Math.hypot(u, v))
/** 覚えておける細かさ（−1〜1 を 35 段に）に合わせる */
const STEPS = 34
const snap = (x: number) => Math.round(((Math.min(1, Math.max(-1, x)) + 1) / 2) * STEPS)
const back = (n: number) => (n / STEPS) * 2 - 1
/** タップしたところを、のせられるところへ（ふちの外なら、ふちへ。ドーナツのあなの中なら、輪の上へ） */
export function placeOn(base: BaseId, u: number, v: number): [number, number] {
  const { from, to } = SHAPE[base], r = Math.hypot(u, v), k = r < 0.001 ? 0 : Math.min(to, Math.max(from, r)) / r
  const [x, y] = r < 0.001 ? [0, from] : [u * k, v * k]
  return [back(snap(x)), back(snap(y))]
}
/** ボタンでのせるときの場所: まん中 → 顔みたいに左右 → 下 → まわり。空いているところから */
const PRESET: readonly [number, number][] = [
  [0, 0], [-0.5, -0.1], [0.5, -0.1], [0, 0.52], [0, -0.55], [-0.4, 0.42], [0.4, 0.42], [-0.42, -0.5], [0.42, -0.5], [-0.78, 0.2], [0.78, 0.2], [0, 0.8],
]
const RING: readonly [number, number][] = Array.from({ length: 12 }, (_, i) => { const a = ((i * 5) % 12) / 12 * Math.PI * 2; return [Math.sin(a) * 0.64, Math.cos(a) * 0.64] })
export function nextSpot(base: BaseId, tops: readonly Top[]): [number, number] {
  const near = (p: readonly [number, number]) => Math.min(...tops.map((t) => Math.hypot(t.u - p[0], t.v - p[1])), 9)
  const all = (base === 'donut' ? RING : PRESET).map(([u, v]) => placeOn(base, u * (base === 'pudding' ? 0.72 : 1), v * (base === 'pudding' ? 0.72 : 1)))
  return all.find((p) => near(p) > 0.3) ?? all.reduce((a, b) => (near(b) > near(a) ? b : a))
}
/** ひとつのせる（いっぱいなら null）。at が無ければ、空いているところへ */
export function addTop(s: Sweet, id: TopId, at?: readonly [number, number]): Sweet | null {
  if (s.tops.length >= TOP_MAX) return null
  const [u, v] = at ? placeOn(s.base, at[0], at[1]) : nextSpot(s.base, s.tops)
  return { ...s, tops: [...s.tops, { id, u, v }] }
}

// ---------- 覚えておく形（「ae」+ のせたもの 3 文字ずつ） ----------
export const encode = (s: Sweet) => baseById(s.base).c + creamById(s.cream).c + s.tops.map((t) => topById(t.id).c + snap(t.u).toString(36) + snap(t.v).toString(36)).join('')
/** 読めないもの（この版が知らないかたち など）は null */
export function decode(code: string): Sweet | null {
  const base = BASES.find((b) => b.c === code[0]), cream = CREAMS.find((c) => c.c === code[1]), rest = code.slice(2)
  if (!base || !cream || rest.length % 3 || rest.length > TOP_MAX * 3) return null
  const tops: Top[] = []
  for (let i = 0; i < rest.length; i += 3) {
    const t = TOPS.find((x) => x.c === rest[i]), u = parseInt(rest[i + 1], 36), v = parseInt(rest[i + 2], 36)
    if (!t || !(u <= STEPS) || !(v <= STEPS)) return null
    tops.push({ id: t.id, u: back(u), v: back(v) })
  }
  return { base: base.id, cream: cream.id, tops }
}

// ---------- ひみつのおかし ----------
const count = (s: Sweet, id: TopId) => s.tops.filter((t) => t.id === id).length
/** 顔: 同じものが左右にならんで目、その下のまん中に三日月の口 */
function isFace(s: Sweet) {
  const mouth = s.tops.filter((t) => t.id === 'moon' && t.v > 0.1 && Math.abs(t.u) < 0.32)
  return mouth.length === 1 && s.tops.some((a) => s.tops.some((b) =>
    a.id === b.id && a.id !== 'moon' && a.u < -0.15 && b.u > 0.15 && Math.abs(a.u + b.u) < 0.4 && Math.abs(a.v - b.v) < 0.3 && Math.max(a.v, b.v) < mouth[0].v - 0.25))
}
/** 輪: まん中をあけて、ぐるっと 1 周 */
function isRing(s: Sweet) {
  if (s.tops.length < 8 || s.base === 'donut') return false
  const to = SHAPE[s.base].to, a = s.tops.map((t) => Math.atan2(t.v, t.u)).sort((x, y) => x - y)
  return s.tops.every((t) => Math.hypot(t.u, t.v) > to * 0.62) && a.every((x, i) => (i ? x - a[i - 1] : x + Math.PI * 2 - a[a.length - 1]) < 1.25)
}
export type SecretId = 'kao' | 'wa' | 'tenko' | 'minna' | 'yozora' | 'hama' | 'hana' | 'yuuhi' | 'tsukimi' | 'luru' | 'heart' | 'mama'
export interface Secret {
  id: SecretId
  name: string
  /** 図かんに出す手がかり（まだ作っていないとき） */
  clue: string
  /** 食べたときの、LaRa のひとこと（22 文字まで） */
  line: string
  /** 図かんの絵（どんなおかしか） */
  art: Sweet
  is: (s: Sweet) => boolean
}
const art = (base: BaseId, cream: CreamId, ...tops: [TopId, number, number][]): Sweet => ({ base, cream, tops: tops.map(([id, u, v]) => { const [a, b] = placeOn(base, u, v); return { id, u: a, v: b } }) })
const around = (n: number, r: number, id: (i: number) => TopId): [TopId, number, number][] => Array.from({ length: n }, (_, i) => [id(i), Math.sin((i / n) * Math.PI * 2) * r, Math.cos((i / n) * Math.PI * 2) * r])
/** 並びは図かんの順。どれか 1 つにだけ決まるように、まだ作っていないものを先に（secretOf） */
export const SECRETS: readonly Secret[] = [
  { id: 'kao', name: 'にっこりのおかし', clue: '目をふたつ、口に三日月', line: 'こっち見てる。…こんにちは', art: art('cookie', 'tsuki', ['gem', -0.4, -0.25], ['gem', 0.4, -0.25], ['moon', 0, 0.35]), is: isFace },
  { id: 'wa', name: 'くるりんかざり', clue: 'まん中をあけて、ぐるっと 1 周', line: 'ぐるぐる…。目がまわるねぇ', art: art('cake', 'wakaba', ...around(10, 0.8, (i) => (i % 2 ? 'gem' : 'flower'))), is: isRing },
  { id: 'tenko', name: 'てんこもり', clue: `のせられるだけ、のせる（${TOP_MAX} こ）`, line: 'どこから食べよ〜。…ぜんぶ！', art: art('cup', 'sakura', ...around(7, 0.75, (i) => (['star', 'gem', 'heart', 'flower'] as const)[i % 4]), ...around(4, 0.36, (i) => (['shell', 'sun'] as const)[i % 2]), ['star', 0, 0]), is: (s) => s.tops.length === TOP_MAX },
  { id: 'minna', name: 'みんななかよし', clue: 'のせるものを、ぜんぶの種類', line: 'みんないるねぇ。だれから？', art: art('tart', 'umi', ...TOPS.slice(1).map((t, i): [TopId, number, number] => [t.id, Math.sin((i / 7) * Math.PI * 2) * 0.62, Math.cos((i / 7) * Math.PI * 2) * 0.62]), ['star', 0, 0]), is: (s) => TOPS.every((t) => count(s, t.id) > 0) },
  { id: 'yozora', name: '夜空のおかし', clue: '夜空いろに、星をたくさん', line: 'きらきらだぁ。ねがいごと、する？', art: art('cake', 'yozora', ['star', -0.45, -0.3], ['star', 0.4, -0.45], ['star', 0, 0.05], ['star', 0.55, 0.3], ['star', -0.35, 0.5]), is: (s) => s.cream === 'yozora' && count(s, 'star') >= 5 },
  { id: 'hama', name: 'はまべのおかし', clue: '海いろに、貝がらをたくさん', line: 'ざざーんって、聞こえるねぇ', art: art('tart', 'umi', ['shell', -0.45, -0.1], ['shell', 0.4, -0.35], ['shell', 0.45, 0.35], ['shell', -0.15, 0.5]), is: (s) => s.cream === 'umi' && count(s, 'shell') >= 4 },
  { id: 'hana', name: 'お花ばたけ', clue: 'わかばいろに、お花をたくさん', line: 'ここで、おひるねしたいなぁ', art: art('cup', 'wakaba', ['flower', -0.55, 0.1], ['flower', 0.5, 0], ['flower', 0, 0.6], ['flower', 0.05, -0.1]), is: (s) => s.cream === 'wakaba' && count(s, 'flower') >= 4 },
  { id: 'yuuhi', name: '夕日のおかし', clue: '夕やけいろに、お日さまをひとつ', line: 'お日さま、またあしたね〜', art: art('pudding', 'yuuyake', ['sun', 0, 0.1]), is: (s) => s.cream === 'yuuyake' && count(s, 'sun') === 1 },
  { id: 'tsukimi', name: 'お月見のおかし', clue: '月いろに、三日月をひとつだけ', line: 'ぽつーん。…いいねぇ', art: art('pudding', 'tsuki', ['moon', 0, 0]), is: (s) => s.cream === 'tsuki' && s.tops.length === 1 && s.tops[0].id === 'moon' },
  { id: 'luru', name: 'LuRu のおかし', clue: 'ヤシの葉を、たくさん', line: 'ルルだ〜。…食べていいの？', art: art('donut', 'wakaba', ...around(5, 0.64, () => 'leaf')), is: (s) => count(s, 'leaf') >= 4 },
  { id: 'heart', name: '大すきのおかし', clue: 'さくらいろに、ハートを 3 つ', line: 'だれかに、あげたくなるねぇ', art: art('donut', 'sakura', ['heart', -0.6, 0.1], ['heart', 0.6, 0.1], ['heart', 0, 0.64]), is: (s) => s.cream === 'sakura' && count(s, 'heart') >= 3 },
  { id: 'mama', name: 'そのまんま', clue: 'なんにも、のせない', line: 'そのままが、いちばんおいしい', art: art('cookie', 'sakura'), is: (s) => !s.tops.length },
]
export const secretById = (id: string) => SECRETS.find((s) => s.id === id)

// ---------- 名前と、ひとこと ----------
/** いちばん多くのせたもの（同じ数なら、あとからのせたほう） */
function mainTop(s: Sweet): TopId | null {
  let best: TopId | null = null, n = 0
  for (const t of s.tops) { const c = count(s, t.id); if (c >= n) { best = t.id; n = c } }
  return best
}
/** 「海いろの、星のタルト」 */
export function sweetName(s: Sweet): string {
  const t = mainTop(s)
  return `${creamById(s.cream).name}の、${t ? `${topById(t).name}の` : ''}${baseById(s.base).name}`
}
/** 食べた LaRa のひとこと。key は、LuRu の言い方をさがすときの名前（characters/luru/voiceItems.ts） */
export function tasteOf(s: Sweet, r: () => number = Math.random): { key: string; line: string } {
  const t = mainTop(s), list = [['base', baseById(s.base)], ['cream', creamById(s.cream)], ...(t ? [['top', topById(t)]] : [])] as [string, Choice<string>][]
  const [k, c] = list[Math.min(list.length - 1, Math.floor(r() * list.length))]
  return { key: `sweets.${k}.${c.id}`, line: c.line }
}

/** 夜、LaRa が寝ているときに作った（起こさない。においだけ、とどく） */
export const ASLEEP = { key: 'sweets.asleep', line: 'むにゃ…。いいにおい〜' }

// ---------- 帳面 ----------
/** 作ったおかし 1 つ。id は作った順（あとのほうが大きい） */
export interface SweetRow { id: string; day: string; s: string }
export interface SweetBook {
  /** さいごに作った日と、その日に作った数（貝がらがもらえるのは PAID 回まで） */
  day: string | null
  n: number
  /** いままでに作った数（しまっておける数をこえても、数えつづける） */
  all: number
  /** 作ったおかし（古い順） */
  list: readonly SweetRow[]
  /** ひみつのおかし → 作った回数と、はじめての日 */
  got: Record<string, { n: number; first: string }>
}
export const EMPTY_SWEETS: SweetBook = { day: null, n: 0, all: 0, list: [], got: {} }
/** しまっておける数と、ショーケースに並ぶ数 */
export const KEEP = 100, SHELF = 12
/** 作った順の名前。同じときに別のスマホで作っても、重ならないように */
export const newId = (now = Date.now(), r: () => number = Math.random) => now.toString(36).padStart(9, '0') + Math.floor(r() * 1296).toString(36).padStart(2, '0')
/** 次のおかしの id。スマホの時計がずれていても、いまある中でいちばんあたらしくなるように */
const idAfter = (b: SweetBook) => newId(Math.max(Date.now(), (parseInt(b.list[b.list.length - 1]?.id.slice(0, 9) ?? '0', 36) || 0) + 1))

/** ひみつのおかしか。いくつかに当てはまるときは、まだ作っていないものを先に */
export function secretOf(b: Pick<SweetBook, 'got'>, s: Sweet): Secret | null {
  const hit = SECRETS.filter((x) => x.is(s))
  return hit.find((x) => !b.got[x.id]) ?? hit[0] ?? null
}
/** 1 日に、貝がらがもらえる回数と、1 回の貝がら */
export const PAID = 3, BAKE_SHELLS = 3
export interface Baked { book: SweetBook; row: SweetRow; sweet: Sweet; name: string; secret: Secret | null; isNew: boolean; shells: number; taste: { key: string; line: string } }
/** できた！ */
export function bake(b: SweetBook, day: string, s: Sweet, id = idAfter(b), r: () => number = Math.random): Baked {
  const secret = secretOf(b, s), had = secret ? b.got[secret.id] : undefined, isNew = !!secret && !had, n = b.day === day ? b.n : 0
  const row = { id, day, s: encode(s) }
  return {
    book: {
      day, n: n + 1, all: b.all + 1, list: [...b.list, row].slice(-KEEP),
      got: secret ? { ...b.got, [secret.id]: { n: (had?.n ?? 0) + 1, first: had?.first ?? day } } : b.got,
    },
    row, sweet: s, name: secret?.name ?? sweetName(s), secret, isNew,
    shells: (n < PAID ? BAKE_SHELLS : 0) + (isNew ? NEW_BONUS : 0),
    taste: secret ? { key: `sweets.${secret.id}`, line: secret.line } : tasteOf(s, r),
  }
}
/** 図かん: 作ったことのある、ひみつのおかしの数 */
export const sweetsCount = (b: SweetBook) => ({ got: SECRETS.filter((s) => b.got[s.id]).length, all: SECRETS.length })
/**
 * ショーケースの 12 か所に並ぶもの（あたらしい 12 こ）。同じおかしは、同じ場所にありつづける（あたらしいものは、いちばん古いものの場所に入る）。
 * fresh = いちばんあたらしいものの場所
 */
export function shelfOf(b: SweetBook): { at: (Sweet | null)[]; fresh: number } {
  const at: (Sweet | null)[] = Array(SHELF).fill(null), from = Math.max(b.all, b.list.length) - b.list.length
  b.list.forEach((row, i) => { if (i >= b.list.length - SHELF) at[(from + i) % SHELF] = decode(row.s) })
  return { at, fresh: b.list.length ? (from + b.list.length - 1) % SHELF : -1 }
}

// ---------- 端末に覚える ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/, CODE = /^[a-z]{2}(?:[a-z][0-9a-z]{2}){0,12}$/, ID = /^[0-9a-z]{6,20}$/
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : 0)
/** 作ったおかしの列を整える: こわれたものを外し、同じものは 1 つに、古い順に、KEEP こまで（この版が知らないかたちは、消さずに残す） */
export function tidyRows(rows: unknown): SweetRow[] {
  const seen = new Map<string, SweetRow>()
  for (const x of Array.isArray(rows) ? rows : []) {
    const { id, day, s } = obj(x)
    if (typeof id === 'string' && ID.test(id) && typeof day === 'string' && DAY.test(day) && typeof s === 'string' && CODE.test(s)) seen.set(id, { id, day, s })
  }
  return [...seen.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).slice(-KEEP)
}
export function readSweets(key: string): SweetBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}')), day = typeof v.day === 'string' && DAY.test(v.day) ? v.day : null, list = tidyRows(v.list)
    const got = Object.entries(obj(v.got)).flatMap(([k, g]): [string, { n: number; first: string }][] => {
      const { n, first } = obj(g)
      return num(n) ? [[k, { n: num(n), first: typeof first === 'string' ? first : '' }]] : []
    })
    return { day, n: day ? num(v.n) : 0, all: Math.max(num(v.all), list.length), list, got: Object.fromEntries(got) }
  } catch { return EMPTY_SWEETS }
}
export function writeSweets(key: string, b: SweetBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-sweets'))
}
