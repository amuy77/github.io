/**
 * おようふくづくり。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - テラスの前の、物干しロープから始まる。形（CUTS）→ ぬの（COLORS・PRINTS）→ 大きなふくに、指で絵をかく
 * - **しっぱいが無い**。時間の決まり・点数・お手本も無い。何もかかなくても、できあがる
 * - できあがると、LaRa がそのふくをきて、ロープをとびこえて出てくる。「どこに、きていく〜？」の答え（WHERES）がふくの名前になって、遊びがおわると、LaRa が本当にそこへ行く
 * - **その日は、ずっとそのふくのまま**（wornOn）。べつの日にも、図かんから、もう一度きてもらえる。LaRa が、自分でえらんで、きている日もある
 * - いちばんあたらしいふくは、ロープにほしてある（雨の日は、しまってある）
 * - くみあわせ・かき方しだいで「ひみつのふく」（SECRETS）も見つかる
 * - 貝がらは 1 日 PAID 回まで。はじめての「ひみつのふく」は、いつでも少し多い
 * 絵の覚え方は、お絵かきラテ（latte.ts の Op）と同じ。記録ぜんぶで 60KB の決まりがあるので、1 まい MAX_CODE・ぜんぶで ROOM 文字まで（play/playBook.ts の clothes）。
 * だれかに見せる・送る仕組みは無い（自分のスマホに、絵として残すことはできる）。
 * 絵の具は clothesPaint.ts、指の動きは drawPad.ts、LaRa がきるふくは shop3d/madeWear.ts、物干しは shop3d/clothesLine.ts と shopScene.ts（setClothesOn）、進め方は useClothes.ts、画面は ClothesUI.tsx
 */
import { MODES, STAMPS, decodeOps, encodeOps, toGrid, type Mode, type Op, type StampId } from './latte'
import { NEW_BONUS } from './shells'

export type CutId = 'shirt' | 'onepiece' | 'apron' | 'overall'
/** 覚えておくときの番号は、並びの順（変えない。足すのは、うしろに） */
export const CUTS: readonly { id: CutId; name: string }[] = [
  { id: 'shirt', name: 'シャツ' }, { id: 'onepiece', name: 'ワンピース' }, { id: 'apron', name: 'エプロン' }, { id: 'overall', name: 'つなぎ' },
]
export type ColorId = 'shiro' | 'kiiro' | 'pink' | 'midori' | 'mizuiro' | 'kon'
export const COLORS: readonly { id: ColorId; name: string; color: string }[] = [
  { id: 'shiro', name: 'しろ', color: '#fffdf7' }, { id: 'kiiro', name: 'きいろ', color: '#ffd766' }, { id: 'pink', name: 'ピンク', color: '#f9b4c6' },
  { id: 'midori', name: 'みどり', color: '#7cc28a' }, { id: 'mizuiro', name: '水色', color: '#98d3ec' }, { id: 'kon', name: 'こん', color: '#3d4f8a' },
]
export type PrintId = 'muji' | 'shima' | 'mizutama' | 'check' | 'hana' | 'hoshi'
export const PRINTS: readonly { id: PrintId; name: string }[] = [
  { id: 'muji', name: 'むじ' }, { id: 'shima', name: 'しま' }, { id: 'mizutama', name: '水玉' }, { id: 'check', name: 'チェック' }, { id: 'hana', name: 'お花' }, { id: 'hoshi', name: 'ほし' },
]
/** クレヨン（線の色。Op の c の番号） */
export type PaintId = 'kuro' | 'aka' | 'kiiro' | 'midori' | 'ao' | 'shiro'
export const PAINTS: readonly { id: PaintId; name: string; color: string }[] = [
  { id: 'kuro', name: 'くろ', color: '#3b2a20' }, { id: 'aka', name: 'あか', color: '#e8505b' }, { id: 'kiiro', name: 'きいろ', color: '#f9c431' },
  { id: 'midori', name: 'みどり', color: '#4fae5c' }, { id: 'ao', name: 'あお', color: '#3f8fdc' }, { id: 'shiro', name: 'しろ', color: '#fffdf8' },
]

