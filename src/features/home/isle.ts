/**
 * もうひとつの小島の「たからさがし」（西の浜から、橋をわたったところ）。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - 小島の砂の中に、毎日 A_DAY こ、何かがうまっている。砂をタップすると、LaRa がそこをほる
 * - ほったところに、宝までの近さの目じるしが立つ（ひんやり → あったかい → あつあつ）。**何回ほってもいい・へらない・時間の決まりも無い**
 * - 見つけたものは「島のたから」の図かんに入って、貝がらももらえる。同じものが、また出ることもある
 * - 小島には、こわれた船がうまっている。見つけた数が決まったところまで来ると、船のぶひんも、いっしょに出てくる（SHIP_PARTS）。
 *   ぜんぶそろうと、船がなおる。見つけた数はへらないので、船も、こわれない
 * - どこに何がうまっているかは、日付とお店で決まる（家族みんな同じ・開きなおしても同じ）。見つけのこしても損はない。次の日は、また新しくうまっている
 * 記録はこの端末に覚える（サーバーにも。play/playBook.ts の isle）。
 * 3D は shop3d/islePieces.ts と shopScene.ts（setIsle・setIsleOn・isleShow）、絵は IsleArt.tsx、画面は IsleUI.tsx、場所は shop3d/outside.ts の ISLET・DIG
 */
import { NEW_BONUS } from './shells'
import { DIG, inDig } from './shop3d/outside'

export type RelicId = 'coin' | 'kagi' | 'tsubo' | 'biidama' | 'samenoha' | 'magatama' | 'ammonite' | 'compass' | 'sunadokei' | 'haniwa' | 'buriki' | 'takarabako' | 'oukan' | 'orgel' | 'tamago'
export interface Relic {
  id: RelicId
  name: string
  /** 出やすさ: 3 よく出る / 2 ときどき / 1 めったに出ない */
  often: 3 | 2 | 1
  /** 見つけたときの、LaRa のひとこと（22 文字まで） */
  line: string
  /** 図かんのメモ */
  note: string
}
/** 並びは、図かんの順（よく出るものから） */
export const RELICS: readonly Relic[] = [
  { id: 'coin', name: '古いコイン', often: 3, line: 'これで、プリン買えるかなぁ', note: 'むかしのお金。まん中に、四角いあながあいているよ。' },
  { id: 'kagi', name: 'さびたかぎ', often: 3, line: 'どこのドアかなぁ。ここ？', note: '何のかぎかは、だれも知らない。大じに、しまっておこう。' },
  { id: 'tsubo', name: '小さなつぼ', often: 3, line: '中に、声がひびくよ。おーい', note: '土をこねて、やいたつぼ。むかしの人は、水や食べものを入れていたよ。' },
  { id: 'biidama', name: 'ビー玉', often: 3, line: 'のぞくと、海がさかさまだよ', note: 'ガラスの玉。のぞくと、けしきが、さかさまに見えるよ。' },
  { id: 'samenoha', name: 'サメのは', often: 3, line: 'がぶー。…こわくないよ〜', note: '大むかしのサメの、はの化石。サメのはは、何回でも生えかわるんだって。' },
  { id: 'magatama', name: 'まがたま', often: 2, line: 'おたまじゃくし、じゃないの？', note: '大むかしの人が、首にかけていた石のかざり。' },
  { id: 'ammonite', name: 'アンモナイト', often: 2, line: 'ぐるぐる。ララのしっぽだ〜', note: 'まき貝みたいだけど、イカやタコのなかま。きょうりゅうがいたころの海にいたよ。' },
  { id: 'compass', name: 'コンパス', often: 2, line: 'こっちが北。…こっちかも', note: 'はりが、いつも北をさす道具。船の旅に、かかせないよ。' },
  { id: 'sunadokei', name: 'すな時計', often: 2, line: 'ぜんぶおちるまで、見ちゃう', note: 'さらさら落ちるすなで、時間をはかる道具。' },
  { id: 'haniwa', name: 'はにわ', often: 2, line: 'ララと、おんなじ顔してる', note: '大むかしの、土の人形。宮崎でも、たくさん見つかっているよ。' },
  { id: 'buriki', name: 'ブリキの車', often: 2, line: 'ぶーぶー。まだ走れるよ〜', note: 'ねじをまくと走る、むかしのおもちゃ。' },
  { id: 'takarabako', name: 'たからばこ', often: 1, line: '中みは…ひみつにしよっかな', note: 'めったに出ない、本物のたからばこ。貝がらが、どっさり入っていたよ。' },
  { id: 'oukan', name: '小さな王かん', often: 1, line: 'ララ、王さまになっちゃった', note: 'めったに出ない。だれの王かんかな。ララの頭に、ぴったり。' },
  { id: 'orgel', name: 'オルゴール', often: 1, line: 'しーっ。…いい音がするよ', note: 'めったに出ない。ふたをあけると、海の歌がきこえるよ。' },
  { id: 'tamago', name: 'きょうりゅうのたまご', often: 1, line: 'いま、うごいた？気のせい？', note: 'めったに出ない。石みたいにかたいけど、ララは、ときどき耳をあてているよ。' },
]
export const relicById = (id: string): Relic | undefined => RELICS.find((r) => r.id === id)

