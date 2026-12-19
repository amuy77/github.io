/**
 * 浜辺に落ちているもの（1 日 1 つのたからもの）を、3D の砂浜のどこに置くか。
 * お店側のホームと LaRa Club の「LaRa のお店」で同じ決まり（その日に何が落ちているかは album.ts の treasureOf）。
 */

/**
 * 置き場所の候補（砂浜の上の x, z。LaRa が歩いて行けて、パラソル・タオル・岩・流木・LaRa がいつも立つ場所から離れた所）。
 * 画面の形（スマホの縦長・パソコンの横長）で見えている砂浜がちがうので、左から右まで広く用意しておく
 */
export const BEACH_SPOTS: [number, number][] = [
  [-1.7, 9.2], [-0.7, 9.6], [-1.2, 10.1], [0.2, 9.1], [0.9, 9.8],
  [2.2, 9.2], [2.1, 10.3], [3.1, 9.8], [4.1, 9.3], [3.9, 10.3],
]

const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }

/**
 * その日の置き場所。画面に見えていて指で押せる候補（ok: BEACH_SPOTS の番号）の中から、日付で決める（同じ日・同じ画面なら同じ場所）。
 * 見えている候補が 1 つも無いときは、ぜんぶの中から（「そと」へ出れば見つかる）
 */
export function beachSpot(date: string, ok: number[]): [number, number] {
  const from = ok.filter((i) => i >= 0 && i < BEACH_SPOTS.length)
  const list = from.length ? from : BEACH_SPOTS.map((_, i) => i)
  return BEACH_SPOTS[list[hash(`${date}/beach`) % list.length]]
}
