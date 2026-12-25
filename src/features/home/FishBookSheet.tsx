import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { FishArt } from './FishArt'
import { BOOK_GROUPS, FISH, bookCount, hintOf, sizeText, type Fish, type FishBook, type FishRarity } from './fishing'

const RARITY: Record<FishRarity, string> = { 1: 'よくいる', 2: 'ときどき', 3: 'めずらしい', 4: 'まぼろし' }

/** 「春から初夏の、まひるに」を、「、」のあとで折り返せるように分ける */
const phrases = (s: string) => s.match(/[^、]+、?/g) ?? [s]

/** つり図鑑: 釣ったものは絵と名前、まだのものは影絵と手がかり。押すとくわしく */
export function FishBookSheet({ open, onClose, book, guest }: { open: boolean; onClose: () => void; book: FishBook; guest: boolean }) {
  const [picked, setPicked] = useState<Fish | null>(null)
  const { got, all } = bookCount(book)
  const rec = picked ? book.caught[picked.id] : undefined
  return (
    <>
      <Sheet open={open} onClose={onClose} title="つり図鑑" tall>
        <div data-testid="fish-book">
          <p className="text-[16px] font-bold">{all} 種類のうち、{got} 種類に会えたよ</p>
          <p className="mt-0.5 text-[14px] text-muted">時間・天気・季節で、会える生きものが変わるよ。影を押すと、手がかりが読めるよ。</p>
          {BOOK_GROUPS.map((g) => {
            const list = FISH.filter((f) => g.kinds.includes(f.kind)).sort((a, b) => a.rarity - b.rarity)
            return (
              <section key={g.title} className="mt-5">
                <h3 className="font-display text-[16px] font-bold">{g.title}</h3>
                <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {list.map((f) => {
                    const r = book.caught[f.id]
                    return (
                      <li key={f.id}>
                        <button type="button" onClick={() => setPicked(f)} data-fish={f.id} data-caught={r ? '' : undefined}
                          className={cx('flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center', r ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                          <FishArt id={f.id} silhouette={!r} className="block h-auto w-full" />
                          <span className="mt-0.5 text-[14px] font-bold leading-tight">{r ? f.name : '？？？'}</span>
                          <span className="mt-0.5 text-balance text-[12px] leading-tight text-muted">{r ? (r.best !== null ? sizeText(r.best) : `${r.n} 回`) : phrases(hintOf(f, guest)).map((w) => <span key={w} className="inline-block">{w}</span>)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? (rec ? picked.name : '？？？') : ''}>
        {picked && (
          <div data-testid="fish-detail" data-fish={picked.id}>
            <div className="mx-auto w-56 max-w-full rounded-card p-2" style={{ background: 'linear-gradient(#e3f1f4, #cfe6ea)' }}>
              <FishArt id={picked.id} silhouette={!rec} className="block h-auto w-full" />
            </div>
            <p className="mt-3 text-[14px] font-bold text-muted">{RARITY[picked.rarity]}</p>
            {rec ? (
              <>
                <p className="mt-1 text-[16px] leading-relaxed">{picked.note}</p>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
                  {rec.best !== null && (<><dt className="text-muted">いちばん大きかったの</dt><dd className="font-bold">{sizeText(rec.best)}</dd></>)}
                  <dt className="text-muted">{picked.kind === 'friend' ? '会えた回数' : '釣った回数'}</dt><dd className="font-bold">{rec.n} 回</dd>
                  <dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd>
                  <dt className="text-muted">会えるとき</dt><dd className="font-bold">{hintOf(picked, guest)}</dd>
                </dl>
              </>
            ) : (
              <>
                <p className="mt-1 text-[16px] leading-relaxed">まだ会えていない生きもの。</p>
                <p className="mt-2 text-[16px]"><span className="text-muted">手がかり: </span><span className="font-bold">{hintOf(picked, guest)}</span></p>
              </>
            )}
          </div>
        )}
      </Sheet>
    </>
  )
}
