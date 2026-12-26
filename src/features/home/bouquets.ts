/**
 * 花束: 花壇がぜんぶ咲いた（garden.ts）あとの楽しみ。LaRa が花壇の花を少しずつ束ねて、お店のどこかに飾る。
 * - お店側: 花壇がいっぱいになってから、記録した日が 3 日ふえるごとに、ひとつ
 * - LaRa Club（お客さん）: 花壇がいっぱいになってから、スタンプ 1 個で、ひとつ（来てくれた日に、ひとつ）
 * 飾る場所は BOUQUET_SPOTS の順。ぜんぶ飾ったあとは、いちばん前に飾った花びんを、新しい花束に替えていく（空の花びんにはならない）。
 * 数は増えるだけなので、終わりは無い・減らない・枯れない。花は、そのときの季節の花（fourSeasons.ts）。
 * 置き場所と絵は shop3d/bouquetPieces.ts、見せ方は useBouquets.ts
 */
import { GARDEN_PLOTS } from './garden'

/** 飾る場所（この順に）: カウンター・まん中のテーブル・入口に近いテーブル・窓ぎわ・本だなの上 */
export const BOUQUET_SPOTS = ['counter', 'table', 'table2', 'window', 'shelf'] as const
export type BouquetSpot = (typeof BOUQUET_SPOTS)[number]

/** お店側の花壇がいっぱいになる「記録した日」の数（garden.ts の shopGarden と同じ。テストで確かめている） */
export const SHOP_GARDEN_FULL_AT = 22
/** お店側: 記録した日が、この数ふえるごとに、ひとつ */
export const SHOP_BOUQUET_EVERY = 3

const whole = (n: number) => Math.max(0, Math.floor(n) || 0)
/** お店側: 植えた日からの記録した日の数 → これまでに作った花束の数 */
export const shopBouquets = (activeDays: number) => Math.floor(whole(whole(activeDays) - SHOP_GARDEN_FULL_AT) / SHOP_BOUQUET_EVERY)
/** LaRa Club: スタンプの数 → これまでに作った花束の数 */
export const clubBouquets = (stamps: number) => whole(whole(stamps) - GARDEN_PLOTS)

/** 作った数が count のとき、spot 番目の場所に飾ってあるのは、何こめの花束か（まだ無ければ 0） */
export function bouquetAt(spot: number, count: number): number {
  const n = whole(count), size = BOUQUET_SPOTS.length
  return n <= spot ? 0 : n - ((n - 1 - spot) % size)
}
/** n こめの花束を飾る場所（1 こめから） */
export const bouquetSpot = (n: number): BouquetSpot => BOUQUET_SPOTS[(Math.max(1, whole(n)) - 1) % BOUQUET_SPOTS.length]

/** 前に見たときの数（ふえたことに LaRa が気づけるよう、この端末に覚えておく）。まだ見たことがなければ null */
export function readBouquetSeen(key: string): number | null {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return null
    const n = Number(raw)
    return Number.isFinite(n) ? whole(n) : null
  } catch { return null }
}
export function writeBouquetSeen(key: string, n: number) {
  try { localStorage.setItem(key, String(whole(n))) } catch { /* 覚えられなくても、花束は飾れる */ }
}
