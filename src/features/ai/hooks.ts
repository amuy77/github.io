import { useCallback, useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { qk } from '@/lib/supabase/queryKeys'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import type { AiJobKind, AiJobRow } from '@/lib/supabase/database.types'
import { NOT_WAKING, addPreference, cancelJob, deletePreference, enqueueJob, getWakeState, listJobs, listPreferences, retryJob, updatePreference, whenRead, type WakeState } from './api'

const isWaiting = (j: AiJobRow) => j.status === 'pending' || j.status === 'processing'

/** 預けた仕事。待っているものがあるあいだは、こまめに見に行く。読み終わったら、届いたカードもその場で読み直す */
export function useAiJobs() {
  const qc = useQueryClient()
  const jobs = useQuery({
    queryKey: qk.aiJobs, queryFn: listJobs, enabled: isSupabaseConfigured,
    refetchInterval: (q) => ((q.state.data as AiJobRow[] | undefined)?.some(isWaiting) ? 15_000 : 60_000),
  })
  const waiting = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!jobs.data) return
    const arrived = jobs.data.some((j) => j.status === 'done' && waiting.current.has(j.id))
    waiting.current = new Set(jobs.data.filter(isWaiting).map((j) => j.id))
    if (arrived) for (const queryKey of [qk.recipes, qk.clips, qk.counts, qk.aiPreferences]) void qc.invalidateQueries({ queryKey })
  }, [jobs.data, qc])
  return jobs
}

/** いつ読んでもらえるかの言い方（「数分くらいで」か「15:00 ごろ」） */
export function useWhenRead() {
  const wake = useQuery({ queryKey: qk.aiWake, queryFn: getWakeState, enabled: isSupabaseConfigured, staleTime: 60_000 }).data ?? NOT_WAKING
  const when = useCallback((worker: keyof WakeState = 'first') => whenRead(wake, worker), [wake])
  return { wake, when }
}

export function useEnqueueJob() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ kind, payload }: { kind: AiJobKind; payload: Parameters<typeof enqueueJob>[1] }) => enqueueJob(kind, payload),
    onSuccess: () => { qc.invalidateQueries({ queryKey: qk.aiJobs }); qc.invalidateQueries({ queryKey: qk.counts }) },
  })
}

export function useJobActions() {
  const qc = useQueryClient()
  const inv = () => { qc.invalidateQueries({ queryKey: qk.aiJobs }); qc.invalidateQueries({ queryKey: qk.counts }) }
  return {
    cancel: useMutation({ mutationFn: cancelJob, onSuccess: inv }),
    retry: useMutation({ mutationFn: retryJob, onSuccess: inv }),
  }
}

export function usePreferences() {
  return useQuery({ queryKey: qk.aiPreferences, queryFn: listPreferences, enabled: isSupabaseConfigured })
}

export function usePreferenceActions() {
  const qc = useQueryClient()
  const inv = () => qc.invalidateQueries({ queryKey: qk.aiPreferences })
  return {
    update: useMutation({ mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof updatePreference>[1] }) => updatePreference(id, patch), onSuccess: inv }),
    remove: useMutation({ mutationFn: deletePreference, onSuccess: inv }),
    add: useMutation({ mutationFn: addPreference, onSuccess: inv }),
  }
}
