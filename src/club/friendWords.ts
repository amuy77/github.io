import { stampById } from './friendStamps'

/**
 * 友だちへの伝言で選べる言葉（docs/friend-messages.md）。
 * - 文字は打てない。1 通に、言葉を 3 つまでと、絵を 1 つ（絵は friendStamps.ts）
 * - サーバーが覚えるのは、ここの番号（id）だけ。文そのものは、アプリが持っている。
 *   だから、知らない番号は出さない（番号のところに文を入れても、相手の画面には出ない）
 * - 〇〇 には、選んだものが入る（お店のメニュー・つった魚）。番号で持つ（`ate:<メニューの id>`）
 * - 宮崎弁は、ボタン 1 つで切りかえる。大事な気持ち（ごめんね・かなしかった など）は、宮崎弁にしない
 * - 番号は変えない・消さない（前に残した伝言が、読めなくなるので）。言葉を足すときは、新しい番号で
 */
export type FillKind = 'menu' | 'fish'
export type FriendWord = {
  id: string
  text: string
  /** 宮崎弁での言い方（無ければ、同じ言葉） */
  miya?: string
  /** 〇〇 に入るもの */
  fill?: FillKind
  /** 宮崎のことばの意味（下に小さく出す） */
  means?: string
  /** その月だけ、選べる（受け取った伝言は、いつでも読める） */
  months?: readonly number[]
}
export type WordDrawer = { id: string; title: string; words: readonly FriendWord[] }

export const NOTE_MAX_WORDS = 3

export const WORD_DRAWERS: readonly WordDrawer[] = [
  { id: 'hello', title: 'あいさつ', words: [
    { id: 'yaho', text: 'やっほー' },
    { id: 'genki', text: '元気？', miya: 'さいきん、どんげ？' },
    { id: 'long', text: 'ひさしぶり', miya: 'ひさしぶりやね' },
    { id: 'nice', text: 'これからよろしくね' },
    { id: 'came', text: '来たよ', miya: '来たじ' },
    { id: 'bye', text: 'またね' },
    { id: 'newyear', text: 'あけましておめでとう', months: [1] },
    { id: 'summer', text: '夏休み、何する？', months: [7] },
    { id: 'halloween', text: 'ハロウィン、何になる？', months: [10] },
    { id: 'xmas', text: 'メリークリスマス', months: [12] },
  ] },
  { id: 'play', title: 'あそぼう', words: [
    { id: 'again', text: 'またあそぼう', miya: 'またあそぼうや' },
    { id: 'park', text: '公園であそぼう', miya: '公園であそぼうや' },
    { id: 'tag', text: 'おにごっこしよう', miya: 'おにごっこしようや' },
    { id: 'draw', text: 'いっしょに絵をかこう', miya: 'いっしょに絵をかこうや' },
    { id: 'win', text: 'つぎは、まけないよ', miya: 'つぎは、まけんよ' },
    { id: 'village', text: '村、見に来てね', miya: '村、見に来んね' },
  ] },
  { id: 'thanks', title: 'ありがとう・ごめんね', words: [
    { id: 'thanks', text: 'この前はありがとう', miya: 'この前はありがとね' },
    { id: 'thanks_play', text: 'あそんでくれてありがとう', miya: 'あそんでくれてありがとね' },
    { id: 'letter', text: '手紙、うれしかった', miya: '手紙、てげうれしかった' },
    { id: 'sorry', text: 'この前はごめんね' },
    { id: 'makeup', text: 'なかなおりしよう', miya: 'なかなおりしようや' },
    { id: 'fine', text: 'もう気にしてないよ', miya: 'もう気にしちょらんよ' },
  ] },
  { id: 'feel', title: 'きもち', words: [
    { id: 'fun', text: '楽しかった', miya: 'てげ楽しかった' },
    { id: 'miss', text: 'また会いたいな', miya: 'また会いたいっちゃわー' },
    { id: 'lonely', text: '会えなくて、さみしかった', miya: '会えんで、さみしかった' },
    { id: 'sad', text: 'この前のこと、ちょっとかなしかった' },
    { id: 'cheer', text: 'がんばってね', miya: 'がんばらんね' },
    { id: 'congrats', text: 'おめでとう' },
  ] },
  { id: 'shop', title: 'お店と村のこと', words: [
    { id: 'ate', text: '〇〇食べたよ', miya: '〇〇食べたじ', fill: 'menu' },
    { id: 'yum', text: '〇〇おいしかった', miya: '〇〇てげうまかった', fill: 'menu' },
    { id: 'try', text: '〇〇食べてみて', miya: '〇〇食べてみらんね', fill: 'menu' },
    { id: 'eat_with', text: 'いっしょに〇〇食べよう', miya: 'いっしょに〇〇食べようや', fill: 'menu' },
    { id: 'caught', text: '〇〇つれたよ', miya: '〇〇つれたっちゃが', fill: 'fish' },
    { id: 'lara', text: 'LaRaがへんなこと言ってた', miya: 'LaRaがへんなこと言いよった' },
  ] },
  { id: 'reply', title: 'へんじ', words: [
    { id: 'ok', text: 'うん、いいよ', miya: 'いっちゃが' },
    { id: 'good', text: 'いいね', miya: 'てげいいね' },
    { id: 'same', text: 'おなじだね', miya: 'おなじやね' },
    { id: 'metoo', text: 'こちらこそ' },
    { id: 'ask', text: 'おうちの人に聞いてみるね', miya: 'おうちの人に聞いてみるわ' },
    { id: 'cannot', text: '今日はできないんだ、ごめんね', miya: '今日はできんとよ、ごめんね' },
  ] },
  { id: 'miya', title: '宮崎のことば', words: [
    { id: 'jaga', text: 'じゃがじゃが', means: 'そうそう！' },
    { id: 'makochi', text: 'まこち？', means: 'ほんとう？' },
    { id: 'hittama', text: 'ひったまがった', means: 'すごくびっくりした' },
    { id: 'tegetege', text: 'てげてげでいっちゃが', means: 'のんびりでいいよ' },
    { id: 'tenyawan', text: 'てにゃわん', means: 'もう、しかたないなあ' },
    { id: 'katete', text: 'かてて', means: 'なかまに入れて' },
    { id: 'kocchi', text: 'こっちこんね', means: 'こっちにおいで' },
    { id: 'nanshi', text: 'なんしよっと？', means: '何してるの？' },
    { id: 'donge', text: 'どんげしたと？', means: 'どうしたの？' },
    { id: 'ookin', text: 'おおきん', means: 'ありがとう' },
    { id: 'yodaki', text: 'しゅくだい、よだきい', means: 'しゅくだい、めんどうくさい' },
    { id: 'hindare', text: 'あそびすぎて、ひんだれた', means: 'あそびすぎて、すごくつかれた' },
  ] },
]

