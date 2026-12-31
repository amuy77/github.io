import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { CourseArt } from './RollsArt'
import { SECRETS, courseName, decode, type RollBook, type Secret } from './rolls'
import { itemLine } from './shop3d/laraVoice'

/** はじめに見せる、作ったコースの数 */
const FIRST = 9
const CARD = 'flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center'
const GRID = 'mt-2 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4'

/** ころころ図かん: ひみつのコース（見つけると絵と名前。まだなら影と手がかり）と、いままでに作ったコース（あたらしい順） */
export function RollsBookSheet({ open, onClose, book }: { open: boolean; onClose: () => void; book: RollBook }) {
  const [picked, setPicked] = useState<Secret | null>(null)
  const [all, setAll] = useState(false)
  const made = useMemo(() => [...book.list].reverse(), [book.list])
  const got = SECRETS.filter((s) => book.got[s.id]).length, rec = picked ? book.got[picked.id] : undefined
  return (
    <>
      <Sheet open={open} onClose={onClose} title="ころころ図かん" tall>
        <div data-testid="rolls-book">
          <Soft as="p" className="text-[16px] font-bold">{got ? `ひみつのコース ${SECRETS.length} しゅるいのうち、${got} しゅるい見つけたよ` : `ひみつのコースが、${SECRETS.length} しゅるいあるよ`}</Soft>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">玉と、しかけのならべ方で見つかるよ。</Soft>
          <ul className={GRID}>
            {SECRETS.map((s) => {
              const g = book.got[s.id]
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => setPicked(s)} data-secret={s.id} data-got={g ? '' : undefined} className={cx(CARD, g ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    {g ? <CourseArt course={s.sample} className="h-20" /> : <Unknown className="h-20" />}
                    <Soft className="mt-1 text-[14px] font-bold leading-tight">{g ? s.name : '？？？'}</Soft>
                    <Soft className="mt-0.5 text-[12px] leading-tight text-muted">{g ? `${g.n} 回` : s.hint}</Soft>
                  </button>
                </li>
              )
            })}
          </ul>
          <h3 className="font-display mt-6 text-[20px] font-bold">作ったコース</h3>
          {made.length ? (
            <>
              <Soft as="p" className="mt-0.5 text-[14px] text-muted">いちばんあたらしいコースが、いまも浜べに立っているよ。</Soft>
              <ul className={GRID} data-testid="rolls-made">
                {(all ? made : made.slice(0, FIRST)).map((row, i) => {
                  const c = decode(row.c)
                  return (
                    <li key={row.id} className={cx(CARD, 'border-line bg-paper')} data-standing={i ? undefined : ''}>
                      {c ? <CourseArt course={c} className="h-20" /> : <span className="h-20" />}
                      <Soft className="mt-1 text-[14px] font-bold leading-tight">{courseName(row.c)}</Soft>
                      <span className="mt-0.5 text-[12px] leading-tight text-muted">{formatMD(row.day)}</span>
                    </li>
                  )
                })}
              </ul>
              {!all && made.length > FIRST && <Button variant="secondary" className="mt-3 w-full" onClick={() => setAll(true)}>もっと見る</Button>}
            </>
          ) : <Soft as="p" className="mt-0.5 text-[14px] text-muted">まだ、ないよ。はじめのコース、いっしょに作ろう。</Soft>}
        </div>
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? (rec ? picked.name : '？？？') : ''}>
        {picked && (
          <div data-testid="rolls-detail" data-id={picked.id}>
            <div className="flex justify-center">{rec ? <CourseArt course={picked.sample} className="h-44" /> : <Unknown className="h-44" />}</div>
            <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{rec ? `「${itemLine(`rolls.${picked.id}`, picked.line)}」` : 'まだ、見つけていないよ。'}</Soft>
            <dl className="mt-3 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">作り方</dt><dd className="font-bold"><Soft>{picked.hint}</Soft></dd>
              {rec && (<><dt className="text-muted">ころがした回数</dt><dd className="font-bold">{rec.n} 回</dd></>)}
              {rec?.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}
            </dl>
          </div>
        )}
      </Sheet>
    </>
  )
}

/** まだ見つけていないコース: からっぽの板 */
function Unknown({ className }: { className?: string }) {
  return (
    <svg viewBox="-14 -40 164 246" className={cx('block opacity-45', className)} aria-hidden>
      <path d="M-10 200V-14C-10 -32 30 -37 68 -37S146 -32 146 -14V200z" fill="#fff" stroke="#b9a585" strokeWidth="6" strokeLinejoin="round" strokeDasharray="12 10" />
      <text x="68" y="112" textAnchor="middle" fontSize="80" fontWeight="700" fill="#b9a585">？</text>
    </svg>
  )
}
