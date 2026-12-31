/**
 * ころころコース。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - 東の浜べの、たて長の板に、しかけ（PIECES）を 5 段ならべて、上から玉（BALLS）をころがす。通るたびに、木きんやかねが鳴る
 * - **しっぱいが無い**。どうならべても、玉はかならず下までとどく（通り道は rollPath.ts）。時間の決まり・点数も無い
 * - ころがっている間に、つぎの玉を、いくつでも（MAX_BALLS まで）足せる
 * - 名前は、LaRa がつける（玉 + いちばん多いしかけ）。ならべ方しだいで「ひみつのコース」（SECRETS）も見つかる
 * - **作ったコースは、島にのこる**: 浜べの板は、いちばんあたらしいコースのまま。LaRa が、散歩のとちゅうで玉をころがす
 * - 貝がらは 1 日 PAID 回まで。はじめての「ひみつのコース」は、いつでも少し多い
 * 記録はこの端末に覚える（サーバーにも。play/playBook.ts の rolls）。
 * 3D は shop3d/rollPieces.ts と shopScene.ts（setRollsOn・rollGo）、進め方は useRolls.ts、画面は RollsUI.tsx、絵は RollsArt.tsx
 */
import { NEW_BONUS } from './shells'
import { RUNS } from './rollPath'

export type PieceId = 'saka' | 'nami' | 'kaidan' | 'kururi' | 'jump' | 'suisha' | 'kane' | 'tonneru'
export interface Piece {
  id: PieceId
  name: string
  /** 覚えておくときの 1 文字（変えない） */
  c: string
  /** コースの名前につく言葉 */
  adj: string
  /** いちばん多いときの、LaRa のひとこと（22 文字まで） */
  line: string
}
export const PIECES: readonly Piece[] = [
  { id: 'saka', name: 'さか', c: 's', adj: 'すいすい', line: 'すい〜。…もう、下にいる' },
  { id: 'nami', name: 'なみ', c: 'n', adj: 'ゆらゆら', line: 'ちょっと、よっちゃった〜' },
  { id: 'kaidan', name: '木きん', c: 'k', adj: 'ぽろろん', line: 'いま、なんの歌だったの？' },
  { id: 'kururi', name: 'くるりん', c: 'r', adj: 'くるりん', line: '目が、まだまわってる〜' },
  { id: 'jump', name: 'ジャンプ', c: 'j', adj: 'ぴょーん', line: 'とんだ！…ララは、見てた' },
  { id: 'suisha', name: '水車', c: 'w', adj: 'ざぶざぶ', line: 'のせてもらってる〜。いいな' },
  { id: 'kane', name: 'かね', c: 'b', adj: 'ちりりん', line: 'ちりん、だって。は〜い' },
  { id: 'tonneru', name: 'トンネル', c: 't', adj: 'かくれんぼ', line: '中で、なにしてたの〜？' },
]
export type BallId = 'donguri' | 'ki' | 'garasu' | 'hyuga' | 'shima' | 'yuki'
export interface Ball { id: BallId; name: string; c: string }
/** 並びは、トンネルを通ったときに、かわる順 */
export const BALLS: readonly Ball[] = [
  { id: 'donguri', name: 'どんぐり', c: 'd' }, { id: 'ki', name: '木の玉', c: 'k' }, { id: 'garasu', name: 'ビー玉', c: 'g' },
  { id: 'hyuga', name: '日向夏', c: 'h' }, { id: 'shima', name: 'ボール', c: 's' }, { id: 'yuki', name: '雪玉', c: 'y' },
]
export interface Course { ball: BallId; rows: readonly PieceId[] }
export const pieceById = (id: PieceId): Piece => PIECES.find((p) => p.id === id)!
export const ballById = (id: BallId): Ball => BALLS.find((b) => b.id === id)!
/** トンネルを n 回通ったあとの玉（中で、べつの玉にかわって出てくる） */
export const ballAfter = (id: BallId, n: number): BallId => BALLS[(BALLS.findIndex((b) => b.id === id) + n) % BALLS.length].id

