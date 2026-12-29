/**
 * 星つなぎ。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - 庭の「星のテント」の中は、昼でも星空。星（STARS こ）を線でつないで、自分だけの星座を作る。昼でも雨でも遊べる
 * - 星を順にタップするか、指でなぞってつなぐ。もういちど同じ星か、何もないところをタップすると、いちど手をはなす
 * - **正解も失敗も、時間の決まりも無い**。「できた！」で、LaRa が何に見えるかを言う（当たらない。それが楽しい）
 * - 名前は、**選ぶ言葉を 2 つくっつけて**つける（「ねむたい」+「くつした」+「座」）。自由に書けるようにはしない:
 *   小さい子でもつけられる・名前や電話番号などが入らない・キーボードがいらない
 * - 線のつなぎ方しだいで「ひみつの星座」（SECRETS）が見つかることも。つなぎ方だけを見るので、どの空でも、どの向きでもできる
 * - **作った星座は、本物の夜空にも出る**（晴れた夜の「夜空を見る」。あたらしいもの 3 つ。shop3d/skyFx.ts）。ぜんぶ、星座図かんに残る
 * - 空の星の並びは SKIES 通り。日によって・作るたびに変わる。**いちど決めた並びは、変えない**（前に作った星座の形が、くずれるため）
 * - 貝がらは 1 日 PAID 回まで。はじめての「ひみつの星座」は、いつでも少し多い
 * 記録はこの端末に覚える（サーバーにも。play/playBook.ts の stars）。
 * 3D は shop3d/starPieces.ts と shopScene.ts（setStars・setStarsOn）、進め方は useStars.ts、画面は StarsUI.tsx、絵は StarsArt.tsx
 */
import { NEW_BONUS } from './shells'

// ---------- 空 ----------
/** 星の数・空の大きさ（よこ SKY_W、たて SKY_H。左上が 0,0）・空の数・線の数の上限 */
export const STARS = 20, SKY_W = 100, SKY_H = 76, SKIES = 12, MAX_LINES = 36
/** 星 1 つ: 場所と、明るさ（1 = 小さい … 3 = 大きい） */
export interface Star { x: number; y: number; size: 1 | 2 | 3 }
/** 決まった数から、いつも同じ順に出る、でたらめな数 */
function dice(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const skies = new Map<number, readonly Star[]>()
/** 空 k の星。ほどよくはなれるように、いくつか考えて、ほかの星からいちばん遠いところに置いていく */
export function skyStars(k: number): readonly Star[] {
  const had = skies.get(k)
  if (had) return had
  const r = dice(0x57a2 + k * 7919), out: Star[] = []
  for (let i = 0; i < STARS; i++) {
    let best = { x: 0, y: 0 }, far = -1
    for (let n = 0; n < 60; n++) {
      const x = 7 + Math.floor(r() * 87), y = 8 + Math.floor(r() * 62)
      const d = out.reduce((m, s) => Math.min(m, (s.x - x) ** 2 + (s.y - y) ** 2), Infinity)
      if (d > far) { far = d; best = { x, y } }
    }
    const b = r()
    out.push({ ...best, size: b < 0.45 ? 1 : b < 0.8 ? 2 : 3 })
  }
  skies.set(k, out)
  return out
}
/** 今日の空。その日に作るたびに、ちがう空になる */
export function skyFor(day: string, made: number): number {
  const d = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000)
  return (((Number.isFinite(d) ? d : 0) + made * 5) % SKIES + SKIES) % SKIES
}
/** 読み上げとキーボードで、星をよぶときの名前（「左上の星 3」）。左上から順に数える */
export function starNames(k: number): readonly string[] {
  const all = skyStars(k), seen: Record<string, number> = {}, out: string[] = Array(all.length).fill('')
  const zone = (s: Star) => { const x = s.x < SKY_W / 3 ? '左' : s.x < (SKY_W * 2) / 3 ? '' : '右', y = s.y < SKY_H / 3 ? '上' : s.y < (SKY_H * 2) / 3 ? '' : '下'; return x + y || 'まん中' }
  for (const i of all.map((_, j) => j).sort((a, b) => all[a].y - all[b].y || all[a].x - all[b].x)) { const z = zone(all[i]); seen[z] = (seen[z] ?? 0) + 1; out[i] = `${z}の星 ${seen[z]}` }
  return out
}

