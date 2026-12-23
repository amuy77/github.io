/** 吹き出し 1 つを出しておく時間（ミリ秒。短いセリフほど早く次へ） */
export const bubbleMs = (text: string) => 1600 + text.length * 90

/** 吹き出しの 1 行に入る文字数（お店側 13px・幅 240px、LaRa Club 14px・幅 260px のどちらでも入る数） */
export const BUBBLE_LINE = 16
/** ここで分けたい文字（このあとで行を変える） */
const BREAK_AFTER = /[。、？！…]/
/** 行のあたまに来てはいけない文字（小さいかな・のばす音・句読点・閉じかっこ） */
const NO_HEAD = /[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮー。、？！…）」』〜]/

/**
 * 長いセリフを 2 行に分ける。1 行に入るならそのまま。
 * 句読点のあと（まん中にいちばん近いところ）で分ける。句読点が無い・片方が長すぎるときは、まん中で分ける。
 * ブラウザまかせだと「…あるの」の「の」だけが 2 行目に落ちることがあるので、自分で分ける
 */
export function bubbleLines(text: string, max = BUBBLE_LINE): string[] {
  const chars = [...text]
  if (chars.length <= max) return [text]
  const mid = chars.length / 2
  let best = 0, bestGap = Infinity
  for (let i = 1; i < chars.length; i++) {
    if (!BREAK_AFTER.test(chars[i - 1]) || NO_HEAD.test(chars[i])) continue
    const gap = Math.abs(i - mid)
    if (gap < bestGap) { best = i; bestGap = gap }
  }
  let cut = best && Math.max(best, chars.length - best) <= max ? best : Math.ceil(mid)
  // まん中で分けるとき、行のあたまに小さいかなや句読点が来ないよう、少し後ろへずらす
  while (cut < chars.length - 1 && NO_HEAD.test(chars[cut])) cut++
  return [chars.slice(0, cut).join(''), chars.slice(cut).join('')]
}
