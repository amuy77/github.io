import { useEffect, useMemo, useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { Mascot } from '@/components/mascot/Mascot'
import { cx } from '@/lib/cx'
import { addDays, today, weekStart } from '@/lib/dates'
import { useMenuLogs } from '@/features/menu/hooks'
import { useRecipes } from '@/features/recipes/hooks'
import { useClips } from '@/features/clips/hooks'
import { readLetters, saveLetters, writeLetter, type Letter } from './letters'
import { readAlbum, TREASURES, type Album } from './album'
import { OUTFITS } from './shop3d/outfit'
import { SegmentedTabs } from '@/components/ui/Page'
import { readEvents, type EventBook } from './events'
import { EventStamps } from './SeasonUI'
import { Books, type BookKeys } from './Books'
import { Soft } from '@/components/ui/Soft'

/** 週のはじめに LaRa が手紙を書く（その週の分がまだなら、先週の記録がそろったところで書いて端末に取っておく） */
function useWeeklyLetter() {
  const week = weekStart(today())
  const [letters, setLetters] = useState<Letter[]>(readLetters)
  const has = letters.some((l) => l.id === week)
  const logs = useMenuLogs(addDays(week, -7), addDays(week, -1), !has)
  const recipes = useRecipes(!has)
  const clips = useClips(!has)
  const ready = !has && !!logs.data && !!recipes.data && !!clips.data
  // 書いた手紙は state ではなく計算で足す（effect の中で state を変えると描き直しが重なる）。端末への保存だけ effect で
  const fresh = useMemo(() => (ready ? writeLetter({ week, logs: logs.data!, recipes: recipes.data!, clips: clips.data! }) : null), [ready]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (fresh) saveLetters([fresh, ...readLetters().filter((l) => l.id !== fresh.id)]) }, [fresh])
  const all = fresh ? [fresh, ...letters.filter((l) => l.id !== fresh.id)] : letters
  const markRead = () => { const next = all.map((l) => ({ ...l, read: true })); saveLetters(next); setLetters(next) }
  return { letters: all, unread: all.some((l) => !l.read), markRead }
}

/** 図かんを覚えてある場所（3D のホームと同じ） */
const BOOK_KEYS: BookKeys = { fish: 'lara.fish', farm: 'lara.farm', scope: 'lara.scope', isle: 'lara.isle', hide: 'lara.hide', sweets: 'lara.sweets', castle: 'lara.castle', stars: 'lara.stars', tunes: 'lara.tunes', kites: 'lara.kites', rolls: 'lara.rolls', lattes: 'lara.lattes', clothes: 'lara.clothes' }

type Tab = 'letters' | 'outfits' | 'sayings' | 'treasures' | 'events'

/** アルバムの中身が変わったら（服を見た・言った・拾った・ほかの人の分と合わせた）読み直す */
function useAlbum(): Album {
  const [a, setA] = useState(readAlbum)
  useEffect(() => {
    const on = () => setA(readAlbum()), names = ['lara-album', 'lara-finds']
    for (const n of names) window.addEventListener(n, on)
    return () => { for (const n of names) window.removeEventListener(n, on) }
  }, [])
  return a
}

/** 行事と夜空のスタンプ（お店側。3D のホームで見た分） */
function useEventBook(): EventBook {
  const [b, setB] = useState(() => readEvents('lara.events'))
  useEffect(() => { const on = () => setB(readEvents('lara.events')); window.addEventListener('lara-events', on); return () => window.removeEventListener('lara-events', on) }, [])
  return b
}

/**
 * ホーム右上の 📔 LaRa のアルバム: 手紙・服の図鑑・語録・たからもの。
 * 未読の手紙があれば赤い点。どれも減らない・取り逃しても損がない。
 * `where` は、今日のたからものが落ちている場所の呼び名（3D のホームでは「浜辺」）
 */
