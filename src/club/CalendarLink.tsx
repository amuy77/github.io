import { Link } from 'react-router'
import { IconCalendar, IconChevronRight } from '@/components/ui/icons'
import { Phrases } from '@/components/ui/Phrases'
import { usePublicCalendar } from '@/features/shopCalendar/api'
import { todayShort } from '@/features/shopCalendar/calendar'

/** お店のカレンダーへの入口（はじめの画面・会員証・メニューで同じ形）。お店の人が、いつもの時間を入れるまでは出さない */
export function CalendarLink() {
  const { calendar } = usePublicCalendar()
  if (!calendar) return null
  return (
    <Link to="/calendar" data-testid="club-calendar-link" className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-paper px-4 py-3 shadow-card">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mustard-300/40 text-espresso-700"><IconCalendar size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold"><Phrases text="お店の|カレンダー" /></span>
        <span className="block text-[14px] text-muted"><Phrases text={todayShort(calendar)} /></span>
      </span>
      <IconChevronRight className="shrink-0 text-muted" />
    </Link>
  )
}
