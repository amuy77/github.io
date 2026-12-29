/**
 * 貝がらの音あそび。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - 浜辺の、流木の台に、大きさのちがう貝がらが 8 つ（ドレミファソラシド）。たたくと鳴る。**たたいた順に音がならんで**、歌になる（MAX こまで）
 * - **リズムのうまい・へたは無い**。どんなにゆっくりたたいても、聞くときは、そろった拍で鳴る。あけたいところには「やすみ」を入れる
 * - つぎに、おどり（DANCES。おどりごとに、いっしょに鳴る音がちがう）と、はやさ（SPEEDS）をえらぶ。えらぶたびに、LaRa がその歌でおどって見せる
 * - 正解も点数も、時間の決まりも無い。伴奏が、どの音にも合う和音をさがすので、でたらめにたたいても、ちゃんと歌に聞こえる
 * - 名前は、LaRa がつける（おどり + 音の形から思いついたもの）。ならべ方しだいで「ひみつの歌」（SECRETS）も見つかる
 *   知っているふしは、**だれでもつかえる、古い歌だけ**（きらきら星・メリーさんのひつじ・ロンドン橋・ドイツの古い歌・ジングルベル・歓喜の歌）。
 *   作った人の権利がのこっている歌（チューリップ など）は入れない。歌詞も出さない
 * - **作った歌は、島にのこる**: LaRa が、散歩のとちゅうで貝がらをたたいて、いちばんあたらしい歌でおどる。ぜんぶ、歌図かんから、いつでも聞ける
 * - 貝がらは 1 日 PAID 回まで。はじめての「ひみつの歌」は、いつでも少し多い
 * 記録はこの端末に覚える（サーバーにも。play/playBook.ts の tunes）。
 * 音は sound/engine.ts（kai・tune・fin）、3D は shop3d/tunePieces.ts と shopScene.ts（setTunesOn・playTune）、進め方は useTunes.ts、画面は TunesUI.tsx、絵は TunesArt.tsx
 */
import { NEW_BONUS } from './shells'
import type { TuneSound } from './sound/engine'

// ---------- 音 ----------
/** 貝がらの名前（左から）と、いちばん低いドからの半音 */
export const TONES = ['ド', 'レ', 'ミ', 'ファ', 'ソ', 'ラ', 'シ', 'ド'] as const
export const SEMI = [0, 2, 4, 5, 7, 9, 11, 12] as const
/** 貝がらの色（3D も絵も同じ。低い音の、赤 → 高い音の、もも色） */
export const TINTS = ['#e8705a', '#ee9a4d', '#e9bb3f', '#7fb35f', '#46a895', '#4f93c6', '#8b7cc8', '#dc7fa8'] as const
/** 1 つの歌の、音とやすみの数の上限 */
export const MAX = 16
/** 歌の書き方: 貝がらの番号（0〜7）と、やすみ（-）を、鳴る順に */
export type Score = string
export const REST = '-'
export const isNote = (c: string) => c >= '0' && c <= '7'
const notesOf = (s: Score) => s.replace(/-/g, '')
/** 音を 1 つ足す（null = やすみ。はじめには入らない）。いっぱいなら 'full' */
export function addTone(s: Score, n: number | null): Score | 'full' {
  if (n === null && !s) return s
  return s.length >= MAX ? 'full' : s + (n === null ? REST : String(n))
}
/** 読み上げの言葉（「ド レ やすみ」） */
export const sayScore = (s: Score) => [...s].map((c, i) => (c === REST ? 'やすみ' : c === '7' && s.length > 1 ? '高いド' : TONES[Number(c)] ?? '') + (i < s.length - 1 ? ' ' : '')).join('')

/** 音のエンジンにわたす形（sound/engine.ts の { kind: 'tune' }） */
export const soundOf = (t: Tune, soft = false): TuneSound => ({ notes: [...t.s].map((c) => (c === REST ? null : SEMI[Number(c)])), sec: secOf(t.v), chords: chordsOf(t.s), with: WITH[t.d], soft })