export function AlbumChip({ className, where = 'ホーム' }: { className?: string; where?: string }) {
  const { letters, unread, markRead } = useWeeklyLetter()
  const album = useAlbum()
  const events = useEventBook()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('letters')
  const [shown, setShown] = useState(0)
  const letter = letters[shown] ?? letters[0]
  const seen = OUTFITS.filter((o) => album.outfits[o.id]).length
  const found = TREASURES.filter((t) => album.treasures[t.id]).length
  return (
    <>
      <button type="button" onClick={() => { setShown(0); setTab('letters'); setOpen(true); markRead() }} aria-label={unread ? 'LaRa のアルバム（新しい手紙）' : 'LaRa のアルバム'} title="LaRa のアルバム"
        className={cx('hit pointer-events-auto relative flex h-9 shrink-0 items-center gap-1 rounded-full border border-line bg-paper/90 px-2 text-[11px] font-bold text-espresso-700 shadow-card backdrop-blur', className)}>
        <span className="text-[14px]" aria-hidden>📔</span><span className="max-[359px]:hidden">アルバム</span>
        {unread && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-brick-500" aria-hidden />}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="LaRa のアルバム" tall>
        <div className="flex flex-col gap-4">
          <SegmentedTabs value={tab} onChange={setTab} className="self-start"
            options={[{ value: 'letters', label: '✉️ 手紙' }, { value: 'outfits', label: '👗 服' }, { value: 'sayings', label: '💬 語録' }, { value: 'treasures', label: '💎 たから' }, { value: 'events', label: '🎆 行事' }]} />

          {tab === 'letters' && (!letter ? <Soft as="p" className="text-sm text-muted">週のはじめに LaRa が手紙を書くよ</Soft> : (
            <>
              <article className="relative rounded-card border border-mustard-300 bg-[#FFF8E6] p-4 pb-5 shadow-card" aria-label={`${letter.week} の手紙`}>
                <div className="flex flex-col gap-2 text-[15px] leading-relaxed text-espresso-900">
                  {letter.lines.map((t, i) => <p key={i} className={i === letter.lines.length - 1 ? 'text-right font-bold' : ''}>{t}</p>)}
                </div>
                <Mascot size={44} className="absolute -bottom-3 -left-2" />
              </article>
              {letters.length > 1 && (
                <div className="flex flex-col gap-1.5">
                  <p className="text-[13px] font-bold text-espresso-700">これまでの手紙</p>
                  <div className="flex flex-wrap gap-2">
                    {letters.map((l, i) => (
                      <button key={l.id} type="button" onClick={() => setShown(i)} aria-pressed={i === shown}
                        className={cx('rounded-chip border px-3 py-1.5 text-[13px] font-bold', i === shown ? 'border-green-600 bg-green-600 text-white' : 'border-line bg-paper')}>
                        {Number(l.week.slice(5, 7))}/{Number(l.week.slice(8, 10))} の週
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ))}

          {tab === 'outfits' && (
            <section aria-label="服の図鑑" className="flex flex-col gap-2">
              <Soft as="p" className="text-xs text-muted">LaRa が着ているのを見た服が載るよ（{seen} / {OUTFITS.length}）。季節の服は、その季節に会えるかも</Soft>
              <div className="grid grid-cols-3 gap-2">
                {OUTFITS.map((o) => {
                  const at = album.outfits[o.id]
                  return (
                    <div key={o.id} className={cx('flex flex-col items-center gap-1 rounded-card border p-3 text-center', at ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                      <span className={cx('text-[30px]', !at && 'opacity-25 grayscale')} aria-hidden>{o.emoji}</span>
                      <span className="text-[12px] font-bold leading-tight">{at ? o.label : '？？？'}</span>
                      {at && <span className="text-[11px] text-muted">{Number(at.slice(5, 7))}/{Number(at.slice(8, 10))} に見た</span>}
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {tab === 'sayings' && (
            <section aria-label="LaRa 語録" className="flex flex-col gap-2">
              <Soft as="p" className="text-xs text-muted">LaRa が言ったことが、ここにたまっていくよ（{album.sayings.length} こ）</Soft>
              {album.sayings.length === 0 ? <Soft as="p" className="text-sm text-muted">まだないよ。ホームで LaRa のひとことを聞いてみてね</Soft> : (
                <ul className="flex flex-col gap-1.5">
                  {album.sayings.slice(0, 120).map((x) => (
                    <li key={x.text} className="rounded-[12px] border border-line bg-paper px-3 py-2 text-[14px] leading-snug">「{x.text}」<span className="ml-1 text-[11px] text-muted">{Number(x.date.slice(5, 7))}/{Number(x.date.slice(8, 10))}</span></li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {tab === 'events' && (
            <section aria-label="行事と夜空" className="flex flex-col gap-2">
              <EventStamps book={events} />
            </section>
          )}

          {tab === 'treasures' && (
            <section aria-label="たからもの" className="flex flex-col gap-2">
              <Soft as="p" className="text-xs text-muted">{where}に 1 日 1 つ、何かが落ちてるよ（{found} / {TREASURES.length} しゅるい）。拾い忘れても大丈夫</Soft>
              <div className="grid grid-cols-4 gap-2">
                {TREASURES.map((t) => {
                  const n = album.treasures[t.id] ?? 0
                  return (
                    <div key={t.id} className={cx('flex flex-col items-center gap-0.5 rounded-card border p-2 text-center', n ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                      <span className={cx('text-[26px]', !n && 'opacity-25 grayscale')} aria-hidden>{t.emoji}</span>
                      <span className="text-[11px] font-bold leading-tight">{n ? t.name : '？？？'}</span>
                      {n > 0 && <span className="text-[11px] tabular-nums text-muted">× {n}</span>}
                    </div>
                  )
                })}
              </div>
              {/* 島であつめたもの（3D のホームの、つり・はたけ・ぼうえんきょう） */}
              <Books keys={BOOK_KEYS} guest={false} frame={(rows) => (
                <div className="mt-3 flex flex-col gap-1.5">
                  <h3 className="font-display text-[16px] font-extrabold">島であつめたもの</h3>
                  {rows}
                </div>
              )} />
            </section>
          )}
        </div>
      </Sheet>
    </>
  )
}
