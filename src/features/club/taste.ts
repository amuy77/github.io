import { useQuery } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'

/**
 * 会員証を読んだ人の「よく食べるもの」（お店の画面）。
 * 見えるのは、本人（子どもの分は、おうちの人）が「お店の人に教えてもいいよ」と選んだ分だけ・その家族の会員証を今日読んでいるときだけ。
 * データベースの関数 club_taste が、名前（3 つまで）だけを返す。日付や回数は、来ない
 */
export interface Taste {
  /** 会員証の本人の分。選んでいない・まだ何も食べていないときは空 */
  me: string[]
  /** 選ばれている子の分（呼び名と、よく食べるもの） */
  kids: { name: string; top: string[] }[]
}

/** 1 人に出すのは 3 つまで（サーバーも 3 つまでしか返さないが、二重に） */
export const TASTE_TOP = 3
const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, TASTE_TOP) : [])

/** データベースの返事を、画面に出す形に。見せるものが無いとき（選んでいない・今日読んでいない・形がちがう）は null */
export function tasteOf(v: unknown): Taste | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  if (r.ok !== true) return null
  const me = names(r.me)
  const kids = (Array.isArray(r.kids) ? (r.kids as Record<string, unknown>[]) : []).flatMap((k) => {
    const name = typeof k?.name === 'string' ? k.name.trim() : '', top = names(k?.top)
    return name && top.length ? [{ name, top }] : []
  })
  return me.length || kids.length ? { me, kids } : null
}

/** 画面に出す 1 行（「・」でつなぐ） */
export const tasteLine = (top: string[]) => top.join('・')

/** 読んだ会員の「よく食べるもの」。うまく読めなくても、スタンプのじゃまはしない（何も出さないだけ） */
export function useClubTaste(memberNo: number | null, day: string) {
  return useQuery({
    queryKey: qk.clubTaste(memberNo ?? 0, day), enabled: isSupabaseConfigured && memberNo !== null, staleTime: 0, gcTime: 60_000, retry: false,
    queryFn: async (): Promise<Taste | null> => {
      const { data, error } = await getSupabase().rpc('club_taste', { p_member_no: memberNo! })
      return error ? null : tasteOf(data)
    },
  })
}