export type DanceId = 'pyon' | 'kuru' | 'yura' | 'furi'
/** おどり。with: いっしょに鳴る音 / c: 覚えておくときの 1 文字（変えない） */
export const DANCES: readonly { id: DanceId; name: string; with: string; c: string }[] = [
  { id: 'pyon', name: 'ぴょんぴょん', with: 'たいこ', c: 'p' },
  { id: 'kuru', name: 'くるくる', with: 'すず', c: 'k' },
  { id: 'yura', name: 'ゆらゆら', with: 'なみの音', c: 'y' },
  { id: 'furi', name: 'ふりふり', with: '手びょうし', c: 'f' },
]
/** はやさと、音 1 つの長さ（秒） */
export const SPEEDS: readonly { name: string; sec: number }[] = [{ name: 'ゆっくり', sec: 0.44 }, { name: 'ふつう', sec: 0.31 }, { name: 'はやい', sec: 0.22 }]
const WITH: Record<DanceId, TuneSound['with']> = { pyon: 'drum', kuru: 'bell', yura: 'wave', furi: 'clap' }
export interface Tune { s: Score; d: DanceId; v: number }
export const secOf = (v: number) => SPEEDS[v]?.sec ?? SPEEDS[1].sec
/** 歌の長さ（秒。さいごの音がのびるぶんも） */
export const tuneSeconds = (t: Pick<Tune, 's' | 'v'>) => t.s.length * secOf(t.v) + 0.7
/** 伴奏の和音を変える間かく（音の数） */
export const BAR = 4
/** 伴奏の和音（engine.ts の UKE_CHORDS の番号）と、その中の音（貝がらの番号） */
const CHORDS: readonly (readonly number[])[] = [[0, 2, 4, 7], [5, 0, 2, 7], [3, 5, 0, 7], [4, 6, 1]]
/** BAR こごとの和音: その間の音が、いちばん多く入っているもの。同じなら、ド → ファ → ソ → ラ の順に、すなおなほう。さいごは、ドで終われるなら、ドに */
export function chordsOf(s: Score): number[] {
  const out: number[] = []
  for (let i = 0; i < s.length; i += BAR) {
    const part = notesOf(s.slice(i, i + BAR)), end = i + BAR >= s.length
    if (!part) { out.push(out[out.length - 1] ?? 0); continue }
    const fit = (k: number) => [...part].reduce((n, c, j) => n + (CHORDS[k].includes(Number(c)) ? (j ? 1 : 1.6) : 0), 0) + (end && k === 0 ? 0.7 : 0)
    out.push([0, 2, 3, 1].reduce((best, k) => (fit(k) > fit(best) + 0.01 ? k : best), 0))
  }
  return out
}

