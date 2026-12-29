import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { itemLine } from './shop3d/laraVoice'
import { SweetArt } from './SweetArt'
import { SECRETS, decode, sweetName, sweetsCount, type Secret, type SweetBook } from './sweets'

const ART_BG = { background: 'linear-gradient(#fdeee2, #fbe3cf)' }
/** はじめに見せる、作ったおかしの数 */
const FIRST = 12

/** おかし図かん: ひみつのおかし（作ると絵と名前。まだなら手がかり）と、いままでに作ったおかし（あたらしい順） */
export function SweetsBookSheet({ open, onClose, book }: { open: boolean; onClose: () => void; book: SweetBook }) {
  const [picked, setPicked] = useState<Secret | null>(null)
  const [all, setAll] = useState(false)
  const n = sweetsCount(book), rec = picked ? book.got[picked.id] : undefined
  const made = useMemo(() => [...book.list].reverse().flatMap((row) => { const s = decode(row.s); return s ? [{ row, s }] : [] }), [book.list])
  return (
    <>
      <Sheet open={open} onClose={onClose} title="おかし図かん" tall>
        <div data-testid="sweets-book">
          <Soft as="p" className="text-[16px] font-bold">{n.got ? `ひみつのおかし ${n.all} しゅるいのうち、${n.got} しゅるい作ったよ` : `ひみつのおかしが、${n.all} しゅるいあるよ`}</Soft>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">お店のカウンターのショーケースをタップすると、作れるよ。お店のメニューとは、べつのもの。</Soft>
          <ul className="mt-3 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4">
            {SECRETS.map((s) => {
              const g = book.got[s.id]
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => setPicked(s)} data-secret={s.id} data-got={g ? '' : undefined}
                    className={cx('flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center', g ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    <SweetArt sweet={s.art} hidden={!g} className="block h-auto w-full" />
                    <Soft className="mt-0.5 text-[14px] font-bold leading-tight">{g ? s.name : '？？？'}</Soft>
                    <Soft className="mt-0.5 text-[12px] leading-tight text-muted">{g ? `${g.n} 回` : s.clue}</Soft>
                  </button>
                </li>
              )
            })}
          </ul>
          <h3 className="font-display mt-6 text-[20px] font-bold">作ったおかし</h3>
          {made.length ? (
            <>
              <Soft as="p" className="mt-0.5 text-[14px] text-muted">{`いままでに、${book.all} こ作ったよ`}</Soft>
              <ul className="mt-2 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4" data-testid="sweets-made">
                {(all ? made : made.slice(0, FIRST)).map(({ row, s }) => (
                  <li key={row.id} className="flex flex-col items-center rounded-card border border-line bg-paper px-1.5 pb-2 pt-1.5 text-center">
                    <SweetArt sweet={s} className="block h-auto w-full" />
                    <Soft className="mt-0.5 text-[14px] font-bold leading-tight">{sweetName(s)}</Soft>
                    <span className="mt-0.5 text-[12px] leading-tight text-muted">{formatMD(row.day)}</span>
                  </li>
                ))}
              </ul>
              {!all && made.length > FIRST && <Button variant="secondary" className="mt-3 w-full" onClick={() => setAll(true)}>もっと見る</Button>}
            </>
          ) : <Soft as="p" className="mt-0.5 text-[14px] text-muted">まだ、ないよ。はじめのひとつ、いっしょに作ろう。</Soft>}
        </div>
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? (rec ? picked.name : '？？？') : ''}>
        {picked && (
          <div data-testid="sweets-detail" data-secret={picked.id}>
            <div className="mx-auto max-w-64 rounded-card p-3" style={ART_BG}><SweetArt sweet={picked.art} hidden={!rec} className="block h-auto w-full" /></div>
            <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{rec ? `「${itemLine(`sweets.${picked.id}`, picked.line)}」` : 'まだ、作っていないよ。'}</Soft>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">作り方</dt><dd className="font-bold"><Soft>{picked.clue}</Soft></dd>
              {rec && (<><dt className="text-muted">作った回数</dt><dd className="font-bold">{rec.n} 回</dd>
                {rec.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}</>)}
            </dl>
          </div>
        )}
      </Sheet>
    </>
  )
}
