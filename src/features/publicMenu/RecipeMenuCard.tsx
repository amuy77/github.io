import { useState } from 'react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { SectionTitle } from '@/components/ui/Page'
import { paths } from '@/app/routes'
import type { RecipeRow } from '@/lib/supabase/database.types'
import { useAuth } from '@/features/auth/AuthProvider'
import { useShopMembers } from '@/features/settings/shopHooks'
import { useGenres } from '@/features/genres/hooks'
import { useMenuItems, useRemoveMenuItem } from './api'
import { MenuItemCard } from './MenuItemCard'
import { MenuItemSheet } from './MenuItemSheet'
import { needsRecheck } from './menu'

/**
 * レシピの画面の「お客さんのメニュー」。お店のメニューのレシピ（と、もう出している品）にだけ出す。
 * データベースの更新（公開メニュー）の前・お店が読めないときは、何も出さない（押せないボタンを見せない）
 */
export function RecipeMenuCard({ recipe }: { recipe: RecipeRow }) {
  const menu = useMenuItems()
  const members = useShopMembers()
  const genres = useGenres()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const removeItem = useRemoveMenuItem()
  const shopId = members.data?.[0]?.shop_id
  if (!menu.data?.ready || !shopId) return null
  const item = menu.data.rows.find((r) => r.recipe_id === recipe.id) ?? null
  if (!item && recipe.purpose !== 'menu') return null
  const genreName = genres.data?.find((g) => g.id === recipe.genre_id)?.name

  return (
    <Card className="flex flex-col gap-3" data-testid="recipe-menu-card">
      <SectionTitle className="mt-0" right={<Link to={paths.publicMenu} className="text-[14px] font-bold text-green-700">一覧 →</Link>}>お客さんのメニュー</SectionTitle>
      {item ? (
        <>
          <p className="text-[14px] text-muted" data-testid="recipe-menu-state">{item.visible ? 'LaRa Club のメニューに出しているよ' : 'いまは休み（お客さんには見えないよ）'}</p>
          <MenuItemCard item={item} className={item.visible ? '' : 'opacity-60'} />
          {needsRecheck(item) && (
            <p className="rounded-card border border-mustard-300 bg-mustard-300/30 px-3.5 py-2.5 text-[14px] font-bold leading-relaxed" data-testid="recipe-menu-recheck">
              レシピに新しい材料が入ったから、アレルギーをもう一度確かめてね。それまで、お客さんには「お店の人に聞いてね」と出しておくよ。
            </p>
          )}
          <Button variant={needsRecheck(item) ? 'primary' : 'secondary'} full onClick={() => setOpen(true)}>{needsRecheck(item) ? 'アレルギーを確かめる' : '直す'}</Button>
        </>
      ) : (
        <>
          <p className="text-[14px] text-muted" data-testid="recipe-menu-state">LaRa Club のメニューには、まだ出していないよ</p>
          <Button full onClick={() => setOpen(true)}>お客さんのメニューに出す</Button>
        </>
      )}
      <MenuItemSheet open={open} onClose={() => setOpen(false)} recipe={recipe} recipeId={recipe.id} item={item} items={menu.data.rows}
        shopId={shopId} genreName={genreName} own={recipe.user_id === user?.id}
        onRemove={item ? () => { setOpen(false); removeItem(item) } : undefined} />
    </Card>
  )
}