const BY_ID = new Map(WORD_DRAWERS.flatMap((d) => d.words).map((w) => [w.id, w]))
export const wordById = (id: string): FriendWord | undefined => BY_ID.get(id)

/** その月に選べる言葉（その時期だけの言葉は、その月だけ） */
export const wordsNow = (d: WordDrawer, month: number): FriendWord[] => d.words.filter((w) => !w.months || w.months.includes(month))

/** 伝言: 言葉の番号（〇〇 に入るものがあれば `番号:入るものの番号`）と、宮崎弁で出すか、絵の番号（付けたときだけ） */
export type FriendNote = { w: string[]; m: boolean; s?: string }
const ENTRY = /^[a-z0-9_]{1,24}(:[a-z0-9_-]{1,40})?$/

/** 言葉の番号と、〇〇 に入るものの番号に分ける */
export const splitEntry = (e: string): { id: string; fill: string | null } => { const i = e.indexOf(':'); return i < 0 ? { id: e, fill: null } : { id: e.slice(0, i), fill: e.slice(i + 1) } }
export const entryOf = (id: string, fill: string | null) => (fill ? `${id}:${fill}` : id)

/** サーバーから届いた伝言を、画面で使う形に。形のちがうもの・知っている言葉も絵も 1 つも無いものは、null（出さない） */
export function noteOf(v: unknown): FriendNote | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (!Array.isArray(o.w)) return null
  const w = (o.w as unknown[]).filter((e): e is string => typeof e === 'string' && ENTRY.test(e) && BY_ID.has(splitEntry(e).id)).slice(0, NOTE_MAX_WORDS)
  const s = typeof o.s === 'string' && stampById(o.s) ? o.s : undefined
  if (w.length === 0 && s === undefined) return null
  return { w, m: o.m === true, ...(s === undefined ? {} : { s }) }
}

/** 〇〇 に入るものの名前を、番号からさがす（メニューは、お店のメニューから。魚は、つり図鑑から）。見つからなければ null */
export type FillNames = (kind: FillKind, id: string) => string | null
/** 名前が見つからないとき（メニューから消えた・知らない番号）の言い方 */
const FILL_FALLBACK: Record<FillKind, string> = { menu: 'あれ', fish: 'さかな' }

export type NoteLine = { text: string; means?: string }
/** 言葉 1 つを、読める文に */
export function lineOf(entry: string, miya: boolean, names: FillNames): NoteLine | null {
  const { id, fill } = splitEntry(entry)
  const w = BY_ID.get(id)
  if (!w) return null
  const base = miya && w.miya ? w.miya : w.text
  const text = w.fill ? base.replace('〇〇', (fill && names(w.fill, fill)) || FILL_FALLBACK[w.fill]) : base
  return w.means ? { text, means: w.means } : { text }
}
/** 伝言を、読める文に（1 行に 1 つ） */
export const linesOf = (n: FriendNote, names: FillNames): NoteLine[] => n.w.map((e) => lineOf(e, n.m, names)).filter((l): l is NoteLine => l !== null)
