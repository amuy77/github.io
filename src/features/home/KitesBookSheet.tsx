import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { KiteArt, MeetArt } from './KitesArt'
import { FLYING, MEETS, SECRETS, decode, kiteName, type KiteBook, type Meet, type Secret } from './kites'
import { itemLine } from './shop3d/laraVoice'

/** はじめに見せる、あげたたこの数 */
const FIRST = 9
type Picked = { secret: Secret } | { meet: Meet }
const CARD = 'flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center'
const GRID = 'mt-2 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4'

/** たこ図かん: ひみつのたこ・空で会ったもの（見つけると絵と名前。まだなら影と手がかり）と、いままでにあげたたこ（あたらしい順） */
export function KitesBookSheet({ open, onClose, book }: { open: boolean; onClose: () => void; book: KiteBook }) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const [all, setAll] = useState(false)
  const made = useMemo(() => [...book.list].reverse(), [book.list])
  const got = SECRETS.filter((s) => book.got[s.id]).length, met = MEETS.filter((m) => book.met[m.id]).length
  const secret = picked && 'secret' in picked ? picked.secret : null, thing = picked && 'meet' in picked ? picked.meet : null
  const rec = secret ? book.got[secret.id] : thing ? book.met[thing.id] : undefined
  const name = rec ? (secret ?? thing)?.name ?? '' : '？？？'
  return (
    <>
      <Sheet open={open} onClose={onClose} title="たこ図かん" tall>
        <div data-testid="kites-book">
          <Soft as="p" className="text-[16px] font-bold">{got ? `ひみつのたこ ${SECRETS.length} しゅるいのうち、${got} しゅるい見つけたよ` : `ひみつのたこが、${SECRETS.length} しゅるいあるよ`}</Soft>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">かたちと色ともようと、しっぽ。組み合わせで見つかるよ。</Soft>
          <ul className={GRID}>
            {SECRETS.map((s) => {
              const g = book.got[s.id]
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => setPicked({ secret: s })} data-secret={s.id} data-got={g ? '' : undefined} className={cx(CARD, g ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    <span className={cx('block', !g && 'opacity-15 brightness-0')}><KiteArt kite={s.art} className="h-16" /></span>
                    <Soft className="mt-1 text-[14px] font-bold leading-tight">{g ? s.name : '？？？'}</Soft>
                    <Soft className="mt-0.5 text-[12px] leading-tight text-muted">{g ? `${g.n} 回` : s.clue}</Soft>
                  </button>
                </li>
              )
            })}
          </ul>
          <h3 className="font-display mt-6 text-[20px] font-bold">空で会ったもの</h3>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">{met ? `${MEETS.length} しゅるいのうち、${met} しゅるい会ったよ。` : `${MEETS.length} しゅるいが、空で待ってるよ。`}</Soft>
          <ul className={GRID} data-testid="kites-meets">
            {MEETS.map((m) => {
              const g = book.met[m.id]
              return (
                <li key={m.id}>
                  <button type="button" onClick={() => setPicked({ meet: m })} data-meet={m.id} data-got={g ? '' : undefined} className={cx(CARD, g ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    <MeetArt id={m.id} unseen={!g} className="size-14" />
                    <Soft className="mt-1 text-[14px] font-bold leading-tight">{g ? m.name : '？？？'}</Soft>
                    <Soft className="mt-0.5 text-[12px] leading-tight text-muted">{g ? `${g.n} 回` : m.when}</Soft>
                  </button>
                </li>
              )
            })}
          </ul>
          <h3 className="font-display mt-6 text-[20px] font-bold">あげたたこ</h3>
          {made.length ? (
            <>
              <Soft as="p" className="mt-0.5 text-[14px] text-muted">{`あたらしい ${FLYING} つは、いまも島の空に、うかんでいるよ。`}</Soft>
              <ul className={GRID} data-testid="kites-made">
                {(all ? made : made.slice(0, FIRST)).map((row, i) => {
                  const k = decode(row.k)
                  return (
                    <li key={row.id} className={cx(CARD, 'border-line bg-paper')} data-flying={i < FLYING ? '' : undefined}>
                      {k ? <KiteArt kite={k} className="h-16" /> : <span className="h-16" />}
                      <Soft className="mt-1 text-[14px] font-bold leading-tight">{kiteName(row.k)}</Soft>
                      <span className="mt-0.5 text-[12px] leading-tight text-muted">{formatMD(row.day)}</span>
                    </li>
                  )
                })}
              </ul>
              {!all && made.length > FIRST && <Button variant="secondary" className="mt-3 w-full" onClick={() => setAll(true)}>もっと見る</Button>}
            </>
          ) : <Soft as="p" className="mt-0.5 text-[14px] text-muted">まだ、ないよ。はじめのたこ、いっしょにあげよう。</Soft>}
        </div>
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? name : ''}>
        {picked && (
          <div data-testid="kites-detail" data-id={(secret ?? thing)?.id}>
            <div className="flex justify-center">
              {secret ? <span className={cx('block', !rec && 'opacity-15 brightness-0')}><KiteArt kite={secret.art} className="h-36" /></span> : thing && <MeetArt id={thing.id} unseen={!rec} className="size-28" />}
            </div>
            <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{rec ? `「${secret ? itemLine(`kites.${secret.id}`, secret.line) : itemLine(`kites.met.${thing!.id}`, thing!.line)}」` : secret ? 'まだ、見つけていないよ。' : 'まだ、会っていないよ。'}</Soft>
            <dl className="mt-3 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">{secret ? '作り方' : '会えるとき'}</dt><dd className="font-bold"><Soft>{secret ? secret.clue : thing!.when}</Soft></dd>
              {rec && (<><dt className="text-muted">{secret ? 'あげた回数' : '会った回数'}</dt><dd className="font-bold">{rec.n} 回</dd></>)}
              {rec?.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}
            </dl>
          </div>
        )}
      </Sheet>
    </>
  )
}
