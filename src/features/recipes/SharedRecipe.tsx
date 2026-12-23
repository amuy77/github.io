import { PageHeader, EmptyState, LoadError, Skeleton } from '@/components/ui/Page'
import { Tag } from '@/components/ui/Chip'
import { MascotSays } from '@/components/mascot/Mascot'
import { dateOf, formatMD } from '@/lib/dates'
import { paths } from '@/app/routes'
import { AskLaraButton } from '@/features/ask/AskLaraButton'
import { useOthersRecipes, useWriterOf } from '@/features/shopBook/api'
import { PurposeBadge } from './purpose'
import { RecipeBody } from './RecipeBody'
import { isFailed, isWaiting } from '@/lib/query'

/** お店のほかの人のレシピ（見るだけ。LaRa の答えから開く） */
export function SharedRecipe({ id }: { id: string | undefined }) {
  const q = useOthersRecipes(!!id, id)
  const writerOf = useWriterOf()
  const r = q.data?.[0]
  if (isWaiting(q)) return <><PageHeader title="レシピ" back={paths.recipes} /><Skeleton className="aspect-[4/3]" /></>
  if (isFailed(q)) return <><PageHeader title="レシピ" back={paths.recipes} /><LoadError onRetry={() => void q.refetch()} /></>
  if (!r) return <><PageHeader title="レシピ" back={paths.recipes} /><EmptyState emoji="🤔" title="見つからなかったよ" /></>
  const writer = writerOf(r)
  return (
    <>
      <PageHeader title={r.variant_label ? `${r.title}（${r.variant_label}）` : r.title} sub={`${writer}のレシピ ・ ${formatMD(dateOf(r.created_at))}`} back={paths.recipes} />
      <div className="flex flex-col gap-4">
        <MascotSays mood="happy">{writer}のレシピだよ。見るのも作るのも自由。直したいところがあったら、{writer}に言ってね</MascotSays>
        <div className="flex flex-wrap items-center gap-2">
          <PurposeBadge value={r.purpose} className="px-2.5 py-1 text-[12px]" />
          {r.price != null && <Tag>¥{r.price.toLocaleString()}</Tag>}
          {r.status === 'draft' && <Tag>下書き</Tag>}
        </div>
        <RecipeBody recipe={r} />
        <AskLaraButton recipeId={r.id} q={`「${r.title}」の味をもうちょっと良くしたい。どうしたらいい？`} full />
      </div>
    </>
  )
}
