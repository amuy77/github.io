/**
 * すなのお城づくり。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - 浜辺の、すなの台（横 COLS × 奥行き ROWS のます）に、すな（SANDS）をつんで、かざり（DECOS）をのせる
 * - ボタンを押すと、よさそうなところへひとつのる（押しつづけるだけでも、お城になる。spotFor）。ますをタップすると、そこにのる
 * - やね・山・かいだんは、いつもいちばん上。あとから下につんでも、やねごと高くなる。だから「のせられない」は、ほとんど無い
 * - **つくったお城は、浜辺にずっと立っている**（次の日も。雨や波でも、くずれない）。いつでも、つづきから作れる
 * - あたらしいお城を作りはじめても、前のお城はアルバムにのこる。アルバムから、また浜辺に立てられる
 * - **正解も失敗も、時間の決まりも無い**。「できた！」で LaRa が見にきて、ひとこと。「ひみつのお城」（SECRETS）が見つかることも
 * - 貝がらは、お城 1 つにつき 1 日 1 回、1 日 PAID こ分まで。はじめての「ひみつのお城」は、いつでも少し多い
 * 記録はこの端末に覚える（サーバーにも。play/playBook.ts の castle）。ひとつ置くたびに覚えるので、とちゅうでアプリを閉じても、のこる。
 * 3D は shop3d/castlePieces.ts と shopScene.ts（setCastle・setCastleOn・lookCastle）、進め方は useCastle.ts、画面は CastleUI.tsx、絵は CastleArt.tsx
 */
import { NEW_BONUS } from './shells'

export type BlockId = 'kabe' | 'tou' | 'mon'
export type CapId = 'yane' | 'yama' | 'kaidan'
export type SandId = BlockId | CapId | 'hori'
export type DecoId = 'hata' | 'akari' | 'kai' | 'hoshi' | 'kusa' | 'glass' | 'hana'
export type PieceId = SandId | DecoId
interface Piece<T> {
  id: T
  name: string
  /** できあがったときの、LaRa のひとこと（22 文字まで） */
  line: string
  /** 覚えておくときの 1 文字（変えない） */
  c: string
}
export const SANDS: readonly Piece<SandId>[] = [
  { id: 'kabe', name: 'かべ', line: 'かくれんぼに、ちょうどいいね', c: 'k' },
  { id: 'tou', name: 'とう', line: 'てっぺんから、何が見えるかなぁ', c: 't' },
  { id: 'mon', name: 'もん', line: 'おじゃましま〜す。…せまいね', c: 'm' },
  { id: 'yane', name: 'やね', line: 'とんがってる。ぼうしみたい〜', c: 'y' },
  { id: 'yama', name: 'まる山', line: 'おだんご？…すなだったぁ', c: 'a' },
  { id: 'kaidan', name: 'かいだん', line: 'とん、とん、とん。のぼれた〜', c: 's' },
  { id: 'hori', name: 'お水', line: '足、ちゃぷちゃぷしていい？', c: 'o' },
]
export const DECOS: readonly Piece<DecoId>[] = [
  { id: 'hata', name: 'はた', line: 'ぱたぱた。風とお話してるね', c: 'h' },
  { id: 'akari', name: 'あかり', line: '夜になったら、また見にこようね', c: 'i' },
  { id: 'kai', name: '貝がら', line: '貝がらのまど、いいねぇ', c: 'g' },
  { id: 'hoshi', name: 'ヒトデ', line: '星が、おとまりに来てるよ', c: 'e' },
  { id: 'kusa', name: '海そう', line: 'おにわだぁ。ころがりたいなぁ', c: 'l' },
  { id: 'glass', name: 'ガラス', line: 'きらきら。海のおとしものだねぇ', c: 'r' },
  { id: 'hana', name: 'お花', line: 'いいにおいの、お城だねぇ', c: 'w' },
]
export const sandById = (id: SandId) => SANDS.find((p) => p.id === id)!
export const decoById = (id: DecoId) => DECOS.find((p) => p.id === id)!
const PIECES: readonly Piece<PieceId>[] = [...SANDS, ...DECOS]
export const pieceById = (id: PieceId) => PIECES.find((p) => p.id === id)!
const isBlock = (id: PieceId): id is BlockId => id === 'kabe' || id === 'tou' || id === 'mon'
const isCap = (id: PieceId): id is CapId => id === 'yane' || id === 'yama' || id === 'kaidan'
export const isDeco = (id: PieceId): id is DecoId => DECOS.some((d) => d.id === id)

