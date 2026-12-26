import { phrases } from '@/lib/phrases'

/** 吹き出し 1 つを出しておく時間（ミリ秒。短いセリフほど早く次へ） */
export const bubbleMs = (text: string) => 1600 + text.length * 90

/** 吹き出しの 1 行に入る文字数（お店側 13px・幅 240px、LaRa Club 14px・幅 260px のどちらでも入る数） */
export const BUBBLE_LINE = 16
/** ここで分けたい文字（このあとで行を変える） */
const BREAK_AFTER = /[。、？！…]/
/** 行のあたまに来てはいけない文字（小さいかな・のばす音・句読点・閉じかっこ） */
const NO_HEAD = /[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮー。、？！…）」』〜]/

/** まん中にいちばん近い、言葉の切れ目（lib/phrases.ts）。どちらかの行に入りきらないなら 0 */
function wordCut(text: string, max: number): number {
  const total = [...text].length
  let at = 0, best = 0
  for (const p of phrases(text)) {
    at += [...p].length
    if (Math.max(at, total - at) <= max && (!best || Math.abs(at - total / 2) < Math.abs(best - total / 2))) best = at
  }
  return best
}
/** 文字数のまん中。行のあたまに小さいかなや句読点が来ないよう、少し後ろへずらす */
function middle(chars: string[]): number {
  let cut = Math.ceil(chars.length / 2)
  while (cut < chars.length - 1 && NO_HEAD.test(chars[cut])) cut++
  return cut
}

/**
 * 長いセリフを 2 行に分ける。1 行に入るならそのまま。
 * 句読点のあと（まん中にいちばん近いところ）で分ける。句読点が無い・片方が長すぎるときは、まん中に近い、言葉の切れ目で分ける。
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
  const cut = best && Math.max(best, chars.length - best) <= max ? best : wordCut(text, max) || middle(chars)
  return [chars.slice(0, cut).join(''), chars.slice(cut).join('')]
}
