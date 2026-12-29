import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { CastleArt } from './CastleArt'
import { SECRETS, castleCount, castleName, countOf, decode, type CastleBook, type Secret } from './castle'
import { itemLine } from './shop3d/laraVoice'

const ART_BG = { background: 'linear-gradient(#dff1f5, #f6ead0)' }
/** はじめに見せる、作ったお城の数 */
const FIRST = 12
type Picked = { secret: Secret } | { id: string }

/**
 * お城図かん: ひみつのお城（作ると絵と名前。まだなら手がかり）と、いままでに作ったお城（あたらしい順）。
 * onStand: 作ったお城を、また浜辺に立てる（お城づくりの画面から開いたときだけ）
 */
export function CastleBookSheet({ open, onClose, book, onStand }: { open: boolean; onClose: () => void; book: CastleBook; onStand?: (id: string) => void }) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const [all, setAll] = useState(false)
  const n = castleCount(book)
  const made = useMemo(() => [...book.list].reverse().flatMap((row) => { const c = decode(row.s); return c && countOf(c) ? [{ row, c }] : [] }), [book.list])
  const secret = picked && 'secret' in picked ? picked.secret : null, rec = secret ? book.got[secret.id] : undefined
  const mine = picked && 'id' in picked ? made.find((m) => m.row.id === picked.id) : undefined
  const here = (id: string) => id === book.cur
  return (
    <>
      <Sheet open={open} onClose={onClose} title="お城図かん" tall>
        <div data-testid="castle-book">
          <Soft as="p" className="text-[16px] font-bold">{n.got ? `ひみつのお城 ${n.all} しゅるいのうち、${n.got} しゅるい作ったよ` : `ひみつのお城が、${n.all} しゅるいあるよ`}</Soft>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">浜べの赤いバケツをタップすると、作れるよ。</Soft>
          <ul className="mt-3 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4">
            {SECRETS.map((s) => {
              const g = book.got[s.id]
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => setPicked({ secret: s })} data-secret={s.id} data-got={g ? '' : undefined}
                    className={cx('flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center', g ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    <CastleArt castle={s.art} hidden={!g} className="block h-auto w-full" />
                    <Soft className="mt-0.5 text-[14px] font-bold leading-tight">{g ? s.name : '？？？'}</Soft>
                    <Soft className="mt-0.5 text-[12px] leading-tight text-muted">{g ? `${g.n} 回` : s.clue}</Soft>
                  </button>
                </li>
              )
            })}
          </ul>
          <h3 className="font-display mt-6 text-[20px] font-bold">作ったお城</h3>
          {made.length ? (
            <>
              {onStand && <Soft as="p" className="mt-0.5 text-[14px] text-muted">タップすると、また浜べに立てられるよ。</Soft>}
              <ul className="mt-2 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4" data-testid="castle-made">
                {(all ? made : made.slice(0, FIRST)).map(({ row, c }) => (
                  <li key={row.id}>
                    <button type="button" onClick={() => setPicked({ id: row.id })} data-here={here(row.id) ? '' : undefined}
                      className="flex h-full min-h-11 w-full flex-col items-center rounded-card border border-line bg-paper px-1.5 pb-2 pt-1.5 text-center">
                      <CastleArt castle={c} className="block h-auto w-full" />
                      <Soft className="mt-0.5 text-[14px] font-bold leading-tight">{castleName(c)}</Soft>
                      <span className="mt-0.5 text-[12px] leading-tight text-muted">{here(row.id) ? 'いま、浜べに' : formatMD(row.day)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {!all && made.length > FIRST && <Button variant="secondary" className="mt-3 w-full" onClick={() => setAll(true)}>もっと見る</Button>}
            </>
          ) : <Soft as="p" className="mt-0.5 text-[14px] text-muted">まだ、ないよ。はじめのお城、いっしょに作ろう。</Soft>}
        </div>
      </Sheet>
      <Sheet open={!!secret} onClose={() => setPicked(null)} title={secret ? (rec ? secret.name : '？？？') : ''}>
        {secret && (
          <div data-testid="castle-detail" data-secret={secret.id}>
            <div className="mx-auto max-w-64 rounded-card p-3" style={ART_BG}><CastleArt castle={secret.art} hidden={!rec} className="block h-auto w-full" /></div>
            <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{rec ? `「${itemLine(`castle.${secret.id}`, secret.line)}」` : 'まだ、作っていないよ。'}</Soft>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">作り方</dt><dd className="font-bold"><Soft>{secret.clue}</Soft></dd>
              {rec && (<><dt className="text-muted">作った回数</dt><dd className="font-bold">{rec.n} 回</dd>
                {rec.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}</>)}
            </dl>
          </div>
        )}
      </Sheet>
      <Sheet open={!!mine} onClose={() => setPicked(null)} title={mine ? castleName(mine.c) : ''}>
        {mine && (
          <div data-testid="castle-mine">
            <div className="mx-auto max-w-64 rounded-card p-3" style={ART_BG}><CastleArt castle={mine.c} className="block h-auto w-full" /></div>
            <p className="mt-3 text-[16px]"><span className="text-muted">作った日</span> <span className="font-bold">{formatMD(mine.row.day)}</span></p>
            {here(mine.row.id) ? <Soft as="p" className="mt-1 text-[16px]">いま、浜べに立っているよ。</Soft>
              : onStand && <Button className="mt-4 w-full" data-testid="castle-stand" onClick={() => { setPicked(null); onStand(mine.row.id) }}>浜べに立てる</Button>}
          </div>
        )}
      </Sheet>
    </>
  )
}
