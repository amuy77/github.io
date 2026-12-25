import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase/client'
import { NOT_FOUND } from '@/lib/supabase/rpc'
import { qk } from '@/lib/supabase/queryKeys'
import { useClubMember } from './api'
import { noteOf, type FriendNote } from './friendWords'
import { useClubPreview } from './preview'

/**
 * お店でできた友だち ①: 合言葉で、友だちになる。
 * - 友だちになれるのは、お店にいるときだけ（合言葉を作る人も、入れる人も、その日のスタンプをもらっていること）
 * - おとなどうし・子どもどうしだけ。スマホのない子の分は、おうちの人のスマホで、おうちの人がつなぐ
 * - 相手について見えるのは、呼び名だけ。メッセージは送れない
 * お店でできた友だち ②: 伝言。お店に来た日にだけ、選ぶ言葉（3 つまで）を 1 通あずけられる。相手は、次にお店に来たときに受け取る
 * （言葉は club/friendWords.ts。決まりは supabase/migrations/20270110000000_club_friend_notes.sql）
 * - いつでもはずせる。相手には知らせない
 * 数えるのも、確かめるのも、データベースがする（supabase/migrations/20270109000000_club_friends.sql）。ここは読むのと、頼むだけ
 */
export const FRIEND_MAX = 30

/**
 * 友だち 1 人。mine: だれの友だちか（null = 自分・あれば、家族のカードにいる子の id）。name: 相手の呼び名（付けていない人は空）
 * sent: こちらがあずけた伝言（相手が受け取ったかは、分からない）。got: 相手から受け取った伝言（お店に来るまでは、届かない）
 */
export type Friend = { id: string; mine: string | null; name: string; sent: FriendNote | null; got: FriendNote | null }

/** 呼び名。おとなは「〜 さん」（まだ付けていない人は「会員さん」）。子どもは、呼び名のまま */
export const friendName = (f: Pick<Friend, 'mine' | 'name'>) => (f.mine ? f.name || 'お友だち' : f.name ? `${f.name} さん` : '会員さん')

export type FriendProblem = 'bad_code' | 'own_code' | 'mismatch' | 'wait' | 'not_today' | 'no_kid' | 'full' | 'their_full' | 'busy' | 'no_friend' | 'bad_note' | 'offline' | 'not_ready' | 'failed'
const PROBLEMS: FriendProblem[] = ['bad_code', 'own_code', 'mismatch', 'wait', 'not_today', 'no_kid', 'full', 'their_full', 'busy', 'no_friend', 'bad_note']

/** うまくいかなかったわけを、LaRa の言葉に */
export function friendProblemText(p: FriendProblem): string {
  switch (p) {
    case 'bad_code': return '合言葉がちがうか、古いみたい。もう一度見せてもらってね。'
    case 'own_code': return 'これは、自分の家族の合言葉だよ。友だちのスマホに入れてね。'
    case 'mismatch': return 'おとなどうし・子どもどうしだけだよ。「だれの友だち？」を、合わせてね。'
    case 'wait': return '何回もちがったから、ちょっとお休み。10 分たったら、また入れてね。'
    case 'not_today': return '友だちになれるのは、お店に来た日だけだよ。スタンプをもらってから、もう一度ためしてね。'
    case 'no_kid': return 'その子は、もういないみたい。家族のだれかが消したのかも。'
    case 'full': return `友だちは、${FRIEND_MAX} 人までだよ。`
    case 'their_full': return `相手の友だちが、もう ${FRIEND_MAX} 人いるみたい。`
    case 'no_friend': return 'もう、友だちではないみたい。相手がはずしたのかも。'
    case 'offline': return 'つながらないみたい。電波のいいところで、もう一度ためしてね。'
    case 'not_ready': return 'まだ準備中だよ。'
    default: return 'うまくいかなかったみたい。もう一度ためしてね。'
  }
}

type Reply = { ok?: boolean; reason?: string; code?: string; expires_at?: string; name?: string; already?: boolean }
/** 受け口に頼む（だれが頼んだかは、受け口がログインの証明で確かめる）。400 = 受け口が古くて、まだ友だちを知らない */
async function ask(body: Record<string, unknown>): Promise<{ ok: true; reply: Reply } | { ok: false; problem: FriendProblem }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return { ok: false, problem: 'offline' }
  const { data, error } = await getSupabase().functions.invoke<Reply>('club-auth', { body })
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status
    return { ok: false, problem: status === 503 || status === 400 ? 'not_ready' : status ? 'failed' : 'offline' }
  }
  if (data?.ok) return { ok: true, reply: data }
  const p = PROBLEMS.find((x) => x === data?.reason)
  return { ok: false, problem: p ?? 'failed' }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
