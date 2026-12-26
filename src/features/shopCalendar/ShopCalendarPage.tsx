import { useState } from 'react'
import { PageHeader, EmptyState, LoadError, SectionTitle, Skeleton } from '@/components/ui/Page'
import { Button } from '@/components/ui/Button'
import { Soft } from '@/components/ui/Soft'
import { MascotSays } from '@/components/mascot/Mascot'
import { paths } from '@/app/routes'
import { startPreview } from '@/club/preview'
import { useAuth } from '@/features/auth/AuthProvider'
import { useShopMembers } from '@/features/settings/shopHooks'
import { monthStart } from '@/lib/dates'
import { useEditGate } from '@/lib/query'
import { useShopCalendar } from './api'
import { longDay, MONTHS_AHEAD, monthsLater, shopNow, todaySay, upcoming, type PublicShopDay, type ShopCalendar } from './calendar'
import { DaySheet } from './DaySheet'
import { HoursSheet } from './HoursSheet'
import { MonthGrid } from './MonthGrid'
import { ShopDayRowView, UsualHours } from './ShopDayParts'

/** お店の人は、お客さんに見える月より先まで入れておける */
const PLAN_AHEAD = 11

/** 設定 › お店のカレンダー: いつもの時間・お休み・時間がちがう日・イベント。入れたものは、そのままお客さんに見える */
export function ShopCalendarPage() {
  const query = useShopCalendar()
  const gate = useEditGate(query)
  const members = useShopMembers()
  const { user } = useAuth()
  const me = members.data?.find((m) => m.user_id === user?.id)
  const today = shopNow().day
  const [month, setMonth] = useState(() => monthStart(today))
  const [hoursOpen, setHoursOpen] = useState(false)
  const [picked, setPicked] = useState<{ day: string; row: PublicShopDay | null } | null>(null)

  const header = <PageHeader title="お店のカレンダー" sub="いつもの時間・お休み・イベント" back={paths.settings} />
  if (gate === 'wait') return <>{header}<Skeleton className="h-64" /></>
  if (gate === 'failed') return <>{header}<LoadError onRetry={() => void query.refetch()} /></>
  if (!query.data?.ready) return <>{header}<EmptyState emoji="🗓️" title="もうすぐ使えるようになるよ" body="データベースの更新（SQL の実行）のあとで、お店のカレンダーを作れるようになるよ" /></>

  const { hours, days } = query.data
  const openClub = () => {
    startPreview(me?.display_name || 'わたし', paths.shopCalendar)
    window.location.assign(`${import.meta.env.BASE_URL}club/#/calendar`)
  }
  const sheet = <HoursSheet open={hoursOpen} onClose={() => setHoursOpen(false)} hours={hours} shopId={me?.shop_id ?? ''} />
  if (!hours) return (
    <>
      {header}
      <div className="flex flex-col gap-4">
        <MascotSays size={48}>まずは、いつもの時間を教えてね。オープンの日は、あとからでも大丈夫だよ。</MascotSays>
        <Button size="lg" full disabled={!me} onClick={() => setHoursOpen(true)}>いつもの時間を入れる</Button>
        <Soft as="p" className="px-1 text-[14px] leading-relaxed text-muted">時間を入れると、LaRa Club（お客さんのアプリ）に、お店のカレンダーが出るよ。</Soft>
      </div>
      {sheet}
    </>
  )
  const calendar: ShopCalendar = { hours, days }
  const next = upcoming(calendar, today, 366)
  return (
    <>
      {header}
      <div className="flex flex-col gap-4">
        <MascotSays size={48}><span data-testid="shop-calendar-says">{todaySay(calendar)}</span></MascotSays>
        <section aria-label="いつもの時間" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-4 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-[17px] font-bold">いつもの時間</h2>
            <Button variant="secondary" size="sm" className="hit" aria-label="直す: いつもの時間" onClick={() => setHoursOpen(true)}>直す</Button>
          </div>
          <UsualHours hours={hours} />
          <Soft as="p" className="border-t border-dashed border-line pt-3 text-[14px] text-espresso-700" data-testid="shop-since">{hours.since ? `オープンの日: ${longDay(hours.since)}` : 'オープンの日は、まだ決まっていないよ。お客さんには「いま決めているところ」と出るよ。'}</Soft>
        </section>

        <MonthGrid calendar={calendar} month={month} onMonth={setMonth} today={today} last={monthsLater(today, PLAN_AHEAD)} selected={picked?.day} onPick={(day) => setPicked({ day, row: null })} />
        <Soft as="p" className="px-1 text-center text-[14px] text-muted">日をタップすると、お休みやイベントを入れられるよ</Soft>

        <section className="flex flex-col gap-2" aria-label="これからのこと">
          <SectionTitle count={next.length ? `${next.length}件` : undefined}>これからのこと</SectionTitle>
          {next.length === 0
            ? <Soft as="p" className="rounded-card border border-dashed border-line px-4 py-3 text-[14px] text-muted">まだ、何も入っていないよ</Soft>
            : (
              <ul className="divide-y divide-line rounded-card border border-line bg-paper shadow-card">
                {next.map((r) => <li key={r.id}><ShopDayRowView row={r} action={<Button variant="secondary" size="sm" className="hit" aria-label={`直す: ${r.title || longDay(r.day)}`} onClick={() => setPicked({ day: r.day < today ? today : r.day, row: r })}>直す</Button>} /></li>)}
              </ul>
            )}
        </section>

        <Button variant="secondary" full onClick={openClub} data-testid="shop-calendar-open-club">お客さんの画面で見る</Button>
        <Soft as="p" className="px-1 text-[14px] leading-relaxed text-muted">{`入れたものは、すぐお客さんに見えるよ。お客さんが見られるのは、${MONTHS_AHEAD} か月先まで。`}</Soft>
      </div>
      {sheet}
      <DaySheet day={picked?.day ?? null} row={picked?.row ?? null} onClose={() => setPicked(null)} calendar={calendar} />
    </>
  )
}