// ---------- つなぐ ----------
/** 線。星の記号（A〜T）2 つを、早いほうから（「AC」）。lines は、つないだ順 */
export interface Draw { lines: readonly string[]; pen: number | null }
export const BLANK: Draw = { lines: [], pen: null }
const ch = (i: number) => String.fromCharCode(65 + i)
export const lineOf = (a: number, b: number) => (a < b ? ch(a) + ch(b) : ch(b) + ch(a))
export const endsOf = (l: string): [number, number] => [l.charCodeAt(0) - 65, l.charCodeAt(1) - 65]
/** いまの星から、星 i へつなぐ。もうつながっていれば、そこへ動くだけ。線がいっぱいなら 'full' */
export function join(d: Draw, i: number): Draw | 'full' {
  if (d.pen === null || d.pen === i) return { ...d, pen: i }
  const l = lineOf(d.pen, i)
  if (d.lines.includes(l)) return { ...d, pen: i }
  return d.lines.length >= MAX_LINES ? 'full' : { lines: [...d.lines, l], pen: i }
}
/** タップした。はじめの星 → つぎの星へ線。同じ星か、何もないところ（null）なら、手をはなす */
export const tapStar = (d: Draw, i: number | null): Draw | 'full' => (i === null || i === d.pen ? { ...d, pen: null } : join(d, i))

// ---------- 形 ----------
interface Shape { v: number; e: number; parts: number; deg: readonly number[]; next: ReadonlyMap<number, readonly number[]> }
function shapeOf(lines: readonly string[]): Shape {
  const next = new Map<number, number[]>()
  for (const l of lines) { const [a, b] = endsOf(l); next.set(a, [...(next.get(a) ?? []), b]); next.set(b, [...(next.get(b) ?? []), a]) }
  const seen = new Set<number>()
  let parts = 0
  for (const s of next.keys()) {
    if (seen.has(s)) continue
    parts++
    const go = [s]; seen.add(s)
    while (go.length) for (const n of next.get(go.pop()!)!) if (!seen.has(n)) { seen.add(n); go.push(n) }
  }
  return { v: next.size, e: lines.length, parts, deg: [...next.values()].map((n) => n.length).sort((a, b) => b - a), next }
}
const count = (s: Shape, d: number) => s.deg.filter((x) => x === d).length
/** ひとつながりで、輪が無い */
const isTree = (s: Shape) => s.parts === 1 && s.e === s.v - 1
/** 輪ひとつに、しっぽが 1 本: 輪の星の数（ちがう形なら 0） */
function kite(s: Shape): number {
  if (s.parts !== 1 || s.e !== s.v || count(s, 3) !== 1 || count(s, 1) !== 1 || count(s, 2) !== s.v - 2) return 0
  // しっぽの先から、枝分かれまでをとる
  let at = [...s.next].find(([, n]) => n.length === 1)![0], from = -1, tail = 0
  while (s.next.get(at)!.length !== 3) { const to = s.next.get(at)!.find((n) => n !== from)!; from = at; at = to; tail++ }
  return s.v - tail
}
/** この線を切ると、ふたつに分かれる線があるか */
const hasBridge = (lines: readonly string[], s: Shape) => lines.some((l) => { const t = shapeOf(lines.filter((x) => x !== l)); return t.parts + (s.v - t.v) > s.parts })

