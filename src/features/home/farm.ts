/**
 * はたけ（島の、テラスと公園の間）。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - 土をタップすると、えらんだたねをまく。たねは、いくらでもある（貝がらはいらない）
 * - 育つのは日付だけで決まる（まいた日から 2〜4 日）。**水やりの当番は無い・かれない・とれるまま、いつまでも待っている**（LaRa が見ていてくれる）
 * - できた野菜をタップすると、とれる。貝がらと、やさい図鑑の記録になる。ときどき、おもしろい形のがとれる（ODD_IN 回に 1 回くらい）
 * - たくさんとれると、うねがふえる（4 → 6 → 8）。とれた数はへらないので、うねもへらない
 * 記録はこの端末に覚える（LaRa Club はサーバーにも。play/playBook.ts の farm が、うねごとに合わせる）。
 * 3D は shop3d/farmPieces.ts と shopScene.ts（setFarm）、絵は CropArt.tsx、画面は FarmUI.tsx、場所は shop3d/outside.ts の FARM
 */
import { NEW_BONUS } from './shells'

export type CropId = 'ninjin' | 'piman' | 'kyuri' | 'tomato' | 'ichigo' | 'corn' | 'imo' | 'daikon'
/** 育ちぐあい: 1 め / 2 はっぱ / 3 できた */
export type CropStage = 1 | 2 | 3
export interface Crop {
  id: CropId
  name: string
  /** まいてから、できるまでの日数 */
  days: 2 | 3 | 4
  /** たねをまける月（無ければ、いつでも） */
  months?: readonly number[]
  /** たねをまける時の言い方（図鑑の手がかり） */
  when: string
  /** とれたときの、LaRa のひとこと（22 文字まで） */
  line: string
  /** 図鑑のメモ */
  note: string
  /** おもしろい形 */
  odd: { name: string; line: string }
}
/** 並びは、図鑑と、たねの棚の順（いつでもまけるもの → 春・夏・秋・冬） */
export const CROPS: readonly Crop[] = [
  { id: 'ninjin', name: 'にんじん', days: 3, when: 'いつでも', line: 'すぽーん。いい音したねぇ', note: '土の中で、ゆっくり太るよ。はっぱも食べられるんだって。',
    odd: { name: 'ふたごのにんじん', line: 'ふたりで、くっついてたよ' } },
  { id: 'piman', name: 'ピーマン', days: 2, when: 'いつでも', line: '中は、からっぽなんだよ〜', note: '宮崎で、たくさんとれるやさい。赤くなるまでまつと、あまくなるよ。',
    odd: { name: 'まんまるピーマン', line: 'まるい。ボールじゃないよ' } },
  { id: 'kyuri', name: 'きゅうり', days: 2, when: 'いつでも', line: 'とげとげは、とれたてだよ〜', note: '宮崎は、きゅうりがとてもたくさんとれるところ。ほとんど水でできているよ。',
    odd: { name: '三日月きゅうり', line: 'ララの三日月と、おんなじ〜' } },
  { id: 'tomato', name: 'トマト', days: 4, when: 'いつでも', line: 'おひさま、食べてるみたい', note: 'まっ赤になるまで、おひさまをいっぱいあびるよ。',
    odd: { name: 'ハートのトマト', line: 'だれかを、すきなのかなぁ' } },
  { id: 'ichigo', name: 'いちご', days: 4, months: [3, 4, 5], when: '春', line: 'ケーキにのせる？ここで食べる？', note: 'つぶつぶの 1 つ 1 つが、じつは、たねの入ったみなんだよ。',
    odd: { name: 'まっ白いちご', line: '赤くなるの、わすれたのかな' } },
  { id: 'corn', name: 'とうもろこし', days: 4, months: [6, 7, 8], when: '夏', line: 'ひげの数だけ、つぶがあるよ', note: 'ひげは、つぶの 1 つ 1 つにつながっているよ。',
    odd: { name: 'にじいろとうもろこし', line: 'にじが、入ってたよ〜' } },
  { id: 'imo', name: 'さつまいも', days: 3, months: [9, 10, 11], when: '秋', line: 'ほっくほくに、なるよてい〜', note: 'つるをたどると、土の中から出てくるよ。少しおいておくと、もっとあまくなる。',
    odd: { name: 'ひょうたんいも', line: 'くびれてるねぇ。おしゃれ〜' } },
  { id: 'daikon', name: 'だいこん', days: 3, months: [12, 1, 2], when: '冬', line: 'よいしょ。しりもちついた〜', note: '宮崎の冬は、だいこんをほして、切りぼしだいこんを作るよ。',
    odd: { name: '足のあるだいこん', line: 'いまにも、歩きだしそう〜' } },
]
export const cropById = (id: string): Crop | undefined => CROPS.find((c) => c.id === id)

/** いま、まけるたね（月は 1〜12） */
export const seedsFor = (month: number): Crop[] => CROPS.filter((c) => !c.months || c.months.includes(month))

export interface FarmBook {
  /** うねの番号 → [野菜の id, まいた日（YYYY-MM-DD）] */
  beds: Record<string, [string, string]>
  /** 野菜の id → とれた数と、はじめてとれた日 */
  got: Record<string, { n: number; first: string }>
  /** おもしろい形のが、はじめてとれた日 */
  odd: Record<string, string>
}
export const EMPTY_FARM: FarmBook = { beds: {}, got: {}, odd: {} }