/** ますの数と、つめる高さ */
export const COLS = 5, ROWS = 4, HIGH = 3
/** ます 1 つ: 下からつんだすな・いちばん上の形・かざり。wet = お水のます（すなは無い。かざりは、うかべられる） */
export interface Cell { blocks: readonly BlockId[]; cap: CapId | null; deco: DecoId | null; wet: boolean }
/** お城。COLS × ROWS のます（奥の左から、手前の右へ）。何も無いますは null */
export type Castle = readonly (Cell | null)[]
export const EMPTY_CASTLE: Castle = Array(COLS * ROWS).fill(null)
const BARE: Cell = { blocks: [], cap: null, deco: null, wet: false }
/** つかった数（すな・お水・かざりを、ぜんぶ） */
export const countOf = (c: Castle) => c.reduce((n, x) => n + (x ? x.blocks.length + (x.cap ? 1 : 0) + (x.deco ? 1 : 0) + (x.wet ? 1 : 0) : 0), 0)
/** つんである高さ（やねは数えない） */
const tall = (x: Cell | null) => x?.blocks.length ?? 0

const swap = (c: Castle, i: number, x: Cell): Castle => c.map((y, j) => (j === i ? (x.blocks.length || x.cap || x.deco || x.wet ? x : null) : y))
/**
 * ます i にひとつ置く。すなは、やねとかざりの下に入る。やねとかざりは、前のものと入れかわる。
 * 置けないとき: 'high' もういちばん高い / 'dry' お水は、すなの上にはのらない / 'same' もう同じものがある
 */
export function put(c: Castle, id: PieceId, i: number): Castle | 'high' | 'dry' | 'same' {
  const x = c[i] ?? BARE
  if (isBlock(id)) return x.blocks.length >= HIGH ? 'high' : swap(c, i, { ...x, blocks: [...x.blocks, id], wet: false })
  if (isCap(id)) return x.cap === id ? 'same' : swap(c, i, { ...x, cap: id, wet: false })
  if (isDeco(id)) return x.deco === id ? 'same' : swap(c, i, { ...x, deco: id })
  return x.wet ? 'same' : x.blocks.length || x.cap ? 'dry' : swap(c, i, { ...x, wet: true })
}
/** シャベルで、ます i のいちばん上のひとつをとる（何も無ければ null） */
export function dig(c: Castle, i: number): Castle | null {
  const x = c[i]
  if (!x) return null
  if (x.deco) return swap(c, i, { ...x, deco: null })
  if (x.cap) return swap(c, i, { ...x, cap: null })
  if (x.blocks.length) return swap(c, i, { ...x, blocks: x.blocks.slice(0, -1) })
  return swap(c, i, { ...x, wet: false })
}