// ---------- ひみつの歌 ----------
export type SecretId = 'hoshi' | 'hitsuji' | 'hashi' | 'kero' | 'chou' | 'suzu' | 'yorokobi' | 'kinobori' | 'taki' | 'yamabiko' | 'kagami' | 'nebosuke' | 'knock' | 'nakayoshi' | 'oshikura'
export interface Secret {
  id: SecretId
  name: string
  /** 図かんに出す手がかり */
  clue: string
  /** 見つけたときの、LaRa のひとこと（22 文字まで） */
  line: string
  /** 図かんの絵 */
  art: Score
  /** 覚えておくときの 1 文字（変えない） */
  c: string
  /** よく当てはまるもの: 見つけたあとは、ふつうの歌（いつもの名前）に */
  once?: true
  is: (s: Score, notes: string) => boolean
}
const has = (tune: string) => (_: Score, notes: string) => notes.includes(tune)
const kinds = (notes: string) => new Set(notes).size
/** 並びは図かんの順。いくつかに当てはまるときも、この順（まだ見つけていないものが先） */
export const SECRETS: readonly Secret[] = [
  { id: 'hoshi', name: 'お星さまの歌', clue: 'ドドソソ ララソ', line: 'お星さま、聞こえたかなぁ', art: '0044554', c: 'h', is: has('0044554') },
  { id: 'hitsuji', name: 'ひつじの歌', clue: 'ミレドレ ミミミ', line: 'もこもこ〜。ついてきちゃった', art: '2101222', c: 'i', is: has('2101222') },
  { id: 'hashi', name: 'はしの歌', clue: 'ソラソファ ミファソ', line: 'わたるね〜。…おちないでね', art: '4543234', c: 'a', is: has('4543234') },
  { id: 'kero', name: 'けろけろの歌', clue: 'ドレミファ ミレド', line: 'けろけろ。…雨、ふるかなぁ', art: '0123210', c: 'k', is: has('0123210') },
  { id: 'chou', name: 'ちょうちょの歌', clue: 'ソミミ ファレレ', line: 'お花の上に、とまったねぇ', art: '422-311', c: 'c', is: has('422311') },
  { id: 'suzu', name: 'すずの歌', clue: 'ミミミ ミミミ ミソドレミ', line: 'しゃんしゃん。…何くれるの？', art: '222-222-24012', c: 's', is: has('22222224012') },
  { id: 'yorokobi', name: 'よろこびの歌', clue: 'ミミファソ ソファミレ', line: 'なんか、ばんざいしたくなった', art: '22344321', c: 'y', is: has('22344321') },
  { id: 'kinobori', name: '木のぼりの歌', clue: '下から上まで、じゅんばんに', line: 'てっぺん、ついたぁ。…こわい', art: '01234567', c: 'n', is: has('01234567') },
  { id: 'taki', name: 'たきの歌', clue: '上から下まで、じゅんばんに', line: 'ざぶ〜ん。びしょぬれだぁ', art: '76543210', c: 't', is: has('76543210') },
  { id: 'yamabiko', name: 'やまびこの歌', clue: '「ドミソ ドミソ」みたいに、2 回つづけて', line: 'やっほ〜。…だれか、まねした', art: '024-024-', c: 'b', is: (_, n) => n.length >= 6 && n.length % 2 === 0 && n.slice(0, n.length / 2) === n.slice(n.length / 2) && kinds(n) >= 2 },
  { id: 'kagami', name: 'かがみの歌', clue: '前から鳴らしても、後ろから鳴らしても同じ', line: 'あれ？さっきも、ここ通ったよ', art: '0246420', c: 'g', is: (_, n) => n.length >= 5 && kinds(n) >= 3 && n === [...n].reverse().join('') },
  { id: 'nebosuke', name: 'ねぼすけの歌', clue: 'やすみのほうが、音より多い', line: 'すう…。あ、おわってた？', art: '2--1--0-', c: 'z', is: (s, n) => s.length - n.length >= 4 && s.length - n.length > n.length },
  { id: 'knock', name: 'ノックの歌', clue: 'ひとつの貝だけを、4 回から', line: 'は〜い。どちらさまですかぁ', art: '333-333', c: 'o', is: (_, n) => n.length >= 4 && kinds(n) === 1 },
  { id: 'nakayoshi', name: 'なかよしの歌', clue: '8 つの貝を、ぜんぶたたく', line: 'みんな、いるねぇ。よかった', art: '0213546576', c: 'm', once: true, is: (_, n) => kinds(n) === 8 },
  { id: 'oshikura', name: 'おしくらまんじゅうの歌', clue: `やすみなしで、${MAX} こぜんぶ`, line: 'ぎゅうぎゅう。…ぬけないよ〜', art: '2435243546354657', c: 'u', once: true, is: (_, n) => n.length === MAX },
]
export const secretById = (id: string) => SECRETS.find((s) => s.id === id)
/** ひみつの歌か。いくつかに当てはまるときは、まだ見つけていないものを先に */
export function secretOf(b: Pick<TuneBook, 'got'>, s: Score): Secret | null {
  const n = notesOf(s), hit = SECRETS.filter((x) => x.is(s, n) && !(x.once && b.got[x.id]))
  return hit.find((x) => !b.got[x.id]) ?? hit[0] ?? null
}

