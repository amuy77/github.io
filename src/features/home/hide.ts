/**
 * 島のかくれんぼ。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - 「もういいかーい」のあいだに、LaRa が島の 12 か所（SPOTS）のどこかに、LuRu がヤシの木のとなりに、かくれる
 * - 指で島を横にすべらせて、ここだと思うところをタップ。2 人とも見つけたら、おしまい（もういっかい、もできる）
 * - **時間の決まりも、おにの負けも無い。何回まちがえてもいい**。まちがえると、LaRa がどっちにいるかを言う。
 *   見つからないと、耳やしっぽが出てきて、くすくす笑って、さいごは手をふる（HINTS）。だれでも、かならず見つけられる
 * - 見つけると貝がら（1 日 PAID 回まで。はじめての場所は、いつでも少し多い）。遊ぶのは何回でも
 * - 見つけた場所は「かくれんぼ図かん」に。へらない
 * LaRa はいつも本気（でも耳が出ている）。LuRu は、ヤシの木のまねなら、ぜったい見つからないと思っている（公式設定は docs/characters.md）。
 * 主役がどちらでも、この役はかわらない。
 * 記録はこの端末に覚える（サーバーにも。play/playBook.ts の hide）。
 * 3D は shop3d/hidePieces.ts と shopScene.ts（setHideOn・hideRound・hideFound）、進め方は useHide.ts、画面は HideUI.tsx、場所は shop3d/hideSpots.ts、絵は HideArt.tsx
 */
import { NEW_BONUS } from './shells'

export type HideId = 'kanban' | 'gacha' | 'taru' | 'shigemi' | 'hako' | 'fune' | 'sheets' | 'kasa' | 'sunayama' | 'tento' | 'suberidai' | 'oka'
export interface HidePlace {
  id: HideId
  name: string
  /** 図かんに出す手がかり（まだ見つけていないとき） */
  clue: string
  /** 見つかったときの、LaRa のひとこと（22 文字まで） */
  line: string
}
/** 並びは、図かんの順（お店の前 → 西の浜 → 東の草の上 → 公園） */
export const SPOTS: readonly HidePlace[] = [
  { id: 'kanban', name: 'かんばんのうしろ', clue: 'お店の前', line: 'えー、耳、見えてた〜？' },
  { id: 'gacha', name: 'ガチャのうしろ', clue: 'お店の前', line: 'カプセル、かぞえてたの' },
  { id: 'taru', name: 'たるのうしろ', clue: 'はまべ', line: 'たるのにおい、かいでたの' },
  { id: 'shigemi', name: 'しげみの中', clue: 'お店の左', line: '葉っぱが、くすぐったいよ' },
  { id: 'hako', name: 'はこのうしろ', clue: '西のはまべ', line: 'はこって、おちつくねえ' },
  { id: 'fune', name: 'ぼろ船の中', clue: '橋のむこう', line: 'せんちょうさん、ごっこ〜' },
  { id: 'sheets', name: 'シーツのうしろ', clue: 'テラスの右', line: 'あし、見えてた？あれ〜' },
  { id: 'kasa', name: 'かさのうしろ', clue: '東のはまべ', line: 'ここ、すずしいんだよ〜' },
  { id: 'sunayama', name: '砂の山の中', clue: '公園', line: '砂って、あったかいねえ' },
  { id: 'tento', name: 'テントの中', clue: '公園', line: 'ねちゃうところだったよ' },
  { id: 'suberidai', name: 'すべり台のうしろ', clue: '公園', line: 'すべってから、かくれたの' },
  { id: 'oka', name: 'おかのむこう', clue: '公園のおく', line: 'おーい。あ、言っちゃった' },
]
export const placeById = (id: string) => SPOTS.find((s) => s.id === id)
/** はじめの何回かに、かくれるところ（お店のすぐ前。まず、遊び方が分かるように） */
const EASY: readonly HideId[] = ['kanban', 'taru', 'gacha', 'shigemi']
const EASY_ROUNDS = 2

export interface HideBook {
  /** さいごに遊んだ日と、その日に見つけた回数（貝がらがもらえるのは PAID 回まで） */
  day: string | null
  n: number
  /** 見つけた場所 → 回数と、はじめての日 */
  got: Record<string, { n: number; first: string }>
}
export const EMPTY_HIDE: HideBook = { day: null, n: 0, got: {} }
export const totalHide = (b: HideBook) => Object.values(b.got).reduce((n, g) => n + g.n, 0)

/** 次にかくれるところ。まだ見つけていないところを、えらびやすく。さっき（last）と同じところには、つづけてかくれない */
export function pickSpot(b: HideBook, last: readonly HideId[], r: () => number = Math.random): HideId {
  const first = totalHide(b) < EASY_ROUNDS
  const from = SPOTS.filter((s) => !last.includes(s.id) && (!first || EASY.includes(s.id)))
  const list = from.length ? from : SPOTS, w = (s: HidePlace) => (b.got[s.id] ? 1 : 3)
  let x = r() * list.reduce((n, s) => n + w(s), 0)
  return (list.find((s) => (x -= w(s)) < 0) ?? list[list.length - 1]).id
}

/** 1 日に、貝がらがもらえる回数と、1 回の貝がら */
export const PAID = 3, ROUND_SHELLS = 3
export interface Found { book: HideBook; place: HidePlace; isNew: boolean; shells: number }
/** LaRa を見つけた */
export function findAt(b: HideBook, day: string, id: HideId): Found {
  const place = placeById(id)!, had = b.got[id], n = b.day === day ? b.n : 0
  return {
    book: { day, n: n + 1, got: { ...b.got, [id]: { n: (had?.n ?? 0) + 1, first: had?.first ?? day } } },
    place, isNew: !had, shells: (n < PAID ? ROUND_SHELLS : 0) + (had ? 0 : NEW_BONUS),
  }
}
/** 図かん: 見つけた場所の数 */
export const hideCount = (b: HideBook) => ({ got: SPOTS.filter((s) => b.got[s.id]).length, all: SPOTS.length })

/** 見つからないときの手がかり（さがし始めてからの秒）: 1 耳がときどき出る / 2 くすくす笑って、いる方の矢じるしが出る / 3 出てきて、手をふる */
export type HideHint = 0 | 1 | 2 | 3
export const HINTS: readonly [HideHint, number][] = [[1, 6], [2, 15], [3, 30]]

/** まちがえたところから見て、LaRa はどっち（dx = LaRa の x − 押したところの x） */
export function whichWay(dx: number): 'near' | 'right' | 'left' | 'farRight' | 'farLeft' {
  const d = Math.abs(dx)
  return d < 2.6 ? 'near' : d < 9 ? (dx > 0 ? 'right' : 'left') : dx > 0 ? 'farRight' : 'farLeft'
}

// ---------- 端末に覚える ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : 0)
/** 覚えてあるものを読む。こわれたところは外す（この版が知らない場所は、消さずに残す） */
export function readHide(key: string): HideBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}')), day = typeof v.day === 'string' && DAY.test(v.day) ? v.day : null
    const got = Object.entries(obj(v.got)).flatMap(([k, g]): [string, { n: number; first: string }][] => {
      const { n, first } = obj(g)
      return count(n) ? [[k, { n: count(n), first: typeof first === 'string' ? first : '' }]] : []
    })
    return { day, n: day ? count(v.n) : 0, got: Object.fromEntries(got) }
  } catch { return EMPTY_HIDE }
}
export function writeHide(key: string, b: HideBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-hide'))
}
