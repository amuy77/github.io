/**
 * たこあげ。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - 東の浜辺の、たこの台から始まる。かたち（SHAPES）・色（COLORS）・もよう（PRINTS）・しっぽ（TAILS）をえらんで、自分のたこを作る
 *   （はじめから、ひとつできている。「おまかせ」でも、えらばずに「あげる！」でもいい）
 * - 指でなぞった方へ、たこが飛ぶ。**おちない・からまない・時間の決まりも無い**。「もっと上へ」を押すだけでも、あがっていく
 * - とちゅうで、空にいるもの（MEETS）に会える。1 回に STOPS こ。会ったものは、しっぽのうしろについてくる
 *   何に会えるかは、時間・本物の天気・きせつで変わる。まだ会っていないものが、出やすい
 * - てっぺんまで行くと、たこの上から、島ぜんたいが見える
 * - 組み合わせしだいで「ひみつのたこ」（SECRETS）も見つかる。名前は LaRa がつける
 * - **あげたたこは、島の空にずっと浮かんでいる**（あたらしい FLYING こ。夜は、あかりがともる）
 * - 貝がらは 1 日 PAID 回まで。はじめて会ったもの・はじめての「ひみつのたこ」は、いつでも少し多い
 * 記録はこの端末に覚える（サーバーにも。play/playBook.ts の kites）。あげたとき・会ったときに、その場で覚えるので、とちゅうでアプリを閉じても、のこる。
 * 3D は shop3d/kitePieces.ts と shopScene.ts（setKitesOn・flyKite）、進め方は useKites.ts、画面は KitesUI.tsx、絵は KitesArt.tsx
 */
import type { DayPart } from '@/lib/dates'
import type { FishSky } from './fishing'
import { NEW_BONUS } from './shells'

