import { useQuery } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import { NOT_FOUND } from '@/lib/supabase/rpc'

/**
 * お客さんの「食べたよ」から数えた、名前なしの人気（お店全体）。
 * 見えるのは「何家族が食べたか」の数だけ。だれが・いつ・何回、は、どこにも出ない（データベースの関数 club_menu_popular が、数だけを返す）。
 * 5 家族より少ない品・組み合わせは、来ない（人数が少ないと、だれのことか分かってしまうので）
 */
export interface PopularItem { id: string; name: string; families: number }
export interface PopularPair { a: string; b: string; families: number }
export interface MenuPopular {
  /** 「食べたよ」を押したことのある家族の数（少なすぎるときは 0） */
  families: number
  /** 何家族から出すか・さいきん何日の分か */
  min: number
  days: number
  items: PopularItem[]
  pairs: PopularPair[]
}

const count = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null }
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null)

/** データベースの返事を、画面に出す形に。形がちがえば null。少なすぎる行は、ここでも落とす（サーバーが落としているが、二重に） */
export function popularOf(v: unknown): MenuPopular | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  const families = count(r.families), min = count(r.min), days = count(r.days)
  if (families == null || !min || !days || !Array.isArray(r.items) || !Array.isArray(r.pairs)) return null
  const items = (r.items as Record<string, unknown>[]).flatMap((x): PopularItem[] => {
    const id = text(x?.id), name = text(x?.name), n = count(x?.families)
    return id && name && n != null && n >= min ? [{ id, name, families: n }] : []
  })
  const pairs = (r.pairs as Record<string, unknown>[]).flatMap((x): PopularPair[] => {
    const a = text(x?.a), b = text(x?.b), n = count(x?.families)
    return a && b && n != null && n >= min ? [{ a, b, families: n }] : []
  })
  return { families: families >= min ? families : 0, min, days, items, pairs }
}

/** 画面のいちばん上に出す、LaRa のひとこと */
export function popularSay(p: MenuPopular): string {
  if (!p.items.length) return `「食べたよ」を押してくれた家族が、同じ品に ${p.min} つ集まったら、ここに出るよ。`
  return `さいきん ${p.days} 日に、「食べたよ」を押してくれた家族の数だよ。だれが食べたかは、ララにも見えないよ。`
}

/** 名前なしの人気。データベースの関数がまだ無ければ null（画面に何も出さない） */
export function useMenuPopular(on = true) {
  return useQuery({
    queryKey: qk.clubMenuPopular, enabled: isSupabaseConfigured && on, staleTime: 5 * 60_000,
    queryFn: async (): Promise<MenuPopular | null> => {
      const { data, error } = await getSupabase().rpc('club_menu_popular')
      if (error) { if (error.code === NOT_FOUND) return null; throw error }
      return popularOf(data)
    },
  })
}