export type SecretId = 'hashi' | 'boushi' | 'ie' | 'tako' | 'fusen' | 'megane' | 'chou' | 'hanabi' | 'ame' | 'michi' | 'ki' | 'zenbu'
export interface Secret {
  id: SecretId
  name: string
  /** 図かんに出す手がかり */
  clue: string
  /** 見つけたときの、LaRa のひとこと（22 文字まで） */
  line: string
  /** 図かんの絵: 星の場所（よこ, たて）と、線 */
  art: { at: readonly [number, number][]; s: string }
  /** 覚えておくときの 1 文字（変えない） */
  c: string
  is: (lines: readonly string[], s: Shape) => boolean
}
/** 並びは図かんの順 */
export const SECRETS: readonly Secret[] = [
  { id: 'hashi', name: 'おはし座', clue: 'はなれた線を、2 本だけ', line: 'お月さま、つまめるかなぁ', art: { at: [[36, 14], [44, 62], [60, 12], [54, 62]], s: 'ABCD' }, c: 'h', is: (_, s) => s.e === 2 && s.parts === 2 },
  { id: 'boushi', name: '三角ぼうし座', clue: '三つの星で、三角をひとつ', line: 'かぶってみたい〜。…とどかない', art: { at: [[50, 12], [26, 60], [74, 60]], s: 'ABBCAC' }, c: 'b', is: (_, s) => s.v === 3 && s.e === 3 },
  { id: 'ie', name: 'おうち座', clue: '四角の上に、三角のやね', line: 'ただいま〜。…って言いたくなるね', art: { at: [[50, 8], [28, 32], [72, 32], [30, 66], [70, 66]], s: 'ABACBCBDCEDE' }, c: 'i',
    is: (_, s) => s.v === 5 && s.e === 6 && s.parts === 1 && count(s, 3) === 2 && count(s, 2) === 3 && [...s.next].some(([, n]) => n.length === 3 && n.some((x) => s.next.get(x)!.length === 3)) },
  { id: 'tako', name: 'たこあげ座', clue: '四角に、しっぽを 1 本', line: '風さ〜ん、もっとふいて〜', art: { at: [[34, 8], [58, 16], [52, 42], [26, 32], [62, 54], [80, 66]], s: 'ABBCCDADCEEF' }, c: 't', is: (_, s) => kite(s) === 4 },
  { id: 'fusen', name: 'ふうせん座', clue: '大きなわっか（星 5 こから）に、しっぽを 1 本', line: 'ふわふわ〜。どこまで行くの？', art: { at: [[50, 6], [68, 16], [66, 34], [50, 44], [34, 34], [32, 16], [46, 58], [54, 70]], s: 'ABBCCDDEEFAFDGGH' }, c: 'f', is: (_, s) => kite(s) >= 5 },
  { id: 'megane', name: 'めがね座', clue: 'わっかふたつを、線でつなぐ', line: 'よく見える〜。…目、とじてた', art: { at: [[14, 24], [36, 24], [40, 48], [12, 48], [60, 48], [64, 24], [86, 24], [88, 48]], s: 'ABBCCDADCEEFFGGHEH' }, c: 'm',
    is: (l, s) => s.parts === 1 && s.e === s.v + 1 && count(s, 3) === 2 && count(s, 2) === s.v - 2 && hasBridge(l, s) },
  { id: 'chou', name: 'ちょうちょ座', clue: '三角ふたつが、ひとつの星でくっつく', line: 'ひらひら。お花、ここだよ〜', art: { at: [[50, 38], [22, 14], [24, 62], [78, 14], [76, 62]], s: 'ABACBCADAEDE' }, c: 'c', is: (_, s) => s.v === 5 && s.e === 6 && s.parts === 1 && s.deg[0] === 4 && count(s, 2) === 4 },
  { id: 'hanabi', name: '花火座', clue: 'ひとつの星から、線を 6 本', line: 'ど〜ん！…おなかに、ひびいた', art: { at: [[50, 38], [50, 6], [80, 20], [80, 56], [50, 70], [20, 56], [20, 20]], s: 'ABACADAEAFAG' }, c: 'n', is: (_, s) => s.deg[0] >= 6 },
  { id: 'ame', name: '雨つぶ座', clue: 'みじかい線を、ばらばらに 5 本', line: 'ぽつぽつ。かさ、わすれちゃった', art: { at: [[24, 10], [18, 26], [50, 8], [44, 24], [78, 14], [72, 30], [36, 44], [30, 60], [64, 46], [58, 62]], s: 'ABCDEFGHIJ' }, c: 'a', is: (_, s) => s.parts >= 5 && s.e === s.parts },
  { id: 'michi', name: 'おさんぽ座', clue: '10 この星を、ひとふでの一本道で', line: 'とことこ。帰り道、どっちだっけ', art: { at: [[8, 58], [20, 44], [14, 26], [30, 14], [44, 26], [40, 46], [54, 60], [70, 50], [66, 30], [82, 16], [92, 32]], s: 'ABBCCDDEEFFGGHHIIJJK' }, c: 'p', is: (_, s) => isTree(s) && s.deg[0] <= 2 && s.v >= 10 && s.v < STARS },
  { id: 'ki', name: '大きな木座', clue: '線をえだ分かれさせて、先っぽを 5 つ', line: 'ここに、ブランコつけようね', art: { at: [[50, 70], [50, 46], [32, 32], [68, 32], [50, 26], [16, 26], [28, 10], [72, 10], [86, 26]], s: 'ABBCBDBECFCGDHDI' }, c: 'k', is: (_, s) => isTree(s) && s.deg[0] <= 5 && s.deg[1] >= 3 && count(s, 1) >= 5 },
  { id: 'zenbu', name: 'ぜんぶの星座', clue: `${STARS} この星を、ぜんぶつかう`, line: 'ぜんぶ、つながったぁ！…ふぅ', art: { at: [[10, 14], [28, 8], [46, 16], [64, 8], [84, 14], [92, 34], [76, 30], [58, 32], [40, 34], [22, 30], [8, 42], [20, 56], [36, 52], [52, 50], [70, 50], [88, 54], [76, 68], [56, 68], [38, 70], [16, 70]], s: 'ABBCCDDEEFFGGHHIIJJKKLLMMNNOOPPQQRRSST' }, c: 'z', is: (_, s) => s.v === STARS },
]
export const secretById = (id: string) => SECRETS.find((s) => s.id === id)
/** ひみつの星座か。いくつかに当てはまるときは、まだ作っていないものを先に */
export function secretOf(b: Pick<StarBook, 'got'>, lines: readonly string[]): Secret | null {
  const s = shapeOf(lines), hit = SECRETS.filter((x) => x.is(lines, s))
  return hit.find((x) => !b.got[x.id]) ?? hit[0] ?? null
}

