import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { IconMusic } from '@/components/ui/icons'
import { Sheet } from '@/components/ui/Sheet'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { ToneDots, TunesArt } from './TunesArt'
import { usePlayhead } from './usePlayhead'
import { DANCES, SECRETS, SPEEDS, secretById, soundOf, tuneName, tunesCount, type Secret, type Tune, type TuneBook } from './tunes'
import { itemLine } from './shop3d/laraVoice'
import { sound } from './sound'

/** はじめに見せる、作った歌の数 */
const FIRST = 8
type Picked = { secret: Secret } | { id: string }
const isTones = (clue: string) => /^[ドレミファソラシ ]+$/.test(clue)
const styleOf = (t: Pick<Tune, 'd' | 'v'>) => `${DANCES.find((x) => x.id === t.d)?.name ?? ''}・${SPEEDS[t.v]?.name ?? ''}`

/** 歌図かん: ひみつの歌（見つけると絵と名前。まだなら手がかり）と、いままでに作った歌（あたらしい順。いつでも、もういちど聞ける） */
export function TunesBookSheet({ open, onClose, book }: { open: boolean; onClose: () => void; book: TuneBook }) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const [all, setAll] = useState(false)
  const n = tunesCount(book), head = usePlayhead()
  const made = useMemo(() => [...book.list].reverse(), [book.list])
  const secret = picked && 'secret' in picked ? picked.secret : null, rec = secret ? book.got[secret.id] : undefined
  const mine = picked && 'id' in picked ? made.find((m) => m.id === picked.id) : undefined
  // 音のいる画面（LaRa のお店）の外で開いたときも、聞けるように
  useEffect(() => (open ? sound.borrow() : undefined), [open])
  const hear = (t: Tune) => { sound.play({ kind: 'tune', t: soundOf(t) }); head.start(t) }
  const leave = () => { sound.play({ kind: 'tune', t: null }); head.stop(); setPicked(null) }
  // ひみつの歌は、さいごに作ったときの、おどりとはやさで
  const secretTune = (s: Secret): Tune => { const r = made.find((m) => m.w === `*${s.c}`); return { s: s.art, d: r?.d ?? 'kuru', v: r?.v ?? 1 } }
  return (
    <>
      <Sheet open={open} onClose={onClose} title="歌図かん" tall>
        <div data-testid="tunes-book">
          <Soft as="p" className="text-[16px] font-bold">{n.got ? `ひみつの歌 ${n.all} しゅるいのうち、${n.got} しゅるい見つけたよ` : `ひみつの歌が、${n.all} しゅるいあるよ`}</Soft>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">浜べの貝がらを、たたくと作れるよ。</Soft>
          <ul className="mt-3 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4">
            {SECRETS.map((s) => {
              const g = book.got[s.id]
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => setPicked({ secret: s })} data-secret={s.id} data-got={g ? '' : undefined}
                    className={cx('flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center', g ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    <TunesArt score={s.art} hidden={!g} wide={10} className={cx('aspect-[13/5]', !g && 'opacity-60')} />
                    <Soft className="mt-1 text-[14px] font-bold leading-tight">{g ? s.name : '？？？'}</Soft>
                    <Soft className="mt-0.5 text-[12px] leading-tight text-muted">{g ? (s.once ? '見つけた！' : `${g.n} 回`) : s.clue}</Soft>
                  </button>
                </li>
              )
            })}
          </ul>
          <h3 className="font-display mt-6 text-[20px] font-bold">作った歌</h3>
          {made.length ? (
            <>
              <Soft as="p" className="mt-0.5 text-[14px] text-muted">いちばんあたらしい歌は、LaRa がおさんぽのとちゅうで、鳴らしているよ。</Soft>
              <ul className="mt-2 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:grid-cols-3" data-testid="tunes-made">
                {(all ? made : made.slice(0, FIRST)).map((row) => (
                  <li key={row.id}>
                    <button type="button" onClick={() => setPicked({ id: row.id })} className="flex h-full min-h-11 w-full flex-col items-center rounded-card border border-line bg-paper px-1.5 pb-2 pt-1.5 text-center">
                      <TunesArt score={row.s} wide={10} className="aspect-[13/5]" />
                      <Soft className="mt-1 text-[14px] font-bold leading-tight">{tuneName(row)}</Soft>
                      <span className="mt-0.5 text-[12px] leading-tight text-muted">{formatMD(row.day)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {!all && made.length > FIRST && <Button variant="secondary" className="mt-3 w-full" onClick={() => setAll(true)}>もっと見る</Button>}
            </>
          ) : <Soft as="p" className="mt-0.5 text-[14px] text-muted">まだ、ないよ。はじめの歌、いっしょに作ろう。</Soft>}
        </div>
      </Sheet>
      <Sheet open={!!secret} onClose={leave} title={secret ? (rec ? secret.name : '？？？') : ''}>
        {secret && (
          <div data-testid="tunes-detail" data-secret={secret.id}>
            <TunesArt score={secret.art} hidden={!rec} at={rec ? head.at : -1} className="mx-auto h-auto max-w-80" />
            <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{rec ? `「${itemLine(`tunes.${secret.id}`, secretById(secret.id)?.line ?? secret.line)}」` : 'まだ、見つけていないよ。'}</Soft>
            <dl className="mt-3 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">作り方</dt><dd className="font-bold">{isTones(secret.clue) ? <ToneDots clue={secret.clue} /> : <Soft>{secret.clue}</Soft>}</dd>
              {rec && !secret.once && (<><dt className="text-muted">作った回数</dt><dd className="font-bold">{rec.n} 回</dd></>)}
              {rec?.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}
            </dl>
            {rec && <Button className="mt-4 w-full" icon={<IconMusic size={18} />} data-testid="tunes-hear" onClick={() => hear(secretTune(secret))}>聞く</Button>}
          </div>
        )}
      </Sheet>
      <Sheet open={!!mine} onClose={leave} title={mine ? tuneName(mine) : ''}>
        {mine && (
          <div data-testid="tunes-mine">
            <TunesArt score={mine.s} at={head.at} className="mx-auto h-auto max-w-80" />
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">おどり</dt><dd className="font-bold">{styleOf(mine)}</dd>
              <dt className="text-muted">作った日</dt><dd className="font-bold">{formatMD(mine.day)}</dd>
            </dl>
            <Button className="mt-4 w-full" icon={<IconMusic size={18} />} data-testid="tunes-hear" onClick={() => hear(mine)}>聞く</Button>
          </div>
        )}
      </Sheet>
    </>
  )
}
