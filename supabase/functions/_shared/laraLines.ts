// LaRa の新しいことば（表 lara_lines）。会話のついでに思いついたひとりごとと、定期処理が毎日書くひとりごと。
// アプリ（src/features/memory/lines.ts）も同じ決まりで見て、合わないものは言わせない
import { isPrivateTalk, isSecretLike } from './laraMemory.ts'

export type LineScene = 'any' | 'morning' | 'day' | 'evening' | 'late' | 'tap' | 'sleep'
/** 吹き出し 1 つの文字数（お店のセリフと同じ） */
export const BUBBLE_CHARS = 22

/** LaRa は、自分のことを「ララ」と言う（店名の LaRa Club・LaRa Cafe はそのまま）。前にためた言葉も、読むときにそろえる */
export const selfName = (s: string) => s.replace(/([^\x00-\x7f])? ?LaRa(?! ?(?:Club|Cafe))(?: (?=[^\x00-\x7f]))?/g, '$1ララ')

/** 言ってよいことばにする。吹き出しは 1〜3 個、1 つ 22 文字まで。記号・リンク・番号・ないしょの話は言わない。だめなら null */
export function goodSay(parts: unknown): string[] | null {
  if (!Array.isArray(parts)) return null
  const say = parts.map((p) => (typeof p === 'string' ? selfName(p.replace(/\s+/g, ' ').trim()) : '')).filter(Boolean)
  if (!say.length || say.length > 3 || say.some((b) => [...b].length > BUBBLE_CHARS || /[{}[\]<>]/.test(b))) return null
  const all = say.join('')
  return isSecretLike(all) || isPrivateTalk(all) ? null : say
}

/** <memo> の「ひとりごと: …／…」。1 回の返事に 1 つだけ */
export function sayOf(memo: string, said: string): string[] | null {
  const m = memo.match(/^[\s\-*・]*ひとりごと\s*[:：]\s*(.+)$/m)
  return m && !isPrivateTalk(said) ? goodSay(m[1].split(/[／/]/)) : null
}