// ---------- 名前 ----------
interface Word { id: string; name: string; /** 覚えておくときの 1 文字（変えない） */ c: string }
/** 前につける言葉 */
export const HOWS: readonly Word[] = [
  { id: 'nemui', name: 'ねむたい', c: 'a' }, { id: 'hara', name: 'はらぺこ', c: 'b' }, { id: 'warau', name: 'わらってる', c: 'c' }, { id: 'maigo', name: 'まいごの', c: 'd' },
  { id: 'naisho', name: 'ないしょの', c: 'e' }, { id: 'pika', name: 'ぴかぴかの', c: 'f' }, { id: 'fuwa', name: 'ふわふわの', c: 'g' }, { id: 'kuru', name: 'くるくるの', c: 'h' },
  { id: 'nonbiri', name: 'のんびり', c: 'i' }, { id: 'awate', name: 'あわてんぼうの', c: 'j' }, { id: 'hazukashi', name: 'はずかしがりの', c: 'k' }, { id: 'omekashi', name: 'おめかしした', c: 'l' },
  { id: 'big', name: '大きな', c: 'm' }, { id: 'small', name: '小さな', c: 'n' }, { id: 'erai', name: 'とってもえらい', c: 'o' }, { id: 'sekai', name: 'せかい一の', c: 'p' },
]
/** 何に見えるか。like: こんな形のときに、LaRa が言いそう（loop = 輪がある / tree = 枝分かれ / long = 細長い）。line: そのときの LaRa のひとこと（22 文字まで） */
export interface Thing extends Word { like: 'loop' | 'tree' | 'long'; line: string }
export const THINGS: readonly Thing[] = [
  { id: 'kutsushita', name: 'くつした', c: 'a', like: 'long', line: 'もうかたっぽ、どこいった〜？' },
  { id: 'makura', name: 'まくら', c: 'b', like: 'loop', line: 'あそこで、おひるねしたいねぇ' },
  { id: 'baketsu', name: 'バケツ', c: 'c', like: 'loop', line: '星、すくえるかなぁ。ざぶ〜ん' },
  { id: 'kaban', name: 'かばん', c: 'd', like: 'loop', line: '何入れよっか。…おひるね道ぐ' },
  { id: 'yakan', name: 'やかん', c: 'e', like: 'loop', line: 'しゅ〜。雲、出てきたかも' },
  { id: 'kamera', name: 'カメラ', c: 'f', like: 'loop', line: 'はい、とるよ〜。…だれを？' },
  { id: 'ukiwa', name: 'うきわ', c: 'g', like: 'loop', line: 'お空でも、ぷかぷかするんだね' },
  { id: 'suberidai', name: 'すべり台', c: 'h', like: 'long', line: 'す〜って、海までいけそう' },
  { id: 'nawatobi', name: 'なわとび', c: 'i', like: 'long', line: 'いーち、に…。もうつかれた〜' },
  { id: 'mafura', name: 'マフラー', c: 'j', like: 'long', line: 'さむい星に、かしてあげよ' },
  { id: 'houki', name: 'ほうき', c: 'k', like: 'tree', line: '雲、はいとくね〜。さっさっ' },
  { id: 'tsurizao', name: 'つりざお', c: 'l', like: 'long', line: '流れ星、つれるかなぁ' },
  { id: 'kushi', name: 'くし', c: 'm', like: 'tree', line: 'ねぐせ、なおしてくれるの？' },
  { id: 'kasa', name: 'かさ', c: 'n', like: 'tree', line: '星がふってきても、へいきだね' },
  { id: 'tebukuro', name: 'てぶくろ', c: 'o', like: 'tree', line: 'お月さまと、あくしゅできるね' },
  { id: 'kagi', name: 'かぎ', c: 'p', like: 'long', line: 'どこのドアが、あくんだろ' },
  { id: 'taiko', name: 'たいこ', c: 'q', like: 'loop', line: 'どんどん。…夜だから、とんとん' },
  { id: 'haburashi', name: 'はぶらし', c: 'r', like: 'tree', line: 'しゃかしゃか。お月さま、ぴかぴか' },
]
/** 名前の覚え方: 言葉 2 つの記号（「aa」= ねむたいくつした座）か、ひみつの星座の名前のまま（「*h」） */
export type NameCode = string
const NAME = /^(?:[a-z]{2}|\*[a-z])$/
export const nameCode = (how: Word, thing: Word): NameCode => how.c + thing.c
export function wordsOf(w: NameCode): { how: Word; thing: Thing } | null {
  const how = HOWS.find((x) => x.c === w[0]), thing = THINGS.find((x) => x.c === w[1])
  return how && thing ? { how, thing } : null
}
/** 星座の名前。この版が知らない言葉なら、ただの「星座」 */
export function starName(w: NameCode): string {
  if (w[0] === '*') return SECRETS.find((s) => s.c === w[1])?.name ?? '星座'
  const x = wordsOf(w)
  return x ? `${x.how.name}${x.thing.name}座` : '星座'
}
const pickOf = <T,>(list: readonly T[], r: () => number) => list[Math.min(list.length - 1, Math.floor(r() * list.length))]
/** LaRa が思いついた名前。形から、それらしいものを言う */
export function guessName(lines: readonly string[], r: () => number = Math.random): NameCode {
  const s = shapeOf(lines), like = s.e > s.v - s.parts ? 'loop' : s.deg[0] >= 3 ? 'tree' : 'long'
  return nameCode(pickOf(HOWS, r), pickOf(THINGS.filter((t) => t.like === like), r))
}
/** 「おまかせ」: どの言葉でも。いまの名前とは、ちがうものに */
export function anyName(now: NameCode, r: () => number = Math.random): NameCode {
  const w = nameCode(pickOf(HOWS.filter((x) => x.c !== now[0]), r), pickOf(THINGS.filter((x) => x.c !== now[1]), r))
  return w
}
/** 夜、LaRa が寝ているときに「できた！」（起こさない） */
export const ASLEEP = { key: 'stars.asleep', line: 'むにゃ…。お星さま、まって〜' }