/** ふく 1 まい: 形・ぬのの色・もよう（並びの番号）と、かいた絵 */
export interface Clothes { cut: number; color: number; print: number; ops: readonly Op[] }
/** 覚えておく形: 形・色・もようを 1 文字ずつ（a から）＋ 絵 */
export type ClothesCode = string
const LET = (i: number) => String.fromCharCode(97 + i), NUM = (s: string, i: number) => s.charCodeAt(i) - 97
export const encode = (c: Clothes): ClothesCode => LET(c.cut) + LET(c.color) + LET(c.print) + encodeOps(c.ops)
export function decode(s: ClothesCode): Clothes | null {
  const cut = NUM(s, 0), color = NUM(s, 1), print = NUM(s, 2), ops = decodeOps(s.slice(3))
  // 「のばす」は、ラテだけ
  return CUTS[cut] && COLORS[color] && PRINTS[print] && ops && ops.every((o) => o.k !== 'pull') ? { cut, color, print, ops } : null
}

// ---------- かくところと、もようの部品（まん中が 0、はしが 1 の四角の中） ----------
const at = (v: readonly number[]) => v.map(toGrid)
const line = (c: PaintId, m: Mode, ...v: number[]): Op => ({ k: 'line', c: PAINTS.findIndex((p) => p.id === c), m, p: at(v) })
const stamp = (s: StampId, x: number, y: number, m: Mode = 0): Op => ({ k: 'stamp', s: STAMPS.findIndex((t) => t.id === s), m, p: at([x, y]) })
const ring = (c: PaintId, r: number, x = 0, y = 0, n = 16): Op => line(c, 0, ...Array.from({ length: n + 1 }, (_, i) => [x + Math.sin((i / n) * Math.PI * 2) * r, y - Math.cos((i / n) * Math.PI * 2) * r]).flat())
const arc = (c: PaintId, r: number, y: number): Op => line(c, 0, ...Array.from({ length: 9 }, (_, j) => [-Math.cos((j / 8) * Math.PI) * r, y - Math.sin((j / 8) * Math.PI) * r]).flat())
const make = (cut: CutId, color: ColorId, print: PrintId, ops: readonly Op[] = []): Clothes => ({ cut: CUTS.findIndex((x) => x.id === cut), color: COLORS.findIndex((x) => x.id === color), print: PRINTS.findIndex((x) => x.id === print), ops })
/** はじめにえらんだ形の、はじめのぬの（ここから、すきに変える） */
const START: readonly (readonly [ColorId, PrintId])[] = [['mizuiro', 'shima'], ['pink', 'mizutama'], ['kiiro', 'check'], ['midori', 'hoshi']]
export const startWith = (cut: number): Clothes => make(CUTS[cut].id, ...START[cut])
/** 見える数（かがみは 2 つ、くるくるは 6 つに見える） */
const seen = (c: Clothes, s?: StampId) => c.ops.reduce((n, o) => n + (o.k === 'stamp' && (!s || STAMPS[o.s].id === s) ? MODES[o.m].n : 0), 0)
const kinds = (c: Clothes) => new Set(c.ops.flatMap((o) => (o.k === 'stamp' ? [o.s] : []))).size
const inks = (c: Clothes) => new Set(c.ops.flatMap((o) => (o.k === 'line' ? [o.c] : []))).size
const is = (c: Clothes, cut: CutId | null, color: ColorId | null, print: PrintId | null) => (!cut || CUTS[c.cut].id === cut) && (!color || COLORS[c.color].id === color) && (!print || PRINTS[c.print].id === print)

