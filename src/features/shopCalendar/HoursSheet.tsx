import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { Toggle } from '@/components/ui/Toggle'
import { useToast } from '@/components/ui/Toast'
import type { OpenHours } from '@/lib/supabase/database.types'
import { useShopCalendarMutations } from './api'
import { HOURS_NOTE_MAX, WEEK_ORDER, weekdayName, weekProblem, type PublicShopHours } from './calendar'

/** はじめて開いたときの時間（お店の人が、本当の時間に直して保存する） */
const START: OpenHours = { o: '10:00', c: '18:00' }

/** いつもの時間（曜日ごと）・オープンの日・ひとこと */
export function HoursSheet({ open, onClose, hours, shopId }: { open: boolean; onClose: () => void; hours: PublicShopHours | null; shopId: string }) {
  return (
    <Sheet open={open} onClose={onClose} title="いつもの時間" tall>
      {open && <Body onClose={onClose} hours={hours} shopId={shopId} />}
    </Sheet>
  )
}

const time = 'h-11 w-full min-w-0 rounded-[10px] border border-line bg-paper px-1.5 text-center text-[16px] tabular-nums focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20'

function Body({ onClose, hours, shopId }: { onClose: () => void; hours: PublicShopHours | null; shopId: string }) {
  const toast = useToast()
  const { saveHours } = useShopCalendarMutations()
  const [week, setWeek] = useState<(OpenHours | null)[]>(() => hours?.week ?? Array.from({ length: 7 }, () => ({ ...START })))
  // 休みにした曜日の時間も覚えておく（まちがえて切っても、もとの時間に戻る）
  const [kept, setKept] = useState<OpenHours[]>(() => week.map((h) => h ?? { ...START }))
  const [since, setSince] = useState(hours?.since ?? '')
  const [note, setNote] = useState(hours?.note ?? '')
  const set = (i: number, h: OpenHours | null) => { setWeek((w) => w.map((x, j) => (j === i ? h : x))); if (h) setKept((k) => k.map((x, j) => (j === i ? h : x))) }
  const lead = WEEK_ORDER.find((i) => week[i])
  const same = lead === undefined || week.every((h) => !h || (h.o === week[lead]!.o && h.c === week[lead]!.c))
  const problem = weekProblem(week)
  const next = { shop_id: hours?.shop_id ?? shopId, week, since: since || null, note: note.trim() }
  const unchanged = !!hours && JSON.stringify([hours.week.map((h) => h && [h.o, h.c]), hours.since, hours.note]) === JSON.stringify([week.map((h) => h && [h.o, h.c]), next.since, next.note])

  return (
    <div className="flex flex-col gap-5 pb-2">
      <div className="flex flex-col gap-1.5" role="group" aria-label="曜日ごとの時間">
        {WEEK_ORDER.map((i) => {
          const h = week[i], name = `${weekdayName(i)}曜`
          return (
            <div key={i} className="flex min-h-11 items-center gap-2.5" data-testid="shop-week-row">
              <span className="w-5 shrink-0 text-[16px] font-bold">{weekdayName(i)}</span>
              <Toggle checked={!!h} onChange={(on) => set(i, on ? kept[i] : null)} label={`${name}にあける`} />
              {h ? (
                <span className="flex min-w-0 flex-1 items-center gap-1">
                  <input type="time" className={time} aria-label={`${name}のあける時間`} value={h.o} onChange={(e) => set(i, { ...h, o: e.target.value })} />
                  <span aria-hidden>〜</span>
                  <input type="time" className={time} aria-label={`${name}のしめる時間`} value={h.c} onChange={(e) => set(i, { ...h, c: e.target.value })} />
                </span>
              ) : <span className="flex-1 text-[16px] text-muted">お休み</span>}
            </div>
          )
        })}
        {!same && <Button variant="secondary" size="sm" className="mt-1 self-start" onClick={() => { const h = week[lead!]!; setWeek((w) => w.map((x) => x && { ...h })); setKept((k) => k.map(() => ({ ...h }))) }}>{`ぜんぶ、${weekdayName(lead!)}曜と同じ時間にする`}</Button>}
      </div>

      <Input label="オープンの日" type="date" value={since} onChange={(e) => setSince(e.target.value)}
        hint="決まるまでは、空のままでいいよ。お客さんには「いま決めているところ」と出るよ" />
      <Input label="ひとこと" value={note} maxLength={HOURS_NOTE_MAX} placeholder="例: ラストオーダーは 17:30" onChange={(e) => setNote(e.target.value)}
        hint="時間の下に、いつも出るよ。なくてもいいよ" />

      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 flex flex-col gap-2 border-t border-line bg-paper px-4 pb-[calc(12px+var(--safe-bottom))] pt-3 md:pb-3">
        {problem && <p role="alert" className="text-[14px] font-bold text-brick-500">{problem}</p>}
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={onClose}>やめる</Button>
          <span className="flex-1" />
          {unchanged
            ? <Button variant="secondary" onClick={onClose}>変更なし</Button>
            : <Button loading={saveHours.isPending} disabled={!!problem} onClick={() => saveHours.mutate(next, { onSuccess: () => { toast('いつもの時間を保存したよ', 'success'); onClose() } })}>保存する</Button>}
        </div>
      </div>
    </div>
  )
}