// ---------- ボタンで置くときの場所 ----------
/** ますの名前（A = 奥の左 … T = 手前の右）。まん中の列は C H M R */
const at = (ch: string) => ch.charCodeAt(0) - 65
const order = (s: string) => [...s].map(at)
const EVERY = order('MRHCLNQSBDGIPTFJKOAE')
/** つむ順（ます + いまの高さ）。とう = 前の角 → 奥の角 → まん中の高いとう。かべ = もんの左右 → まわり。もん = 手前のまん中 */
const BUILD: Record<BlockId, readonly [number, number][]> = {
  tou: [...'KOAEHHHKOAEKOAE'].map((ch, i, all) => [at(ch), all.slice(0, i).filter((x) => x === ch).length]),
  kabe: [...'LNBDCFJHLNBDCFJH'].map((ch, i) => [at(ch), i < 8 ? 0 : 1]),
  mon: [...'MMCRC'].map((ch, i) => [at(ch), i === 1 || i === 4 ? 1 : 0]),
}
/** 何も無いますに置くものの、置く順 */
const GROUND: Record<'yama' | 'kaidan' | 'hori', readonly number[]> = { yama: order('GIQSPTR'), kaidan: order('RQSGIPT'), hori: order('PTQSGIR') }
/** かざる順。top: 上がこの形のところから、at: そのなかでは、この順 */
const DRESS: Record<DecoId, { top: readonly (CapId | BlockId | 'wet' | 'none')[]; at: readonly number[] }> = {
  hata: { top: ['yane', 'tou', 'mon', 'yama', 'kabe'], at: order('HKOAECMLN') },
  akari: { top: ['kabe', 'mon', 'none', 'tou'], at: order('LNMQSBDFJPT') },
  kai: { top: ['mon', 'yama', 'kabe', 'none'], at: order('MGILNQSBDFJPT') },
  hoshi: { top: ['yama', 'kabe', 'none', 'wet'], at: order('GIQSLNFJPTBD') },
  kusa: { top: ['none', 'yama', 'wet', 'kabe'], at: order('GIPTQSFJLN') },
  glass: { top: ['kaidan', 'kabe', 'none', 'wet'], at: order('RFJBDLNQSPTGI') },
  hana: { top: ['none', 'yama', 'kabe', 'wet'], at: order('QSGIPTLNFJBD') },
}
const topOf = (x: Cell | null) => (!x ? 'none' : x.cap ?? x.blocks[x.blocks.length - 1] ?? (x.wet ? 'wet' : 'none'))
const rank = (list: readonly number[], i: number) => { const k = list.indexOf(i); return k < 0 ? list.length + EVERY.indexOf(i) : k }
/** ボタンを押したときに、よさそうなます（もう置くところが無ければ null） */
export function spotFor(c: Castle, id: PieceId): number | null {
  if (isBlock(id)) {
    const free = (i: number, l: number) => tall(c[i]) === l && !c[i]?.wet && !(l === 0 && c[i]?.cap)
    const next = BUILD[id].find(([i, l]) => free(i, l))
    if (next) return next[0]
    for (let l = 0; l < HIGH; l++) { const i = EVERY.find((j) => free(j, l)); if (i !== undefined) return i }
    return null
  }
  if (id === 'yane') {
    // やねは、とうの上から。高いとうほど先に
    const bare = EVERY.filter((i) => tall(c[i]) && !c[i]!.cap), of = (i: number) => (topOf(c[i]) === 'tou' ? 0 : 100) - tall(c[i]) * 20 + rank(order('HKOAE'), i)
    if (bare.length) return bare.reduce((a, b) => (of(b) < of(a) ? b : a))
    return [...order('H'), ...EVERY].find((i) => !c[i]) ?? null
  }
  if (id === 'yama' || id === 'kaidan' || id === 'hori') {
    const i = [...GROUND[id], ...EVERY].find((j) => !c[j])
    return i ?? (id === 'hori' ? null : EVERY.find((j) => tall(c[j]) && !c[j]!.cap) ?? null)
  }
  if (!isDeco(id)) return null
  const { top, at: list } = DRESS[id], of = (i: number) => { const k = (top as readonly string[]).indexOf(topOf(c[i])); return (k < 0 ? top.length : k) * 100 + rank(list, i) }
  const bare = EVERY.filter((i) => !c[i]?.deco)
  return bare.length ? bare.reduce((a, b) => (of(b) < of(a) ? b : a)) : null
}

// ---------- 覚えておく形（ますの大文字 + 下からの小文字。「Kty」= 左手前の角に、とうとやね） ----------
export const encode = (c: Castle) => c.map((x, i) => (x ? String.fromCharCode(65 + i) + (x.wet ? 'o' : '') + x.blocks.map((b) => pieceById(b).c).join('') + (x.cap ? pieceById(x.cap).c : '') + (x.deco ? pieceById(x.deco).c : '') : '')).join('')
/** 読めないもの（この版が知らない形 など）は null */
export function decode(code: string): Castle | null {
  if (!CODE.test(code)) return null
  const c: (Cell | null)[] = [...EMPTY_CASTLE]
  for (const [, ch, body] of code.matchAll(/([A-T])([a-z]+)/g)) {
    if (c[at(ch)]) return null
    let x: Cell = BARE
    for (const k of body) {
      const p = PIECES.find((q) => q.c === k)?.id
      // 下から、すな → やね → かざり の順。その順でなければ、読めないもの
      if (!p || x.deco) return null
      if (isBlock(p)) { if (x.cap || x.wet || x.blocks.length >= HIGH) return null; x = { ...x, blocks: [...x.blocks, p] } }
      else if (isCap(p)) { if (x.cap || x.wet) return null; x = { ...x, cap: p } }
      else if (isDeco(p)) x = { ...x, deco: p }
      else { if (x !== BARE) return null; x = { ...x, wet: true } }
    }
    c[at(ch)] = x
  }
  return c
}

