/**
 * LaRa のお店（3D の世界）を、お客さんのスタンプの数でにぎやかにする。
 * 来てくれるたびに鉢植えの葉が 1 枚ふえ、3 / 10 / 20 個で飾り（ガーランドの灯り・写真・花びん）が 1 つずつふえる。
 * 本・メモ・黒板の文字は、だれが見ても同じ（お店の中身は見せない。にぎわいの絵だけ）。
 * 庭の花壇（features/home/garden.ts）とテラスの家具（features/home/terrace.ts の 2 / 5 / 8 / 14 / 18 個）も、スタンプで育つ
 */
export const WORLD_DECOR_AT = [3, 10, 20] as const
/** 鉢植えの葉の数（お店の絵にあるのは 14 枚まで） */
const LEAVES_MAX = 14
const LEAVES_START = 3

export function worldCounts(stamps: number): { books: number; cards: number; chalk: number; inbox: number; leaves: number; decor: number } {
  const n = Math.max(0, Math.floor(stamps))
  return { books: 14, cards: 7, chalk: 12, inbox: 0, leaves: Math.min(LEAVES_MAX, LEAVES_START + n), decor: WORLD_DECOR_AT.filter((at) => n >= at).length }
}
