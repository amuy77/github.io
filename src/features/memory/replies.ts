import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import type { LaraReplyRow } from '@/lib/supabase/database.types'
import { isMissingTable } from '@/features/publicMenu/api'
import { useUndoableDelete } from '@/lib/useUndoableDelete'
import { fetchAll } from '@/lib/supabase/fetchAll'
import { today } from '@/lib/dates'
import { TALK_MODEL } from '../../../supabase/functions/_shared/laraRules'

/**
 * ためておいた返事（表 lara_replies）。「おはよう」「何さい？」のような、よくある話しかけに、LaRa が使う。
 * 選ぶのは Edge Function lara-chat（_shared/laraStock.ts）。ここは一覧と「忘れさせる」だけ
 */
export type ReplyRow = Pick<LaraReplyRow, 'id' | 'topic' | 'say' | 'act' | 'heard_at' | 'created_at'>

/** 表がまだ無い（20261226000000 の前）なら空 */
async function listReplies(): Promise<ReplyRow[]> {
  try {
    return await fetchAll<ReplyRow>(getSupabase().from('lara_replies').select('id,topic,say,act,heard_at,created_at').order('topic').order('created_at').order('id'))
  } catch (e) { if (isMissingTable(e as { code?: string })) return []; throw e }
}
export const useLaraReplies = () => useQuery({ queryKey: qk.laraReplies, queryFn: listReplies, enabled: isSupabaseConfigured, staleTime: 60_000 })

/** 「忘れさせる」。すぐ消えて、6 秒のあいだは元に戻せる */
export function useForgetReply() {
  const qc = useQueryClient()
  const undoable = useUndoableDelete()
  return (r: ReplyRow) => {
    let was = -1
    undoable('返事', {
      key: r.id,
      hide: () => qc.setQueryData<ReplyRow[]>(qk.laraReplies, (d) => { if (!d) return d; was = d.findIndex((x) => x.id === r.id); return d.filter((x) => x.id !== r.id) }),
      restore: () => qc.setQueryData<ReplyRow[]>(qk.laraReplies, (d) => (!d || d.some((x) => x.id === r.id) ? d : was < 0 ? [...d, r] : [...d.slice(0, was), r, ...d.slice(was)])),
      run: async () => { const { error } = await getSupabase().from('lara_replies').delete().eq('id', r.id); if (error) throw error },
    })
  }
}

/** 今日、LaRa がその場で考えて話した回数（お店のふたりの合計。サーバーの数え方と同じ）。ためた返事・気になる話・お店の相談は入らない。まだ分からなければ null */
export function useTalkedToday() {
  const day = today()
  return useQuery({
    queryKey: qk.laraTalked(day), enabled: isSupabaseConfigured, staleTime: 30_000,
    queryFn: async (): Promise<number | null> => {
      const { count, error } = await getSupabase().from('lara_chat_usage').select('id', { count: 'exact', head: true }).eq('model', TALK_MODEL).gte('created_at', `${day}T00:00:00+09:00`)
      if (error) { if (isMissingTable(error)) return null; throw error }
      return count ?? 0
    },
  })
}
