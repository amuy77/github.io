import { useCallback, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import { NOT_FOUND } from '@/lib/supabase/rpc'
import { fetchAll } from '@/lib/supabase/fetchAll'
import type { ClipRow, RecipeRow } from '@/lib/supabase/database.types'
import { useSession } from '@/features/auth/useSession'
import { useShopMembers } from '@/features/settings/shopHooks'

// 同じお店の、ほかの人のレシピとネタ（見るだけ）。LaRa は家族共通なので、だれが聞いても、みんなのノートから答える。
// 図鑑やネタ帳の一覧は、今まで通り自分の分だけ。読むのは DB の関数 shop_*（20261223000000_lara_shop_book.sql。「ないしょ」と書いたものは返らない）

type Row = { shop_recipes: RecipeRow; shop_clips: ClipRow }

/** 自分以外の人の分。id があれば、その 1 件だけ。関数がまだ無い（SQL を流す前）なら空 */
async function listOthers<F extends keyof Row>(fn: F, me: string, id?: string): Promise<Row[F][]> {
  // 2 つとも同じ列（user_id・id・created_at）で絞るので、型の上では片方に決めて組み立てる
  const q = getSupabase().rpc(fn as 'shop_recipes', undefined, { get: true }).select('*').neq('user_id', me)
  try {
    return await fetchAll<Row[F]>((id ? q.eq('id', id) : q).order('created_at', { ascending: false }).order('id') as never)
  } catch (e) {
    if ((e as { code?: string }).code === NOT_FOUND) return []
    throw e
  }
}

export function useOthersRecipes(enabled = true, id?: string) {
  const { userId } = useSession()
  return useQuery({ queryKey: qk.shopRecipes(id), queryFn: () => listOthers('shop_recipes', userId!, id), enabled: isSupabaseConfigured && !!userId && enabled, staleTime: 5 * 60_000 })
}

export function useOthersClips(enabled = true, id?: string) {
  const { userId } = useSession()
  return useQuery({ queryKey: qk.shopClips(id), queryFn: () => listOthers('shop_clips', userId!, id), enabled: isSupabaseConfigured && !!userId && enabled, staleTime: 5 * 60_000 })
}

/** だれが書いたか（呼び名）。自分のものなら空 */
export function useWriterOf() {
  const { userId } = useSession()
  const members = useShopMembers().data
  return useCallback((x: { user_id: string }) => (x.user_id === userId ? '' : members?.find((m) => m.user_id === x.user_id)?.display_name || 'お店の人'), [userId, members])
}

/** 自分の分のうしろに、ほかの人の分をつなぐ */
export function useJoined<T>(mine: T[] | undefined, others: T[] | undefined): T[] {
  return useMemo(() => [...(mine ?? []), ...(others ?? [])], [mine, others])
}