export type ShipPartId = 'ita' | 'mast' | 'ho' | 'kaji' | 'ikari' | 'lamp' | 'kane' | 'hata' | 'garland' | 'tsuki'
export interface ShipPart { id: ShipPartId; name: string; /** 全部でこれだけ見つけると、出てくる */ at: number; /** 船についたときの、LaRa のひとこと */ line: string }
/** 船のぶひん（出てくる順）。はじめの日に 1 つか 2 つ、毎日ぜんぶ見つけると、2 週間くらいで船がなおる */
export const SHIP_PARTS: readonly ShipPart[] = [
  { id: 'ita', name: '木の板', at: 1, line: 'あなが、ふさがったよ〜' },
  { id: 'mast', name: 'マスト', at: 3, line: '高いねぇ。のぼっていい？' },
  { id: 'ho', name: '白いほ', at: 6, line: '風が来たら、ふくらむかな' },
  { id: 'kaji', name: 'かじ', at: 9, line: 'ララ、船長さんやる〜' },
  { id: 'ikari', name: 'いかり', at: 13, line: 'おもーい。これで流されないね' },
  { id: 'lamp', name: 'ランプ', at: 17, line: '夜になったら、つくよ' },
  { id: 'kane', name: 'かね', at: 22, line: 'からーん。いい音〜' },
  { id: 'hata', name: '三日月のはた', at: 27, line: 'ララのしるしだ〜。えへへ' },
  { id: 'garland', name: '豆電球', at: 33, line: '夜に、きらきらするよ' },
  { id: 'tsuki', name: '金の三日月', at: 40, line: 'これで、ぜんぶだよ！' },
]
/** これまでに見つけた数で、船にいくつ、ぶひんがついているか */
export const partsOn = (total: number) => SHIP_PARTS.filter((p) => total >= p.at).length
/** 次のぶひんまで、あといくつ見つけるか（もうぜんぶなら null） */
export const nextPart = (total: number) => { const p = SHIP_PARTS.find((x) => total < x.at); return p ? p.at - total : null }

/** 1 日に、うまっている数 */
export const A_DAY = 3
export interface IsleBook {
  /** さいごに見つけた日と、その日に見つけた番号（0〜A_DAY-1） */
  day: string | null
  found: number[]
  /** 見つけたもの → 数と、はじめての日 */
  got: Record<string, { n: number; first: string }>
}
export const EMPTY_ISLE: IsleBook = { day: null, found: [], got: {} }
export const totalFound = (b: IsleBook) => Object.values(b.got).reduce((n, g) => n + g.n, 0)
/** その日に、もう見つけた番号 */
export const foundOn = (b: IsleBook, day: string) => (b.day === day ? b.found : [])