// ---------- たこの部品（c: 覚えておくときの 1 文字。変えない） ----------
export type ShapeId = 'hishi' | 'kaku' | 'sankaku' | 'maru' | 'sakana'
export type ColorId = 'aka' | 'daidai' | 'ki' | 'midori' | 'mizu' | 'ao' | 'murasaki' | 'momo' | 'shiro'
export type PrintId = 'muji' | 'shima' | 'tama' | 'hoshi' | 'nami' | 'kao'
export type TailId = 'ribon' | 'hira' | 'wa' | 'hata' | 'ashi'
interface Part<T> { id: T; name: string; c: string }
/** as: たこの名前のときの言い方 */
export const SHAPES: readonly (Part<ShapeId> & { as: string })[] = [
  { id: 'hishi', name: 'ひしがた', as: 'ひしだこ', c: 'h' },
  { id: 'kaku', name: '四角', as: '四角だこ', c: 'k' },
  { id: 'sankaku', name: '三角', as: '三角だこ', c: 's' },
  { id: 'maru', name: 'まる', as: 'まるだこ', c: 'm' },
  { id: 'sakana', name: '魚', as: '魚だこ', c: 'f' },
]
/** hex: 地の色 / ink: もようの色。as: 名前のときの言い方 */
export const COLORS: readonly (Part<ColorId> & { hex: string; ink: string; as: string })[] = [
  { id: 'aka', name: '赤', as: '赤い', c: 'a', hex: '#dd5747', ink: '#fff3dc' },
  { id: 'daidai', name: 'だいだい', as: 'だいだいの', c: 'd', hex: '#ee9440', ink: '#fff6df' },
  { id: 'ki', name: '黄色', as: '黄色い', c: 'k', hex: '#f3c640', ink: '#e4713f' },
  { id: 'midori', name: 'みどり', as: 'みどりの', c: 'g', hex: '#69a65b', ink: '#fdf3c6' },
  { id: 'mizu', name: '水色', as: '水色の', c: 'm', hex: '#6fc3d6', ink: '#ffffff' },
  { id: 'ao', name: '青', as: '青い', c: 'b', hex: '#3f77b8', ink: '#e9f5ff' },
  { id: 'murasaki', name: 'むらさき', as: 'むらさきの', c: 'v', hex: '#8a72c4', ink: '#ffe9a8' },
  { id: 'momo', name: 'もも色', as: 'もも色の', c: 'p', hex: '#ec93b2', ink: '#fffaf2' },
  { id: 'shiro', name: '白', as: '白い', c: 'w', hex: '#fbf6ea', ink: '#d9604e' },
]
/** as: 名前のときの言い方（むじは、色で呼ぶ） / line: できあがりの、LaRa のひとこと（22 文字まで） */
export const PRINTS: readonly (Part<PrintId> & { as: string; line: string })[] = [
  { id: 'muji', name: 'むじ', as: '', c: 'm', line: 'お空と、おにごっこしてるね' },
  { id: 'shima', name: 'しましま', as: 'しましまの', c: 's', line: 'しましま、いくつあった？' },
  { id: 'tama', name: '水玉', as: '水玉の', c: 't', line: 'つぶつぶ、おちてこないねぇ' },
  { id: 'hoshi', name: '星', as: '星の', c: 'h', line: '星が、おうちに帰ったみたい' },
  { id: 'nami', name: 'なみ', as: 'なみなみの', c: 'n', line: '空にも、なみがあるんだねぇ' },
  { id: 'kao', name: 'かお', as: 'にこにこの', c: 'k', line: 'あ、いま、わらいかえした' },
]
export const TAILS: readonly Part<TailId>[] = [
  { id: 'ribon', name: 'リボン', c: 'r' },
  { id: 'hira', name: 'ひらひら', c: 'h' },
  { id: 'wa', name: 'わっか', c: 'w' },
  { id: 'hata', name: 'はた', c: 'f' },
  { id: 'ashi', name: 'くねくね', c: 'a' },
]
export interface Kite { shape: ShapeId; color: ColorId; print: PrintId; tail: TailId }
export const shapeById = (id: ShapeId) => SHAPES.find((x) => x.id === id)!
export const colorById = (id: ColorId) => COLORS.find((x) => x.id === id)!
export const printById = (id: PrintId) => PRINTS.find((x) => x.id === id)!
/** 覚えておく形: かたち・色・もよう・しっぽ の 4 文字 */
export type KiteCode = string
export const encode = (k: Kite): KiteCode => shapeById(k.shape).c + colorById(k.color).c + printById(k.print).c + TAILS.find((x) => x.id === k.tail)!.c
/** この版が知らない部品があれば null */
export function decode(code: KiteCode): Kite | null {
  const [s, c, p, t] = code, shape = SHAPES.find((x) => x.c === s)?.id, color = COLORS.find((x) => x.c === c)?.id, print = PRINTS.find((x) => x.c === p)?.id, tail = TAILS.find((x) => x.c === t)?.id
  return code.length === 4 && shape && color && print && tail ? { shape, color, print, tail } : null
}
export const FIRST_KITE: Kite = { shape: 'hishi', color: 'aka', print: 'kao', tail: 'ribon' }
const pick = <T,>(list: readonly T[], r: () => number) => list[Math.min(list.length - 1, Math.floor(r() * list.length))]
/** おまかせ（いまのたこと、同じにはしない） */
export function randomKite(now: Kite | null, r: () => number = Math.random): Kite {
  const k: Kite = { shape: pick(SHAPES, r).id, color: pick(COLORS, r).id, print: pick(PRINTS, r).id, tail: pick(TAILS, r).id }
  return now && encode(k) === encode(now) ? { ...k, color: COLORS[(COLORS.findIndex((x) => x.id === k.color) + 1) % COLORS.length].id } : k
}

