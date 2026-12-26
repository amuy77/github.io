import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Input, Textarea } from '@/components/ui/Field'
import { IconPlus, IconTrash } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { useToast } from '@/components/ui/Toast'
import { addDays } from '@/lib/dates'
import type { ShopDayKind } from '@/lib/supabase/database.types'
import { useShopCalendarMutations } from './api'
import { cleanDay, dayPlan, dayProblem, kindName, longDay, NOTE_MAX, RANGE_MAX, rangeText, TITLE_MAX, upcoming, type PublicShopDay, type ShopCalendar, type ShopDayDraft } from './calendar'
import { DayTime, ShopDayRowView } from './ShopDayParts'

const KINDS: { key: ShopDayKind; label: string }[] = [{ key: 'closed', label: 'お休み' }, { key: 'hours', label: '時間を変える' }, { key: 'event', label: 'イベント・お知らせ' }]

/** カレンダーの日をタップしたとき: その日のことを入れる・直す。row があれば、それを直すところから */
export function DaySheet({ day, row, onClose, calendar }: { day: string | null; row: PublicShopDay | null; onClose: () => void; calendar: ShopCalendar }) {
  return (
    <Sheet open={!!day} onClose={onClose} title={day ? longDay(day) : ''} tall>
      {day && <Body key={`${day}:${row?.id ?? ''}`} day={day} row={row} onClose={onClose} calendar={calendar} />}
    </Sheet>
  )
}

function Body({ day, row, onClose, calendar }: { day: string; row: PublicShopDay | null; onClose: () => void; calendar: ShopCalendar }) {
  const plan = dayPlan(calendar, day)
  const rows = upcoming(calendar, day, 0)
  // new: あたらしく入れる / 行: それを直す / null: 入っているものの一覧だけ
  const [editing, setEditing] = useState<PublicShopDay | 'new' | null>(row ?? (rows.length ? null : 'new'))
  return (
    <div className="flex flex-col gap-4 pb-2">
      {editing === null || editing === 'new' ? (
        <div className="divide-y divide-line rounded-card border border-line bg-oat-50">
          <DayTime plan={plan} />
          {rows.map((r) => <ShopDayRowView key={r.id} row={r} on={day} action={<Button variant="secondary" size="sm" onClick={() => setEditing(r)} aria-label={`直す: ${r.title || kindName(r.kind)}`}>直す</Button>} />)}
        </div>
      ) : null}
      {editing ? <Form key={editing === 'new' ? 'new' : editing.id} day={day} row={editing === 'new' ? null : editing} onClose={onClose} usual={plan.hours} shopId={calendar.hours.shop_id} />
        : <Button variant="secondary" full icon={<IconPlus />} onClick={() => setEditing('new')}>この日に、ほかのことも入れる</Button>}
    </div>
  )
}

function Form({ day, row, onClose, usual, shopId }: { day: string; row: PublicShopDay | null; onClose: () => void; usual: { o: string; c: string } | null; shopId: string }) {
  const toast = useToast()
  const { saveDay, removeDay } = useShopCalendarMutations()
  const [kind, setKind] = useState<ShopDayKind | null>(row?.kind ?? null)
  const [last, setLast] = useState(row?.last_day ?? day)
  const [opens, setOpens] = useState(row?.opens ?? '')
  const [closes, setCloses] = useState(row?.closes ?? '')
  const [title, setTitle] = useState(row?.title ?? '')
  const [note, setNote] = useState(row?.note ?? '')
  const pick = (k: ShopDayKind) => {
    setKind(k)
    // 「時間を変える」は、いつもの時間から直せるように
    if (k === 'hours' && !opens && !closes && usual) { setOpens(usual.o); setCloses(usual.c) }
  }
  const from = row?.day ?? day
  const draft: ShopDayDraft | null = kind && cleanDay({ kind, day: from, last_day: last, opens, closes, title, note })
  const problem = draft ? dayProblem(draft) : null
  const unchanged = !!row && !!draft && (Object.keys(draft) as (keyof ShopDayDraft)[]).every((k) => draft[k] === row[k])
  const save = () => {
    if (!draft || problem) return
    saveDay.mutate({ id: row?.id, shopId, draft }, { onSuccess: () => { toast(row ? 'カレンダーを直したよ' : 'カレンダーに入れたよ', 'success'); onClose() } })
  }
  return (
    <div className="flex flex-col gap-4">
      {row && <Soft as="p" className="text-[16px] font-bold">{rangeText(row)}のことを直すよ</Soft>}
      <div className="flex flex-col gap-1.5">
        <p className="text-[13px] font-bold text-espresso-700">どんな日？</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="どんな日？">
          {KINDS.map((k) => <Chip key={k.key} active={kind === k.key} className="h-11 text-[14px]" onClick={() => pick(k.key)}>{k.label}</Chip>)}
        </div>
      </div>
      {kind && (
        <>
          {kind === 'event' && <Input label="名前" value={title} maxLength={TITLE_MAX} placeholder="例: こどもの日のクッキーづくり" onChange={(e) => setTitle(e.target.value)} />}
          {kind !== 'closed' && (
            <div className="grid grid-cols-2 gap-3">
              <Input label={kind === 'event' ? 'はじまる時間' : 'あける時間'} type="time" value={opens} onChange={(e) => setOpens(e.target.value)} />
              <Input label={kind === 'event' ? 'おわる時間' : 'しめる時間'} type="time" value={closes} onChange={(e) => setCloses(e.target.value)} />
            </div>
          )}
          {kind === 'event' && <Textarea label="くわしく" value={note} maxLength={NOTE_MAX} placeholder="例: 材料がなくなったら、おしまい" onChange={(e) => setNote(e.target.value)} hint={`${note.length} / ${NOTE_MAX} 文字`} className="min-h-20" />}
          <Input label="何日まで" type="date" min={from} max={addDays(from, RANGE_MAX)} value={last} onChange={(e) => setLast(e.target.value)} hint="1 日だけなら、このままでいいよ" />
          {kind !== 'event' && <Input label="わけ" value={title} maxLength={TITLE_MAX} placeholder={kind === 'closed' ? '例: 連休のお休み' : '例: プレオープン'} onChange={(e) => setTitle(e.target.value)} hint="お客さんにも見えるよ。なくてもいいよ" />}
          {kind === 'event' && !usual && <Soft as="p" className="text-[14px] text-muted">イベントを入れても、お店の時間は変わらないよ。あける日にするなら、「時間を変える」も入れてね。</Soft>}
        </>
      )}
      {row && <Button variant="ghost" size="sm" icon={<IconTrash size={16} />} className="self-start text-brick-500" onClick={() => { onClose(); removeDay(row, kindName(row.kind)) }}>カレンダーから削除する</Button>}
      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 flex flex-col gap-2 border-t border-line bg-paper px-4 pb-[calc(12px+var(--safe-bottom))] pt-3 md:pb-3">
        {/* 名前がまだなのは、これから書くところ。まちがいのように言わない */}
        {problem && !(kind === 'event' && !title.trim()) && <p role="alert" className="text-[14px] font-bold text-brick-500">{problem}</p>}
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={onClose}>やめる</Button>
          <span className="flex-1" />
          {unchanged
            ? <Button variant="secondary" onClick={onClose}>変更なし</Button>
            : <Button onClick={save} loading={saveDay.isPending} disabled={!draft || !!problem}>保存する</Button>}
        </div>
      </div>
    </div>
  )
}
