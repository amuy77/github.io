import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import type { ClubMemberRow, ClubVisitRow } from '@/lib/supabase/database.types'
import { useAuth } from '@/features/auth/AuthProvider'
import { isMissingTable } from '@/features/publicMenu/api'
import type { RewardGiven } from './reward'
import { PREVIEW_SECRET, previewMember, previewVisits, useClubPreview } from './preview'

/** 見本の会員証のとき: データベースには聞かず、作りものを「読めた」ことにして返す（端末にも残さない） */
function sample<T>(q: UseQueryResult<T>, data: T): UseQueryResult<T> {
  return { ...q, data, status: 'success', isPending: false, isLoading: false, isFetching: false, isSuccess: true, isError: false, error: null } as UseQueryResult<T>
}

/** 自分の会員の行。まだ無ければ null（家族とつながっていると、家族の行も読めるので、自分の行だけを選ぶ） */
export function useClubMember(enabled = true) {
  const preview = useClubPreview()
  const uid = useAuth().session?.user.id
  const q = useQuery({
    queryKey: qk.clubMember,
    enabled: enabled && !preview && Boolean(uid),
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_members').select('*').eq('user_id', uid!).maybeSingle()
      if (error) throw error
      return (data as ClubMemberRow | null) ?? null
    },
  })
  const name = preview?.name
  const [now] = useState(() => Date.now())
  const fake = useMemo(() => (name === undefined ? null : previewMember(name, now)), [name, now])
  return fake ? sample<ClubMemberRow | null>(q, fake) : q
}

/** 会員証の合言葉のもと。変わらないので、一度読んだら端末に残して圏外でも会員証を出せるようにする */
export function useClubSecret(enabled = true) {
  const preview = useClubPreview()
  const q = useQuery({
    queryKey: qk.clubSecret,
    enabled: enabled && !preview,
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_member_secrets').select('qr_secret').maybeSingle()
      if (error) throw error
      return (data as { qr_secret: string } | null)?.qr_secret ?? null
    },
  })
  return preview ? sample<string | null>(q, PREVIEW_SECRET) : q
}

/** 来店（スタンプ）。新しい順で、1 日に 1 つ。家族とつながっていれば、家族のだれかが来た日。会員証を開いている間は、押してもらったらすぐ分かるように数秒ごとに読み直す */
export function useClubVisits(enabled = true, watch = false) {
  const preview = useClubPreview()
  const q = useQuery({
    queryKey: qk.clubVisits,
    enabled: enabled && !preview,
    refetchInterval: watch && !preview ? 5000 : false,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_visits').select('id, day, created_at').order('day', { ascending: false }).limit(1000)
      if (error) throw error
      // つながる前に、家族の 2 人が同じ日に来ていたら、その日は 1 つに
      return ((data ?? []) as Pick<ClubVisitRow, 'id' | 'day' | 'created_at'>[]).filter((v, i, all) => v.day !== all[i - 1]?.day)
    },
  })
  // 見本の来た日は、開いたときの「きのう」から（開いている間は変えない）
  const [now] = useState(() => Date.now())
  const fake = useMemo(() => (preview ? previewVisits(now) : null), [preview, now])
  return fake ? sample(q, fake) : q
}

const NO_REWARDS: RewardGiven[] = []
/**
 * お店で受け取ったごほうび（家族とつながっていれば、家族の分）。null: まだ始まっていない（データベースの更新の前）→ 画面では、ごほうびの話をしない。
 * watch: ごほうびが待っている間は、お店で受け取ったらすぐ分かるように、数秒ごとに読み直す
 */
export function useClubRewards(enabled = true, watch = false) {
  const preview = useClubPreview()
  const q = useQuery({
    queryKey: qk.clubRewards,
    enabled: enabled && !preview,
    refetchInterval: watch && !preview ? 5000 : false,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_rewards').select('card_no, created_at').order('card_no', { ascending: false }).limit(1000)
      if (error) { if (isMissingTable(error)) return null; throw error }
      return (data ?? []) as RewardGiven[]
    },
  })
  return preview ? sample<RewardGiven[] | null>(q, NO_REWARDS) : q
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