// ---------- ひみつのふく ----------
export type SecretId = 'arai' | 'funanori' | 'cook' | 'yozora' | 'hanabatake' | 'daiku' | 'otsuki' | 'nyanko' | 'daisuki' | 'niji' | 'hanabi' | 'tsugihagi'
export interface Secret {
  id: SecretId
  name: string
  /** 図かんの手がかり */
  hint: string
  /** 図かんの絵（ひとつの例） */
  sample: Clothes
  line: string
  is: (c: Clothes) => boolean
}
/** 上から順に見て、はじめに合ったもの（まだ見つけていないものが、先） */
export const SECRETS: readonly Secret[] = [
  { id: 'arai', name: 'あらいたて', hint: 'しろい むじに、何もかかない', sample: make('shirt', 'shiro', 'muji'), line: 'くんくん…お日さまのにおい〜', is: (c) => is(c, null, 'shiro', 'muji') && !c.ops.length },
  { id: 'funanori', name: 'ふなのりさん', hint: 'しろいシャツを、しましまに', sample: make('shirt', 'shiro', 'shima'), line: 'ふねは？…あ、もってなかった', is: (c) => is(c, 'shirt', 'shiro', 'shima') },
  { id: 'cook', name: 'コックさん', hint: 'しろい むじのエプロンに、絵をかく', sample: make('apron', 'shiro', 'muji', [ring('aka', 0.42, 0, 0.12), line('midori', 0, 0, -0.3, 0.16, -0.62)]), line: 'あじみだけ、やりたい〜', is: (c) => is(c, 'apron', 'shiro', 'muji') && c.ops.length > 0 },
  { id: 'yozora', name: 'よぞらのドレス', hint: 'こんのワンピースに、ほし', sample: make('onepiece', 'kon', 'hoshi'), line: 'ねがいごと、ここに言って〜', is: (c) => is(c, 'onepiece', 'kon', 'hoshi') },
  { id: 'hanabatake', name: 'お花ばたけ', hint: 'お花のもように、お花のワッペンを 3 つ', sample: make('onepiece', 'kiiro', 'hana', [stamp('flower', -0.5, 0.3), stamp('flower', 0.5, 0.3), stamp('flower', 0, -0.35)]), line: 'ちょうちょが、まちがえる〜', is: (c) => is(c, null, null, 'hana') && seen(c, 'flower') >= 3 },
  { id: 'daiku', name: 'だいくさん', hint: 'むじのつなぎに、線だけで絵をかく', sample: make('overall', 'mizuiro', 'muji', [line('kuro', 0, -0.45, 0.4, 0.2, -0.28), line('aka', 0, 0, -0.55, 0.5, -0.05)]), line: 'トントン…何を作るんだっけ？', is: (c) => is(c, 'overall', null, 'muji') && c.ops.length > 0 && !seen(c) },
  { id: 'otsuki', name: 'おつきさま', hint: 'きいろいふくに、つきのワッペン', sample: make('apron', 'kiiro', 'muji', [stamp('moon', 0, 0)]), line: 'ララが、もうひとりいる〜', is: (c) => is(c, null, 'kiiro', null) && seen(c, 'moon') > 0 },
  { id: 'nyanko', name: 'にゃんこのふく', hint: 'ねこのワッペンを、4 つ', sample: make('shirt', 'pink', 'muji', [[-0.5, 0.6], [-0.1, 0.2], [-0.4, -0.25], [0.15, -0.6]].map(([x, y]) => stamp('paw', x, y))), line: 'だれか、ここを歩いた〜？', is: (c) => seen(c, 'paw') >= 4 },
  { id: 'daisuki', name: 'だいすきのふく', hint: 'ハートのワッペンを、5 つ', sample: make('onepiece', 'pink', 'muji', [stamp('heart', 0, 0), stamp('heart', 0.58, -0.55, 1), stamp('heart', 0.58, 0.58, 1)]), line: 'だれに？…ねえ、だれに〜？', is: (c) => seen(c, 'heart') >= 5 },
  { id: 'niji', name: 'にじいろのふく', hint: 'クレヨンを、6 色ぜんぶ', sample: make('shirt', 'mizuiro', 'muji', (['aka', 'kiiro', 'midori', 'ao', 'shiro', 'kuro'] as const).map((c, i) => arc(c, 0.84 - i * 0.13, 0.42))), line: 'ふくの中だけ、雨あがり〜', is: (c) => inks(c) >= PAINTS.length },
  { id: 'hanabi', name: 'はなびのふく', hint: 'こんに、くるくるの線', sample: make('shirt', 'kon', 'muji', [line('kiiro', 2, 0, -0.22, 0, -0.5), line('aka', 2, 0.24, -0.5, 0.36, -0.74), line('shiro', 2, 0, -0.78)]), line: 'ど〜ん。…ふくだから、しずか', is: (c) => is(c, null, 'kon', null) && c.ops.some((o) => o.k === 'line' && o.m === 2) },
  { id: 'tsugihagi', name: 'つぎはぎのふく', hint: 'ワッペンを、6 しゅるいぜんぶ', sample: make('overall', 'midori', 'check', [...STAMPS.entries()].map(([i, s]) => stamp(s.id, ((i % 3) - 1) * 0.62, i < 3 ? -0.34 : 0.38))), line: 'あな、いくつあいてたの〜？', is: (c) => kinds(c) >= STAMPS.length },
]
/** got: もう見つけたもの。合うものが 2 つあるときは、まだのほうを先に */
export function secretOf(c: Clothes, got: Readonly<Record<string, unknown>> = {}): Secret | null {
  const hit = SECRETS.filter((s) => s.is(c))
  return hit.find((s) => !got[s.id]) ?? hit[0] ?? null
}
export const secretById = (id: string): Secret | undefined => SECRETS.find((s) => s.id === id)

