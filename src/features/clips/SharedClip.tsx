import { PageHeader, EmptyState, LoadError, Skeleton } from '@/components/ui/Page'
import { MascotSays } from '@/components/mascot/Mascot'
import { dateOf, formatMD } from '@/lib/dates'
import { paths } from '@/app/routes'
import { AskLaraButton } from '@/features/ask/AskLaraButton'
import { useOthersClips, useWriterOf } from '@/features/shopBook/api'
import { clipTitle } from './ClipCard'
import { ClipNote, ClipPhotos } from './ClipBody'
import { isFailed, isWaiting } from '@/lib/query'

/** お店のほかの人のネタ（見るだけ。LaRa の答えから開く） */
export function SharedClip({ id }: { id: string | undefined }) {
  const q = useOthersClips(!!id, id)
  const writerOf = useWriterOf()
  const c = q.data?.[0]
  if (isWaiting(q)) return <><PageHeader title="ネタ" back={paths.clips} /><Skeleton className="aspect-[4/3]" /></>
  if (isFailed(q)) return <><PageHeader title="ネタ" back={paths.clips} /><LoadError onRetry={() => void q.refetch()} /></>
  if (!c) return <><PageHeader title="ネタ" back={paths.clips} /><EmptyState emoji="🤔" title="見つからなかったよ" /></>
  const writer = writerOf(c)
  return (
    <>
      <PageHeader title={clipTitle(c)} sub={`${writer}のネタ ・ ${formatMD(dateOf(c.created_at))}`} back={paths.clips} />
      <div className="flex flex-col gap-4">
        <MascotSays mood="happy">{writer}のネタだよ。好きなだけ見てね。直したいところがあったら、{writer}に言ってね</MascotSays>
        <ClipPhotos clip={c} />
        <ClipNote clip={c} />
        <AskLaraButton q={`「${clipTitle(c)}」${c.shop_name ? `（${c.shop_name}）` : ''}のネタを LaRa のメニューに活かすなら？`} full />
      </div>
    </>
  )
}
