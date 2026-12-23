import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { PageHeader, EmptyState, SectionTitle, Skeleton } from '@/components/ui/Page'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { IconPlus, IconSearch, IconHeart } from '@/components/ui/icons'
import { GenreManagerSheet } from '@/features/genres/GenreManager'
import type { RecipeRow } from '@/lib/supabase/database.types'
import { paths } from '@/app/routes'
import { useGenres } from '@/features/genres/hooks'
import { genreEmoji } from '@/features/genres/api'
import { useBulkRecipeGenre, useRecipes, useUpdateRecipe } from './hooks'
import { LayoutToggle, useListLayout } from '@/components/ui/LayoutToggle'
import { SortSelect, sortRows } from '@/components/ui/SortSelect'
import { FilterButton, FilterGroup } from '@/components/ui/FilterSheet'
import { RecipeCard, RecipeListRow } from './RecipeCard'
import { familyKey, representativeOf } from './family'
import { useListViewState, writeListView } from './listView'
import { NotesSwitch } from '@/features/notes/NotesSwitch'
import { PublicMenuLink } from '@/features/publicMenu/PublicMenuLink'
import { useNotesGenre } from '@/features/notes/notes'
import { GenreSelect } from '@/features/notes/GenreSelect'
import { usePickMode } from '@/features/notes/usePickMode'
import { isFailed, isWaiting } from '@/lib/query'

/** レシピ（ためしたい・お手本・まだ決めてない）と、ノートの「メニュー」（お店のメニュー）で同じ一覧を使う */
export type RecipesSide = 'recipes' | 'menu'