// ---------- ひみつのお城 ----------
const has = (x: Cell, id: PieceId) => (id === 'hori' ? x.wet : x.cap === id || x.deco === id) || (x.blocks as readonly PieceId[]).includes(id)
/** そのものを使ったますの数 */
const cells = (c: Castle, id: PieceId) => c.filter((x) => x && has(x, id)).length
/** つかった、すなの数（お水はのぞく） */
const sandOf = (c: Castle) => c.reduce((n, x) => n + (x ? x.blocks.length + (x.cap ? 1 : 0) : 0), 0)
const EDGE = EVERY.filter((i) => i < COLS || i >= COLS * (ROWS - 1) || i % COLS === 0 || i % COLS === COLS - 1), INSIDE = EVERY.filter((i) => !EDGE.includes(i))
/** もんが、奥から手前へまっすぐ 3 つ（地面のところで） */
const isTunnel = (c: Castle) => EVERY.some((i) => i + COLS * 2 < COLS * ROWS && [0, 1, 2].every((k) => c[i + COLS * k]?.blocks[0] === 'mon'))
export type SecretId = 'chibi' | 'noppo' | 'yosumi' | 'kichi' | 'tunnel' | 'mizu' | 'dango' | 'hata' | 'akari' | 'kai' | 'jungle' | 'minna'
export interface Secret {
  id: SecretId
  name: string
  /** 図かんに出す手がかり */
  clue: string
  /** 見つけたときの、LaRa のひとこと（22 文字まで） */
  line: string
  /** 図かんの絵（どんなお城か） */
  art: string
  is: (c: Castle) => boolean
}
/** 並びは図かんの順 */
export const SECRETS: readonly Secret[] = [
  { id: 'chibi', name: 'いちばん小さいお城', clue: 'とうひとつに、はたひとつ。それだけ', line: 'ちっちゃい〜。ありさんのお家？', art: 'Hth', is: (c) => countOf(c) === 2 && c.some((x) => x?.blocks.join() === 'tou' && x.deco === 'hata') },
  { id: 'noppo', name: 'のっぽのとう', clue: `とうを、${HIGH} つつんで、やねをのせる`, line: '見上げてたら、くびがのびたよ〜', art: 'GaHtttyhIa', is: (c) => c.some((x) => x?.blocks.length === HIGH && x.blocks.every((b) => b === 'tou') && x.cap === 'yane') },
  { id: 'yosumi', name: '四つのとうのお城', clue: '四つのすみに、とうをたてる', line: 'あっちにもこっちにも、とうだぁ', art: 'AtyBkCkDkEtyFkJkKkOkPtyQkRmSkTty', is: (c) => order('AEPT').every((i) => c[i]?.blocks.includes('tou')) },
  { id: 'kichi', name: 'ひみつきち', clue: 'まん中をあけて、すなでぐるっとかこむ', line: 'し〜っ。ここ、ないしょだよ', art: 'AkBkCkDkEkFkHhJkKkOkPkQkRmSkTk', is: (c) => EDGE.every((i) => tall(c[i])) && INSIDE.filter((i) => !tall(c[i])).length >= 3 },
  { id: 'tunnel', name: 'トンネルのお城', clue: 'もんを、おくへまっすぐ 3 つ', line: 'おーい。…おーいって聞こえた〜', art: 'GkHmyIkLkMmNkQkRmSk', is: isTunnel },
  { id: 'mizu', name: '海にうかぶお城', clue: 'お水のますを、8 つ', line: 'ぷかぷかしそう。どこ行くの？', art: 'BoCoDoFoGtyHkhItyJoKoLkMmNkOoQoRoSo', is: (c) => cells(c, 'hori') >= 8 },
  { id: 'dango', name: 'おだんごの村', clue: 'まる山を、6 つ', line: 'ひとつだけ…。だめ？すなだもんね', art: 'AaCaEaKaMaOaQlSl', is: (c) => cells(c, 'yama') >= 6 },
  { id: 'hata', name: 'おまつりのお城', clue: 'はたを、6 本', line: 'みんなで、手をふってるみたい', art: 'AthCkhEthGkHttyhIkKthLkMmNkOth', is: (c) => cells(c, 'hata') >= 6 },
  { id: 'akari', name: '夜にひかるお城', clue: 'あかりを、6 つ', line: 'まっくらでも、こわくないねぇ', art: 'AkiEkiGtyHkItyKkiLkMmNkOkiQiSi', is: (c) => cells(c, 'akari') >= 6 },
  { id: 'kai', name: '人魚のお城', clue: '貝がらを、6 つ', line: '耳をあてたら、ざざーんって', art: 'BkgDkgGkHttyIkLkgMmgNkgQgSg', is: (c) => cells(c, 'kai') >= 6 },
  { id: 'jungle', name: 'ジャングルのお城', clue: '海そうを、6 つ', line: 'まいごになっちゃった。…ここどこ', art: 'AlCklElFlGkHtyIkJlLklMmNklPlTl', is: (c) => cells(c, 'kusa') >= 6 },
  { id: 'minna', name: 'ぜんぶのお城', clue: 'すなもかざりも、ぜんぶの種類', line: 'ぜんぶある〜！…おなかすいた', art: 'AtyhCkgEtywGaeHttyIkrLkiMmNkiPoQlRsTo', is: (c) => PIECES.every((p) => cells(c, p.id)) },
]
export const secretById = (id: string) => SECRETS.find((s) => s.id === id)
/** ひみつのお城か。いくつかに当てはまるときは、まだ作っていないものを先に */
export function secretOf(b: Pick<CastleBook, 'got'>, c: Castle): Secret | null {
  const hit = SECRETS.filter((x) => x.is(c))
  return hit.find((x) => !b.got[x.id]) ?? hit[0] ?? null
}

