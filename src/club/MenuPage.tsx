import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { LoadError, Skeleton } from '@/components/ui/Page'
import { MascotSays } from '@/components/mascot/Mascot'
import { IconArrowLeft } from '@/components/ui/icons'
import { fetchPublicMenu, PUBLIC_MENU_KEY } from '@/features/publicMenu/api'
import { ALLERGEN_COUNT, ALLERGENS, groupMenu } from '@/features/publicMenu/menu'
import { MenuItemCard } from '@/features/publicMenu/MenuItemCard'
import { isUnreadable } from '@/lib/query'

/**
 * LaRa のメニュー（お客さん用）。会員でなくても見られる（会員になる前の入口）。
 * 見えるのは、お店が「出す」と決めた品の、名前・ひとこと・値段・アレルギー・写真だけ（データベースの決まりで、ほかは読めない）。
 * 一度読めたら端末に残るので、圏外でも前に見たメニューが出る
 */
export function MenuPage() {
  const menu = useQuery({ queryKey: PUBLIC_MENU_KEY, queryFn: fetchPublicMenu, staleTime: 5 * 60_000 })
  const groups = groupMenu(menu.data?.items ?? [])
  const empty = menu.isSuccess && groups.length === 0
  // 前に読んだものを見せているだけで、いまの中身は確かめられていない（圏外・読みなおせなかった）
  const old = !!menu.data && (menu.isError || menu.fetchStatus === 'paused')

  return (
    <div className="flex flex-col gap-5 pt-[calc(14px+var(--safe-top))]" data-testid="club-menu">
      <header className="flex items-center gap-1">
        <Link to="/" aria-label="もどる" className="-ml-2 grid size-11 place-items-center rounded-full text-espresso-700 hover:bg-oat-100"><IconArrowLeft /></Link>
        <h1 className="font-display flex-1 text-[22px] font-extrabold leading-tight">LaRa のメニュー</h1>
      </header>

      {menu.isPending && isUnreadable(menu) ? (
        <MascotSays mood="worried" size={56}><span data-testid="club-menu-offline">いま、電波がとどいていないみたい。つながったら、メニューを見せるね。</span></MascotSays>
      ) : menu.isPending ? (
        <div className="flex flex-col gap-3"><Skeleton className="h-16" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
      ) : menu.isError && !menu.data ? (
        <LoadError onRetry={() => void menu.refetch()} body="メニューを読めなかったよ。電波のいいところで、もう一度ためしてね" />
      ) : empty ? (
        <MascotSays mood="happy" size={56}><span data-testid="club-menu-soon">メニューは、いま準備しているよ。オープンを楽しみにしててね。</span></MascotSays>
      ) : (
        <>
          {old ? (
            <MascotSays mood="worried" size={56}><span data-testid="club-menu-old">いま、電波がとどいていないみたい。前に見たメニューを出しているよ。アレルギーは、お店の人に聞いてね。</span></MascotSays>
          ) : (
            <MascotSays size={56}><span data-testid="club-menu-says">気になるものは、あったかな？</span></MascotSays>
          )}
          {groups.map((g) => (
            <section key={g.key} className="flex flex-col gap-2.5" aria-label={g.label}>
              <h2 className="font-display text-[20px] font-extrabold">{g.emoji} {g.label}</h2>
              {g.items.map((item) => <MenuItemCard key={item.id} item={item} />)}
            </section>
          ))}
          <p className="px-1 text-[14px] leading-relaxed text-muted" data-testid="club-menu-note">
            値段は税込だよ。アレルギーは、特定原材料 {ALLERGEN_COUNT}（{ALLERGENS.map((a) => a.label).join('・')}）を書いているよ。
            同じ厨房で作っているので、ほかの品の材料が少し混ざることがあるよ。ここに無いもののアレルギーや、心配なときは、お店の人に聞いてね。
          </p>
        </>
      )}
    </div>
  )
}