// ---------- ひみつのたこ ----------
export type SecretId = 'tako' | 'tai' | 'kujira' | 'koi' | 'suika' | 'onigiri' | 'mikan' | 'tsuki' | 'nagare' | 'hanabi' | 'yakko' | 'obake'
export interface Secret {
  id: SecretId
  name: string
  /** 図かんに出す手がかり */
  clue: string
  /** 見つけたときの、LaRa のひとこと（22 文字まで） */
  line: string
  /** 図かんの絵 */
  art: Kite
  is: (k: Kite) => boolean
}
/** 並びは図かんの順 */
export const SECRETS: readonly Secret[] = [
  { id: 'tako', name: 'タコのたこ', clue: '赤くて、まるくて、足がくねくね', line: 'たこが、たこあげ…あれぇ？', art: { shape: 'maru', color: 'aka', print: 'kao', tail: 'ashi' }, is: (k) => k.shape === 'maru' && k.color === 'aka' && k.tail === 'ashi' },
  { id: 'tai', name: 'めでたいのたこ', clue: '赤い魚。おいわいの日に、よく見るよ', line: 'おめでたい〜。…何の日だっけ', art: { shape: 'sakana', color: 'aka', print: 'nami', tail: 'hira' }, is: (k) => k.shape === 'sakana' && k.color === 'aka' && !(k.print === 'shima' && k.tail === 'hira') },
  { id: 'kujira', name: 'くじらのたこ', clue: '青くて大きな、なみもようの魚', line: '空、せまくない？だいじょうぶ？', art: { shape: 'sakana', color: 'ao', print: 'nami', tail: 'ribon' }, is: (k) => k.shape === 'sakana' && k.color === 'ao' && k.print === 'nami' },
  { id: 'koi', name: 'こいのぼりのたこ', clue: '5 月の魚。しましまで、ひらひら', line: '5月まで、まてなかったの？', art: { shape: 'sakana', color: 'mizu', print: 'shima', tail: 'hira' }, is: (k) => k.shape === 'sakana' && k.print === 'shima' && k.tail === 'hira' },
  { id: 'suika', name: 'スイカのたこ', clue: '赤い三角に、つぶつぶのたね', line: 'たね、とばしていい〜？', art: { shape: 'sankaku', color: 'aka', print: 'tama', tail: 'ribon' }, is: (k) => k.shape === 'sankaku' && k.color === 'aka' && k.print === 'tama' },
  { id: 'onigiri', name: 'おにぎりのたこ', clue: '白い三角。もようは、なし', line: 'ひとくち…だめ？ぐは、なに？', art: { shape: 'sankaku', color: 'shiro', print: 'muji', tail: 'hata' }, is: (k) => k.shape === 'sankaku' && k.color === 'shiro' && k.print === 'muji' },
  { id: 'mikan', name: 'みかんのたこ', clue: 'まるくて、だいだい。もようは、なし', line: 'かわ、むいてから、あげる？', art: { shape: 'maru', color: 'daidai', print: 'muji', tail: 'hata' }, is: (k) => k.shape === 'maru' && k.color === 'daidai' && k.print === 'muji' },
  { id: 'tsuki', name: 'お月さまのたこ', clue: '黄色いまるが、にっこり', line: 'もう、おきてきちゃったの〜？', art: { shape: 'maru', color: 'ki', print: 'kao', tail: 'wa' }, is: (k) => k.shape === 'maru' && k.color === 'ki' && k.print === 'kao' },
  { id: 'nagare', name: 'ながれ星のたこ', clue: '黄色い星もように、ひらひらのしっぽ', line: 'おねがい…あ、また言えなかった', art: { shape: 'hishi', color: 'ki', print: 'hoshi', tail: 'hira' }, is: (k) => k.color === 'ki' && k.print === 'hoshi' && k.tail === 'hira' },
  { id: 'hanabi', name: '花火のたこ', clue: 'むらさきのまるに、星がきらきら', line: 'ど〜ん。…しずかな花火だぁ', art: { shape: 'maru', color: 'murasaki', print: 'hoshi', tail: 'hira' }, is: (k) => k.shape === 'maru' && k.color === 'murasaki' && k.print === 'hoshi' },
  { id: 'yakko', name: 'やっこだこ', clue: '青い四角に、かお。むかしからいるよ', line: 'へいっ。…ララ、にてた？', art: { shape: 'kaku', color: 'ao', print: 'kao', tail: 'hata' }, is: (k) => k.shape === 'kaku' && k.color === 'ao' && k.print === 'kao' },
  { id: 'obake', name: 'おばけのたこ', clue: '白い顔に、足がくねくね', line: 'ひゅ〜。…よんだのは、だれ？', art: { shape: 'hishi', color: 'shiro', print: 'kao', tail: 'ashi' }, is: (k) => k.color === 'shiro' && k.print === 'kao' && k.tail === 'ashi' },
]
export const secretById = (id: string) => SECRETS.find((s) => s.id === id)
export const secretOf = (k: Kite): Secret | null => SECRETS.find((s) => s.is(k)) ?? null
/** たこの名前（読めない記録は「たこ」） */
export function kiteName(code: KiteCode): string {
  const k = decode(code)
  if (!k) return 'たこ'
  return secretOf(k)?.name ?? `${printById(k.print).as || colorById(k.color).as}、${shapeById(k.shape).as}`
}

