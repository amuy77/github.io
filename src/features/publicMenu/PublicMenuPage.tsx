import { useState } from 'react'
import { useNavigate } from 'react-router'
import { PageHeader, EmptyState, LoadError, Skeleton, SectionTitle } from '@/components/ui/Page'
import { Button } from '@/components/ui/Button'
import { Tag } from '@/components/ui/Chip'
import { ImageThumb } from '@/components/ui/ImageThumb'
import { ReorderRow } from '@/components/ui/ReorderRow'
import { MascotSays } from '@/components/mascot/Mascot'
import { paths } from '@/app/routes'
import { photoUrl } from '@/lib/images/upload'
import type { MenuItemRow } from '@/lib/supabase/database.types'
import { useAuth } from '@/features/auth/AuthProvider'
import { useShopMembers } from '@/features/settings/shopHooks'
import { useRecipes } from '@/features/recipes/hooks'
import { startPreview } from '@/club/preview'
import { useMenuItemMutations, useMenuItems, useRemoveMenuItem } from './api'
import { groupMenu, moveInSection, needsRecheck, priceLabel } from './menu'
import { MenuItemSheet } from './MenuItemSheet'
import { useEditGate } from '@/lib/query'

/**
 * お店のメニュー › お客さんのメニュー: LaRa Club に出している品の一覧。並べ替え・直す・外す・お客さんの画面で見る。
 * 品を足すのは、レシピの画面の「お客さんのメニューに出す」から（1 つのレシピから 1 品）
 */
export function PublicMenuPage() {
  const nav = useNavigate()
  const menu = useMenuItems()
  const gate = useEditGate(menu)
  const recipes = useRecipes()
  const members = useShopMembers()
  const { user } = useAuth()
  const { reorder } = useMenuItemMutations()
  const removeItem = useRemoveMenuItem()
  const [editing, setEditing] = useState<MenuItemRow | null>(null)
  const me = members.data?.find((m) => m.user_id === user?.id)
  const rows = menu.data?.rows ?? []
  const shown = rows.filter((r) => r.visible).length
  const rechecks = rows.filter(needsRecheck).length

  const header = <PageHeader title="お客さんのメニュー" sub={menu.data?.ready && rows.length ? `${rows.length}品（お客さんに見せている ${shown}品）` : undefined} back={paths.shopMenu} />
  if (gate === 'wait') return <>{header}<Skeleton className="h-40" /></>
  if (gate === 'failed') return <>{header}<LoadError onRetry={() => void menu.refetch()} /></>
  if (!menu.data?.ready) return <>{header}<EmptyState emoji="🍽️" title="もうすぐ使えるようになるよ" body="データベースの更新（SQL の実行）のあとで、お客さんのメニューを作れるようになるよ" /></>

  const openClub = () => {
    startPreview(me?.display_name || 'わたし', paths.publicMenu)
    window.location.assign(`${import.meta.env.BASE_URL}club/#/menu`)
  }
  const groups = groupMenu(rows)
  const recipeOf = (id: string) => recipes.data?.find((r) => r.id === id) ?? null

  return (
    <>
      {header}
      <div className="flex flex-col gap-4">
        <MascotSays size={48}>{rechecks > 0 ? `材料が変わった品が ${rechecks} 品あるよ。アレルギーを、もう一度確かめてね。` : 'ここに並べた品が、LaRa Club のメニューに出るよ。'}</MascotSays>
        <Button variant="secondary" full onClick={openClub} data-testid="public-menu-open-club">お客さんの画面で見る</Button>
        {rows.length === 0 ? (
          <EmptyState emoji="🍽️" title="まだ 1 品も出していないよ" body="お店のメニューのレシピを開いて、「お客さんのメニューに出す」を押してね"
            action={<Button onClick={() => nav(paths.shopMenu)}>お店のメニューへ</Button>} />
        ) : groups.map((g) => (
          <section key={g.key} className="flex flex-col gap-2" aria-label={g.label}>
            <SectionTitle count={`${g.items.length}品`}>{g.emoji} {g.label}</SectionTitle>
            {g.items.map((row, i) => (
              <ReorderRow key={row.id} name={row.name} index={i} count={g.items.length} onEdit={() => setEditing(row)}
                onMove={(dir) => { const moves = moveInSection(rows, row.id, dir); if (moves.length) reorder.mutate(moves) }}>
                {row.photo && <ImageThumb src={photoUrl(row.photo, 'thumb')} className="size-12 shrink-0 rounded-[10px]" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold" data-testid="public-menu-row">{row.name}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-muted">
                    {priceLabel(row.price) ?? '値段なし'}
                    {!row.visible && <Tag className="whitespace-nowrap">いまは休み</Tag>}
                    {row.allergens == null && <Tag className={needsRecheck(row) ? 'whitespace-nowrap border-mustard-300 bg-mustard-300/40' : 'whitespace-nowrap'}>{needsRecheck(row) ? 'アレルギーを見直す' : 'アレルギーまだ'}</Tag>}
                  </span>
                </span>
              </ReorderRow>
            ))}
          </section>
        ))}
        {/* 1 品も出していないうちは、置いても見るものが無いので出さない */}
        {rows.length > 0 && <Button variant="secondary" full onClick={() => nav(paths.publicMenuCard)}>お店に置くカード（QR）を作る</Button>}
      </div>
      <MenuItemSheet open={!!editing} onClose={() => setEditing(null)} recipe={editing ? recipeOf(editing.recipe_id) : null} recipeId={editing?.recipe_id ?? ''} item={editing} items={rows}
        shopId={editing?.shop_id ?? ''} own={!!editing && recipeOf(editing.recipe_id)?.user_id === user?.id}
        onRemove={editing ? () => { const row = editing; setEditing(null); removeItem(row) } : undefined} />
    </>
  )
}