/** サーバーの答えを、画面で使う形に（形のちがう行は、捨てる） */
export function friendsOf(v: unknown): Friend[] {
  if (!Array.isArray(v)) return []
  const out: Friend[] = []
  for (const x of v as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !UUID.test(x.id)) continue
    const mine = typeof x.mine === 'string' && UUID.test(x.mine) ? x.mine : null
    out.push({ id: x.id, mine, name: typeof x.name === 'string' ? x.name.slice(0, 20) : '', sent: noteOf(x.sent), got: noteOf(x.got) })
  }
  return out
}

/**
 * 自分と、家族のカードにいる子の、友だち。null: まだ始まっていない（データベースの更新の前）→ 画面では、友だちの話をしない。
 * 見本の会員証では、だれもいない。watch: 合言葉を出している間は、入ってきたらすぐ分かるように読み直す
 */
export function useFriends(watch = false): Friend[] | null | undefined {
  const preview = useClubPreview()
  const me = useClubMember().data
  const q = useQuery({
    queryKey: qk.clubFriends,
    enabled: !preview && !!me,
    staleTime: 60_000,
    refetchInterval: watch && !preview ? 3000 : false,
    // 読むのは、データベースの関数を直接（だれの分かは、ログインの証明で決まる）。関数がまだ無い = データベースの更新の前
    queryFn: async (): Promise<Friend[] | null> => {
      const { data, error } = await getSupabase().rpc('club_friends')
      if (error) { if (error.code === NOT_FOUND) return null; throw error }
      return friendsOf((data as { friends?: unknown } | null)?.friends)
    },
  })
  if (!me) return undefined
  return preview ? NOBODY : q.data
}
const NOBODY: Friend[] = []

export type FriendCode = { code: string; until: number }
/** 合言葉を作る（前に作ったものは、使えなくなる）。kid: スマホのない子の分なら、その子の id */
export async function makeFriendCode(kid: string | null): Promise<FriendCode | FriendProblem> {
  const r = await ask({ action: 'friend_code', ...(kid ? { kid } : {}) })
  if (!r.ok) return r.problem
  const until = Date.parse(r.reply.expires_at ?? '')
  return /^\d{6}$/.test(r.reply.code ?? '') && Number.isFinite(until) ? { code: r.reply.code!, until } : 'failed'
}
/** 合言葉で、友だちになる。うまくいったら、相手の呼び名（already: もう友だちだった） */
export async function joinFriend(code: string, kid: string | null): Promise<{ name: string; already: boolean } | FriendProblem> {
  const r = await ask({ action: 'friend_join', code, ...(kid ? { kid } : {}) })
  if (!r.ok) return r.problem
  return { name: typeof r.reply.name === 'string' ? r.reply.name.slice(0, 20) : '', already: r.reply.already === true }
}
/** 友だちをはずす。うまくいったら null（もう無かったときも） */
export async function removeFriend(id: string): Promise<FriendProblem | null> {
  const r = await ask({ action: 'friend_remove', id })
  return r.ok ? null : r.problem
}

/** 伝言でうまくいかなかったわけ（お店に来ていない日は、伝言の言い方で） */
export const noteProblemText = (p: FriendProblem) => (p === 'not_today' ? '伝言は、お店に来た日にのこせるよ。スタンプをもらってから、もう一度ためしてね。' : friendProblemText(p))
/** 伝言をあずける（前にあずけたものは、入れかわる）。うまくいったら null */
export async function leaveNote(id: string, note: FriendNote): Promise<FriendProblem | null> {
  const r = await ask({ action: 'friend_note', id, words: note.w, ...(note.m ? { miyazaki: true } : {}) })
  return r.ok ? null : r.problem
}
/** あずけた伝言を、取り消す。うまくいったら null（もう無かったときも） */
export async function clearNote(id: string): Promise<FriendProblem | null> {
  const r = await ask({ action: 'friend_note_clear', id })
  return r.ok ? null : r.problem
}

/** 友だちが変わったら、読み直す */
export function useFriendsChanged() {
  const qc = useQueryClient()
  return useCallback(() => qc.invalidateQueries({ queryKey: qk.clubFriends }), [qc])
}
