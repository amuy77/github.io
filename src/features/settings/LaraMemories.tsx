import { useState } from 'react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { useToast } from '@/components/ui/Toast'
import { IconEdit, IconTrash } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { relativeDay } from '@/lib/dates'
import { cx } from '@/lib/cx'
import type { LaraMemoryRow } from '@/lib/supabase/database.types'
import { useSession } from '@/features/auth/useSession'
import { KIND_LABEL, useMemories, useMemoryActions, type MemoryKind } from '@/features/memory/api'
import { useLaraLines, useForgetLine } from '@/features/memory/lines'
import { MEMORY_MAX } from '../../../supabase/functions/_shared/laraMemory'
import { useShopMembers } from './shopHooks'

const ORDER: MemoryKind[] = ['shop', 'plan', 'person', 'moment']
const EXAMPLE: Record<MemoryKind, string> = { shop: '例: 席は 24 席', plan: '例: 1 月にタルトを試作', person: '例: 深煎りが好き', moment: '例: はじめて店名が決まった日' }

/** 「LaRa が覚えたこと」の上半分: 話しておぼえたこと。種類ごとに並べて、書き直す・忘れさせる・自分で足すができる */
export function LaraMemories() {
  const { data } = useMemories()
  const { add, canWrite } = useMemoryActions()
  const together = (useShopMembers().data?.length ?? 0) > 1
  const toast = useToast()
  const [draft, setDraft] = useState('')
  const [kind, setKind] = useState<MemoryKind>('shop')
  // SQL を流す前は、欄ごと出さない
  if (!data?.ready) return null
  const full = data.rows.length >= MEMORY_MAX
  const save = async () => {
    const text = draft.trim()
    if (!text) return
    try { await add.mutateAsync({ kind, text }); setDraft(''); toast('おぼえたよ', 'success') } catch { /* 失敗は global のトーストが知らせる。入力は残す */ }
  }
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Soft as="h2" className="text-[16px] font-bold">話しておぼえたこと</Soft>
        <Soft as="p" className="text-[13px] leading-relaxed text-muted">LaRa と話すほど、ここが増えていくよ。お店のみんなで、同じ LaRa。だれと話しても、ここを思い出しながら答えるね。ちがっていたら、書き直すか忘れさせてね。</Soft>
        {together && <Soft as="p" className="text-[13px] leading-relaxed text-muted">レシピとネタも、みんなの分を見て答えるよ。ほかの人に見せたくないものは、メモに「ないしょ」って書いておいてね。</Soft>}
      </div>
      {data.rows.length === 0 && <Soft as="p" className="rounded-[10px] bg-oat-50 px-3 py-3 text-center text-sm text-muted">まだ何もおぼえてないよ。「〜って覚えて」って話しかけてもいいよ</Soft>}
      {ORDER.map((k) => {
        const rows = data.rows.filter((m) => m.kind === k)
        return rows.length > 0 && (
          <section key={k} aria-label={KIND_LABEL[k]} className="flex flex-col gap-1.5">
            <h3 className="text-[14px] font-bold text-espresso-700">{KIND_LABEL[k]}</h3>
            <ul className="divide-y divide-line rounded-[12px] border border-line">{rows.map((m) => <Row key={m.id} m={m} />)}</ul>
          </section>
        )
      })}
      {full ? <Soft as="p" className="text-[13px] text-muted">{MEMORY_MAX} 個でいっぱいだよ。要らないものを忘れさせると、また足せるよ。</Soft> : canWrite && (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void save() }}>
          <div role="radiogroup" aria-label="どんなこと" className="flex flex-wrap gap-2">
            {ORDER.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={cx('min-h-11 rounded-chip border px-4 text-[14px] font-bold', kind === k ? 'border-green-600 bg-green-600 text-white' : 'border-line bg-paper')}>{KIND_LABEL[k]}</button>
            ))}
          </div>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1"><Input placeholder={EXAMPLE[kind]} maxLength={200} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="おぼえてほしいこと" /></div>
            <Button type="submit" variant="secondary" loading={add.isPending}>追加</Button>
          </div>
        </form>
      )}
    </Card>
  )
}

function Row({ m }: { m: LaraMemoryRow }) {
  const { update, forget } = useMemoryActions()
  const { userId } = useSession()
  const who = useShopMembers().data?.find((x) => x.user_id === m.user_id)?.display_name
  const [text, setText] = useState<string | null>(null)
  const save = async () => {
    const t = (text ?? '').trim()
    if (!t || t === m.text) { setText(null); return }
    try { await update.mutateAsync({ id: m.id, text: t }); setText(null) } catch { /* 失敗は global のトーストが知らせる。編集中のまま残す */ }
  }
  if (text !== null) return (
    <li className="flex flex-col gap-2 p-3">
      <Input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} aria-label="おぼえたことを書き直す" autoFocus />
      <div className="flex justify-between"><Button variant="ghost" onClick={() => setText(null)}>やめる</Button><Button loading={update.isPending} onClick={() => void save()}>保存する</Button></div>
    </li>
  )
  return (
    <li className="flex items-center gap-1 py-1.5 pl-3 pr-1">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-snug">{m.text}</p>
        <p className="text-[12px] text-muted">{[m.user_id === userId ? 'あなたから' : who ? `${who}から` : '', relativeDay(m.created_at)].filter(Boolean).join(' ・ ')}</p>
      </div>
      <button type="button" aria-label={`「${m.text}」を書き直す`} onClick={() => setText(m.text)} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-oat-100"><IconEdit size={16} /></button>
      <button type="button" aria-label={`「${m.text}」を忘れさせる`} onClick={() => forget(m)} className="grid size-11 shrink-0 place-items-center rounded-full text-brick-500 hover:bg-oat-100"><IconTrash size={16} /></button>
    </li>
  )
}

/** LaRa の新しいことば: 話したことや毎日のできごとから増えた、お店でつぶやくひとりごと。気に入らないものは忘れさせられる */
export function LaraNewWords() {
  const { data } = useLaraLines()
  const forget = useForgetLine()
  const [all, setAll] = useState(false)
  // まだ 1 つも無い・SQL を流す前は、欄ごと出さない
  if (!data?.length) return null
  const shown = all ? data : data.slice(0, 5)
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="flex items-baseline gap-2 text-[16px] font-bold">新しいことば<span className="text-[13px] font-normal text-muted">{data.length} 個</span></h2>
        <Soft as="p" className="text-[13px] leading-relaxed text-muted">話したことや毎日のできごとから、LaRa が自分で思いついたことば。お店でひとりのときに、つぶやくよ。</Soft>
      </div>
      <ul aria-label="新しいことば" className="divide-y divide-line rounded-[12px] border border-line">
        {shown.map((l) => (
          <li key={l.id} className="flex items-center gap-1 py-1.5 pl-3 pr-1">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] leading-snug">{l.say.join(' ')}</p>
              <p className="text-[12px] text-muted">{relativeDay(l.created_at)}</p>
            </div>
            <button type="button" aria-label={`「${l.say.join(' ')}」を忘れさせる`} onClick={() => forget(l)} className="grid size-11 shrink-0 place-items-center rounded-full text-brick-500 hover:bg-oat-100"><IconTrash size={16} /></button>
          </li>
        ))}
      </ul>
      {data.length > 5 && <button type="button" onClick={() => setAll(!all)} className="min-h-11 text-[14px] font-bold text-green-700">{all ? '少しだけ見る' : '全部見る'}</button>}
    </Card>
  )
}
