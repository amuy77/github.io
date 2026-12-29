import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { StarsArt } from './StarsArt'
import { IN_SKY, SECRETS, figureOf, inSky, linesOf, endsOf, starName, starsCount, type Figure, type Secret, type StarBook } from './stars'
import { itemLine } from './shop3d/laraVoice'

/** はじめに見せる、作った星座の数 */
const FIRST = 12
type Picked = { secret: Secret } | { id: string }
const artOf = (s: Secret): Figure => ({ at: s.art.at, lines: linesOf(s.art.s).map(endsOf) })

/**
 * 星座図かん: ひみつの星座（作ると絵と名前。まだなら手がかり）と、いままでに作った星座（あたらしい順）。
 * onRename: 名前をつけなおす（星つなぎの画面から開いたときだけ）
 */
export function StarsBookSheet({ open, onClose, book, onRename }: { open: boolean; onClose: () => void; book: StarBook; onRename?: (id: string) => void }) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const [all, setAll] = useState(false)
  const n = starsCount(book)
  const made = useMemo(() => [...book.list].reverse(), [book.list]), sky = useMemo(() => new Set(inSky(book).map((x) => x.id)), [book])
  const secret = picked && 'secret' in picked ? picked.secret : null, rec = secret ? book.got[secret.id] : undefined
  const mine = picked && 'id' in picked ? made.find((m) => m.id === picked.id) : undefined
  return (
    <>
      <Sheet open={open} onClose={onClose} title="星座図かん" tall>
        <div data-testid="stars-book">
          <Soft as="p" className="text-[16px] font-bold">{n.got ? `ひみつの星座 ${n.all} しゅるいのうち、${n.got} しゅるい見つけたよ` : `ひみつの星座が、${n.all} しゅるいあるよ`}</Soft>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">テラスのおくの、青いテントで作れるよ。</Soft>
          <ul className="mt-3 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4">
            {SECRETS.map((s) => {
              const g = book.got[s.id]
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => setPicked({ secret: s })} data-secret={s.id} data-got={g ? '' : undefined}
                    className={cx('flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center', g ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    <StarsArt figure={artOf(s)} hidden={!g} className={cx('block h-auto w-full', !g && 'opacity-60')} />
                    <Soft className="mt-1 text-[14px] font-bold leading-tight">{g ? s.name : '？？？'}</Soft>
                    <Soft className="mt-0.5 text-[12px] leading-tight text-muted">{g ? `${g.n} 回` : s.clue}</Soft>
                  </button>
                </li>
              )
            })}
          </ul>
          <h3 className="font-display mt-6 text-[20px] font-bold">作った星座</h3>
          {made.length ? (
            <>
              <Soft as="p" className="mt-0.5 text-[14px] text-muted">{`あたらしい ${IN_SKY} つは、はれた夜の空にも出てくるよ。`}</Soft>
              <ul className="mt-2 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4" data-testid="stars-made">
                {(all ? made : made.slice(0, FIRST)).map((row) => (
                  <li key={row.id}>
                    <button type="button" onClick={() => setPicked({ id: row.id })} className="flex h-full min-h-11 w-full flex-col items-center rounded-card border border-line bg-paper px-1.5 pb-2 pt-1.5 text-center">
                      <StarsArt figure={figureOf(row)} className="block h-auto w-full" />
                      <Soft className="mt-1 text-[14px] font-bold leading-tight">{starName(row.w)}</Soft>
                      <span className="mt-0.5 text-[12px] leading-tight text-muted">{formatMD(row.day)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {!all && made.length > FIRST && <Button variant="secondary" className="mt-3 w-full" onClick={() => setAll(true)}>もっと見る</Button>}
            </>
          ) : <Soft as="p" className="mt-0.5 text-[14px] text-muted">まだ、ないよ。はじめの星座、いっしょに作ろう。</Soft>}
        </div>
      </Sheet>
      <Sheet open={!!secret} onClose={() => setPicked(null)} title={secret ? (rec ? secret.name : '？？？') : ''}>
        {secret && (
          <div data-testid="stars-detail" data-secret={secret.id}>
            <StarsArt figure={artOf(secret)} hidden={!rec} className="mx-auto block h-auto w-full max-w-72" />
            <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{rec ? `「${itemLine(`stars.${secret.id}`, secret.line)}」` : 'まだ、見つけていないよ。'}</Soft>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">作り方</dt><dd className="font-bold"><Soft>{secret.clue}</Soft></dd>
              {rec && (<><dt className="text-muted">作った回数</dt><dd className="font-bold">{rec.n} 回</dd>
                {rec.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}</>)}
            </dl>
          </div>
        )}
      </Sheet>
      <Sheet open={!!mine} onClose={() => setPicked(null)} title={mine ? starName(mine.w) : ''}>
        {mine && (
          <div data-testid="stars-mine">
            <StarsArt figure={figureOf(mine)} className="mx-auto block h-auto w-full max-w-72" />
            <p className="mt-3 text-[16px]"><span className="text-muted">作った日</span> <span className="font-bold">{formatMD(mine.day)}</span></p>
            {sky.has(mine.id) && <Soft as="p" className="mt-1 text-[16px]">はれた夜の空に、出てくるよ。</Soft>}
            {onRename && <Button className="mt-4 w-full" data-testid="stars-rename" onClick={() => { setPicked(null); onRename(mine.id) }}>名前をつけなおす</Button>}
          </div>
        )}
      </Sheet>
    </>
  )
}