/** 覚えておく形: 玉 1 文字 + しかけ 5 文字（上から） */
export type CourseCode = string
export const encode = (c: Course): CourseCode => ballById(c.ball).c + c.rows.map((r) => pieceById(r).c).join('')
export function decode(s: CourseCode): Course | null {
  const ball = BALLS.find((b) => b.c === s[0]), rows = [...s.slice(1)].map((c) => PIECES.find((p) => p.c === c)?.id)
  return ball && rows.length === RUNS && rows.every(Boolean) ? { ball: ball.id, rows: rows as PieceId[] } : null
}
/** はじめに、板についているコース */
export const FIRST_COURSE: Course = { ball: 'donguri', rows: ['saka', 'kaidan', 'saka', 'jump', 'kane'] }
export const setRow = (c: Course, i: number, p: PieceId): Course => ({ ...c, rows: c.rows.map((x, j) => (j === i ? p : x)) })
/** つぎのしかけ（3D の板をちょんとさわると、ひとつずつかわる） */
export const nextPiece = (p: PieceId): PieceId => PIECES[(PIECES.findIndex((x) => x.id === p) + 1) % PIECES.length].id
/** おまかせ。いまのとは、かならずちがう */
export function randomCourse(now: Course, r: () => number = Math.random): Course {
  const any = <T>(a: readonly T[]) => a[Math.min(a.length - 1, Math.floor(r() * a.length))]
  for (let i = 0; i < 20; i++) { const c: Course = { ball: any(BALLS).id, rows: Array.from({ length: RUNS }, () => any(PIECES).id) }; if (encode(c) !== encode(now)) return c }
  return setRow(now, 0, nextPiece(now.rows[0]))
}

