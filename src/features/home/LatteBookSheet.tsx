import { useMemo, useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { LatteArt } from './LatteArt'
import { SaveButton } from './LatteUI'
import { SECRETS, decode, latteName, whatOf, type LatteBook, type LatteRow, type Secret } from './latte'
import { itemLine } from './shop3d/laraVoice'

const CARD = 'flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-2 text-center'
const GRID = 'mt-2 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4'

/** ラテ図かん: かいた絵（あたらしい順。大きく見て、画像でのこせる）と、ひみつのラテ（見つけると絵と名前。まだなら影と手がかり） */
export function LatteBookSheet({ open, onClose, book }: { open: boolean; onClose: () => void; book: LatteBook }) {
  const [picked, setPicked] = useState<Secret | null>(null)
  const [seen, setSeen] = useState<LatteRow | null>(null)
  const made = useMemo(() => [...book.list].reverse().flatMap((row) => { const latte = decode(row.s); return latte ? [{ row, latte }] : [] }), [book.list])
  const got = SECRETS.filter((s) => book.got[s.id]).length, rec = picked ? book.got[picked.id] : undefined, big = seen ? made.find((m) => m.row.id === seen.id) : undefined, what = whatOf(big?.row.w ?? '')
  return (
    <>
      <Sheet open={open} onClose={onClose} title="ラテ図かん" tall>
        <div data-testid="latte-book">
          <h3 className="font-display text-[20px] font-bold">かいた絵</h3>
          {made.length ? (
            <>
              <Soft as="p" className="mt-0.5 text-[14px] text-muted">いちばんあたらしい絵は、カウンターの小さなカップにも、のっているよ。</Soft>
              <ul className={GRID} data-testid="latte-made">
                {made.map(({ row, latte }) => (
                  <li key={row.id}>
                    <button type="button" onClick={() => setSeen(row)} className={cx(CARD, 'border-line bg-paper')}>
                      <LatteArt latte={latte} className="size-20" />
                      <Soft className="mt-1.5 text-[14px] font-bold leading-tight">{latteName(row)}</Soft>
                      <span className="mt-0.5 text-[12px] leading-tight text-muted">{formatMD(row.day)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : <Soft as="p" className="mt-0.5 text-[14px] text-muted">まだ、ないよ。はじめの 1 ぱい、いっしょに作ろう。</Soft>}
          <h3 className="font-display mt-6 text-[20px] font-bold">ひみつのラテ</h3>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">{got ? `${SECRETS.length} しゅるいのうち、${got} しゅるい見つけたよ。かき方で見つかるよ。` : `${SECRETS.length} しゅるい、あるよ。かき方で見つかるよ。`}</Soft>
          <ul className={GRID}>
            {SECRETS.map((s) => {
              const g = book.got[s.id]
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => setPicked(s)} data-secret={s.id} data-got={g ? '' : undefined} className={cx(CARD, g ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    {g ? <LatteArt latte={s.sample} className="size-20" /> : <Unknown className="size-20" />}
                    <Soft className="mt-1.5 text-[14px] font-bold leading-tight">{g ? s.name : '？？？'}</Soft>
                    <Soft className="mt-0.5 text-[12px] leading-tight text-muted">{g ? `${g.n} 回` : s.hint}</Soft>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </Sheet>
      <Sheet open={!!big} onClose={() => setSeen(null)} title={big ? latteName(big.row) : ''}>
        {big && (
          <div data-testid="latte-big">
            <LatteArt latte={big.latte} px={640} className="mx-auto w-full max-w-72 border-4" />
            {what && <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{`「${itemLine(`latte.what.${what.id}`, what.line)}」`}</Soft>}
            <Soft as="p" className="mt-1 text-[14px] text-muted">{`${formatMD(big.row.day)} にかいた絵`}</Soft>
            <div className="mt-3"><SaveButton served={big} wide /></div>
          </div>
        )}
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? (rec ? picked.name : '？？？') : ''}>
        {picked && (
          <div data-testid="latte-detail" data-id={picked.id}>
            <div className="flex justify-center">{rec ? <LatteArt latte={picked.sample} px={400} className="size-44 border-4" /> : <Unknown className="size-44" />}</div>
            <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{rec ? `「${itemLine(`latte.${picked.id}`, picked.line)}」` : 'まだ、見つけていないよ。'}</Soft>
            <dl className="mt-3 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">かき方</dt><dd className="font-bold"><Soft>{picked.hint}</Soft></dd>
              {rec && (<><dt className="text-muted">作った回数</dt><dd className="font-bold">{rec.n} 回</dd></>)}
              {rec?.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}
            </dl>
          </div>
        )}
      </Sheet>
    </>
  )
}

/** まだ見つけていないラテ: からっぽのカップ */
function Unknown({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cx('block opacity-45', className)} aria-hidden>
      <circle cx="50" cy="50" r="45" fill="#fff" stroke="#b9a585" strokeWidth="3" strokeDasharray="7 6" />
      <text x="50" y="65" textAnchor="middle" fontSize="42" fontWeight="700" fill="#b9a585">？</text>
    </svg>
  )
}
