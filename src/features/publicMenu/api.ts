import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import { useUndoableDelete } from '@/lib/useUndoableDelete'
import type { MenuItemRow, PublicMenuItem } from '@/lib/supabase/database.types'

/**
 * 公開メニューの読み書き。
 * お店側（スタッフ）は全部の列・見せていない品も読める。お客さん（ログインしていない人も）は「見せる列」の「見せている品」だけ（RLS と列の許可で）
 */

/** 本番にマイグレーション（20261221010000）を当てる前は、表が無い（PostgREST は PGRST205、古い版は 42P01） */
export function isMissingTable(e: { code?: string; status?: number } | null | undefined): boolean {
  return !!e && (e.code === 'PGRST205' || e.code === '42P01')
}

export const MENU_ITEMS_KEY = ['menu-items'] as const
export const PUBLIC_MENU_KEY = ['public-menu'] as const
/** お客さんが読める列（これ以外を select するとデータベースに断られる） */
export const PUBLIC_COLUMNS = 'id, shop_id, name, blurb, price, section, allergens, photo, sort, updated_at'

/** お店側: 自分のお店の品を全部。表が無いあいだは ready: false（メニューの欄を出さない） */
async function listMenuItems(): Promise<{ rows: MenuItemRow[]; ready: boolean }> {
  const { data, error } = await getSupabase().from('menu_items').select('*').order('section').order('sort').order('name')
  if (error) {
    if (isMissingTable(error)) return { rows: [], ready: false }
    throw error
  }
  return { rows: (data ?? []) as MenuItemRow[], ready: true }
}

export function useMenuItems() {
  return useQuery({ queryKey: MENU_ITEMS_KEY, queryFn: listMenuItems, enabled: isSupabaseConfigured, staleTime: 60_000 })
}

/** お客さん側（LaRa Club）: 見せている品の、見せる列だけ。表が無いあいだは「準備中」 */
export async function fetchPublicMenu(): Promise<{ items: PublicMenuItem[]; ready: boolean }> {
  const { data, error } = await getSupabase().from('menu_items').select(PUBLIC_COLUMNS).order('section').order('sort').order('name')
  if (error) {
    if (isMissingTable(error)) return { items: [], ready: false }
    throw error
  }
  return { items: (data ?? []) as PublicMenuItem[], ready: true }
}

export type MenuItemDraft = Pick<MenuItemRow, 'shop_id' | 'recipe_id' | 'name' | 'blurb' | 'price' | 'section' | 'allergens' | 'photo' | 'visible' | 'sort'>

export function useMenuItemMutations() {
  const qc = useQueryClient()
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: MENU_ITEMS_KEY })
    void qc.invalidateQueries({ queryKey: PUBLIC_MENU_KEY })
  }
  /**
   * 出す・直す。値段が変わって、それが自分のレシピなら、レシピの値段も同じにする（原価率と、お客さんに見せる値段がずれないように）。
   * ほかの人のレシピは書けないので、メニューの値段だけ変わる
   */
  const save = useMutation({
    mutationFn: async (v: ({ id: string; draft: Partial<MenuItemDraft> } | { id?: undefined; draft: MenuItemDraft }) & { recipePrice?: { recipeId: string; price: number | null } }) => {
      const sb = getSupabase(), { recipePrice } = v
      if (recipePrice) {
        const { error } = await sb.from('recipes').update({ price: recipePrice.price }).eq('id', recipePrice.recipeId)
        if (error) throw error
      }
      const { error } = v.id !== undefined ? await sb.from('menu_items').update(v.draft).eq('id', v.id) : await sb.from('menu_items').insert(v.draft)
      if (error) throw error
    },
    onSuccess: (_d, v) => {
      invalidate()
      if (v.recipePrice) {
        void qc.invalidateQueries({ queryKey: qk.recipes })
        void qc.invalidateQueries({ queryKey: qk.recipe(v.recipePrice.recipeId) })
      }
    },
  })
  /** お客さんのメニューから外す（レシピは残る） */
  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await getSupabase().from('menu_items').delete().eq('id', id); if (error) throw error },
    onSuccess: invalidate,
  })
  /** 並べ替え（変わった品だけ） */
  const reorder = useMutation({
    mutationFn: async (moves: { id: string; sort: number }[]) => {
      const sb = getSupabase()
      const results = await Promise.all(moves.map((m) => sb.from('menu_items').update({ sort: m.sort }).eq('id', m.id)))
      const failed = results.find((r) => r.error)
      if (failed?.error) throw failed.error
    },
    // 押してすぐ動いて見えるように、先に手元の並びを変えておく（失敗したら読み直す）
    onMutate: (moves) => {
      qc.setQueryData<{ rows: MenuItemRow[]; ready: boolean }>(MENU_ITEMS_KEY, (old) => old && { ...old, rows: old.rows.map((r) => { const m = moves.find((x) => x.id === r.id); return m ? { ...r, sort: m.sort } : r }) })
    },
    onSettled: invalidate,
  })
  return { save, remove, reorder }
}

/** お客さんのメニューから外す（レシピは残る）。すぐ見えなくして、数秒は「元に戻す」で戻せる */
export function useRemoveMenuItem() {
  const qc = useQueryClient()
  const undoable = useUndoableDelete()
  const { remove } = useMenuItemMutations()
  return (row: Pick<MenuItemRow, 'id'>) => undoable('メニューの品', {
    key: `menu-${row.id}`,
    hide: () => qc.setQueryData<{ rows: MenuItemRow[]; ready: boolean }>(MENU_ITEMS_KEY, (old) => old && { ...old, rows: old.rows.filter((r) => r.id !== row.id) }),
    restore: () => { void qc.invalidateQueries({ queryKey: MENU_ITEMS_KEY }) },
    run: () => remove.mutateAsync(row.id),
  })
}