// ---------- 空で会うもの ----------
export type MeetId = 'wata' | 'donut' | 'kutsu' | 'fusen' | 'shabon' | 'kami' | 'boushi' | 'watage' | 'uchiwa' | 'momiji' | 'yuki' | 'amatsubu' | 'ichiban' | 'oyasumi'
export interface Meet {
  id: MeetId
  name: string
  parts: readonly DayPart[]
  sky: readonly FishSky[]
  /** 会える月（無ければ、一年じゅう） */
  months?: readonly number[]
  /** 会えるとき（図かんの手がかり） */
  when: string
  /** 会ったときの、LaRa のひとこと（22 文字まで） */
  line: string
}
const LIGHT: readonly DayPart[] = ['morning', 'day', 'evening'], DARK: readonly DayPart[] = ['evening', 'night'], ALL: readonly DayPart[] = ['morning', 'day', 'evening', 'night']
const ANY: readonly FishSky[] = ['clear', 'cloudy', 'rain', 'snow'], DRY: readonly FishSky[] = ['clear', 'cloudy']
/** 並びは図かんの順（雲 → 飛んできたもの → きせつ → 雨と夜） */
export const MEETS: readonly Meet[] = [
  { id: 'wata', name: 'わたあめ雲', parts: LIGHT, sky: ANY, when: '明るいうち', line: 'ひとくち、もらっちゃった' },
  { id: 'donut', name: 'ドーナツ雲', parts: LIGHT, sky: DRY, when: '明るいうち・雨じゃない日', line: 'あな、くぐれるかなぁ' },
  { id: 'kutsu', name: 'くつした雲', parts: ALL, sky: ANY, when: 'いつでも', line: 'かたっぽ、どこいったの〜？' },
  { id: 'fusen', name: 'まいごの風船', parts: ALL, sky: ANY, when: 'いつでも', line: 'いっしょに帰ろっか。どこに？' },
  { id: 'shabon', name: 'しゃぼん玉', parts: ALL, sky: DRY, when: '雨じゃない日', line: 'さわっても、われないやつだ' },
  { id: 'kami', name: '紙ひこうき', parts: LIGHT, sky: DRY, when: '明るいうち・雨じゃない日', line: 'だれのかなぁ。まだ、とんでる' },
  { id: 'boushi', name: 'とんだぼうし', parts: ALL, sky: ANY, when: 'いつでも', line: '頭、さがしてるのかな〜' },
  { id: 'watage', name: 'たんぽぽのわた毛', parts: ALL, sky: DRY, months: [3, 4, 5], when: '春・雨じゃない日', line: 'ふわふわ。どこに、おりるの？' },
  { id: 'uchiwa', name: 'まつりのうちわ', parts: ALL, sky: ANY, months: [6, 7, 8], when: '夏', line: 'あおいだら、もっととぶね〜' },
  { id: 'momiji', name: 'もみじのはっぱ', parts: ALL, sky: ANY, months: [9, 10, 11], when: '秋', line: 'おてて、みたい。はい、タッチ' },
  { id: 'yuki', name: '雪のけっしょう', parts: ALL, sky: ANY, months: [12, 1, 2], when: '冬', line: 'つめた〜い。…きれいだねぇ' },
  { id: 'amatsubu', name: '大きな雨つぶ', parts: ALL, sky: ['rain', 'snow'], when: '雨か、雪の日', line: 'ぷるぷるしてる。ゼリー？' },
  { id: 'ichiban', name: '一番星', parts: DARK, sky: DRY, when: '夕方と夜・雨じゃない日', line: 'いちばんなのに、いばってない' },
  { id: 'oyasumi', name: 'おやすみ雲', parts: ['night'], sky: ANY, when: '夜', line: 'し〜っ。…ララも、ねむい〜' },
]
export const meetById = (id: string): Meet | undefined => MEETS.find((m) => m.id === id)
/** いまのようす（画面の時間帯・本物の天気・月） */
export interface KiteCtx { part: DayPart; sky: FishSky; month: number }
export const meetsFor = (c: KiteCtx): Meet[] => MEETS.filter((m) => m.parts.includes(c.part) && m.sky.includes(c.sky) && (!m.months || m.months.includes(c.month)))
/** 1 回に会えるもの（下から） */
export const STOPS = 3
/** まだ会っていないものの、出やすさ（会ったことのあるものは 1） */
const UNSEEN_W = 3
/** 今回、空で待っているもの（下から順に。同じものは、2 つ出ない） */
export function stopsFor(c: KiteCtx, b: Pick<KiteBook, 'met'>, r: () => number = Math.random): MeetId[] {
  const left = meetsFor(c), out: MeetId[] = []
  while (out.length < STOPS && left.length) {
    const w = left.map((m) => (b.met[m.id] ? 1 : UNSEEN_W)), sum = w.reduce((a, x) => a + x, 0)
    let at = r() * sum
    const i = Math.max(0, left.findIndex((_, j) => (at -= w[j]) < 0))
    out.push(left.splice(i, 1)[0].id)
  }
  return out
}

