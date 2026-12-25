import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import { isMissingTable } from '@/features/publicMenu/api'
import { useClubMember } from './api'
import { useClubPreview } from './preview'

/**
 * 「お店の人に教えてもいいよ」の印（表 club_taste_share）。
 * 行があるあいだだけ、会員証を読んでもらった日に、よく食べる 3 つが、お店の人に見える。消せば、すぐ見えなくなる。
 * 自分の分は自分で、スマホのない子の分は、家族のカードの大人が選ぶ
 */
export interface TasteShare {
  /** 自分の分を、教えている */
  me: boolean
  /** 教えている子（club_kids の id） */
  kids: string[]
}

/** 画面で使う言葉（設定・「食べたもの」・お約束で、同じことを言う） */
export const SHARE_TITLE = 'お店の人に教える'
export const SHARE_NOTE = 'オンにすると、会員証を読んでもらった日に、よく食べる 3 つが、お店の人に見えるよ。日付や回数は見えないよ。いつでもオフにできるよ。子どもの分は、おうちの人が決めてね。'
/** 「食べたもの」の下に出す言葉（オンにしている人の分） */
export const SHARED_SEES = '「お店の人に教える」がオンだから、会員証を読んでもらった日に、よく食べる 3 つが、お店の人に見えるよ。'

/** データベースの行を、画面で使う形に */
export function shareOf(rows: readonly { kid_id: string | null; user_id: string }[], me: string): TasteShare {
  return { me: rows.some((r) => r.kid_id === null && r.user_id === me), kids: [...new Set(rows.flatMap((r) => (r.kid_id ? [r.kid_id] : [])))] }
}

/**
 * いまの印。null: まだ始まっていない（データベースの更新の前）・見本の会員証 → 画面に何も出さない。undefined: 読んでいるところ
 */
export function useTasteShare(enabled = true): TasteShare | null | undefined {
  const preview = useClubPreview()
  const me = useClubMember(enabled).data
  const q = useQuery({
    queryKey: qk.clubTasteShare,
    enabled: enabled && !preview && !!me,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_taste_share').select('kid_id, user_id').limit(100)
      if (error) { if (isMissingTable(error)) return null; throw error }
      return data ?? []
    },
  })
  if (preview) return null
  if (!me || q.data === undefined) return q.isError ? null : undefined
  return q.data === null ? null : shareOf(q.data, me.user_id)
}

/** オンにする・オフにする。kidId が null なら、自分の分。終わったら、読み直す。うまくいったら true */
export function useSetTasteShare() {
  const qc = useQueryClient()
  const me = useClubMember().data
  return useCallback(async (kidId: string | null, on: boolean): Promise<boolean> => {
    if (!me) return false
    const db = getSupabase()
    let failed: boolean
    if (on) {
      const { error } = await db.from('club_taste_share').insert({ user_id: me.user_id, kid_id: kidId })
      // 23505 = もう印がある（家族のだれかが先に選んだ・2 回押した）。それは、うまくいったのと同じ
      failed = !!error && error.code !== '23505'
    } else {
      const q = db.from('club_taste_share').delete()
      const { error } = await (kidId ? q.eq('kid_id', kidId) : q.eq('user_id', me.user_id).is('kid_id', null))
      failed = !!error
    }
    await qc.invalidateQueries({ queryKey: qk.clubTasteShare })
    return !failed
  }, [me, qc])
}
