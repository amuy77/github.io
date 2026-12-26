import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { monthStart } from '@/lib/dates'
import { patchData } from '@/lib/query'
import { useUndoableDelete } from '@/lib/useUndoableDelete'
import { isMissingTable } from '@/features/publicMenu/api'
import { shopNow, type PublicShopDay, type PublicShopHours, type ShopCalendar, type ShopDayDraft } from './calendar'

/** お店のカレンダーの読み書き。書けるのは同じお店の人だけ。お客さんとログインしていない人は、見せる列を読むだけ（RLS と列の許可で） */
export const SHOP_CALENDAR_KEY = ['shop-calendar'] as const
export const PUBLIC_CALENDAR_KEY = ['public-calendar'] as const
/** お客さんが読める列（これ以外を select するとデータベースに断られる） */
export const HOURS_COLUMNS = 'shop_id, week, since, note, updated_at'
export const DAY_COLUMNS = 'id, shop_id, kind, day, last_day, opens, closes, title, note, updated_at'

/** ready: 表があるか（マイグレーション 20270116000000 を当てる前は false）。hours が null なら、いつもの時間がまだ決まっていない */
export interface CalendarData { ready: boolean; hours: PublicShopHours | null; days: PublicShopDay[] }

/** 今月からあとの分だけ読む（終わったものは、ためたまま読まない） */
export async function fetchCalendar(): Promise<CalendarData> {
  const sb = getSupabase()
  const [h, d] = await Promise.all([
    sb.from('shop_hours').select(HOURS_COLUMNS).order('shop_id').limit(1),
    sb.from('shop_days').select(DAY_COLUMNS).gte('last_day', monthStart(shopNow().day)).order('day').order('id').limit(500),
  ])
  const error = h.error ?? d.error
  if (error) {
    if (isMissingTable(error)) return { ready: false, hours: null, days: [] }
    throw error
  }
  const hours = (h.data?.[0] ?? null) as PublicShopHours | null
  return { ready: true, hours, days: ((d.data ?? []) as PublicShopDay[]).filter((x) => !hours || x.shop_id === hours.shop_id) }
}

/** お店側 */
export function useShopCalendar() {
  return useQuery({ queryKey: SHOP_CALENDAR_KEY, queryFn: fetchCalendar, enabled: isSupabaseConfigured, staleTime: 60_000 })
}

/** お客さん側（LaRa Club）。いつもの時間が決まるまでは calendar が null（入口も出さない）。fresh: 開くたびに読みなおす（カレンダーの画面。お休みは急に入ることがある） */
export function usePublicCalendar(fresh = false) {
  const query = useQuery({ queryKey: PUBLIC_CALENDAR_KEY, queryFn: fetchCalendar, enabled: isSupabaseConfigured, staleTime: 5 * 60_000, refetchOnMount: fresh ? 'always' : true })
  const calendar: ShopCalendar | null = query.data?.hours ? { hours: query.data.hours, days: query.data.days } : null
  return { query, calendar }
}

export function useShopCalendarMutations() {
  const qc = useQueryClient()
  const undoable = useUndoableDelete()
  const invalidate = () => { void qc.invalidateQueries({ queryKey: SHOP_CALENDAR_KEY }) }
  const saveHours = useMutation({
    mutationFn: async (v: Pick<PublicShopHours, 'shop_id' | 'week' | 'since' | 'note'>) => {
      const { error } = await getSupabase().from('shop_hours').upsert(v, { onConflict: 'shop_id' })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
  const saveDay = useMutation({
    mutationFn: async (v: { id?: string; shopId: string; draft: ShopDayDraft }) => {
      const t = getSupabase().from('shop_days')
      const { error } = v.id ? await t.update(v.draft).eq('id', v.id) : await t.insert({ shop_id: v.shopId, ...v.draft })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
  const removeDay = (row: Pick<PublicShopDay, 'id'>, what: string) => undoable(what, {
    key: `shop-day-${row.id}`,
    hide: () => { patchData<CalendarData>(qc, SHOP_CALENDAR_KEY, (old) => ({ ...old, days: old.days.filter((x) => x.id !== row.id) })) },
    restore: invalidate,
    run: async () => { const { error } = await getSupabase().from('shop_days').delete().eq('id', row.id); if (error) throw error; invalidate() },
  })
  return { saveHours, saveDay, removeDay }
}
