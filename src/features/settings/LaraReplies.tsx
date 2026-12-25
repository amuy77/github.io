import { useState } from 'react'
import { Card } from '@/components/ui/Card'
import { Toggle } from '@/components/ui/Toggle'
import { IconChevronRight, IconTrash } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { today } from '@/lib/dates'
import { useForgetReply, useLaraReplies, useTalkedToday, type ReplyRow } from '@/features/memory/replies'
import { TALK_A_DAY } from '../../../supabase/functions/_shared/laraRules'
import { updateSettings, useSettings } from './useSettings'

/** 話せる回数と、お客さんの LaRa を試すためのスイッチ。お店の LaRa は、お客さんの LaRa（LaRa Club）と同じ決まりで話す */
export function LaraTalkCard() {
  const talked = useTalkedToday().data
  const { visitDay, showVia } = useSettings()
  const visiting = visitDay === today()
  const limit = visiting ? TALK_A_DAY.visit : TALK_A_DAY.usual
  if (talked === undefined || talked === null) return null
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="flex items-baseline justify-between gap-2 text-[16px] font-bold">今日、話した回数<span data-testid="talked-today">{Math.min(talked, limit)} / {limit} 回</span></h2>
        <Soft as="p" className="text-[13px] leading-relaxed text-muted">お客さんの LaRa と同じ決まりだよ。1 日 {TALK_A_DAY.usual} 回、お店に来た日は {TALK_A_DAY.visit} 回まで。あいさつなどのためてある返事、気になる話、お店の相談は、数えないよ。使いきっても、短い返事はするからね。</Soft>
      </div>
      <div className="flex flex-col divide-y divide-line rounded-[12px] border border-line px-3">
        <Row title="今日はお店に来た日にする" sub={`${TALK_A_DAY.visit} 回まで話せるよ。今日だけ`} checked={visiting} onChange={(v) => updateSettings({ visitDay: v ? today() : null })} />
        <Row title="返事の出どころを見る" sub="返事の下に、ためてある返事か、その場で考えたかを出すよ" checked={showVia} onChange={(v) => updateSettings({ showVia: v })} />
      </div>
    </Card>
  )
}

function Row({ title, sub, checked, onChange }: { title: string; sub: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1"><Soft as="p" className="text-[15px] font-bold leading-snug">{title}</Soft><Soft as="p" className="text-[13px] leading-snug text-muted">{sub}</Soft></div>
      <Toggle checked={checked} onChange={onChange} label={title} />
    </div>
  )
}

/** はじめに出す話しかけの数 */
const FEW = 5

/** ためてある返事: よくある話しかけごとに。気に入らないものは忘れさせられる */
export function LaraReplies() {
  const { data } = useLaraReplies()
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  // まだ 1 つも無い・SQL を流す前は、欄ごと出さない
  if (!data?.length) return null
  const topics = new Map<string, ReplyRow[]>()
  for (const r of data) topics.set(r.topic, [...(topics.get(r.topic) ?? []), r])
  // よく使っている話しかけから
  const used = (rows: ReplyRow[]) => rows.filter((r) => r.heard_at).length
  const list = [...topics].sort((a, b) => used(b[1]) - used(a[1]))
  const shown = all ? list : list.slice(0, FEW)
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="flex items-baseline gap-2 text-[16px] font-bold">ためてある返事<span className="text-[13px] font-normal text-muted">{data.length} 個</span></h2>
        <Soft as="p" className="text-[13px] leading-relaxed text-muted">あいさつや、よくある話しかけには、この中から返事をするよ。まだ言っていないものから使うね。</Soft>
      </div>
      <ul aria-label="ためてある返事" className="divide-y divide-line rounded-[12px] border border-line">
        {shown.map(([topic, rows]) => (
          <li key={topic}>
            <button type="button" aria-expanded={open === topic} onClick={() => setOpen(open === topic ? null : topic)} className="flex min-h-11 w-full items-center gap-2 px-3 py-1.5 text-left">
              <span className="min-w-0 flex-1 text-[15px] font-bold">「{topic}」</span>
              <span className="shrink-0 text-[13px] text-muted">{used(rows) ? `${rows.length} 個のうち ${used(rows)} 個言ったよ` : `${rows.length} 個`}</span>
              <IconChevronRight size={16} className={cx('shrink-0 text-muted transition-transform', open === topic && 'rotate-90')} />
            </button>
            {open === topic && <Replies rows={rows} />}
          </li>
        ))}
      </ul>
      {list.length > FEW && <button type="button" onClick={() => setAll(!all)} className="min-h-11 text-[14px] font-bold text-green-700">{all ? '少しだけ見る' : `全部見る（${list.length} の話しかけ）`}</button>}
    </Card>
  )
}

function Replies({ rows }: { rows: ReplyRow[] }) {
  const forget = useForgetReply()
  return (
    <ul className="divide-y divide-line border-t border-line bg-oat-50">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center gap-1 py-1 pl-4 pr-1">
          <p className="min-w-0 flex-1 text-[14px] leading-snug">{r.say}</p>
          <button type="button" aria-label={`「${r.say}」を忘れさせる`} onClick={() => forget(r)} className="grid size-11 shrink-0 place-items-center rounded-full text-brick-500 hover:bg-oat-100"><IconTrash size={16} /></button>
        </li>
      ))}
    </ul>
  )
}
