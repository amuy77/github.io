import { Link } from 'react-router'
import { IconChevronRight } from '@/components/ui/icons'
import { paths } from '@/app/routes'
import { useMenuItems } from './api'

/** お店のメニューの一覧のいちばん上: お客さんのメニュー（LaRa Club）への入口。データベースの更新の前は出さない */
export function PublicMenuLink() {
  const menu = useMenuItems()
  if (!menu.data?.ready) return null
  const shown = menu.data.rows.filter((r) => r.visible).length
  return (
    <Link to={paths.publicMenu} data-testid="public-menu-link" className="flex min-h-12 items-center gap-3 rounded-card border border-line bg-paper px-4 py-2.5 shadow-card">
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold">お客さんのメニュー</span>
        <span className="block text-[14px] text-muted">{shown ? `LaRa Club に ${shown}品 出しているよ` : 'LaRa Club には、まだ出していないよ'}</span>
      </span>
      <IconChevronRight className="shrink-0 text-muted" />
    </Link>
  )
}