// ---------- 風（本物の、宮崎の風。m/s） ----------
/** 風の言い方。sway: たこのゆれ方 */
export function windOf(ms: number | null | undefined): { name: string; sway: number } {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return { name: 'いい風', sway: 1 }
  return ms < 1.5 ? { name: 'そよそよの風', sway: 0.7 } : ms < 5 ? { name: 'いい風', sway: 1 } : ms < 9 ? { name: '元気な風', sway: 1.4 } : { name: 'びゅうびゅうの風', sway: 1.8 }
}

// ---------- 帳面 ----------
/** あげたたこ 1 つ。id は、あげた順（あとのほうが大きい） */
export interface KiteRow { id: string; day: string; k: KiteCode }
type Seen = Record<string, { n: number; first: string }>
export interface KiteBook {
  /** さいごにあげた日と、その日にあげた数（貝がらがもらえるのは PAID 回まで） */
  day: string | null
  n: number
  /** あげたたこ（古い順）。同じたこは、1 つだけ（あたらしいほう） */
  list: readonly KiteRow[]
  /** ひみつのたこ → あげた回数と、はじめての日 */
  got: Seen
  /** 空で会ったもの → 会った回数と、はじめての日 */
  met: Seen
}
export const EMPTY_KITES: KiteBook = { day: null, n: 0, list: [], got: {}, met: {} }
/** しまっておける数・島の空に浮かんでいる数 */
export const KEEP = 60, FLYING = 3
/** 1 日に貝がらがもらえる回数・1 回の貝がら・はじめて会ったときの貝がら */
export const PAID = 3, KITE_SHELLS = 3, MEET_SHELLS = 2
const newId = (now: number, r: () => number) => now.toString(36).padStart(9, '0') + Math.floor(r() * 1296).toString(36).padStart(2, '0')
const plus = (s: Seen, id: string, day: string): Seen => ({ ...s, [id]: { n: (s[id]?.n ?? 0) + 1, first: s[id]?.first || day } })