// ---------- 名前 ----------
/** 音の形: のぼる・おりる・とびはねる・高い・低い・ゆれる */
export type Shape = 'up' | 'down' | 'jump' | 'high' | 'low' | 'wave'
export function shapeOf(s: Score): Shape {
  const n = [...notesOf(s)].map(Number), step = n.slice(1).map((x, i) => x - n[i]), all = n.length ? n[n.length - 1] - n[0] : 0
  const ups = step.filter((x) => x > 0).length, downs = step.filter((x) => x < 0).length, leaps = step.filter((x) => Math.abs(x) >= 4).length, avg = n.reduce((a, b) => a + b, 0) / Math.max(1, n.length)
  if (leaps >= 2 && leaps * 3 >= step.length) return 'jump'
  if (all >= 3 && ups > downs) return 'up'
  if (all <= -3 && downs > ups) return 'down'
  return avg >= 4.6 ? 'high' : avg <= 2 ? 'low' : 'wave'
}
/** LaRa が思いつく言葉。line: そのときのひとこと（22 文字まで） */
export interface Thing { id: string; name: string; like: Shape; line: string; /** 覚えておくときの 1 文字（変えない） */ c: string }
export const THINGS: readonly Thing[] = [
  { id: 'takenoko', name: 'たけのこ', like: 'up', line: 'のびた〜。…かくれちゃった', c: 'a' },
  { id: 'fusen', name: 'ふうせん', like: 'up', line: 'どこまで行くの〜。まって〜', c: 'b' },
  { id: 'roketto', name: 'ロケット', like: 'up', line: 'しゅ〜。…あ、のりわすれた', c: 'c' },
  { id: 'suberidai', name: 'すべり台', like: 'down', line: 'つるん。もう一回、すべろ〜', c: 'd' },
  { id: 'donguri', name: 'どんぐり', like: 'down', line: 'ころころ。どこ行くの〜？', c: 'e' },
  { id: 'shizuku', name: 'しずく', like: 'down', line: 'ぽたん。…あ、頭にあたった', c: 'f' },
  { id: 'batta', name: 'バッタ', like: 'jump', line: 'ぴょん。…ララ、まけたかも', c: 'g' },
  { id: 'popcorn', name: 'ポップコーン', like: 'jump', line: 'ぽんぽん。ひとつ、口に入った', c: 'h' },
  { id: 'shakkuri', name: 'しゃっくり', like: 'jump', line: 'ひっく。…うつっちゃった', c: 'i' },
  { id: 'kotori', name: '小鳥', like: 'high', line: 'ちゅんちゅん。あ、へんじした', c: 'j' },
  { id: 'yakan', name: 'やかん', like: 'high', line: 'ぴ〜。お茶に、しよっかぁ', c: 'k' },
  { id: 'suzumushi', name: 'すず虫', like: 'high', line: 'り〜ん。草のにおい、するねぇ', c: 'l' },
  { id: 'kujira', name: 'くじら', like: 'low', line: 'おっきいねぇ。…のっていい？', c: 'm' },
  { id: 'ibiki', name: 'いびき', like: 'low', line: 'ぐう…。あ、ねてないよ〜', c: 'n' },
  { id: 'zou', name: 'ゾウ', like: 'low', line: 'どしん。足、ふまないでね〜', c: 'o' },
  { id: 'sanpo', name: 'おさんぽ', like: 'wave', line: 'てくてく。道、まがっちゃお', c: 'p' },
  { id: 'akubi', name: 'あくび', like: 'wave', line: 'ふわぁ…。なんか、ねむい〜', c: 'q' },
  { id: 'kamome', name: 'かもめ', like: 'wave', line: 'すい〜。ララも、とべそう', c: 'r' },
]
/** 名前の覚え方: LaRa が思いついた言葉の 1 文字か、ひみつの歌（「*h」） */
export type NameCode = string
const NAME = /^\*?[a-z]$/
/** 歌の名前。この版が知らない言葉なら、おどりの名前だけ */
export function tuneName({ w, d }: Pick<TuneRow, 'w' | 'd'>): string {
  if (w[0] === '*') return SECRETS.find((s) => s.c === w[1])?.name ?? 'ひみつの歌'
  return `${DANCES.find((x) => x.id === d)?.name ?? ''}${THINGS.find((x) => x.c === w)?.name ?? ''}の歌`
}
/** 夜、LaRa が寝ているときに「できた！」（起こさない） */
export const ASLEEP = { key: 'tunes.asleep', line: 'むにゃ…。いい歌〜…' }

