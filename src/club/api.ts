import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import type { ClubMemberRow, ClubVisitRow } from '@/lib/supabase/database.types'

/** 自分の会員の行（RLS で自分の 1 行だけが返る）。まだ無ければ null */
export function useClubMember(enabled = true) {
  return useQuery({
    queryKey: qk.clubMember,
    enabled,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_members').select('*').maybeSingle()
      if (error) throw error
      return (data as ClubMemberRow | null) ?? null
    },
  })
}

/** 会員証の合言葉のもと。変わらないので、一度読んだら端末に残して圏外でも会員証を出せるようにする */
export function useClubSecret(enabled = true) {
  return useQuery({
    queryKey: qk.clubSecret,
    enabled,
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_member_secrets').select('qr_secret').maybeSingle()
      if (error) throw error
      return (data as { qr_secret: string } | null)?.qr_secret ?? null
    },
  })
}

/** 自分の来店（スタンプ）。新しい順。会員証を開いている間は、押してもらったらすぐ分かるように数秒ごとに読み直す */
export function useClubVisits(enabled = true, watch = false) {
  return useQuery({
    queryKey: qk.clubVisits,
    enabled,
    refetchInterval: watch ? 5000 : false,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_visits').select('id, day, created_at').order('day', { ascending: false }).limit(1000)
      if (error) throw error
      return (data ?? []) as Pick<ClubVisitRow, 'id' | 'day' | 'created_at'>[]
    },
  })
}

/** 呼び名を変える（自分の行だけ・この列だけ変えられる） */
export function useRenameMember() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, name }: { userId: string; name: string }) => {
      const { data, error } = await getSupabase().from('club_members').update({ display_name: name }).eq('user_id', userId).select('*').single()
      if (error) throw error
      return data as ClubMemberRow
    },
    onSuccess: (row) => qc.setQueryData(qk.clubMember, row),
  })
}
