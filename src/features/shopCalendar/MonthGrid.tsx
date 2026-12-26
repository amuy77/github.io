import { useMemo } from 'react'
import { IconButton } from '@/components/ui/Button'
import { IconChevronLeft, IconChevronRight } from '@/components/ui/icons'
import { addDays, formatYM, monthEnd, monthStart, parseIso } from '@/lib/dates'
import { cx } from '@/lib/cx'
import { dayPlan, hoursText, longDay, monthCells, WEEK_ORDER, weekdayName, type DayPlan, type ShopCalendar } from './calendar'

/** 日のマスと、下の「見かた」で同じ印。色だけで分けない（文字か形でも分かる） */
function Mark({ kind }: { kind: 'closed' | 'hours' | 'event' }) {
  return (
    <span aria-hidden className={cx('grid h-4 min-w-4 place-items-center rounded-[5px] px-0.5 text-[11px] font-bold leading-none',
      kind === 'closed' ? 'bg-espresso-700 text-white' : kind === 'hours' ? 'bg-green-600 text-white' : 'bg-mustard-400 text-espresso-900')}>
      {kind === 'closed' ? '休' : kind === 'hours' ? '時' : '★'}
    </span>
  )
}

/** 読み上げの言葉。見えている日の数字は、そのまま入る */
const spoken = (p: DayPlan) => [
  p.state === 'before' ? 'オープン前' : p.state === 'closed' ? 'お休み' : hoursText(p.hours!),
  ...p.events.map((e) => e.title),
].join('、')

/** ひと月の表（お店側と、お客さん側で同じ）。きょうより前の日は、押せない */
export function MonthGrid({ calendar, month, onMonth, today, last, selected, onPick }: {
  calendar: ShopCalendar; month: string; onMonth: (month: string) => void; today: string
  /** 見られる、さいごの月（その月の 1 日） */
  last: string
  selected?: string; onPick: (day: string) => void
}) {
  const cells = useMemo(() => monthCells(month), [month])
  const first = monthStart(today)
  return (
    <div className="flex flex-col gap-1.5 rounded-card border border-line bg-paper p-2 shadow-card" data-testid="shop-month">
      <div className="flex items-center justify-between">
        <IconButton label="前の月" onClick={() => onMonth(monthStart(addDays(month, -1)))} disabled={month <= first} className={month <= first ? 'opacity-30' : ''}><IconChevronLeft /></IconButton>
        <h2 className="font-display text-[18px] font-extrabold" aria-live="polite">{formatYM(month)}</h2>
        <IconButton label="次の月" onClick={() => onMonth(addDays(monthEnd(month), 1))} disabled={month >= last} className={month >= last ? 'opacity-30' : ''}><IconChevronRight /></IconButton>
      </div>
      <div className="grid grid-cols-7 text-center text-[13px] font-bold text-muted" aria-hidden>{WEEK_ORDER.map((i) => <span key={i} className="py-0.5">{weekdayName(i)}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />
          const past = d < today, p = dayPlan(calendar, d)
          return (
            <button key={d} type="button" disabled={past} aria-pressed={selected === d} aria-current={d === today ? 'date' : undefined} data-day={d} data-state={p.state} onClick={() => onPick(d)}
              className={cx('flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[10px] border text-[16px] tabular-nums',
                past ? 'border-transparent text-muted/60' : p.state === 'closed' ? 'border-transparent bg-oat-100 text-espresso-700' : p.state === 'before' ? 'border-transparent text-espresso-700' : 'border-line bg-paper font-bold',
                selected === d && 'border-green-600 ring-2 ring-green-600')}>
              <span className="sr-only">{longDay(d).replace(/\d+日.*/, '')}</span>
              <span className={d === today ? 'underline decoration-2 underline-offset-4' : undefined}>{parseIso(d).getDate()}</span>
              <span className="sr-only">日（{weekdayName(parseIso(d).getDay())}）、{past ? 'おわった日' : spoken(p)}</span>
              <span className="flex h-4 items-center gap-0.5" aria-hidden>
                {!past && p.state === 'closed' && <Mark kind="closed" />}
                {!past && p.state === 'open' && p.special && <Mark kind="hours" />}
                {!past && p.events.length > 0 && <Mark kind="event" />}
              </span>
            </button>
          )
        })}
      </div>
      <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pb-1 pt-0.5 text-[14px] text-muted">
        <span className="flex items-center gap-1 whitespace-nowrap"><Mark kind="closed" />お休み</span>
        <span className="flex items-center gap-1 whitespace-nowrap"><Mark kind="hours" />いつもとちがう時間</span>
        <span className="flex items-center gap-1 whitespace-nowrap"><Mark kind="event" />イベント</span>
      </p>
    </div>
  )
}