// ---------- 「どこに、きていく〜？」 ----------
export type WhereId = 'umi' | 'kouen' | 'omise' | 'hatake' | 'party' | 'hirune'
export interface Where { id: WhereId; c: string; name: string; line: string }
/** ふくをきて、出てきたときに聞く */
export const ASK = { key: 'clothes.ask', line: 'どこに、きていく〜？' }
/** 遊びがおわると、LaRa が本当にそこへ行く（shopScene の wearTo） */
export const WHERES: readonly Where[] = [
  { id: 'umi', c: 'a', name: 'うみ', line: 'お魚さんに、見せてくる〜' },
  { id: 'kouen', c: 'b', name: 'こうえん', line: 'ブランコにも、きせたいな〜' },
  { id: 'omise', c: 'c', name: 'お店', line: 'いらっしゃい…あ、ララだった' },
  { id: 'hatake', c: 'd', name: 'はたけ', line: 'にんじんが、まねするかも〜' },
  { id: 'party', c: 'e', name: 'パーティー', line: 'もう、はじまってる〜？' },
  { id: 'hirune', c: 'f', name: 'おひるね', line: 'きたら…もう、ねむい〜' },
]
export const whereOf = (c: string): Where | undefined => WHERES.find((w) => w.c === c)

// ---------- おまかせ ----------
/** ぬのの上で、よく見えるクレヨン */
const CLEAR: Record<ColorId, readonly PaintId[]> = {
  shiro: ['aka', 'ao', 'midori', 'kuro'], kiiro: ['aka', 'ao', 'kuro', 'shiro'], pink: ['shiro', 'aka', 'kuro', 'ao'], midori: ['shiro', 'kiiro', 'kuro'], mizuiro: ['shiro', 'ao', 'aka', 'kuro'], kon: ['kiiro', 'shiro', 'aka'],
}
/** おまかせの絵: にっこり・お日さま・お花・おうち・ねこの顔・にじ・ハートのわ */
const PICTURES: readonly ((a: PaintId, b: PaintId) => Op[])[] = [
  (a) => [ring(a, 0.68), line(a, 1, 0.24, -0.16), line(a, 0, -0.34, 0.2, -0.16, 0.36, 0.16, 0.36, 0.34, 0.2)],
  (a, b) => [ring(a, 0.34), line(a, 2, 0, -0.54, 0, -0.82), line(b, 0, 0, 0)],
  (a, b) => [line(a, 2, 0, -0.16, 0.24, -0.46, 0, -0.76, -0.24, -0.46, 0, -0.16), line(b, 0, 0, 0)],
  (a, b) => [line(a, 0, -0.5, -0.05, 0, -0.62, 0.5, -0.05), line(a, 0, -0.38, -0.02, -0.38, 0.6, 0.38, 0.6, 0.38, -0.02), line(b, 0, -0.1, 0.58, -0.1, 0.2, 0.12, 0.2, 0.12, 0.58)],
  (a) => [line(a, 0, -0.56, -0.1, -0.5, -0.7, -0.2, -0.42, 0.2, -0.42, 0.5, -0.7, 0.56, -0.1), line(a, 0, -0.56, -0.08, -0.46, 0.34, 0, 0.5, 0.46, 0.34, 0.56, -0.08), line(a, 1, 0.22, -0.02), line(a, 1, 0, 0.16, 0.14, 0.24)],
  (a, b) => [arc(a, 0.76, 0.3), arc(b, 0.58, 0.3), arc(a, 0.4, 0.3), stamp('star', 0, 0.56)],
  (a) => [stamp('heart', 0, -0.62, 2), line(a, 1, 0.16, -0.04), line(a, 0, -0.16, 0.16, 0, 0.24, 0.16, 0.16)],
]
export const PICTURE_COUNT = PICTURES.length
const pick = <T,>(all: readonly T[], r: () => number) => all[Math.min(all.length - 1, Math.floor(r() * all.length))]
/** おまかせの絵を、ぬのに合う色で */
export function randomOps(c: Pick<Clothes, 'color'>, r: () => number = Math.random): Op[] {
  const all = CLEAR[COLORS[c.color].id], a = pick(all, r), b = pick(all.filter((x) => x !== a), r)
  return pick(PICTURES, r)(a, b)
}
/** 自分でかいた絵に、おまかせのかざり: 四すみに（絵は、そのまま） */
export function trimmings(r: () => number = Math.random): Op[] {
  const s = pick(['star', 'heart', 'flower'] as const, r)
  return [stamp(s, 0.74, -0.74, 1), stamp(s, 0.74, 0.74, 1)]
}