// ---------- 名前と、ひとこと ----------
/** 「大きな、はたのお城」。大きさ（すなの数）と、いちばん多いかざり */
export function castleName(c: Castle): string {
  const sand = sandOf(c), size = sand >= 24 ? '大きな、' : sand <= 5 ? 'ちいさな、' : ''
  const main = DECOS.map((d) => ({ d, n: cells(c, d.id) })).filter((x) => x.n).sort((a, b) => b.n - a.n)[0]
  return `${size}${main ? main.d.name : 'すな'}のお城`
}
/** 見にきた LaRa のひとこと。key は、LuRu の言い方をさがすときの名前（characters/luru/voiceItems.ts） */
export function remarkOf(c: Castle, r: () => number = Math.random): { key: string; line: string } {
  const list = PIECES.filter((p) => cells(c, p.id)), p = list[Math.min(list.length - 1, Math.floor(r() * list.length))] ?? PIECES[0]
  return { key: `castle.on.${p.id}`, line: p.line }
}
/** 夜、LaRa が寝ているときに「できた！」（起こさない） */
export const ASLEEP = { key: 'castle.asleep', line: 'むにゃ…。お城で、かけっこ…' }

// ---------- 帳面 ----------
/** お城 1 つ。id は作りはじめた順（あとのほうが大きい）、day はさいごにさわった日、t はその時刻（2 台で合わせるとき、あたらしいほうを残す）、paid は貝がらをもらった日 */
export interface CastleRow { id: string; day: string; s: string; t: number; paid?: string }
export interface CastleBook {
  /** さいごに貝がらをもらった日と、その日にもらった回数（PAID 回まで） */
  day: string | null
  n: number
  /** いま浜辺に立っているお城の id（null = まっさら）と、それを決めた時刻 */
  cur: string | null
  curT: number
  /** つくったお城（作りはじめた順）。いま浜辺にあるものも、つくりかけも、ここにある */
  list: readonly CastleRow[]
  /** ひみつのお城 → 作った回数と、はじめての日 */
  got: Record<string, { n: number; first: string }>
}
export const EMPTY_BOOK: CastleBook = { day: null, n: 0, cur: null, curT: 0, list: [], got: {} }
/** しまっておける数 */
export const KEEP = 40
/** 1 日に貝がらがもらえるお城の数と、1 つの貝がら */
export const PAID = 3, CASTLE_SHELLS = 3
/** 作りはじめた順の名前。同じときに別のスマホで作っても、重ならないように */
const newId = (now: number, r: () => number = Math.random) => now.toString(36).padStart(9, '0') + Math.floor(r() * 1296).toString(36).padStart(2, '0')
const rowOf = (b: CastleBook) => b.list.find((x) => x.id === b.cur)
/** いま浜辺に立っているお城 */
export const castleOf = (b: CastleBook): Castle => decode(rowOf(b)?.s ?? '') ?? EMPTY_CASTLE
/** 時計がずれていても、前のものよりあとになるように */
const after = (now: number, was: number) => Math.max(now, was + 1)