// ---------- ひみつのコース ----------
export type SecretId = 'mokkin' | 'mawaru' | 'kaeru' | 'makkura' | 'umi' | 'mikan' | 'risu' | 'matsuri' | 'yukidaruma' | 'kawari' | 'kagami' | 'yokubari'
export interface Secret {
  id: SecretId
  name: string
  /** 図かんの手がかり */
  hint: string
  /** 図かんの絵（ひとつの例） */
  sample: Course
  line: string
  is: (c: Course) => boolean
}
const count = (c: Course, p: PieceId) => c.rows.filter((x) => x === p).length
const kinds = (c: Course) => new Set(c.rows).size
const all = (p: PieceId) => (c: Course) => count(c, p) === RUNS
const five = (p: PieceId, ball: BallId): Course => ({ ball, rows: Array.from({ length: RUNS }, () => p) })
/** 上から順に見て、はじめに合ったもの */
export const SECRETS: readonly Secret[] = [
  { id: 'mokkin', name: '木きんの、大えんそう', hint: 'ぜんぶ、木きん', sample: five('kaidan', 'ki'), line: 'ぱちぱち〜。もう一回！', is: all('kaidan') },
  { id: 'mawaru', name: '目がまわるコース', hint: 'ぜんぶ、くるりん', sample: five('kururi', 'garasu'), line: 'ララも、まわっちゃった〜', is: all('kururi') },
  { id: 'kaeru', name: 'カエルのコース', hint: 'ぜんぶ、ジャンプ', sample: five('jump', 'shima'), line: 'ぴょん、ぴょん…けろっ', is: all('jump') },
  { id: 'makkura', name: 'まっくらコース', hint: 'ぜんぶ、トンネル', sample: five('tonneru', 'donguri'), line: 'いないいない…まだ、いない', is: all('tonneru') },
  { id: 'umi', name: '海のコース', hint: 'しましまの玉と、なみが 3 つ', sample: { ball: 'shima', rows: ['nami', 'saka', 'nami', 'suisha', 'nami'] }, line: 'ざぶ〜ん。ぬれてない？', is: (c) => c.ball === 'shima' && count(c, 'nami') >= 3 },
  { id: 'mikan', name: 'みかん山のコース', hint: '黄色い玉と、さかが 3 つ', sample: { ball: 'hyuga', rows: ['saka', 'nami', 'saka', 'kane', 'saka'] }, line: 'ころころ…。はい、おやつ〜', is: (c) => c.ball === 'hyuga' && count(c, 'saka') >= 3 },
  { id: 'risu', name: 'リスのコース', hint: 'どんぐりが、はじめとさいごに、トンネルへ', sample: { ball: 'donguri', rows: ['tonneru', 'jump', 'saka', 'nami', 'tonneru'] }, line: 'どんぐり、どこにかくしたの', is: (c) => c.ball === 'donguri' && c.rows[0] === 'tonneru' && c.rows[RUNS - 1] === 'tonneru' },
  { id: 'yukidaruma', name: '雪だるまのコース', hint: '雪玉と、くるりんが 3 つ', sample: { ball: 'yuki', rows: ['kururi', 'saka', 'kururi', 'saka', 'kururi'] }, line: 'だるまさんに、なれたかな〜', is: (c) => c.ball === 'yuki' && count(c, 'kururi') >= 3 },
  { id: 'matsuri', name: 'おまつりのコース', hint: 'かねが 3 つと、木きんが 2 つ', sample: { ball: 'ki', rows: ['kane', 'kaidan', 'kane', 'kaidan', 'kane'] }, line: 'わっしょい。なんのまつり？', is: (c) => count(c, 'kane') === 3 && count(c, 'kaidan') === 2 },
  { id: 'kawari', name: 'かわりばんこのコース', hint: '2 しゅるいを、かわりばんこに', sample: { ball: 'garasu', rows: ['jump', 'suisha', 'jump', 'suisha', 'jump'] }, line: 'こっち、あっち、こっち…？', is: ({ rows: r }) => r[0] !== r[1] && r[0] === r[2] && r[2] === r[4] && r[1] === r[3] },
  { id: 'kagami', name: 'かがみのコース', hint: '上から見ても、下から見ても、同じならび', sample: { ball: 'garasu', rows: ['nami', 'kane', 'kururi', 'kane', 'nami'] }, line: 'さかさまから見ても、おなじ〜', is: (c) => kinds(c) > 1 && c.rows.every((x, i) => x === c.rows[RUNS - 1 - i]) },
  { id: 'yokubari', name: 'よくばりコース', hint: 'ひとつも、同じしかけが無い', sample: { ball: 'hyuga', rows: ['kaidan', 'kururi', 'jump', 'suisha', 'kane'] }, line: 'ぜんぶのせ！おなかいっぱい', is: (c) => kinds(c) === RUNS },
]
export const secretOf = (c: Course): Secret | null => SECRETS.find((s) => s.is(c)) ?? null
export const secretById = (id: string): Secret | undefined => SECRETS.find((s) => s.id === id)
/** いちばん多いしかけ（同じ数なら、上にあるほう） */
export const mostOf = (c: Course): Piece => pieceById([...c.rows].sort((a, b) => count(c, b) - count(c, a) || c.rows.indexOf(a) - c.rows.indexOf(b))[0])
export function courseName(code: CourseCode): string {
  const c = decode(code)
  return c ? secretOf(c)?.name ?? `${ballById(c.ball).name}の、${mostOf(c).adj}コース` : 'ころころコース'
}

