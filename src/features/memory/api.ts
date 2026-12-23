import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { fetchAll } from '@/lib/supabase/fetchAll'
import { qk } from '@/lib/supabase/queryKeys'
import type { LaraMemoryRow } from '@/lib/supabase/database.types'
import { isMissingTable } from '@/features/publicMenu/api'
import { useSession } from '@/features/auth/useSession'
import { useShopMembers } from '@/features/settings/shopHooks'
import { useUndoableDelete } from '@/lib/useUndoableDelete'
import { monthStart, today } from '@/lib/dates'
import type { MemoryChange, MemoryKind } from '../../../supabase/functions/_shared/laraMemory'

/**
 * LaRa が会話でおぼえたこと。ふだんは Edge Function lara-chat が、返事のついでにおぼえる。
 * ここはアプリからの読み書き（一覧・書き直す・忘れさせる・「覚えて」・元に戻す）。LaRa は 1 匹の家族なので、同じお店の人は全部見える（お客さんには見えない。データベースの RLS で止める）
 */
export type { MemoryChange, MemoryKind }
/** 返事の下に出す「おぼえたよ」。undone は、元に戻したあと */
export type MemoryNote = MemoryChange & { undone?: boolean; /** 人ごとの 1 件にまとめて覚えたとき、足したところだけ（「おぼえたよ」に出す） */ added?: string }

export const KIND_LABEL: Record<MemoryKind, string> = { shop: 'お店のこと', plan: 'やりかけ', person: 'ふたりのこと', moment: '思い出' }

/** 本番にマイグレーション（20261222000000）を当てる前は表が無いので、ready: false（おぼえるしくみごと出さない） */
async function listMemories(): Promise<{ rows: LaraMemoryRow[]; ready: boolean }> {
  const { data, error } = await getSupabase().from('lara_memories').select('*').order('created_at', { ascending: false }).order('id')
  if (error) {
    if (isMissingTable(error)) return { rows: [], ready: false }
    throw error
  }
  return { rows: (data ?? []) as LaraMemoryRow[], ready: true }
}

export function useMemories(enabled = true) {
  return useQuery({ queryKey: qk.laraMemories, queryFn: listMemories, enabled: isSupabaseConfigured && enabled, staleTime: 60_000 })
}

/** 返事で何かおぼえた・使った分が増えたので、一覧と料金を読み直す */
export function refreshAfterTalk(qc: QueryClient, notes: MemoryNote[]) {
  if (notes.length) void qc.invalidateQueries({ queryKey: qk.laraMemories })
  void qc.invalidateQueries({ queryKey: ['lara-usage'] })
  void qc.invalidateQueries({ queryKey: qk.laraLines })
  void qc.invalidateQueries({ queryKey: qk.laraReplies })
}

export function useMemoryActions() {
  const qc = useQueryClient()
  const { userId } = useSession()
  const members = useShopMembers().data
  const shopId = members?.find((m) => m.user_id === userId)?.shop_id
  const undoable = useUndoableDelete()
  const refresh = () => qc.invalidateQueries({ queryKey: qk.laraMemories })
  const insert = async (kind: MemoryKind, text: string): Promise<MemoryNote> => {
    if (!shopId) throw new Error('お店のメンバーがまだ読めていないみたい。もう一度ためしてね')
    const { data, error } = await getSupabase().from('lara_memories').insert({ shop_id: shopId, kind, text }).select('id').single()
    if (error) throw error
    return { op: 'add', id: (data as { id: string }).id, kind, text }
  }
  const change = async (id: string, patch: Partial<Pick<LaraMemoryRow, 'text' | 'kind'>>) => {
    const { error } = await getSupabase().from('lara_memories').update(patch).eq('id', id)
    if (error) throw error
  }
  const del = async (id: string) => {
    const { error } = await getSupabase().from('lara_memories').delete().eq('id', id)
    if (error) throw error
  }
  return {
    /** お店のメンバーだと分かっていて、書ける */
    canWrite: !!shopId,
    /** いま話している人の呼び名（設定の「あなたの名前」。決めていなければ ''） */
    you: members?.find((m) => m.user_id === userId)?.display_name.trim() ?? '',
    add: useMutation({ mutationFn: ({ kind, text }: { kind: MemoryKind; text: string }) => insert(kind, text), onSuccess: refresh }),
    update: useMutation({ mutationFn: ({ id, text }: { id: string; text: string }) => change(id, { text }), onSuccess: refresh }),
    remove: useMutation({ mutationFn: del, onSuccess: refresh }),
    /** 返事の下の「元に戻す」: おぼえた → 忘れる ／ なおした → 前の文に ／ わすれた → もう一度おぼえる */
    undo: useMutation({
      mutationFn: async (n: MemoryNote) => { if (n.op === 'add') await del(n.id); else if (n.op === 'fix') await change(n.id, { text: n.before ?? n.text }); else await insert(n.kind, n.text) },
      onSuccess: refresh,
    }),
    /** 一覧の「忘れる」。すぐ消えて、6 秒のあいだは元に戻せる */
    forget: (m: LaraMemoryRow) => {
      const set = (f: (rows: LaraMemoryRow[]) => LaraMemoryRow[]) => qc.setQueryData<{ rows: LaraMemoryRow[]; ready: boolean }>(qk.laraMemories, (d) => (d ? { ...d, rows: f(d.rows) } : d))
      undoable('覚えたこと', {
        key: m.id,
        hide: () => set((rows) => rows.filter((x) => x.id !== m.id)),
        restore: () => set((rows) => (rows.some((x) => x.id === m.id) ? rows : [...rows, m].sort((a, b) => b.created_at.localeCompare(a.created_at)))),
        run: () => del(m.id),
      })
    },
  }
}

/** 円にするときの目安（1 ドル = 150 円） */
export const YEN_PER_USD = 150

/** 今月 LaRa と話すのに使った分（お店の 2 人の合計・円の目安）。まだ使っていない・表がまだ無いなら null */
export function useMonthlyCost() {
  const month = monthStart(today())
  return useQuery({
    queryKey: qk.laraUsage(month), enabled: isSupabaseConfigured, staleTime: 5 * 60_000,
    queryFn: async (): Promise<number | null> => {
      // 1 か月で 1000 回を超えても、全部たす（1 回の読み取りは 1000 行まで）
      const rows = await fetchAll<{ cost_usd: number | string }>(getSupabase().from('lara_chat_usage').select('cost_usd').gte('created_at', new Date(`${month}T00:00:00`).toISOString()).order('created_at').order('id'))
        .catch((e: { code?: string }) => { if (isMissingTable(e)) return null; throw e })
      if (!rows) return null
      const usd = rows.reduce((s, r) => s + Number(r.cost_usd), 0)
      return usd > 0 ? Math.max(1, Math.round(usd * YEN_PER_USD)) : null
    },
  })
}