/** 浜辺のお城を、いまの形にして覚える（まっさらからなら、あたらしいお城になる） */
export function saveCastle(b: CastleBook, day: string, c: Castle, now = Date.now()): CastleBook {
  const row = rowOf(b), s = encode(c)
  if (row) return row.s === s ? b : { ...b, list: b.list.map((x) => (x === row ? { ...x, day, s, t: after(now, x.t) } : x)) }
  if (!s) return b
  const last = parseInt(b.list[b.list.length - 1]?.id.slice(0, 9) ?? '0', 36) || 0, id = newId(after(now, last))
  return { ...b, cur: id, curT: after(now, b.curT), list: tidyRows([...b.list, { id, day, s, t: now }], id) }
}
/** 浜辺をまっさらにして、あたらしいお城へ（いまのお城は、アルバムにのこる） */
export const freshCastle = (b: CastleBook, now = Date.now()): CastleBook => ({ ...b, cur: null, curT: after(now, b.curT) })
/** アルバムのお城を、浜辺に立てる */
export const standCastle = (b: CastleBook, id: string, now = Date.now()): CastleBook => (b.list.some((x) => x.id === id) ? { ...b, cur: id, curT: after(now, b.curT) } : b)

export interface Finished { book: CastleBook; castle: Castle; name: string; secret: Secret | null; isNew: boolean; shells: number; remark: { key: string; line: string } }
/** できた！（何も無ければ null） */
export function finish(b: CastleBook, day: string, r: () => number = Math.random): Finished | null {
  const row = rowOf(b), castle = castleOf(b)
  if (!row || !countOf(castle)) return null
  const secret = secretOf(b, castle), had = secret ? b.got[secret.id] : undefined, isNew = !!secret && !had
  const n = b.day === day ? b.n : 0, pay = row.paid !== day && n < PAID
  return {
    book: {
      ...b, day: pay ? day : b.day, n: pay ? n + 1 : b.n, list: pay ? b.list.map((x) => (x === row ? { ...x, paid: day } : x)) : b.list,
      got: secret ? { ...b.got, [secret.id]: { n: (had?.n ?? 0) + 1, first: had?.first || day } } : b.got,
    },
    castle, name: secret?.name ?? castleName(castle), secret, isNew, shells: (pay ? CASTLE_SHELLS : 0) + (isNew ? NEW_BONUS : 0),
    remark: secret ? { key: `castle.${secret.id}`, line: secret.line } : remarkOf(castle, r),
  }
}
/** 図かん: 作ったことのある、ひみつのお城の数 */
export const castleCount = (b: CastleBook) => ({ got: SECRETS.filter((s) => b.got[s.id]).length, all: SECRETS.length })

// ---------- 端末に覚える ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/, CODE = /^(?:[A-T][a-z]{1,6}){0,20}$/, ID = /^[0-9a-z]{6,20}$/
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : 0)
const str = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : null)
/**
 * お城の列を整える: こわれたものを外し、同じお城は、あとからさわったほうに、作りはじめた順に、KEEP こまで（cur = 浜辺に立っているものは、古くても残す）。
 * この版が知らない形は、消さずに残す
 */
export function tidyRows(rows: unknown, cur: string | null = null): CastleRow[] {
  const seen = new Map<string, CastleRow>()
  for (const x of Array.isArray(rows) ? rows : []) {
    const o = obj(x), id = str(o.id, ID), day = str(o.day, DAY), s = str(o.s, CODE), t = num(o.t), paid = str(o.paid, DAY)
    if (id === null || day === null || s === null) continue
    const was = seen.get(id), best = was && was.t > t ? was : { id, day, s, t }, pay = [was?.paid, paid].filter((d): d is string => !!d).sort().at(-1)
    seen.set(id, { id, day: best.day, s: best.s, t: best.t, ...(pay ? { paid: pay } : {}) })
  }
  const all = [...seen.values()].sort((a, b) => (a.id < b.id ? -1 : 1)), old = all.slice(0, -KEEP).find((x) => x.id === cur)
  return old ? [old, ...all.slice(-KEEP + 1)] : all.slice(-KEEP)
}
export function readCastle(key: string): CastleBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}')), day = str(v.day, DAY), want = str(v.cur, ID), list = tidyRows(v.list, want)
    const got = Object.entries(obj(v.got)).flatMap(([k, g]): [string, { n: number; first: string }][] => {
      const { n, first } = obj(g)
      return num(n) ? [[k, { n: num(n), first: str(first, DAY) ?? '' }]] : []
    })
    return { day, n: day ? num(v.n) : 0, cur: list.some((x) => x.id === want) ? want : null, curT: num(v.curT), list, got: Object.fromEntries(got) }
  } catch { return EMPTY_BOOK }
}
export function writeCastle(key: string, b: CastleBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-castle'))
}
