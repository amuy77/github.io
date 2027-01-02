import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { ClothesArt } from './ClothesArt'
import { ClothesSave } from './ClothesUI'
import { SECRETS, clothesName, decode, readClothes, wearIt, whereOf, wornOn, writeClothes, type ClothesBook, type ClothesRow, type Secret } from './clothes'
import { itemLine } from './shop3d/laraVoice'
import { sound } from './sound'

const CARD = 'flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-2 text-center'
const GRID = 'mt-2 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4'

/**
 * ふくの図かん: 作ったふく（あたらしい順。大きく見て、きてもらえる・画像でのこせる）と、ひみつのふく（見つけると絵と名前。まだなら影と手がかり）。
 * day: 今日・own: LaRa が自分でえらぶ日もあるか（いまきているふくに、しるしを付ける）
 */
export function ClothesBookSheet({ open, onClose, book, storeKey, day, own }: { open: boolean; onClose: () => void; book: ClothesBook; storeKey: string | null; day: string; own: boolean }) {
  const [picked, setPicked] = useState<Secret | null>(null)
  const [seen, setSeen] = useState<ClothesRow | null>(null)
  const made = useMemo(() => [...book.list].reverse().flatMap((row) => { const clothes = decode(row.s); return clothes ? [{ row, clothes }] : [] }), [book.list])
  const worn = useMemo(() => wornOn(book, day, own), [book, day, own])
  const got = SECRETS.filter((s) => book.got[s.id]).length, rec = picked ? book.got[picked.id] : undefined, big = seen ? made.find((m) => m.row.id === seen.id) : undefined, where = whereOf(big?.row.w ?? '')
  const wear = (id: string | null) => { if (!storeKey) return; sound.play({ kind: 'clothes', h: 'wear' }); writeClothes(storeKey, wearIt(readClothes(storeKey), day, id)) }
  return (
    <>
      <Sheet open={open} onClose={onClose} title="ふくの図かん" tall>
        <div data-testid="clothes-book">
          <h3 className="font-display text-[20px] font-bold">作ったふく</h3>
          {made.length ? (
            <>
              <Soft as="p" className="mt-0.5 text-[14px] text-muted">えらぶと、もう一度きてもらえるよ。</Soft>
              <ul className={GRID} data-testid="clothes-made-list">
                {made.map(({ row, clothes }) => (
                  <li key={row.id}>
                    <button type="button" onClick={() => setSeen(row)} data-worn={worn?.row.id === row.id || undefined} className={cx(CARD, worn?.row.id === row.id ? 'border-green-600 bg-oat-50' : 'border-line bg-paper')}>
                      <ClothesArt clothes={clothes} className="w-full max-w-28" />
                      <Soft className="mt-1.5 text-[14px] font-bold leading-tight">{clothesName(row)}</Soft>
                      <span className={cx('mt-0.5 text-[12px] leading-tight', worn?.row.id === row.id ? 'font-bold text-green-700' : 'text-muted')}>{worn?.row.id === row.id ? 'いま、きているよ' : formatMD(row.day)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : <Soft as="p" className="mt-0.5 text-[14px] text-muted">まだ、ないよ。はじめの 1 まい、いっしょに作ろう。</Soft>}
          <h3 className="font-display mt-6 text-[20px] font-bold">ひみつのふく</h3>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">{got ? `${SECRETS.length} しゅるいのうち、${got} しゅるい見つけたよ。ぬのと、かき方で見つかるよ。` : `${SECRETS.length} しゅるい、あるよ。ぬのと、かき方で見つかるよ。`}</Soft>
          <ul className={GRID}>
            {SECRETS.map((s) => {
              const g = book.got[s.id]
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => setPicked(s)} data-secret={s.id} data-got={g ? '' : undefined} className={cx(CARD, g ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    {g ? <ClothesArt clothes={s.sample} className="w-full max-w-28" /> : <Unknown className="w-full max-w-28" />}
                    <Soft className="mt-1.5 text-[14px] font-bold leading-tight">{g ? s.name : '？？？'}</Soft>
                    <Soft className="mt-0.5 text-[12px] leading-tight text-muted">{g ? `${g.n} 回` : s.hint}</Soft>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </Sheet>
      <Sheet open={!!big} onClose={() => setSeen(null)} title={big ? clothesName(big.row) : ''}>
        {big && (
          <div data-testid="clothes-big">
            <ClothesArt clothes={big.clothes} px={800} className="mx-auto w-full max-w-80" />
            {where && <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{`「${itemLine(`clothes.go.${where.id}`, where.line)}」`}</Soft>}
            <Soft as="p" className="mt-1 text-[14px] text-muted">{`${formatMD(big.row.day)} に作ったふく`}</Soft>
            {worn?.row.id === big.row.id
              ? <Button variant="secondary" className="mt-3 w-full" data-testid="clothes-usual" onClick={() => wear(null)}>いつものふくにもどす</Button>
              : <Button className="mt-3 w-full" data-testid="clothes-wear" onClick={() => wear(big.row.id)}>これをきる</Button>}
            <Soft as="p" className="mt-1.5 text-center text-[14px] text-muted" >{worn?.row.id === big.row.id ? 'いま、きているよ' : '今日は、このふくになるよ'}</Soft>
            <div className="mt-3"><ClothesSave made={big} wide /></div>
          </div>
        )}
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? (rec ? picked.name : '？？？') : ''}>
        {picked && (
          <div data-testid="clothes-detail" data-id={picked.id}>
            <div className="flex justify-center">{rec ? <ClothesArt clothes={picked.sample} px={560} className="w-64" /> : <Unknown className="w-64" />}</div>
            <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{rec ? `「${itemLine(`clothes.${picked.id}`, picked.line)}」` : 'まだ、見つけていないよ。'}</Soft>
            <dl className="mt-3 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">作り方</dt><dd className="font-bold"><Soft>{picked.hint}</Soft></dd>
              {rec && (<><dt className="text-muted">作った回数</dt><dd className="font-bold">{rec.n} 回</dd></>)}
              {rec?.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}
            </dl>
          </div>
        )}
      </Sheet>
    </>
  )
}

/** まだ見つけていないふく: 点線のシャツ */
function Unknown({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 60" className={cx('block opacity-45', className)} aria-hidden>
      <path d="M40 8 20 18l8 14 7-4v26h30V28l7 4 8-14-20-10q-10 9-20 0z" fill="#fff" stroke="#b9a585" strokeWidth="2.500" strokeDasharray="5 4" strokeLinejoin="round" />
      <text x="50" y="44" textAnchor="middle" fontSize="22" fontWeight="700" fill="#b9a585">？</text>
    </svg>
  )
}
