import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { qk } from '@/lib/supabase/queryKeys'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import type { ClipRow } from '@/lib/supabase/database.types'
import { deleteClip, getClip, insertClip, listClips, updateClip, updateClipsGenre, type ClipInsert, type ClipUpdate } from './api'
import { useHidePendingDeletes } from '@/lib/undoDelete'
import { patchData } from '@/lib/query'

export function useClips(enabled = true) {
  const hide = useHidePendingDeletes<ClipRow>()
  return useQuery({ queryKey: qk.clips, queryFn: listClips, enabled: isSupabaseConfigured && enabled, select: hide })
}

export function useClip(id: string | undefined) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: qk.clip(id ?? ''),
    queryFn: () => getClip(id!),
    enabled: isSupabaseConfigured && !!id,
    initialData: () => qc.getQueryData<ClipRow[]>(qk.clips)?.find((c) => c.id === id) ?? undefined,
    initialDataUpdatedAt: 0, // 一覧から借りた中身は、いま読んだものではない（すぐ読み直す。書く画面は、読み直してから開く）
  })
}

export function useCreateClip() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (row: ClipInsert) => insertClip(row),
    onSuccess: (created) => {
      qc.setQueryData<ClipRow[]>(qk.clips, (old) => [created, ...(old ?? [])])
      qc.invalidateQueries({ queryKey: qk.counts })
      qc.invalidateQueries({ queryKey: ['activity-days'] })
    },
  })
}

export function useUpdateClip() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ClipUpdate }) => updateClip(id, patch),
    onMutate: async ({ id, patch }) => {
      await Promise.all([qc.cancelQueries({ queryKey: qk.clips }), qc.cancelQueries({ queryKey: qk.clip(id) })])
      const back = [
        patchData<ClipRow[]>(qc, qk.clips, (rows) => rows.map((c) => (c.id === id ? { ...c, ...patch } as ClipRow : c))),
        patchData<ClipRow | null>(qc, qk.clip(id), (old) => (old ? { ...old, ...patch } as ClipRow : old)),
      ]
      return { back }
    },
    // 失敗したら一覧も詳細も元に戻す（詳細だけ失敗した変更が残らないように）
    onError: (_e, { id }, ctx) => { ctx?.back.forEach((undo) => undo()); void qc.invalidateQueries({ queryKey: qk.clip(id) }) },
    onSuccess: (updated) => {
      qc.setQueryData<ClipRow[]>(qk.clips, (old) => old?.map((c) => (c.id === updated.id ? updated : c)))
      qc.setQueryData(qk.clip(updated.id), updated)
      // 確認済みにするとトレイのバッジ（counts）が変わる
      qc.invalidateQueries({ queryKey: qk.counts })
    },
  })
}

/** まとめてジャンルを入れ直す。成功したら一覧と詳細のキャッシュを差し替える */
export function useBulkClipGenre() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ ids, genre_id }: { ids: string[]; genre_id: string | null }) => updateClipsGenre(ids, genre_id),
    onSuccess: (_r, { ids, genre_id }) => {
      const set = new Set(ids)
      qc.setQueryData<ClipRow[]>(qk.clips, (old) => old?.map((c) => (set.has(c.id) ? { ...c, genre_id } : c)))
      for (const id of ids) patchData<ClipRow | null>(qc, qk.clip(id), (old) => (old ? { ...old, genre_id } : old))
    },
  })
}

export function useDeleteClip() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (clip: ClipRow) => deleteClip(clip),
    onSuccess: (_r, clip) => {
      qc.setQueryData<ClipRow[]>(qk.clips, (old) => old?.filter((c) => c.id !== clip.id))
      qc.removeQueries({ queryKey: qk.clip(clip.id) })
      qc.invalidateQueries({ queryKey: qk.counts })
      qc.invalidateQueries({ queryKey: ['activity-days'] })
    },
  })
}
