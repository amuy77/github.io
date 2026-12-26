import { useState } from 'react'
import { Link } from 'react-router'
import { LoadError, Skeleton } from '@/components/ui/Page'
import { IconArrowLeft } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { MascotSays } from '@/components/mascot/Mascot'
import { usePublicCalendar } from '@/features/shopCalendar/api'
import { dayPlan, MONTHS_AHEAD, monthsLater, shopNow, todaySay, upcoming } from '@/features/shopCalendar/calendar'
import { MonthGrid } from '@/features/shopCalendar/MonthGrid'
import { DayTime, ShopDayRowView, UsualHours } from '@/features/shopCalendar/ShopDayParts'
import { monthStart } from '@/lib/dates'
import { isUnreadable } from '@/lib/query'
import { MenuLink } from './MenuLink'

/**
 * お店のカレンダー（お客さん用）。会員でなくても見られる。見えるのは、いつもの時間・お休み・時間がちがう日・イベントだけ。
 * 一度読めたら端末に残るので、圏外でも前に見たものが出る（そのときは、そう言う）
 */
export function CalendarPage() {
  const { query, calendar } = usePublicCalendar(true)
  const today = shopNow().day
  const [month, setMonth] = useState(() => monthStart(today))
  const [day, setDay] = useState(today)
  const old = !!query.data && (query.isError || query.fetchStatus === 'paused')
  // いま見ている日のイベントは、その日のらんに出ている。下の一覧は、これからのことを全部
  const next = calendar ? upcoming(calendar, today) : []

  return (
    <div className="flex flex-col gap-5 pt-[calc(14px+var(--safe-top))]" data-testid="club-calendar">
      <header className="flex items-center gap-1">
        <Link to="/" aria-label="もどる" className="-ml-2 grid size-11 place-items-center rounded-full text-espresso-700 hover:bg-oat-100"><IconArrowLeft /></Link>
        <h1 className="font-display flex-1 text-[22px] font-extrabold leading-tight">お店のカレンダー</h1>
      </header>

      {query.isPending && isUnreadable(query) ? (
        <MascotSays mood="worried" size={56}><span data-testid="club-calendar-offline">いま、電波がとどいていないみたい。つながったら、カレンダーを見せるね。</span></MascotSays>
      ) : query.isPending ? (
        <div className="flex flex-col gap-3"><Skeleton className="h-16" /><Skeleton className="h-80" /></div>
      ) : query.isError && !query.data ? (
        <LoadError onRetry={() => void query.refetch()} body="カレンダーを読めなかったよ。電波のいいところで、もう一度ためしてね" />
      ) : !calendar ? (
        <MascotSays mood="happy" size={56}><span data-testid="club-calendar-soon">お店の時間は、いま決めているところだよ。もう少し待っててね。</span></MascotSays>
      ) : (
        <>
          {old
            ? <MascotSays mood="worried" size={56}><span data-testid="club-calendar-old">いま、電波がとどいていないみたい。前に見たカレンダーを出しているよ。</span></MascotSays>
            : <MascotSays size={56}><span data-testid="club-calendar-says">{todaySay(calendar)}</span></MascotSays>}

          <div className="flex flex-col gap-2.5">
            <MonthGrid calendar={calendar} month={month} onMonth={setMonth} today={today} last={monthsLater(today, MONTHS_AHEAD)} selected={day} onPick={setDay} />
            <section aria-label="えらんだ日" aria-live="polite" className="divide-y divide-line rounded-card border border-line bg-paper shadow-card" data-testid="club-calendar-day">
              <DayTime plan={dayPlan(calendar, day)} />
              {upcoming(calendar, day, 0).filter((r) => r.kind === 'event' || r.title || r.note).map((r) => <ShopDayRowView key={r.id} row={r} on={day} />)}
            </section>
          </div>

          <section aria-label="いつもの時間" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-4 shadow-card">
            <h2 className="font-display text-[20px] font-extrabold">いつもの時間</h2>
            <UsualHours hours={calendar.hours} />
          </section>

          {next.length > 0 && (
            <section aria-label="これからのこと" className="flex flex-col gap-2.5">
              <h2 className="font-display text-[20px] font-extrabold">これからのこと</h2>
              <ul className="divide-y divide-line rounded-card border border-line bg-paper shadow-card">{next.map((r) => <li key={r.id}><ShopDayRowView row={r} /></li>)}</ul>
            </section>
          )}

          <Soft as="p" className="px-1 text-[14px] leading-relaxed text-muted">急に変わることもあるよ。来る前に、もう一度見てね。</Soft>
        </>
      )}
      <MenuLink sub="値段と|アレルギーも|見られるよ" />
    </div>
  )
}