// ---------- 帳面 ----------
/** 作った星座 1 つ。id は作った順（あとのほうが大きい）、k は空、s は線、w は名前、t は名前をつけた時刻（2 台で合わせるとき、あとからのほうを残す） */
export interface StarRow { id: string; day: string; k: number; s: string; w: NameCode; t: number }
export interface StarBook {
  /** さいごに作った日と、その日に作った数（貝がらがもらえるのは PAID 回まで） */
  day: string | null
  n: number
  /** 作った星座（古い順） */
  list: readonly StarRow[]
  /** ひみつの星座 → 作った回数と、はじめての日 */
  got: Record<string, { n: number; first: string }>
}
export const EMPTY_STARS: StarBook = { day: null, n: 0, list: [], got: {} }
/** しまっておける数と、本物の夜空に出る数 */
export const KEEP = 60, IN_SKY = 3
/** 1 日に貝がらがもらえる回数と、1 回の貝がら */
export const PAID = 3, STAR_SHELLS = 3
const newId = (now: number, r: () => number = Math.random) => now.toString(36).padStart(9, '0') + Math.floor(r() * 1296).toString(36).padStart(2, '0')
export const linesOf = (s: string): string[] => s.match(/../g) ?? []

export interface Finished { book: StarBook; row: StarRow; secret: Secret | null; isNew: boolean; shells: number; remark: { key: string; line: string } }
/** できた！（線が無ければ null）。名前は、ひみつの星座ならその名前、ちがえば LaRa が思いついたもの */
export function finish(b: StarBook, day: string, k: number, lines: readonly string[], now = Date.now(), r: () => number = Math.random): Finished | null {
  if (!lines.length) return null
  const secret = secretOf(b, lines), had = secret ? b.got[secret.id] : undefined, isNew = !!secret && !had, n = b.day === day ? b.n : 0
  // スマホの時計がずれていても、いまある中でいちばんあたらしくなるように
  const last = parseInt(b.list[b.list.length - 1]?.id.slice(0, 9) ?? '0', 36) || 0
  const w = secret ? `*${secret.c}` : guessName(lines, r), row = { id: newId(Math.max(now, last + 1)), day, k, s: lines.join(''), w, t: now }
  return {
    book: {
      day, n: n + 1, list: [...b.list, row].slice(-KEEP),
      got: secret ? { ...b.got, [secret.id]: { n: (had?.n ?? 0) + 1, first: had?.first || day } } : b.got,
    },
    row, secret, isNew, shells: (n < PAID ? STAR_SHELLS : 0) + (isNew ? NEW_BONUS : 0),
    remark: secret ? { key: `stars.${secret.id}`, line: secret.line } : { key: `stars.as.${wordsOf(w)!.thing.id}`, line: wordsOf(w)!.thing.line },
  }
}
/** 名前をつけなおす */
export const renameStar = (b: StarBook, id: string, w: NameCode, now = Date.now()): StarBook => ({ ...b, list: b.list.map((x) => (x.id === id && x.w !== w ? { ...x, w, t: Math.max(now, x.t + 1) } : x)) })
/** 図かん: 作ったことのある、ひみつの星座の数 */
export const starsCount = (b: StarBook) => ({ got: SECRETS.filter((s) => b.got[s.id]).length, all: SECRETS.length })
/** 絵にするときの形: 星の場所（この星座でつかった星だけに、しるし）と線 */
export interface Figure { at: readonly [number, number][]; lines: readonly [number, number][] }
export const figureOf = (row: Pick<StarRow, 'k' | 's'>): Figure => ({ at: skyStars(row.k).map((s): [number, number] => [s.x, s.y]), lines: linesOf(row.s).map(endsOf) })
/** 本物の夜空に出す星座（あたらしい順） */
export const inSky = (b: StarBook): StarRow[] => b.list.filter((x) => x.k < SKIES).slice(-IN_SKY).reverse()