// ---------- 帳面 ----------
/** 作った歌 1 つ。id は作った順（あとのほうが大きい） */
export interface TuneRow extends Tune { id: string; day: string; w: NameCode }
export interface TuneBook {
  /** さいごに作った日と、その日に作った数（貝がらがもらえるのは PAID 回まで） */
  day: string | null
  n: number
  /** 作った歌（古い順） */
  list: readonly TuneRow[]
  /** ひみつの歌 → 作った回数と、はじめての日 */
  got: Record<string, { n: number; first: string }>
}
export const EMPTY_TUNES: TuneBook = { day: null, n: 0, list: [], got: {} }
/** しまっておける数 */
export const KEEP = 60
/** 1 日に貝がらがもらえる回数と、1 回の貝がら */
export const PAID = 3, TUNE_SHELLS = 3
const newId = (now: number, r: () => number = Math.random) => now.toString(36).padStart(9, '0') + Math.floor(r() * 1296).toString(36).padStart(2, '0')

export interface Finished { book: TuneBook; row: TuneRow; secret: Secret | null; isNew: boolean; shells: number; remark: { key: string; line: string } }
/** できた！（音が無ければ null）。さいごの「やすみ」は、とる */
export function finish(b: TuneBook, day: string, t: Tune, now = Date.now(), r: () => number = Math.random): Finished | null {
  const s = t.s.replace(/-+$/, '')
  if (!notesOf(s)) return null
  // 「やすみのほうが多い」は、さいごのやすみも数えて見る（作った人には、そう見えているので）
  const secret = secretOf(b, t.s), had = secret ? b.got[secret.id] : undefined, isNew = !!secret && !had, n = b.day === day ? b.n : 0
  const like = shapeOf(s), pool = THINGS.filter((x) => x.like === like), thing = pool[Math.min(pool.length - 1, Math.floor(r() * pool.length))]
  // スマホの時計がずれていても、いまある中でいちばんあたらしくなるように
  const last = parseInt(b.list[b.list.length - 1]?.id.slice(0, 9) ?? '0', 36) || 0
  const row: TuneRow = { id: newId(Math.max(now, last + 1)), day, s, d: t.d, v: t.v, w: secret ? `*${secret.c}` : thing.c }
  return {
    book: {
      day, n: n + 1, list: [...b.list, row].slice(-KEEP),
      got: secret ? { ...b.got, [secret.id]: { n: (had?.n ?? 0) + 1, first: had?.first || day } } : b.got,
    },
    row, secret, isNew, shells: (n < PAID ? TUNE_SHELLS : 0) + (isNew ? NEW_BONUS : 0),
    remark: secret ? { key: `tunes.${secret.id}`, line: secret.line } : { key: `tunes.as.${thing.id}`, line: thing.line },
  }
}
/** 図かん: 見つけたことのある、ひみつの歌の数 */
export const tunesCount = (b: TuneBook) => ({ got: SECRETS.filter((s) => b.got[s.id]).length, all: SECRETS.length })

// ---------- 端末に覚える ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/, SCORE = new RegExp(`^[0-7](?:[0-7-]{0,${MAX - 2}}[0-7])?$`), ID = /^[0-9a-z]{6,20}$/
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : 0)
const str = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : null)
/** 歌の列を整える: こわれたものと、同じものを外し、作った順に、KEEP こまで */
export function tidyRows(rows: unknown): TuneRow[] {
  const seen = new Map<string, TuneRow>()
  for (const x of Array.isArray(rows) ? rows : []) {
    const o = obj(x), id = str(o.id, ID), day = str(o.day, DAY), s = str(o.s, SCORE), w = str(o.w, NAME), d = DANCES.find((y) => y.id === o.d)?.id, v = o.v
    if (id === null || day === null || s === null || w === null || !d || typeof v !== 'number' || !SPEEDS[v]) continue
    if (!seen.has(id)) seen.set(id, { id, day, s, d, v, w })
  }
  return [...seen.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).slice(-KEEP)
}
export function readTunes(key: string): TuneBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}')), day = str(v.day, DAY)
    const got = Object.entries(obj(v.got)).flatMap(([k, g]): [string, { n: number; first: string }][] => {
      const { n, first } = obj(g)
      return num(n) ? [[k, { n: num(n), first: str(first, DAY) ?? '' }]] : []
    })
    return { day, n: day ? num(v.n) : 0, list: tidyRows(v.list), got: Object.fromEntries(got) }
  } catch { return EMPTY_TUNES }
}
export function writeTunes(key: string, b: TuneBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-tunes'))
}