/** 文字から決まる、でたらめな数の列（0〜1） */
function dice(seed: string): () => number {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export interface Buried { relic: RelicId; x: number; z: number }
/** 宝どうしの間（近すぎると、目じるしが、どっちのことか分からない） */
const APART = 1.9
/** その日に、どこに何がうまっているか（seed: お店や家族で決まる文字。同じ日の中で、同じものは出ない） */
export function buriedOn(day: string, seed: string): Buried[] {
  const r = dice(`${seed}|isle|${day}`), out: Buried[] = []
  for (let i = 0; i < A_DAY; i++) {
    let x = DIG.x, z = DIG.z
    for (let k = 0; k < 80; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.9
      x = DIG.x + Math.cos(a) * d * DIG.rx; z = DIG.z + Math.sin(a) * d * DIG.rz
      if (out.every((o) => Math.hypot(o.x - x, o.z - z) >= APART)) break
    }
    const left = RELICS.filter((o) => out.every((b) => b.relic !== o.id)), weigh = (o: Relic) => [0, 1, 3, 5][o.often]
    let w = r() * left.reduce((n, o) => n + weigh(o), 0)
    out.push({ relic: (left.find((o) => (w -= weigh(o)) < 0) ?? left[0]).id, x, z })
  }
  return out
}

/** ほった場所から、これより近ければ見つかる */
export const FIND_R = 0.62
/** 目じるし: 3 あつあつ（すぐそば）/ 2 あったかい / 1 ひんやり */
export type Near = 1 | 2 | 3
const HOT = 1.3, WARM = 2.4
/** ほった結果: 見つけた番号か、まだ見つけていない、いちばん近い宝までの近さ。もう全部見つけていれば near は 1 */
export function digAt(b: IsleBook, day: string, seed: string, x: number, z: number): { hit: number } | { near: Near } {
  const done = foundOn(b, day)
  let best = -1, d = Infinity
  buriedOn(day, seed).forEach((o, i) => { const k = Math.hypot(o.x - x, o.z - z); if (!done.includes(i) && k < d) { d = k; best = i } })
  return best >= 0 && d <= FIND_R ? { hit: best } : { near: d <= HOT ? 3 : d <= WARM ? 2 : 1 }
}

export const relicShells = (r: Relic, isNew: boolean) => (r.id === 'takarabako' ? 20 : [0, 10, 4, 2][r.often]) + (isNew ? NEW_BONUS : 0)
export interface Unearthed {
  book: IsleBook
  relic: Relic
  isNew: boolean
  shells: number
  /** いっしょに出てきた、船のぶひん */
  part: ShipPart | null
  /** 今日、あといくつうまっているか */
  left: number
}
/** 見つけた。もう見つけた番号なら null */
export function unearth(b: IsleBook, day: string, seed: string, i: number): Unearthed | null {
  const done = foundOn(b, day), it = buriedOn(day, seed)[i], relic = it && relicById(it.relic)
  if (!relic || done.includes(i)) return null
  const had = b.got[relic.id], isNew = !had, before = totalFound(b), found = [...done, i].sort()
  return {
    book: { day, found, got: { ...b.got, [relic.id]: { n: (had?.n ?? 0) + 1, first: had?.first ?? day } } },
    relic, isNew, shells: relicShells(relic, isNew), part: SHIP_PARTS.find((p) => p.at === before + 1) ?? null, left: A_DAY - found.length,
  }
}
/** 図かん: 見つけた種類の数 */
export const isleCount = (b: IsleBook) => ({ got: RELICS.filter((r) => b.got[r.id]).length, all: RELICS.length })

// ---------- 指を使わないとき（キーボード・読み上げ）: 砂を COLS × ROWS に分けて、ひとますずつほる ----------
export const DIG_COLS = 4, DIG_ROWS = 3
export interface DigCell { i: number; name: string; x: number; z: number }
const CELLS: readonly DigCell[] = Array.from({ length: DIG_COLS * DIG_ROWS }, (_, i) => {
  const c = i % DIG_COLS, r = Math.floor(i / DIG_COLS), w = (DIG.rx * 2) / DIG_COLS, d = (DIG.rz * 2) / DIG_ROWS
  let x = DIG.x - DIG.rx + (c + 0.5) * w
  const z = DIG.z - DIG.rz + (r + 0.5) * d
  // すみのますは、砂の中まで寄せる
  while (!inDig(x, z)) x += (DIG.x - x) * 0.1
  return { i, name: `${['おく', 'まん中', '手前'][r]}の${['左', '左より', '右より', '右'][c]}`, x, z }
})
export const digCells = () => CELLS
const cellAt = (x: number, z: number) => {
  const c = Math.floor(((x - DIG.x + DIG.rx) / (DIG.rx * 2)) * DIG_COLS), r = Math.floor(((z - DIG.z + DIG.rz) / (DIG.rz * 2)) * DIG_ROWS)
  return Math.min(DIG_ROWS - 1, Math.max(0, r)) * DIG_COLS + Math.min(DIG_COLS - 1, Math.max(0, c))
}
/** そのますをほるときの場所: ますの中に宝があれば、その真上（だれでも、かならず見つけられるように） */
export function cellSpot(b: IsleBook, day: string, seed: string, i: number): [number, number] {
  const done = foundOn(b, day), o = buriedOn(day, seed).find((q, k) => !done.includes(k) && cellAt(q.x, q.z) === i)
  return o ? [o.x, o.z] : [CELLS[i].x, CELLS[i].z]
}

// ---------- 端末に覚える ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
/** 覚えてあるものを読む。こわれたところは外す（この版が知らない宝は、消さずに残す） */
export function readIsle(key: string): IsleBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}'))
    const got = Object.entries(obj(v.got)).flatMap(([k, g]): [string, { n: number; first: string }][] => {
      const { n, first } = obj(g)
      return typeof n === 'number' && Number.isFinite(n) && n >= 1 ? [[k, { n: Math.floor(n), first: typeof first === 'string' ? first : '' }]] : []
    })
    const found = Array.isArray(v.found) ? [...new Set(v.found.filter((x): x is number => Number.isInteger(x) && x >= 0 && x < A_DAY))].sort() : []
    return { day: typeof v.day === 'string' && DAY.test(v.day) ? v.day : null, found, got: Object.fromEntries(got) }
  } catch { return EMPTY_ISLE }
}
export function writeIsle(key: string, b: IsleBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-isle'))
}
