import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { HideArt } from './HideArt'
import { SPOTS, hideCount, type HideBook, type HidePlace } from './hide'

const ART_BG = { background: 'linear-gradient(#e4f1f3, #f4f0dc)' }

/** かくれんぼ図かん: 見つけた場所は、LaRa がのぞいている絵と名前。まだの場所は、うすい絵と「どのあたりか」。押すとくわしく */
export function HideBookSheet({ open, onClose, book }: { open: boolean; onClose: () => void; book: HideBook }) {
  const [picked, setPicked] = useState<HidePlace | null>(null)
  const n = hideCount(book), rec = picked ? book.got[picked.id] : undefined
  return (
    <>
      <Sheet open={open} onClose={onClose} title="かくれんぼ図かん" tall>
        <div data-testid="hide-book">
          <Soft as="p" className="text-[16px] font-bold">{n.got ? `${n.all} かしょのうち、${n.got} かしょで見つけたよ` : `かくれる所は、${n.all} かしょあるよ`}</Soft>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">お店の前の切りかぶをタップすると、かくれんぼができるよ。</Soft>
          <ul className="mt-3 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4">
            {SPOTS.map((s) => {
              const g = book.got[s.id]
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => setPicked(s)} data-place={s.id} data-got={g ? '' : undefined}
                    className={cx('flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center', g ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    <HideArt id={s.id} found={!!g} className="block h-auto w-full" />
                    <Soft className="mt-0.5 text-[14px] font-bold leading-tight">{g ? s.name : '？？？'}</Soft>
                    <Soft className="mt-0.5 text-[12px] leading-tight text-muted">{g ? `${g.n} 回` : s.clue}</Soft>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? (rec ? picked.name : '？？？') : ''}>
        {picked && (
          <div data-testid="hide-detail" data-place={picked.id}>
            <div className="mx-auto max-w-64 rounded-card p-3" style={ART_BG}><HideArt id={picked.id} found={!!rec} className="block h-auto w-full" /></div>
            <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{rec ? `「${picked.line}」` : 'ここでは、まだ見つけていないよ。'}</Soft>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">場所</dt><dd className="font-bold">{picked.clue}</dd>
              {rec && (<><dt className="text-muted">見つけた回数</dt><dd className="font-bold">{rec.n} 回</dd>
                {rec.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}</>)}
            </dl>
          </div>
        )}
      </Sheet>
    </>
  )
}