// ---------- 帳面 ----------
/** 作ったふく 1 まい。id は、作った順（あとのほうが大きい）。w: 「どこに、きていく〜？」の答え（まだなら無い） */
export interface ClothesRow { id: string; day: string; s: ClothesCode; w?: string }
type Seen = Record<string, { n: number; first: string }>
/** いま、きているふく: その日だけ。id が空なら「いつものふく」。at: いつえらんだか（家族のスマホで合わせるとき、あとのほう） */
export interface Wear { id: string; day: string; at: number }
export interface ClothesBook {
  /** さいごに遊んだ日と、その日に作った数（貝がらがもらえるのは PAID 回まで） */
  day: string | null
  n: number
  /** 作ったふく（古い順） */
  list: readonly ClothesRow[]
  /** ひみつのふく → 作った回数と、はじめての日 */
  got: Seen
  wear: Wear | null
}
export const EMPTY_CLOTHES: ClothesBook = { day: null, n: 0, list: [], got: {}, wear: null }
/** しまっておける数と、ぜんぶの絵の文字の合計・1 まいの長さ */
export const KEEP = 18, ROOM = 5500, MAX_CODE = 800
/** 1 日に貝がらがもらえる回数・1 回の貝がら */
export const PAID = 3, CLOTHES_SHELLS = 3
/** ロープにほしておく数 */
export const HUNG = 3
/** LaRa が、自分でえらんで、作ったふくをきる日（何日に 1 回くらい）と、そのために要る数 */
const OWN_DAYS = 3, OWN_FROM = 2
/** はじめに、ロープにほしてあるふく */
export const FIRST_CLOTHES: readonly Clothes[] = [make('shirt', 'shiro', 'shima', [stamp('heart', 0, 0)])]

