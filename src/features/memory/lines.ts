import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import type { LaraLineRow } from '@/lib/supabase/database.types'
import { isMissingTable } from '@/features/publicMenu/api'
import { useSession } from '@/features/auth/useSession'
import { useShopMembers } from '@/features/settings/shopHooks'
import { setKnownLines, setLearnedLines, setVoiceFamily } from '@/features/home/shop3d/laraVoice'
import { useUndoableDelete } from '@/lib/useUndoableDelete'
import { today } from '@/lib/dates'
import { useMemories } from './api'
import { knownLines, readQuiz } from './quiz'
import { goodSay } from '../../../supabase/functions/_shared/laraLines'

/** お店で言うのは、新しいほうから 300 個まで（古いことばは、だんだん言わなくなる） */
const KEEP = 300

/** LaRa の新しいことば（新しい順）。表がまだ無い（20261222010000 の前）なら空。決まりに合わないものは外す */
async function listLines(): Promise<LaraLineRow[]> {
  const { data, error } = await getSupabase().from('lara_lines').select('*').order('created_at', { ascending: false }).order('id').limit(KEEP)
  if (error) { if (isMissingTable(error)) return []; throw error }
  return (data as LaraLineRow[]).flatMap((l) => { const say = goodSay(l.say); return say ? [{ ...l, say }] : [] })
}

export const useLaraLines = () => useQuery({ queryKey: qk.laraLines, queryFn: listLines, enabled: isSupabaseConfigured, staleTime: 10 * 60_000 })

/** お店の LaRa に、おぼえた言葉と、家族のことで覚えていることと、いま話している家族の呼び名を渡す（3D のお店を開いているあいだ） */
export function useLaraVoice() {
  const lines = useLaraLines().data
  const { userId } = useSession()
  const members = useShopMembers().data
  const name = members?.find((m) => m.user_id === userId)?.display_name ?? ''
  const memories = useMemories().data
  useEffect(() => { setLearnedLines(lines ?? []) }, [lines])
  useEffect(() => { setVoiceFamily(name) }, [name])
  useEffect(() => { setKnownLines(knownLines(memories?.rows ?? [], name.trim(), (members ?? []).map((m) => m.display_name.trim()), readQuiz(), today())) }, [memories, members, name])
}

/** 「忘れさせる」。すぐ消えて、6 秒のあいだは元に戻せる */
export function useForgetLine() {
  const qc = useQueryClient()
  const undoable = useUndoableDelete()
  return (l: LaraLineRow) => {
    const set = (f: (rows: LaraLineRow[]) => LaraLineRow[]) => qc.setQueryData<LaraLineRow[]>(qk.laraLines, (d) => d && f(d))
    undoable('ことば', {
      key: l.id,
      hide: () => set((rows) => rows.filter((x) => x.id !== l.id)),
      restore: () => set((rows) => (rows.some((x) => x.id === l.id) ? rows : [...rows, l].sort((a, b) => b.created_at.localeCompare(a.created_at)))),
      run: async () => { const { error } = await getSupabase().from('lara_lines').delete().eq('id', l.id); if (error) throw error },
    })
  }
}