// ---------- 端末に覚える ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/, CODE = /^(?:[A-T]{2}){1,36}$/, ID = /^[0-9a-z]{6,20}$/
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : 0)
const str = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : null)
/** 星座の列を整える: こわれたものを外し、同じものは、あとから名前をつけたほうに、作った順に、KEEP こまで */
export function tidyRows(rows: unknown): StarRow[] {
  const seen = new Map<string, StarRow>()
  for (const x of Array.isArray(rows) ? rows : []) {
    const o = obj(x), id = str(o.id, ID), day = str(o.day, DAY), s = str(o.s, CODE), w = str(o.w, NAME), k = o.k, t = num(o.t)
    if (id === null || day === null || s === null || w === null || typeof k !== 'number' || !Number.isInteger(k) || k < 0 || k >= 100) continue
    const was = seen.get(id)
    if (!was || t > was.t) seen.set(id, { id, day, k, s, w, t })
  }
  return [...seen.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).slice(-KEEP)
}
export function readStars(key: string): StarBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}')), day = str(v.day, DAY)
    const got = Object.entries(obj(v.got)).flatMap(([k, g]): [string, { n: number; first: string }][] => {
      const { n, first } = obj(g)
      return num(n) ? [[k, { n: num(n), first: str(first, DAY) ?? '' }]] : []
    })
    return { day, n: day ? num(v.n) : 0, list: tidyRows(v.list), got: Object.fromEntries(got) }
  } catch { return EMPTY_STARS }
}
export function writeStars(key: string, b: StarBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-stars'))
}
