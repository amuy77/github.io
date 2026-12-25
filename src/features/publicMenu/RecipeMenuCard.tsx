import { useState } from 'react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { SectionTitle } from '@/components/ui/Page'
import { Soft } from '@/components/ui/Soft'
import { paths } from '@/app/routes'
import { useEditGate } from '@/lib/query'
import type { RecipeRow } from '@/lib/supabase/database.types'
import { useAuth } from '@/features/auth/AuthProvider'
import { useShopMembers } from '@/features/settings/shopHooks'
import { useGenres } from '@/features/genres/hooks'
import { useRecipes } from '@/features/recipes/hooks'
import { familyOf, versionName } from '@/features/recipes/family'
import { useMenuItems, useRemoveMenuItem } from './api'
import { MenuItemCard } from './MenuItemCard'
import { MenuItemSheet } from './MenuItemSheet'
import { forOtherVersion, needsRecheck } from './menu'

/**
 * レシピの画面の「お客さんのメニュー」。お店のメニューのレシピ（と、もう出している品）にだけ出す。
 * 同じ料理のべつの版を出しているときは、この版に替えられる（材料がちがうかもしれないので、アレルギーを確かめ直す）。
 * データベースの更新（公開メニュー）の前・お店が読めないときは、何も出さない（押せないボタンを見せない）
 */
export function RecipeMenuCard({ recipe }: { recipe: RecipeRow }) {
  const menu = useMenuItems()
  const gate = useEditGate(menu)
  const members = useShopMembers()
  const genres = useGenres()
  const recipes = useRecipes()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const removeItem = useRemoveMenuItem()
  const shopId = members.data?.[0]?.shop_id
  // いま読めたものからだけ直せる（値段やアレルギーを、古い中身で上書きしない）
  if (gate !== 'open' || !menu.data?.ready || !shopId) return null
  const item = menu.data.rows.find((r) => r.recipe_id === recipe.id) ?? null
  if (!item && recipe.purpose !== 'menu') return null
  const fam = item ? [] : familyOf(recipes.data ?? [], recipe)
  const shown = fam.find((v) => v.id !== recipe.id && menu.data?.rows.some((r) => r.recipe_id === v.id))
  const old = shown ? menu.data.rows.find((r) => r.recipe_id === shown.id) : undefined
  const genreName = genres.data?.find((g) => g.id === recipe.genre_id)?.name

  return (
    <Card className="flex flex-col gap-3" data-testid="recipe-menu-card">
      <SectionTitle className="mt-0" right={<Link to={paths.publicMenu} className="-mx-2 -my-3 inline-block px-2 py-3 text-[14px] font-bold text-green-700">一覧 →</Link>}>お客さんのメニュー</SectionTitle>
      {item ? (
        <>
          <Soft as="p" className="text-[14px] text-muted" data-testid="recipe-menu-state">{item.visible ? 'LaRa Club のメニューに出しているよ' : 'いまは休み（お客さんには見えないよ）'}</Soft>
          <MenuItemCard item={item} className={item.visible ? '' : 'opacity-60'} />
          {needsRecheck(item) && (
            <Soft as="p" className="rounded-card border border-mustard-300 bg-mustard-300/30 px-3.5 py-2.5 text-[14px] font-bold leading-relaxed" data-testid="recipe-menu-recheck">
              レシピに新しい材料が入ったから、アレルギーをもう一度確かめてね。それまで、お客さんには「お店の人に聞いてね」と出しておくよ。
            </Soft>
          )}
          <Button variant={needsRecheck(item) ? 'primary' : 'secondary'} full onClick={() => setOpen(true)}>{needsRecheck(item) ? 'アレルギーを確かめる' : '直す'}</Button>
        </>
      ) : shown && old ? (
        <>
          <Soft as="p" className="text-[14px] leading-relaxed text-muted" data-testid="recipe-menu-state">お客さんのメニューに出しているのは「{versionName(fam, shown)}」のほうだよ。この版で作るようになったら、替えてね。</Soft>
          <Button variant={recipe.is_main ? 'primary' : 'secondary'} full onClick={() => setOpen(true)}>この版に替える</Button>
        </>
      ) : (
        <>
          <Soft as="p" className="text-[14px] text-muted" data-testid="recipe-menu-state">LaRa Club のメニューには、まだ出していないよ</Soft>
          <Button full onClick={() => setOpen(true)}>お客さんのメニューに出す</Button>
        </>
      )}
      <MenuItemSheet open={open} onClose={() => setOpen(false)} recipe={recipe} recipeId={recipe.id} item={old ? forOtherVersion(old) : item} swap={!!old} items={menu.data.rows}
        shopId={shopId} genreName={genreName} own={recipe.user_id === user?.id}
        onRemove={item ? () => { setOpen(false); removeItem(item) } : undefined} />
    </Card>
  )
}
