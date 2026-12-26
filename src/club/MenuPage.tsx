import { Link, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { LoadError, SegmentedTabs, Skeleton } from '@/components/ui/Page'
import { MascotSays } from '@/components/mascot/Mascot'
import { IconArrowLeft, IconCheck } from '@/components/ui/icons'
import { fetchPublicMenu, PUBLIC_MENU_KEY } from '@/features/publicMenu/api'
import { ALLERGEN_COUNT, ALLERGENS, groupMenu } from '@/features/publicMenu/menu'
import { MenuItemCard } from '@/features/publicMenu/MenuItemCard'
import { useToast } from '@/components/ui/Toast'
import { celebrateFrom } from '@/features/game/celebrate'
import type { PublicMenuItem } from '@/lib/supabase/database.types'
import { cx } from '@/lib/cx'
import { today } from '@/lib/dates'
import { isUnreadable } from '@/lib/query'
import { useClubMember } from './api'
import { CalendarLink } from './CalendarLink'
import { EatenList } from './EatenList'
import { useTasteShare } from './tasteShare'
import { usePlayer } from './kids'
import { ateSays, ateWord, toggleAte } from './menuBook'
import { usePlaySync } from './playSyncContext'
import { useMenuBook } from './useMenuBook'
import { WhoPicker } from './WhoPicker'

/**
 * LaRa のメニュー（お客さん用）。会員でなくても見られる（会員になる前の入口）。
 * 見えるのは、お店が「出す」と決めた品の、名前・ひとこと・値段・アレルギー・写真だけ（データベースの決まりで、ほかは読めない）。
 * 一度読めたら端末に残るので、圏外でも前に見たメニューが出る。
 * 会員には「食べたよ」のボタンと「食べたもの」（メニュー図鑑。menuBook.ts）も出す
 */
export function MenuPage({ guest = false }: { guest?: boolean }) {
  const member = useClubMember(!guest).data
  const { ready } = usePlaySync()
  // だれの「食べたよ」か（スマホのない子を選んでいれば、その子の分）
  const player = usePlayer(!guest)
  const { book, save } = useMenuBook(!guest && ready && member ? player.menuKey : null)
  // このノートの持ち主の分を「お店の人に教える」にしているか（下の言葉を、本当のことに合わせる）
  const share = useTasteShare(!guest)
  const [params, setParams] = useSearchParams()
  const showAte = !!member && params.has('ate')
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

      {member && (groups.length > 0 || Object.keys(book.ate).length > 0) && (
        <SegmentedTabs value={showAte ? 'ate' : 'menu'} onChange={(v) => setParams(v === 'ate' ? { ate: '' } : {}, { replace: true })} className="w-full [&>button]:h-11 [&>button]:flex-1 [&>button]:text-[16px]"
          options={[{ value: 'menu', label: 'メニュー' }, { value: 'ate', label: '食べたもの' }]} />
      )}

      {member && <WhoPicker title="だれの「食べたよ」？" />}

      {showAte ? <EatenList book={book} save={save} items={menu.data?.items ?? []} day={today()} whose={player.kid?.name} shared={player.kid ? !!share?.kids.includes(player.kid.id) : !!share?.me} /> : menu.isPending && isUnreadable(menu) ? (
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
              {g.items.map((item) => <MenuItemCard key={item.id} item={item} action={member && ready && player.menuKey ? <AteButton item={item} book={book} save={save} /> : undefined} />)}
            </section>
          ))}
          <p className="px-1 text-[14px] leading-relaxed text-muted" data-testid="club-menu-note">
            値段は税込だよ。アレルギーは、特定原材料 {ALLERGEN_COUNT}（{ALLERGENS.map((a) => a.label).join('・')}）を書いているよ。
            同じ厨房で作っているので、ほかの品の材料が少し混ざることがあるよ。ここに無いもののアレルギーや、心配なときは、お店の人に聞いてね。
          </p>
        </>
      )}
      {!showAte && <CalendarLink />}
    </div>
  )
}

/** 「食べたよ」。押すと今日の分がつく。まちがえたら、今日のうちはもう一度押すと消える */
function AteButton({ item, book, save }: { item: PublicMenuItem } & ReturnType<typeof useMenuBook>) {
  const toast = useToast()
  const days = book.ate[item.id]?.days ?? [], on = days.includes(today())
  return (
    <button type="button" aria-pressed={on} aria-label={`${item.name}、${ateWord(item.section)}`} data-testid="menu-ate"
      onClick={(e) => {
        const day = today(), next = toggleAte(book, item, day)
        save(next)
        if (!next.ate[item.id]?.days.includes(day)) return
        if (!days.length) celebrateFrom(e.currentTarget, 'small')
        toast(ateSays(book, next, item.id, day), 'success')
      }}
      className={cx('flex min-h-11 items-center gap-1.5 rounded-chip px-4 text-[16px] font-bold', on ? 'bg-green-600 text-white' : 'border border-line bg-paper text-green-700')}>
      {on && <IconCheck size={18} />}{ateWord(item.section)}
    </button>
  )
}