export interface Launched { book: KiteBook; row: KiteRow; secret: Secret | null; isNew: boolean; shells: number }
/** あげる！（ここで記録する） */
export function launch(b: KiteBook, day: string, k: Kite, now = Date.now(), r: () => number = Math.random): Launched {
  const secret = secretOf(k), isNew = !!secret && !b.got[secret.id], n = b.day === day ? b.n : 0, code = encode(k)
  // スマホの時計がずれていても、いまある中でいちばんあたらしくなるように
  const last = parseInt(b.list[b.list.length - 1]?.id.slice(0, 9) ?? '0', 36) || 0
  const row: KiteRow = { id: newId(Math.max(now, last + 1), r), day, k: code }
  return {
    book: { ...b, day, n: n + 1, list: tidyRows([...b.list, row]), got: secret ? plus(b.got, secret.id, day) : b.got },
    row, secret, isNew, shells: (n < PAID ? KITE_SHELLS : 0) + (isNew ? NEW_BONUS : 0),
  }
}
/** 空で会った（ここで記録する） */
export function meet(b: KiteBook, day: string, id: MeetId): { book: KiteBook; isNew: boolean; shells: number } {
  const isNew = !b.met[id]
  return { book: { ...b, met: plus(b.met, id, day) }, isNew, shells: isNew ? MEET_SHELLS : 0 }
}
/** できあがりの、LaRa のひとこと: ひみつのたこ → もよう */
export function remarkOf(k: Kite): { key: string; line: string } {
  const s = secretOf(k), p = printById(k.print)
  return s ? { key: `kites.${s.id}`, line: s.line } : { key: `kites.as.${p.id}`, line: p.line }
}
/** 夜、LaRa が寝ているとき（起こさない） */
export const ASLEEP = { key: 'kites.asleep', line: 'むにゃ…。とんでる〜…' }
/** 島の空に浮かんでいるたこ（あたらしい順） */
export const flyingOf = (b: KiteBook): Kite[] => b.list.slice(-FLYING).reverse().flatMap((x) => decode(x.k) ?? [])
export const kitesCount = (b: KiteBook) => ({ got: SECRETS.filter((s) => b.got[s.id]).length + MEETS.filter((m) => b.met[m.id]).length, all: SECRETS.length + MEETS.length })

// ---------- 端末に覚える ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/, CODE = /^[a-z]{4}$/, ID = /^[0-9a-z]{6,20}$/
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : 0)
const str = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : null)
/** たこの列を整える: こわれたものを外し、同じたこは、あたらしいほうだけに。あげた順に、KEEP こまで */
export function tidyRows(rows: unknown): KiteRow[] {
  const seen = new Map<string, KiteRow>()
  for (const x of Array.isArray(rows) ? rows : []) {
    const o = obj(x), id = str(o.id, ID), day = str(o.day, DAY), k = str(o.k, CODE)
    if (id === null || day === null || k === null) continue
    const was = seen.get(k)
    if (!was || was.id < id) seen.set(k, { id, day, k })
  }
  return [...seen.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).slice(-KEEP)
}
const readSeen = (v: unknown): Seen => Object.fromEntries(Object.entries(obj(v)).flatMap(([k, g]): [string, { n: number; first: string }][] => {
  const { n, first } = obj(g)
  return num(n) ? [[k, { n: num(n), first: str(first, DAY) ?? '' }]] : []
}))
export function readKites(key: string): KiteBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}')), day = str(v.day, DAY)
    return { day, n: day ? num(v.n) : 0, list: tidyRows(v.list), got: readSeen(v.got), met: readSeen(v.met) }
  } catch { return EMPTY_KITES }
}
export function writeKites(key: string, b: KiteBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-kites'))
}