/** 全部で、いくつとれたか */
export const totalGot = (b: FarmBook) => Object.values(b.got).reduce((n, g) => n + g.n, 0)
/** うねの数: はじめは 4。[これだけとれたら, いくつになる] */
const OPEN: readonly [number, number][] = [[24, 8], [8, 6], [0, 4]]
export const BEDS_MAX = 8
export const bedsOpen = (total: number) => OPEN.find(([n]) => total >= n)![1]
/** 次に、うねがふえるまで（あといくつ・いくつふえる）。もうふえないなら null */
export function nextBeds(total: number): { left: number; more: number } | null {
  const next = [...OPEN].reverse().find(([n]) => n > total)
  return next ? { left: next[0] - total, more: next[1] - bedsOpen(total) } : null
}

const dayNo = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000)
/** まいてから何日たったか（スマホの時計がもどっていても、0 より小さくしない） */
const ageOf = (sown: string, day: string) => Math.max(0, dayNo(day) - dayNo(sown)) || 0
/** あと何日で、とれるか（0 = とれる） */
export const daysLeft = (crop: Crop, sown: string, day: string) => Math.max(0, crop.days - ageOf(sown, day))
export const stageOf = (crop: Crop, sown: string, day: string): CropStage => {
  const age = ageOf(sown, day)
  return age >= crop.days ? 3 : age > 0 ? 2 : 1
}

/** おもしろい形が出るのは、このくらいに 1 回 */
export const ODD_IN = 8
/** この畑の、このうねの、この日のたねが、おもしろい形になるか（まいたときに決まっていて、開きなおしても変わらない） */
export function isOdd(seed: string, bed: number, crop: string, sown: string): boolean {
  let h = 2166136261
  for (const ch of `${seed}|${bed}|${crop}|${sown}`) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return ((h ^ (h >>> 13)) >>> 0) % ODD_IN === 0
}

/** 1 つのうねの、いまの姿（おもしろい形かどうかは、とってからのお楽しみなので、ここには出さない） */
export interface FarmBed { crop: CropId; stage: CropStage; left: number }
/** うねの並び（見えているうねの分だけ。null = 土だけ） */
export function farmView(b: FarmBook, day: string): (FarmBed | null)[] {
  return Array.from({ length: bedsOpen(totalGot(b)) }, (_, i) => {
    const s = b.beds[i], c = s && cropById(s[0])
    return c ? { crop: c.id, stage: stageOf(c, s[1], day), left: daysLeft(c, s[1], day) } : null
  })
}

/** たねをまく。もう何か植わっている・うねが無い・いまは無いたねなら null */
export function sow(b: FarmBook, bed: number, id: string, day: string): FarmBook | null {
  const c = cropById(id), old = b.beds[bed]
  if (!c || bed < 0 || bed >= bedsOpen(totalGot(b)) || (old && cropById(old[0])) || (c.months && !c.months.includes(Number(day.slice(5, 7))))) return null
  return { ...b, beds: { ...b.beds, [bed]: [c.id, day] } }
}

/** とれたときにもらえる貝がら: 時間のかかる野菜ほど多い。はじめて・おもしろい形は、おまけつき */
export const cropShells = (c: Crop, isNew: boolean, odd: boolean) => c.days + 1 + (isNew ? NEW_BONUS : 0) + (odd ? 3 : 0)
export interface Harvest {
  book: FarmBook
  crop: Crop
  odd: boolean
  /** はじめてとれた（おもしろい形のほうは oddNew） */
  isNew: boolean
  oddNew: boolean
  shells: number
  /** これで、ふえたうねの数 */
  more: number
}
/** とる。まだできていなければ null */
export function harvest(b: FarmBook, bed: number, day: string, seed: string): Harvest | null {
  const s = b.beds[bed], c = s && cropById(s[0])
  if (!c || stageOf(c, s[1], day) < 3) return null
  const odd = isOdd(seed, bed, c.id, s[1]), had = b.got[c.id], isNew = !had, oddNew = odd && !b.odd[c.id]
  const beds = { ...b.beds }
  delete beds[bed]
  const book: FarmBook = {
    beds, got: { ...b.got, [c.id]: { n: (had?.n ?? 0) + 1, first: had?.first ?? day } }, odd: oddNew ? { ...b.odd, [c.id]: day } : b.odd,
  }
  return { book, crop: c, odd, isNew, oddNew, shells: cropShells(c, isNew, odd), more: bedsOpen(totalGot(book)) - bedsOpen(totalGot(b)) }
}

/** やさい図鑑: 見つけた野菜の数（おもしろい形は、別に数える） */
export const farmCount = (b: FarmBook) => ({ got: CROPS.filter((c) => b.got[c.id]).length, odd: CROPS.filter((c) => b.odd[c.id]).length, all: CROPS.length })

// ---------- 端末に覚える ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
/** 覚えてあるものを読む。こわれたところは外す（この版が知らない野菜は、消さずに残す） */
export function readFarm(key: string): FarmBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}'))
    const beds = Object.entries(obj(v.beds)).filter((e): e is [string, [string, string]] => /^\d$/.test(e[0]) && Array.isArray(e[1]) && typeof e[1][0] === 'string' && typeof e[1][1] === 'string' && DAY.test(e[1][1]))
    const got = Object.entries(obj(v.got)).flatMap(([k, g]): [string, { n: number; first: string }][] => {
      const { n, first } = obj(g)
      return typeof n === 'number' && Number.isFinite(n) && n >= 1 ? [[k, { n: Math.floor(n), first: typeof first === 'string' ? first : '' }]] : []
    })
    const odd = Object.entries(obj(v.odd)).filter((e): e is [string, string] => typeof e[1] === 'string')
    return { beds: Object.fromEntries(beds.map(([k, [c, d]]) => [k, [c, d]])), got: Object.fromEntries(got), odd: Object.fromEntries(odd) }
  } catch { return EMPTY_FARM }
}
export function writeFarm(key: string, b: FarmBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-farm'))
}
