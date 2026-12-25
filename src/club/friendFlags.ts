import type { Say, Speaker } from '@/features/home/shop3d/laraVoice'
import type { FriendFlag } from '@/features/home/shop3d/friendFlags'
import { friendName, type Friend } from './friends'

/**
 * LaRa のお店の前に立つ、友だちの小さな旗（3D は shop3d/friendFlags.ts）。
 * - 友だちが「今いるよ」を出していて、こちらに見せると選んでいる間だけ: 開いた旗。「行くよ」の日が今日なら: まいてある旗
 * - いま遊んでいる人（自分・スマホのない子）の友だちの分だけ
 * - 何時に来たか・いつまでかは、出さない。スマホの知らせも、LaRa から言いだすこともしない（旗をさわったときだけ、だれの旗か教える）
 */
const COLORS = [0xe58a78, 0x6fae9b, 0x5b9bc4, 0xd39a3a, 0x9d86bd, 0x7fa65a]
const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
/** 頭文字（呼び名を付けていない人は「友」） */
export const initialOf = (name: string): string => Array.from(name.trim())[0] ?? '友'

export type FlagFriend = { id: string; name: string; open: boolean }
/** 旗を出す友だち。いまいる人が先。whose: いま遊んでいる人（null = 自分）。today: 日本の今日 */
export function flagFriends(friends: readonly Friend[] | null | undefined, whose: string | null, today: string): FlagFriend[] {
  return (friends ?? [])
    .filter((f) => f.mine === whose && (f.here || f.coming === today))
    .map((f) => ({ id: f.id, name: f.mine ? friendName(f) : friendName(f).replace(' さん', 'さん'), open: f.here }))
    .sort((a, b) => Number(b.open) - Number(a.open) || (a.id < b.id ? -1 : 1))
}
export const flagsFor = (list: readonly FlagFriend[]): FriendFlag[] =>
  list.map((f) => ({ id: f.id, initial: initialOf(f.name === '会員さん' || f.name === 'お友だち' ? '' : f.name), color: COLORS[hash(f.id) % COLORS.length], open: f.open }))

/** 旗をさわったとき: だれの旗か（3 つまで。多いときは、あとは本数だけ） */
export function flagSay(list: readonly FlagFriend[], speaker: Speaker): Say {
  const say = speaker === 'luru'
    ? (f: FlagFriend) => (f.open ? `${f.name}、いま、ほんもののお店におるじ` : `${f.name}は、今日、来るとよ`)
    : (f: FlagFriend) => (f.open ? `${f.name}、いま、ほんもののお店にいるよ` : `${f.name}は、今日、来るって`)
  const out = list.slice(0, 3).map(say), more = list.length - 3
  if (more > 0) out[2] = speaker === 'luru' ? `ほかにも、旗が${more + 1}本あるじ` : `ほかにも、旗が${more + 1}本あるよ`
  return out
}
