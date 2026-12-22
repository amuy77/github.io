// LaRa の新しいことば（表 lara_lines）。会話のついでに思いついたひとりごとと、定期処理が毎日書くひとりごと。
// アプリ（src/features/memory/lines.ts）も同じ決まりで見て、合わないものは言わせない
import { isPrivateTalk, isSecretLike } from './laraMemory.ts'

export type LineScene = 'any' | 'morning' | 'day' | 'evening' | 'late' | 'tap' | 'sleep'
/** 吹き出し 1 つの文字数（お店のセリフと同じ） */
export const BUBBLE_CHARS = 22

/** 言ってよいことばにする。吹き出しは 1〜3 個、1 つ 22 文字まで。記号・リンク・番号・ないしょの話は言わない。だめなら null */
export function goodSay(parts: unknown): string[] | null {
  if (!Array.isArray(parts)) return null
  const say = parts.map((p) => (typeof p === 'string' ? p.replace(/\s+/g, ' ').trim() : '')).filter(Boolean)
  if (!say.length || say.length > 3 || say.some((b) => [...b].length > BUBBLE_CHARS || /[{}[\]<>]/.test(b))) return null
  const all = say.join('')
  return isSecretLike(all) || isPrivateTalk(all) ? null : say
}

/** <memo> の「ひとりごと: …／…」。1 回の返事に 1 つだけ */
export function sayOf(memo: string, said: string): string[] | null {
  const m = memo.match(/^[\s\-*・]*ひとりごと\s*[:：]\s*(.+)$/m)
  return m && !isPrivateTalk(said) ? goodSay(m[1].split(/[／/]/)) : null
}