// ---------- 帳面 ----------
/** 作ったコース 1 つ。id は、ころがした順（あとのほうが大きい） */
export interface CourseRow { id: string; day: string; c: CourseCode }
type Seen = Record<string, { n: number; first: string }>
export interface RollBook {
  /** さいごに遊んだ日と、その日に作った数（貝がらがもらえるのは PAID 回まで） */
  day: string | null
  n: number
  /** 作ったコース（古い順）。同じコースは、1 つだけ（あたらしいほう） */
  list: readonly CourseRow[]
  /** ひみつのコース → ころがした回数と、はじめての日 */
  got: Seen
}
export const EMPTY_ROLLS: RollBook = { day: null, n: 0, list: [], got: {} }
/** しまっておける数 */
export const KEEP = 60
/** 1 日に貝がらがもらえる回数・1 回の貝がら */
export const PAID = 3, ROLL_SHELLS = 3
const newId = (now: number, r: () => number) => now.toString(36).padStart(9, '0') + Math.floor(r() * 1296).toString(36).padStart(2, '0')

export interface Rolled { book: RollBook; row: CourseRow; secret: Secret | null; isNew: boolean; shells: number }
/** ころがす！（ここで記録する。いっしょに足した玉は、数えない） */
export function roll(b: RollBook, day: string, c: Course, now = Date.now(), r: () => number = Math.random): Rolled {
  const secret = secretOf(c), isNew = !!secret && !b.got[secret.id], n = b.day === day ? b.n : 0
  // スマホの時計がずれていても、いまある中でいちばんあたらしくなるように
  const last = parseInt(b.list[b.list.length - 1]?.id.slice(0, 9) ?? '0', 36) || 0
  const row: CourseRow = { id: newId(Math.max(now, last + 1), r), day, c: encode(c) }
  return {
    book: { day, n: n + 1, list: tidyRows([...b.list, row]), got: secret ? { ...b.got, [secret.id]: { n: (b.got[secret.id]?.n ?? 0) + 1, first: b.got[secret.id]?.first || day } } : b.got },
    row, secret, isNew, shells: (n < PAID ? ROLL_SHELLS : 0) + (isNew ? NEW_BONUS : 0),
  }
}
/** ゴールしたときの、LaRa のひとこと: ひみつのコース → いちばん多いしかけ */
export function remarkOf(c: Course): { key: string; line: string } {
  const s = secretOf(c), p = mostOf(c)
  return s ? { key: `rolls.${s.id}`, line: s.line } : { key: `rolls.as.${p.id}`, line: p.line }
}
/** 夜、LaRa が寝ているとき（起こさない） */
export const ASLEEP = { key: 'rolls.asleep', line: 'むにゃ…。ころころ…' }
/** 浜べの板についているコース（いちばんあたらしいもの） */
export const courseOf = (b: RollBook): Course => decode(b.list[b.list.length - 1]?.c ?? '') ?? FIRST_COURSE
export const rollsCount = (b: RollBook) => ({ got: SECRETS.filter((s) => b.got[s.id]).length, all: SECRETS.length })

// ---------- 端末に覚える ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/, CODE = /^[a-z]{6}$/, ID = /^[0-9a-z]{6,20}$/
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : 0)
const str = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : null)
/** コースの列を整える: こわれたものを外し、同じコースは、あたらしいほうだけに。作った順に、KEEP こまで */
export function tidyRows(rows: unknown): CourseRow[] {
  const seen = new Map<string, CourseRow>()
  for (const x of Array.isArray(rows) ? rows : []) {
    const o = obj(x), id = str(o.id, ID), day = str(o.day, DAY), c = str(o.c, CODE)
    if (id === null || day === null || c === null) continue
    const was = seen.get(c)
    if (!was || was.id < id) seen.set(c, { id, day, c })
  }
  return [...seen.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).slice(-KEEP)
}
export function readRolls(key: string): RollBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}')), day = str(v.day, DAY)
    const got = Object.fromEntries(Object.entries(obj(v.got)).flatMap(([k, g]): [string, { n: number; first: string }][] => { const { n, first } = obj(g); return num(n) ? [[k, { n: num(n), first: str(first, DAY) ?? '' }]] : [] }))
    return { day, n: day ? num(v.n) : 0, list: tidyRows(v.list), got }
  } catch { return EMPTY_ROLLS }
}
export function writeRolls(key: string, b: RollBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-rolls'))
}
