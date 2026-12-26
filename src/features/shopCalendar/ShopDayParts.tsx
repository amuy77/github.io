import type { ReactNode } from 'react'
import { Soft } from '@/components/ui/Soft'
import { eventTime, hoursText, longDay, rangeText, weekGroups, type DayPlan, type PublicShopDay, type PublicShopHours } from './calendar'

/** お店の人が書いた文は、書いたとおりに出す（長くても、はみ出さない） */
const WRITTEN = '[overflow-wrap:anywhere]'

/** 1 つのお休み・時間がちがう日・イベント（一覧の 1 行）。action: 右に置くもの（お店側の「直す」）。on: その日のらんに出すとき（その 1 日だけのことなら、日付をくり返さない） */
export function ShopDayRowView({ row, action, on }: { row: PublicShopDay; action?: ReactNode; on?: string }) {
  const time = row.kind === 'hours' ? hoursText({ o: row.opens!, c: row.closes! }) : eventTime(row)
  return (
    <div className="flex items-center gap-3 px-4 py-3" data-testid="shop-day-row">
      <span className="text-[22px] leading-none" aria-hidden>{row.kind === 'closed' ? '🌙' : row.kind === 'hours' ? '🕒' : '⭐'}</span>
      <div className="min-w-0 flex-1">
        {!(on === row.day && on === row.last_day) && <Soft as="p" className="text-[14px] text-muted">{rangeText(row)}</Soft>}
        <p className={`text-[16px] font-bold leading-snug ${WRITTEN}`}>{row.kind === 'closed' ? (row.title ? `お休み（${row.title}）` : 'お休み') : row.kind === 'hours' ? (row.title || 'いつもとちがう時間') : row.title}</p>
        {time && <p className="text-[14px] tabular-nums text-espresso-700">{time}</p>}
        {row.note && <p className={`whitespace-pre-line text-[14px] leading-relaxed text-espresso-700 ${WRITTEN}`}>{row.note}</p>}
      </div>
      {action}
    </div>
  )
}

/** その日の時間（「5月5日（水）」と「10:00〜18:00」） */
export function DayTime({ plan }: { plan: DayPlan }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-4 py-3" data-testid="shop-day-time">
      <p className="text-[16px] font-bold">{longDay(plan.day)}</p>
      <p className="font-display text-[20px] font-extrabold tabular-nums">{plan.state === 'open' ? hoursText(plan.hours!) : plan.state === 'closed' ? 'お休み' : 'オープン前'}</p>
    </div>
  )
}

/** いつもの時間（同じ時間の曜日は、まとめて 1 行） */
export function UsualHours({ hours }: { hours: PublicShopHours }) {
  return (
    <>
      <dl className="flex flex-col gap-1.5" data-testid="shop-usual">
        {weekGroups(hours.week).map((g) => (
          <div key={g.days} className="flex items-baseline justify-between gap-3 text-[16px]">
            <dt className="min-w-0">{g.days}</dt>
            <dd className="shrink-0 font-bold tabular-nums">{g.hours ? hoursText(g.hours) : 'お休み'}</dd>
          </div>
        ))}
      </dl>
      {hours.note && <p className={`text-[14px] leading-relaxed text-espresso-700 ${WRITTEN}`}>{hours.note}</p>}
    </>
  )
}