export function RecipesPage({ side = 'recipes' }: { side?: RecipesSide }) {
  const isMenu = side === 'menu'
  const nav = useNavigate()
  const recipes = useRecipes()
  const genres = useGenres()
  const update = useUpdateRecipe()
  // ジャンル・★・検索は覚えておく（レシピを開いて戻っても、仕分けの続きからできるように）
  const [q, setQ] = useListViewState('q')
  const [pickedGenre, setGenreId] = useNotesGenre() // 'all' | 'none' | 'idea' | ジャンル id（ネタ帳と共通）
  // お店のメニューには「ためしたい」が無いので「すべて」扱い（レシピに戻ったらそのまま）
  const genreId = isMenu && pickedGenre === 'idea' ? 'all' : pickedGenre
  const [favOnly, setFavOnly] = useListViewState('favOnly')
  const [minRating, setMinRating] = useListViewState('minRating') // -1 = 保留だけ
  const [managing, setManaging] = useState(false)
  const [sort, setSort] = useListViewState('sort')

  const published = useMemo(() => (recipes.data ?? []).filter((r) => r.status === 'published'), [recipes.data])
  // 同じ料理の版は 1 枚にまとめる（代表 = 採用中 → 最新）。版数を覚えておく
  const famCount = useMemo(() => { const m = new Map<string, number>(); for (const r of published) m.set(familyKey(r), (m.get(familyKey(r)) ?? 0) + 1); return m }, [published])
  const allReps = useMemo(() => [...new Set(published.map(familyKey))].map((k) => representativeOf(published.filter((r) => familyKey(r) === k))), [published])
  // 代表の種類で振り分ける: メニューはお店のメニューだけ、レシピはそれ以外
  const sideReps = useMemo(() => allReps.filter((r) => (r.purpose === 'menu') === isMenu), [allReps, isMenu])
  const reps = sideReps
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return sortRows(reps.filter((r) => {
      if (minRating === -1 ? r.rating !== null : minRating > 0 && (r.rating ?? 0) < minRating) return false
      if (genreId === 'idea' ? r.purpose !== 'idea' : genreId === 'none' ? r.genre_id !== null : genreId !== 'all' && r.genre_id !== genreId) return false
      if (favOnly && !r.favorite) return false
      if (!needle) return true
      return `${r.title} ${r.notes} ${r.ingredients.map((i) => i.name).join(' ')}`.toLowerCase().includes(needle)
    }), sort, (r) => r.title)
  }, [reps, q, genreId, favOnly, minRating, sort])

  const sections = useMemo(() => {
    const gs = genres.data ?? []
    const by = new Map<string | null, RecipeRow[]>()
    for (const r of filtered) { const k = r.genre_id && gs.some((g) => g.id === r.genre_id) ? r.genre_id : null; by.set(k, [...(by.get(k) ?? []), r]) }
    const out = gs.filter((g) => by.has(g.id)).map((g) => ({ key: g.id, title: `${genreEmoji(g)} ${g.name}`, genre: g, items: by.get(g.id)! }))
    if (by.has(null)) out.push({ key: 'none', title: '🍽️ ジャンルなし', genre: null as never, items: by.get(null)! })
    return out
  }, [filtered, genres.data])

  // 並んでいる順を覚えておく（詳細画面の「次へ」用）
  useEffect(() => { if (recipes.data) writeListView({ order: sections.flatMap((s) => s.items.map((r) => r.id)), orderLabel: isMenu ? 'お店のメニュー' : genreId === 'idea' ? 'ためしたい' : 'レシピ' }) }, [sections, recipes.data, isMenu, genreId])
  // スクロール位置は AppShell が「戻る」のときだけ全画面共通で戻す

  const toggleFav = (r: RecipeRow) => update.mutate({ id: r.id, patch: { favorite: !r.favorite } })
  const [layout, setLayout] = useListLayout('lara.recipes.layout')
  const total = reps.length
  const newPath = `${paths.recipeNew}?purpose=${isMenu ? 'menu' : 'idea'}`
  // まとめて動かす（えらぶモード）。動かすのは見えている代表の版だけ
  const bulk = useBulkRecipeGenre()
  const pick = usePickMode({ unit: '品', rows: reps, move: (ids, genre_id) => bulk.mutateAsync({ ids, genre_id }) })

  return (
    <>
      <PageHeader title={isMenu ? 'お店のメニュー' : 'レシピ'} sub={total ? `${total}品${isMenu ? '' : 'を収録'}` : undefined} actions={!pick.picking && <Button size="sm" icon={<IconPlus size={16} />} onClick={() => nav(newPath)}>作る</Button>} />
      <NotesSwitch current={side} />
      <div className="flex flex-col gap-3">
        {isMenu && !pick.picking && <PublicMenuLink />}
        {pick.top ?? <div className="flex items-center gap-2">
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-chip border border-line bg-paper px-4 text-[14px]">
            <IconSearch size={18} className="text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="レシピ名・材料で探す" className="w-full bg-transparent text-[16px] outline-none placeholder:text-muted/70" aria-label="検索" />
          </label>
          <FilterButton active={(favOnly ? 1 : 0) + (minRating !== 0 ? 1 : 0)} onReset={() => { setFavOnly(false); setMinRating(0) }}>
            <FilterGroup label="並び順"><SortSelect value={sort} onChange={setSort} /></FilterGroup>
            <FilterGroup label="表示"><LayoutToggle value={layout} onChange={setLayout} /></FilterGroup>
            <FilterGroup label="しぼりこみ">
              <Chip active={favOnly} onClick={() => setFavOnly(!favOnly)} icon={<IconHeart size={14} filled={favOnly} />}>お気に入り</Chip>
              <Chip active={minRating === 3} onClick={() => setMinRating(minRating === 3 ? 0 : 3)}>★ また食べたい</Chip>
              <Chip active={minRating === 2} onClick={() => setMinRating(minRating === 2 ? 0 : 2)}>★ ふつう以上</Chip>
              <Chip active={minRating === -1} onClick={() => setMinRating(minRating === -1 ? 0 : -1)}>★がまだ</Chip>
            </FilterGroup>
          </FilterButton>
        </div>}
        {!pick.picking && <GenreSelect waiting={isWaiting(recipes)} value={genreId} onChange={setGenreId} unit="品" ideaLabel="🧪 ためしたい" idea={isMenu ? undefined : reps.filter((r) => r.purpose === 'idea').length} count={(id) => (id === 'all' ? total : reps.filter((r) => (id === 'none' ? r.genre_id === null : r.genre_id === id)).length)}
          onManage={() => setManaging(true)} onBulk={filtered.length > 0 ? pick.start : undefined} />}

        {isWaiting(recipes) || isWaiting(genres) ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5]" />)}</div>
        ) : isFailed(recipes) ? (
          <EmptyState emoji="😵" title="読み込めませんでした" body={(recipes.error as Error).message} action={<Button size="sm" variant="secondary" onClick={() => recipes.refetch()}>もう一度</Button>} />
        ) : total === 0 ? (
          isMenu
            ? <EmptyState emoji="🍽️" title="お店のメニューはまだありません" body="レシピを開いて「お店のメニュー」を選ぶか、新しく作ってね。確定したレシピや写真をここにためて、ブラッシュアップしていこう。" action={<Button onClick={() => nav(newPath)} icon={<IconPlus size={16} />}>メニューを作る</Button>} />
            : <EmptyState emoji="📖" title="レシピはまだ空っぽ" body="手入力でも、テキスト貼り付けでも、写真を LaRa に任せても OK。最初の 1 品を登録しよう。" action={<Button onClick={() => nav(newPath)} icon={<IconPlus size={16} />}>レシピを作る</Button>} />
        ) : filtered.length === 0 ? (
          <EmptyState emoji="🔍" title="見つからなかったよ" body="検索やしぼりこみを変えてみてね。" />
        ) : (
          sections.map((s) => (
            <section key={s.key} className="flex flex-col gap-2">
              <SectionTitle count={`${s.items.length}品`}>{s.title}</SectionTitle>
              {layout === 'list' ? (
                <div className="flex flex-col gap-1.5" data-testid="recipe-list">
                  {s.items.map((r) => <RecipeListRow key={r.id} recipe={r} genre={s.genre ?? null} onToggleFavorite={toggleFav} versions={famCount.get(familyKey(r)) ?? 1} pick={pick.pickOf(r.id)} />)}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                  {s.items.map((r) => <RecipeCard key={r.id} recipe={r} genre={s.genre ?? null} onToggleFavorite={toggleFav} versions={famCount.get(familyKey(r)) ?? 1} pick={pick.pickOf(r.id)} />)}
                </div>
              )}
            </section>
          ))
        )}
        {pick.bottom}
        <GenreManagerSheet open={managing} onClose={() => setManaging(false)} />
      </div>
    </>
  )
}
