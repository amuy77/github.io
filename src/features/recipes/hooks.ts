import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { patchData } from '@/lib/query'
import { qk } from '@/lib/supabase/queryKeys'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import type { RecipeRow } from '@/lib/supabase/database.types'
import { deleteRecipe, getRecipe, insertRecipe, listRecipes, setMainRecipe, updateRecipe, updateRecipesGenre, type RecipeInsert, type RecipeUpdate } from './api'
import { useHidePendingDeletes } from '@/lib/undoDelete'
import { MENU_ITEMS_KEY } from '@/features/publicMenu/api'

/** 全レシピ（draft 込み）。図鑑では published だけを見せる */
export function useRecipes(enabled = true) {
  const hide = useHidePendingDeletes<RecipeRow>()
  return useQuery({ queryKey: qk.recipes, queryFn: listRecipes, enabled: isSupabaseConfigured && enabled, select: hide })
}

export function useRecipe(id: string | undefined) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: qk.recipe(id ?? ''),
    queryFn: () => getRecipe(id!),
    enabled: isSupabaseConfigured && !!id,
    initialData: () => qc.getQueryData<RecipeRow[]>(qk.recipes)?.find((r) => r.id === id) ?? undefined,
    initialDataUpdatedAt: 0, // 一覧から借りた中身は、いま読んだものではない（すぐ読み直す。書く画面は、読み直してから開く）
  })
}

function useInvalidateCounts() {
  const qc = useQueryClient()
  return () => { qc.invalidateQueries({ queryKey: qk.counts }); qc.invalidateQueries({ queryKey: ['activity-days'] }) }
}

export function useCreateRecipe() {
  const qc = useQueryClient()
  const inv = useInvalidateCounts()
  return useMutation({
    mutationFn: (row: RecipeInsert) => insertRecipe(row),
    onSuccess: (created) => { qc.setQueryData<RecipeRow[]>(qk.recipes, (old) => [created, ...(old ?? [])]); inv() },
  })
}

export function useUpdateRecipe() {
  const qc = useQueryClient()
  const inv = useInvalidateCounts()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: RecipeUpdate }) => updateRecipe(id, patch),
    onMutate: async ({ id, patch }) => {
      await Promise.all([qc.cancelQueries({ queryKey: qk.recipes }), qc.cancelQueries({ queryKey: qk.recipe(id) })])
      const back = [
        patchData<RecipeRow[]>(qc, qk.recipes, (rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } as RecipeRow : r))),
        patchData<RecipeRow | null>(qc, qk.recipe(id), (old) => (old ? { ...old, ...patch } as RecipeRow : old)),
      ]
      return { back }
    },
    // 失敗したら一覧も詳細も元に戻す
    onError: (_e, { id }, ctx) => { ctx?.back.forEach((undo) => undo()); void qc.invalidateQueries({ queryKey: qk.recipe(id) }) },
    onSuccess: (updated) => {
      qc.setQueryData<RecipeRow[]>(qk.recipes, (old) => old?.map((r) => (r.id === updated.id ? updated : r)))
      qc.setQueryData(qk.recipe(updated.id), updated)
      inv()
    },
    // 値段・写真・材料が変わると、データベースがお客さんのメニューもそろえる（材料が増えたら、アレルギーは確かめ直し待ちになる）
    onSettled: (_d, _e, { patch }) => { if ('price' in patch || 'hero_image' in patch || 'ingredients' in patch) void qc.invalidateQueries({ queryKey: MENU_ITEMS_KEY }) },
  })
}

/** まとめてジャンルを入れ直す。成功したら一覧と詳細のキャッシュを差し替える */
export function useBulkRecipeGenre() {
  const qc = useQueryClient()
  const inv = useInvalidateCounts()
  return useMutation({
    mutationFn: ({ ids, genre_id }: { ids: string[]; genre_id: string | null }) => updateRecipesGenre(ids, genre_id),
    onSuccess: (_r, { ids, genre_id }) => {
      const set = new Set(ids)
      qc.setQueryData<RecipeRow[]>(qk.recipes, (old) => old?.map((r) => (set.has(r.id) ? { ...r, genre_id } : r)))
      for (const id of ids) patchData<RecipeRow | null>(qc, qk.recipe(id), (old) => (old ? { ...old, genre_id } : old))
      inv()
    },
  })
}

export function useDeleteRecipe() {
  const qc = useQueryClient()
  const inv = useInvalidateCounts()
  return useMutation({
    mutationFn: (recipe: RecipeRow) => deleteRecipe(recipe),
    onSuccess: (_r, recipe) => { qc.setQueryData<RecipeRow[]>(qk.recipes, (old) => old?.filter((r) => r.id !== recipe.id)); qc.removeQueries({ queryKey: qk.recipe(recipe.id) }); inv() },
  })
}

/** グループの本命（採用中）を 1 件にする。同じグループの他の版は外す（1 回の書き込み。途中で止まって 2 件「採用中」にならない） */
export function useSetMain() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ family, id }: { family: RecipeRow[]; id: string | null }) => setMainRecipe(family.map((r) => r.id), id),
    onSuccess: (_r, { family, id }) => {
      const apply = (r: RecipeRow) => (family.some((f) => f.id === r.id) ? { ...r, is_main: r.id === id } : r)
      qc.setQueryData<RecipeRow[]>(qk.recipes, (old) => old?.map(apply))
      for (const f of family) patchData<RecipeRow | null>(qc, qk.recipe(f.id), (old) => (old ? apply(old) : old))
      qc.invalidateQueries({ queryKey: qk.recipes })
    },
  })
}
