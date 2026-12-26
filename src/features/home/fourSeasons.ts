/**
 * 島の四季: 花壇の花と野菜・公園と森の木・草の間の小さな花が、本物の季節で変わる（日付だけで決まる。だれが見ても同じ）。
 * 変わるのは見た目だけ。花壇の育った数（garden.ts）は、季節が変わっても減らない（植えかえても、咲いているところは咲いたまま）。
 * お店側のホームと LaRa Club で同じ決まり。絵は shop3d/seasonPieces.ts
 */
import { today } from '@/lib/dates'

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
/** 月で決める: 3〜5 月 = 春、6〜8 月 = 夏、9〜11 月 = 秋、12〜2 月 = 冬（畑の種・メニュー図鑑と同じ区切り） */
export function seasonOf(date: string): Season {
  const m = Number(date.slice(5, 7))
  return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter'
}

/**
 * 木の様子。宮崎の暦に合わせる: 桜は 3 月 20 日ごろ〜4 月 10 日ごろ、紅葉は平地では遅くて 11 月 15 日ごろ〜12 月 15 日ごろ。
 * それ以外は緑（宮崎は、冬も緑の木が多い）。4 月 11 日〜5 月は、若葉の明るい緑
 */
export type TreeLook = 'green' | 'blossom' | 'fresh' | 'red'
export function treeLookOf(date: string): TreeLook {
  const d = date.slice(5)
  if (d >= '03-20' && d <= '04-10') return 'blossom'
  if (d >= '04-11' && d <= '05-31') return 'fresh'
  if (d >= '11-15' && d <= '12-15') return 'red'
  return 'green'
}

/** LaRa が教えること: 花壇の植えかえ（季節）か、木のこと（桜・紅葉） */
export type SeasonNews = Season | 'blossom' | 'red'

const KEYS = { shop: 'lara.home.season', club: 'lara.club.season' } as const
const treeNews = (date: string) => { const t = treeLookOf(date); return t === 'blossom' || t === 'red' ? t : '' }
type Told = { season: string; tree: string }
function read(who: keyof typeof KEYS): Told | null {
  try { const [season, tree = ''] = (localStorage.getItem(KEYS[who]) ?? '').split(':'); return season ? { season, tree } : null } catch { return { season: 'none', tree: '' } }
}
function write(who: keyof typeof KEYS, t: Told) {
  try { localStorage.setItem(KEYS[who], `${t.season}:${t.tree}`) } catch { /* 覚えられなくても、島は変わる */ }
}
/**
 * 前に開いたときから、島の様子が変わったか。変わっていれば、その話をひとつ（桜と紅葉が先。花壇のことは、また次に開いたとき）。
 * はじめて開いた人には言わない（前の姿を知らないので）。桜が散った・紅葉が終わったことも、言わない
 */
export function seasonTurned(who: 'shop' | 'club', date = today()): SeasonNews | null {
  const told = read(who), season = seasonOf(date), tree = treeNews(date)
  if (!told) { write(who, { season, tree }); return null }
  if (told.season === 'none') return null   // 覚えられない端末では、開くたびに言ってしまうので、言わない
  if (tree && told.tree !== tree) return tree
  if (told.tree && !tree) write(who, { ...told, tree: '' })
  return told.season === season ? null : season
}
/** 話したので、覚えておく（話すまでは覚えない: 言いそびれても、次に言える） */
export function markSeason(who: 'shop' | 'club', news: SeasonNews) {
  const told = read(who) ?? { season: '', tree: '' }
  write(who, news === 'blossom' || news === 'red' ? { ...told, tree: news } : { ...told, season: news })
}
