import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { PageHeader, LoadError, Skeleton } from '@/components/ui/Page'
import { Button, IconButton } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Confirm } from '@/components/ui/Sheet'
import { useUndoableDelete } from '@/lib/useUndoableDelete'
import { onlineManager, useQueryClient } from '@tanstack/react-query'
import type { ClipRow } from '@/lib/supabase/database.types'
import { qk } from '@/lib/supabase/queryKeys'
import { useToast } from '@/components/ui/Toast'
import { IconEdit, IconHeart, IconTrash } from '@/components/ui/icons'
import { dateOf, formatMD } from '@/lib/dates'
import { paths } from '@/app/routes'
import { TYPE_LABEL } from './categories'
import { ClipPurposePicker } from './purpose'
import { ClipNote, ClipPhotos } from './ClipBody'
import { SharedClip } from './SharedClip'
import { clipTitle } from './ClipCard'
import { ClipEditorSheet } from './ClipEditorSheet'
import { RatingInput } from '@/components/ui/Rating'
import { Soft } from '@/components/ui/Soft'
import { ClipReviewSheet } from '@/features/ai/ReviewSheet'
import { AskLaraButton } from '@/features/ask/AskLaraButton'
import { AiFixButton } from '@/features/ai/AiFixPanel'
import { useClip, useDeleteClip, useUpdateClip } from './hooks'
import { isFailed, isWaiting, useEditGate } from '@/lib/query'

export function ClipDetailPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const clip = useClip(id)
  const update = useUpdateClip()
  const del = useDeleteClip()
  const qc = useQueryClient()
  const undoable = useUndoableDelete()
  const [edit, setEdit] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [review, setReview] = useState(false)
  const gate = useEditGate(clip, id)
  /** 書く画面は、いま読めたものからだけ開く（古い中身で本物を上書きしない）。まだなら、読んでから開く */
  const openFresh = async (show: (v: boolean) => void) => {
    if (gate === 'open' || (onlineManager.isOnline() && (await clip.refetch({ cancelRefetch: false })).isSuccess)) show(true)
    else toast('いまの中身を読めなかったよ。電波のいいところで、もう一度ためしてね。', 'error')
  }

  if (isWaiting(clip)) return <><PageHeader title="ネタ" back={paths.clips} /><Skeleton className="aspect-[4/3]" /></>
  const c = clip.data
  // 通信の失敗と「本当に無い」は分ける
  if (isFailed(clip)) return <><PageHeader title="ネタ" back={paths.clips} /><LoadError onRetry={() => void clip.refetch()} /></>
  // 自分のネタ帳に無ければ、お店のほかの人のものかもしれない（LaRa の答えから開いたとき）
  if (!c) return <SharedClip key={id} id={id} />

  return (
    <>
      <PageHeader title={clipTitle(c)} sub={`${TYPE_LABEL[c.type].emoji} ${TYPE_LABEL[c.type].label} ・ ${formatMD(dateOf(c.created_at))}`} back={paths.clips}
        actions={<>
          <IconButton label="お気に入り" onClick={() => update.mutate({ id: c.id, patch: { favorite: !c.favorite } })} className={c.favorite ? 'text-brick-400' : ''}><IconHeart filled={c.favorite} /></IconButton>
          <IconButton label="編集" onClick={() => void openFresh(setEdit)}><IconEdit /></IconButton>
        </>} />
      <div className="flex flex-col gap-4">
        <ClipPhotos clip={c} />
        {c.needs_review && (
          <div className="flex items-center gap-3 rounded-card border border-mustard-300 bg-mustard-300/20 p-3 text-sm">
            <span className="text-xl" aria-hidden>📬</span>
            <Soft as="p" className="flex-1 font-bold">LaRa が入れたネタだよ。中身を確認してね。</Soft>
            <Button size="sm" onClick={() => void openFresh(setReview)}>確認する</Button>
          </div>
        )}
        <Card className="flex flex-col gap-4">
          <ClipPurposePicker value={c.purpose} onChange={(v) => v !== c.purpose && update.mutate({ id: c.id, patch: { purpose: v } }, { onSuccess: () => toast(v === 'idea' ? '「うちでやりたい」にしたよ' : '「よそで見た」にしたよ', 'success') })} />
          <RatingInput label="評価" max={5} value={c.rating} onChange={(v) => update.mutate({ id: c.id, patch: { rating: v } })} />
        </Card>
        <ClipNote clip={c} />
        {c.type !== 'idea' && c.images.length > 0 && <AiFixButton full target={{ type: 'clip', id: c.id, images: c.images }} />}
        <div className="flex items-center justify-between">
          <AskLaraButton q={`「${clipTitle(c)}」${c.shop_name ? `（${c.shop_name}）` : ''}のネタを LaRa のメニューに活かすなら？`} />
          <Button variant="ghost" size="sm" icon={<IconTrash size={16} />} className="text-brick-500" onClick={() => setConfirm(true)}>削除</Button>
        </div>
      </div>
      <ClipEditorSheet open={edit} onClose={() => setEdit(false)} clip={c} />
      <ClipReviewSheet clip={review ? c : null} onClose={() => setReview(false)} />
      <Confirm open={confirm} onClose={() => setConfirm(false)} title="このネタを削除しますか？" body="写真も一緒に消えます。数秒のあいだは「元に戻す」で戻せます。" confirmLabel="削除する" danger
        onConfirm={() => {
          const row = c
          undoable('ネタ', {
            key: row.id,
            hide: () => { qc.setQueryData<ClipRow[]>(qk.clips, (old) => old?.filter((x) => x.id !== row.id)); nav(paths.clips, { replace: true }) },
            restore: () => { qc.setQueryData<ClipRow[]>(qk.clips, (old) => (old && !old.some((x) => x.id === row.id) ? [row, ...old].sort((a, b) => b.created_at.localeCompare(a.created_at)) : old)); qc.invalidateQueries({ queryKey: qk.clips }) },
            run: () => del.mutateAsync(row),
          })
        }} />
    </>
  )
}
