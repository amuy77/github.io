import { Link } from 'react-router'
import { IconBook, IconChevronRight } from '@/components/ui/icons'

/** LaRa のメニューへの入口（はじめの画面と、会員証の画面で同じ形） */
export function MenuLink({ sub }: { sub: string }) {
  return (
    <Link to="/menu" data-testid="club-menu-link" className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-paper px-4 py-3 shadow-card">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-green-600/10 text-green-700"><IconBook size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold">LaRa のメニューを見る</span>
        <span className="block text-[14px] text-muted">{sub}</span>
      </span>
      <IconChevronRight className="shrink-0 text-muted" />
    </Link>
  )
}