const newId = (now: number, r: () => number) => now.toString(36).padStart(9, '0') + Math.floor(r() * 1296).toString(36).padStart(2, '0')
export interface Sewn { book: ClothesBook; row: ClothesRow; secret: Secret | null; isNew: boolean; shells: number }
/** できあがり！（ここで記録して、LaRa がきる。行き先は、あとから goTo で） */
export function sew(b: ClothesBook, day: string, c: Clothes, now = Date.now(), r: () => number = Math.random): Sewn {
  const secret = secretOf(c, b.got), isNew = !!secret && !b.got[secret.id], n = b.day === day ? b.n : 0
  // スマホの時計がずれていても、いまある中でいちばんあたらしくなるように
  const last = parseInt(b.list[b.list.length - 1]?.id.slice(0, 9) ?? '0', 36) || 0
  const row: ClothesRow = { id: newId(Math.max(now, last + 1), r), day, s: encode(c) }
  return {
    book: {
      day, n: n + 1, list: tidyRows([...b.list, row]), wear: { id: row.id, day, at: Math.max(now, (b.wear?.at ?? 0) + 1) },
      got: secret ? { ...b.got, [secret.id]: { n: (b.got[secret.id]?.n ?? 0) + 1, first: b.got[secret.id]?.first || day } } : b.got,
    },
    row, secret, isNew, shells: (n < PAID ? CLOTHES_SHELLS : 0) + (isNew ? NEW_BONUS : 0),
  }
}
/** 「どこに、きていく〜？」の答えを、書いておく */
export const goTo = (b: ClothesBook, id: string, w: Where): ClothesBook => ({ ...b, list: b.list.map((x) => (x.id === id ? { ...x, w: w.c } : x)) })
/** 今日は、このふくをきる（id: null なら、いつものふくにもどす） */
export const wearIt = (b: ClothesBook, day: string, id: string | null, now = Date.now()): ClothesBook => ({ ...b, wear: { id: id ?? '', day, at: Math.max(now, (b.wear?.at ?? 0) + 1) } })
/** でたらめに見えるけれど、日にちで決まる数（家族のスマホで、同じふくになる） */
const dayNumber = (day: string) => [...day].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1000003, 7)
/** その日に、きている作ったふく（無ければ null = いつものふく）。own: LaRa が自分でえらんでもいい日 */
export function wornOn(b: ClothesBook, day: string, own = true): { row: ClothesRow; own: boolean } | null {
  if (b.wear?.day === day) { const row = b.list.find((x) => x.id === b.wear!.id); return row ? { row, own: false } : null }
  const h = dayNumber(day)
  return own && b.list.length >= OWN_FROM && h % OWN_DAYS === 0 ? { row: b.list[Math.floor(h / OWN_DAYS) % b.list.length], own: true } : null
}
/** ふくの名前 */
export function clothesName(row: Pick<ClothesRow, 's' | 'w'>): string {
  const w = whereOf(row.w ?? ''), c = decode(row.s)
  return !c ? 'おようふく' : `${w?.name ?? COLORS[c.color].name}の${CUTS[c.cut].name}`
}
/** LaRa のひとこと: はじめてのひみつ・行き先が無いとき → ひみつの言葉。ほかは、行き先への返事 */
export function remarkOf(secret: Secret | null, isNew: boolean, where: Where): { key: string; line: string } {
  return secret && isNew ? { key: `clothes.${secret.id}`, line: secret.line } : { key: `clothes.go.${where.id}`, line: where.line }
}
/** 夜、LaRa が寝ているとき（起こさない） */
export const ASLEEP = { key: 'clothes.asleep', line: 'むにゃ…。これ、ふかふか〜' }
/** ロープにほしてあるふく（あたらしい順）。on: いま LaRa がきているふく（ロープには、ほしていない） */
export function hungOn(b: ClothesBook, on?: string): readonly Clothes[] {
  const all = [...b.list].reverse().filter((x) => x.id !== on).slice(0, HUNG).flatMap((x) => decode(x.s) ?? [])
  return all.length ? all : FIRST_CLOTHES
}
export const clothesCount = (b: ClothesBook) => ({ got: SECRETS.filter((s) => b.got[s.id]).length, all: SECRETS.length })

// ---------- 端末に覚える ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/, CODE = /^[a-z]{3}[!#-[\]-~]*$/, ID = /^[0-9a-z]{6,20}$/, WHERE = /^[a-z]$/
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : 0)
const str = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : null)
/** ふくの列を整える: こわれたものを外して、作った順に。あたらしいほうから、KEEP まい・ROOM 文字に入るだけ（どのスマホで合わせても、同じ結果に） */
export function tidyRows(rows: unknown): ClothesRow[] {
  const all = new Map<string, ClothesRow>()
  for (const x of Array.isArray(rows) ? rows : []) {
    const o = obj(x), id = str(o.id, ID), day = str(o.day, DAY), s = str(o.s, CODE), w = str(o.w, WHERE)
    if (id === null || day === null || s === null || s.length > MAX_CODE) continue
    const was = all.get(id)
    if (was && (was.w ?? '') >= (w ?? '')) continue   // 同じふくなら、答えがあるほう
    all.set(id, w ? { id, day, s, w } : { id, day, s })
  }
  const list = [...all.values()].sort((a, b) => (a.id < b.id ? 1 : -1)).slice(0, KEEP)
  let sum = 0
  const fit = list.findIndex((x) => (sum += x.s.length) > ROOM)
  return (fit < 0 ? list : list.slice(0, fit)).reverse()
}
/** きているふくの記録を整える */
export function tidyWear(v: unknown): Wear | null {
  const o = obj(v), day = str(o.day, DAY)
  return day && typeof o.id === 'string' && (o.id === '' || ID.test(o.id)) ? { id: o.id, day, at: num(o.at) } : null
}
export function readClothes(key: string): ClothesBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}')), day = str(v.day, DAY)
    const got = Object.fromEntries(Object.entries(obj(v.got)).flatMap(([k, g]): [string, { n: number; first: string }][] => { const { n, first } = obj(g); return num(n) ? [[k, { n: num(n), first: str(first, DAY) ?? '' }]] : [] }))
    return { day, n: day ? num(v.n) : 0, list: tidyRows(v.list), got, wear: tidyWear(v.wear) }
  } catch { return EMPTY_CLOTHES }
}
export function writeClothes(key: string, b: ClothesBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-clothes'))
}
