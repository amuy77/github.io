import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import type { ClubMemberRow } from '@/lib/supabase/database.types'
import { useClubMember } from './api'
import { useClubPreview } from './preview'

/**
 * 家族で 1 枚のカード: 会員証は 1 人に 1 つのまま、スタンプとごほうびを家族でひとつに数える（家族で来たら、1 回に 1 個）。
 * LaRa のお店も、合言葉を作った人のお店で、みんなで遊ぶ（合わせるのは PlaySyncProvider.tsx。「食べたよ」はひとりずつのまま）。
 * 家族に入るには、家族のだれかのスマホに出る合言葉（6 けた・10 分だけ・1 回だけ）がいる。
 * 数えるのも、つなぐのも、データベースがする（supabase/migrations/20261231000000_club_family.sql）。ここは読むのと、頼むだけ
 */
export const FAMILY_MAX = 8

/** 同じカードを使う人（自分も入る）。呼び名と会員番号だけが見える */
export type FamilyPerson = Pick<ClubMemberRow, 'user_id' | 'display_name' | 'member_no'>

/** 呼び名。まだ付けていない人は「会員さん」 */
export const nameOf = (p: Pick<FamilyPerson, 'display_name'>) => (p.display_name ? `${p.display_name} さん` : '会員さん')
/** 「はな さんと、けん さんの 1 枚」「はな さん・けん さん・そら さんの 1 枚」 */
export function cardOf(people: FamilyPerson[]): string {
  const names = people.map(nameOf)
  return `${names.length === 2 ? names.join('と、') : names.join('・')}の 1 枚`
}

/** 新しい列（family_id）がまだ無い = データベースの更新の前 */
const isMissingColumn = (e: { code?: string }) => e.code === '42703' || e.code === 'PGRST204'

/**
 * 家族（自分が先頭。1 人なら、まだ家族とつながっていない）。null: まだ始まっていない（データベースの更新の前）→ 画面では、家族の話をしない。
 * watch: 合言葉を出している間は、入ってきたらすぐ分かるように読み直す
 */
export function useFamily(watch = false): FamilyPerson[] | null | undefined {
  const preview = useClubPreview()
  const me = useClubMember().data
  const q = useQuery({
    queryKey: qk.clubFamily,
    enabled: !preview,
    refetchInterval: watch && !preview ? 3000 : false,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_members').select('user_id, display_name, member_no, family_id').order('member_no').limit(FAMILY_MAX)
      if (error) { if (isMissingColumn(error)) return null; throw error }
      return (data ?? []) as FamilyPerson[]
    },
  })
  if (!me) return undefined
  if (preview) return [me]
  // 自分の呼び名は、変えたらすぐ合うように、自分の行から
  return q.data && [me, ...q.data.filter((p) => p.user_id !== me.user_id)]
}

export type FamilyProblem = 'bad_code' | 'own_code' | 'wait' | 'in_family' | 'full' | 'no_family' | 'offline' | 'not_ready' | 'failed'
const PROBLEMS: FamilyProblem[] = ['bad_code', 'own_code', 'wait', 'in_family', 'full', 'no_family']

/** うまくいかなかったわけを、LaRa の言葉に */
export function problemText(p: FamilyProblem): string {
  switch (p) {
    case 'bad_code': return '合言葉がちがうか、古いみたい。もう一度見せてもらってね。'
    case 'own_code': return 'これは、自分の合言葉だよ。家族のスマホに入れてね。'
    case 'wait': return '何回もちがったから、ちょっとお休み。10 分たったら、また入れてね。'
    case 'in_family': return 'もう、ほかの家族とつながってるみたい。先にぬけてから、入れてね。'
    case 'full': return `1 枚のカードは、${FAMILY_MAX} 人までだよ。`
    case 'no_family': return 'もう、つながっていないみたい。'
    case 'offline': return 'つながらないみたい。電波のいいところで、もう一度ためしてね。'
    case 'not_ready': return 'まだ準備中だよ。'
    default: return 'うまくいかなかったみたい。もう一度ためしてね。'
  }
}

type Reply = { ok?: boolean; reason?: string; code?: string; expires_at?: string }
/** 受け口に頼む（だれが頼んだかは、受け口がログインの証明で確かめる） */
async function ask(body: Record<string, unknown>): Promise<{ ok: true; reply: Reply } | { ok: false; problem: FamilyProblem }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return { ok: false, problem: 'offline' }
  const { data, error } = await getSupabase().functions.invoke<Reply>('club-auth', { body })
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status
    return { ok: false, problem: status === 503 ? 'not_ready' : status ? 'failed' : 'offline' }
  }
  if (data?.ok) return { ok: true, reply: data }
  const p = PROBLEMS.find((x) => x === data?.reason)
  return { ok: false, problem: p ?? 'failed' }
}

export type FamilyCode = { code: string; until: number }
/** 合言葉を作る（前に作ったものは、使えなくなる） */
export async function makeCode(): Promise<FamilyCode | FamilyProblem> {
  const r = await ask({ action: 'family_code' })
  if (!r.ok) return r.problem
  const until = Date.parse(r.reply.expires_at ?? '')
  return /^\d{6}$/.test(r.reply.code ?? '') && Number.isFinite(until) ? { code: r.reply.code!, until } : 'failed'
}
/** 合言葉で、家族に入る。うまくいったら null */
export async function joinFamily(code: string): Promise<FamilyProblem | null> {
  const r = await ask({ action: 'family_join', code })
  return r.ok ? null : r.problem
}
/** 家族からぬける。who を渡すと、その人をはずす。うまくいったら null（もうつながっていなかったときも） */
export async function leaveFamily(who?: string): Promise<FamilyProblem | null> {
  const r = await ask({ action: 'family_leave', ...(who ? { who } : {}) })
  return r.ok || r.problem === 'no_family' ? null : r.problem
}

/** 家族が変わったら、スタンプとごほうびも数えなおす。LaRa のお店も切りかわる（自分の行の family_id が変わる。finds.ts の shopIdOf） */
export function useFamilyChanged() {
  const qc = useQueryClient()
  return useCallback(() => Promise.all([qk.clubMember, qk.clubFamily, qk.clubVisits, qk.clubRewards].map((queryKey) => qc.invalidateQueries({ queryKey }))), [qc])
}
