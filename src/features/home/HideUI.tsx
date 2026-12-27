import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { IconArrow, IconBook, IconCheck, IconShell } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { getCharacter } from '@/characters'
import { cx } from '@/lib/cx'
import { HideBookSheet } from './HideBookSheet'
import { SPOTS } from './hide'
import { HIDE_PALMS } from './shop3d/hideSpots'
import { sound } from './sound'
import { COUNT_MS, type Hide, type HideNote } from './useHide'

export const HIDE_NAME = 'かくれんぼ'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900'
type Who = 'lara' | 'luru'
const NAMES: Record<Who, string> = { lara: 'LaRa', luru: 'LuRu' }
const WAY = { near: 'すぐ近くにいるよ', right: 'もっと右だよ', left: 'もっと左だよ', farRight: 'ずーっと右のほうだよ', farLeft: 'ずーっと左のほうだよ' } as const

/** 2 人の顔（元の絵の、頭のところ） */
function Face({ who, className }: { who: Who; className?: string }) {
  return (
    <span className={cx('relative block shrink-0 overflow-hidden rounded-full bg-[#e9f3ee]', className)} aria-hidden>
      <img src={getCharacter(who).image} alt="" className="absolute max-w-none" style={who === 'lara' ? { width: '112%', left: '-3%', top: '6%' } : { width: '132%', left: '-4%', top: '4%' }} />
    </span>
  )
}

/** 大きい字と、その下の小さい字 */
function words({ note, got, hint }: Hide): [string, string] {
  const who: Who = got.lara ? 'luru' : 'lara'
  if (hint === 3) return ['あ、手をふってる！', `${NAMES[who]} を、タップしてね`]
  if (note?.kind === 'miss') return [note.palm ? 'ただの、ヤシの木だったよ' : 'ここには、いないみたい', `${NAMES[note.who]} は、${WAY[note.way]}`]
  if (hint === 2) return ['くすくすって、聞こえるよ', 'LaRa が、わらってるみたい']
  if (got.lara) return ['あとは、LuRu だけだよ', 'ヤシの木のとなりを、見てみてね']
  if (got.luru) return ['あとは、LaRa だけだよ', '物のうしろを、タップしてみてね']
  if (hint === 1) return ['どこかから、耳が出てるかも', 'もぞもぞしている所は、あやしいよ']
  return ['もういいよ〜。さがしてね', 'ゆびで横にすべらせて、いそうな所をタップ']
}

/**
 * かくれんぼの間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。
 * さがすのは、3D の島をタップ。ここでは、だれを見つけたか・手がかり・図かん
 */
export function HidePanel({ hide }: { hide: Hide }) {
  const [bookOpen, setBookOpen] = useState(false)
  // キーボードでさがしているときは、ボタンが入れかわっても、つづきを押せるところへ（指のときは動かさない）
  const keys = useRef(false), box = useRef<HTMLDivElement>(null), { phase } = hide
  useEffect(() => { if (keys.current && (phase === 'done' || phase === 'seek')) box.current?.querySelector<HTMLElement>(phase === 'done' ? '[data-next]' : '[data-spot]')?.focus() }, [phase])
  if (!hide.on || phase === 'count') return null
  const found = hide.note && hide.note.kind !== 'miss' ? hide.note : null
  const [line, sub] = words(hide), done = phase === 'done', click = () => sound.play({ kind: 'click' })
  return (
    <>
      <div ref={box} role="group" aria-label={HIDE_NAME} data-testid="hide-panel" data-phase={phase} data-note={hide.note?.kind ?? ''} data-hint={hide.hint}
        className="pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur">
        <div className="flex items-start gap-3">
          <div role="status" className="min-w-0 flex-1">
            {found ? <FoundCard note={found} /> : (<>
              <Soft as="p" className="text-[16px] font-bold leading-snug">{line}</Soft>
              <Soft as="p" className="mt-0.5 text-[14px] leading-snug text-muted">{sub}</Soft>
            </>)}
          </div>
          {/* 2 人のうち、見つけた子。まだの子は、影 */}
          <ul className="flex shrink-0 gap-1.5" aria-label="見つけた子">
            {(['lara', 'luru'] as const).map((w) => (
              <li key={w} className="flex w-12 flex-col items-center max-[360px]:w-9" data-who={w} data-got={hide.got[w] ? '' : undefined}>
                <span className="relative">
                  <span className={cx('block rounded-full', !hide.got[w] && 'opacity-30 grayscale brightness-[0.35]')}><Face who={w} className="size-11 max-[360px]:size-8" /></span>
                  {hide.got[w] && <span className="absolute -bottom-0.5 -right-1 grid size-5 place-items-center rounded-full bg-green-600 text-white"><IconCheck size={13} aria-hidden /></span>}
                </span>
                <span className="mt-0.5 text-[12px] font-bold text-muted max-[360px]:sr-only">{NAMES[w]}<span className="sr-only">{hide.got[w] ? '（見つけた）' : '（まだ）'}</span></span>
              </li>
            ))}
          </ul>
        </div>
        {/* 見えないけれど、キーボードと読み上げでは押せる（島は、指でしかさわれないので） */}
        {phase === 'seek' && (
          <div role="group" aria-label="さがすところ" className="flex flex-wrap gap-2">
            {!hide.got.lara && SPOTS.map((s) => <Button key={s.id} size="sm" variant="secondary" className="key-only mt-2" data-spot data-testid={`hide-spot-${s.id}`} onClick={() => { keys.current = true; hide.look({ kind: 'spot', id: s.id }) }}>{`${s.name}を見る`}</Button>)}
            {!hide.got.luru && HIDE_PALMS.map((p) => <Button key={p.i} size="sm" variant="secondary" className="key-only mt-2" data-spot data-testid={`hide-palm-${p.i}`} onClick={() => { keys.current = true; hide.look({ kind: 'palm', i: p.i }) }}>{`${p.name}を見る`}</Button>)}
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {done && <Button variant="secondary" onClick={() => { click(); hide.stop() }}>おわる</Button>}
          <Button variant="secondary" icon={done ? undefined : <IconBook size={18} />} data-testid="hide-book-open" onClick={() => { click(); setBookOpen(true) }}>図かん</Button>
          {done
            ? <Button className="flex-1" data-next data-testid="hide-again" onClick={() => { click(); hide.again() }}>もういっかい</Button>
            : <Button className="flex-1" variant="secondary" icon={<IconCheck size={18} />} onClick={() => { click(); hide.stop() }}>おわる</Button>}
        </div>
      </div>
      <HideBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={hide.book} />
    </>
  )
}

/** 見つけた！: だれを・どこで・そのひとこと・貝がら */
function FoundCard({ note }: { note: Exclude<HideNote, { kind: 'miss' }> }) {
  const lara = note.kind === 'lara'
  return (
    <div data-testid="hide-found" data-who={note.kind} data-place={lara ? note.place.id : undefined}>
      <p className="font-display text-[20px] font-bold leading-tight max-[360px]:text-[16px]"><Soft>{`${NAMES[note.kind]}、みーつけた！`}</Soft></p>
      <Soft as="p" className="mt-1 text-[16px] font-bold leading-snug">{`「${lara ? note.place.line : note.line}」`}</Soft>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-muted">
        {lara && note.isNew && <span className={BADGE}>はじめての場所！</span>}
        <Soft className="font-bold">{lara ? note.place.name : 'ヤシの木のまね'}</Soft>
        {lara && note.shells > 0 && <span className="flex items-center gap-1 font-bold" data-testid="hide-shells"><IconShell size={16} aria-hidden />貝がら +{note.shells}</span>}
      </p>
    </div>
  )
}

/** 画面のはしの矢じるし: さがしている子のほうへ、すっと動く */
export function HideArrow({ hide }: { hide: Hide }) {
  if (!hide.arrow) return null
  const right = hide.arrow > 0, who = hide.got.lara ? 'LuRu' : 'くすくす'
  return (
    <button type="button" data-testid="hide-arrow" data-side={right ? 'right' : 'left'} aria-label={`${who} ${right ? '右' : '左'}を見る`} onClick={() => { sound.play({ kind: 'click' }); hide.follow() }}
      className={cx('pointer-events-auto absolute top-[42%] z-20 [@media(max-height:640px)]:top-[26%] flex min-h-14 items-center gap-1.5 rounded-chip border border-line bg-paper/95 px-3.5 text-[16px] font-bold shadow-card', right ? 'right-3 flex-row' : 'left-3 flex-row-reverse')}>
      <span aria-hidden>{who}</span><IconArrow size={20} style={{ transform: right ? undefined : 'rotate(180deg)' }} aria-hidden />
    </button>
  )
}

/** 「もういいかーい」: 目をつぶる（この間に、2 人がかくれる）。タップすると、すぐ目をあける */
export function HideCount({ hide }: { hide: Hide }) {
  const reduced = useReducedMotion(), on = hide.phase === 'count'
  const [step, setStep] = useState(0), [was, setWas] = useState(on)
  if (was !== on) { setWas(on); setStep(0) }
  useEffect(() => {
    if (!on) return
    const ids = [1300, 2300].map((ms, i) => window.setTimeout(() => setStep(i + 1), ms))
    return () => { for (const id of ids) window.clearTimeout(id) }
  }, [on])
  const lid = 'absolute inset-x-[-12%] h-[56%] bg-[#f7e9d4]', ease = { duration: reduced ? 0 : COUNT_MS.shut / 1000 - 0.08, ease: 'easeInOut' } as const
  const say = [['もういいかーい？', 'あなた'], ['まーだだよ〜', 'LuRu'], ['もういいよ〜', 'LaRa']][step]
  return (
    <AnimatePresence>
      {on && (
        <motion.button key="count" type="button" data-testid="hide-count" data-step={step} aria-label={`${say[0]}（タップすると、すぐさがし始める）`} onClick={hide.skip}
          className="absolute inset-0 z-40 block overflow-hidden text-[#5b3a26]" initial={{ opacity: 1 }} exit={{ opacity: reduced ? 0 : 1, transition: { duration: 0.42 } }}>
          {/* まぶた: 上と下から閉じる */}
          <motion.span aria-hidden className={cx(lid, 'top-0 rounded-b-[50%_18%]')} initial={{ y: '-101%' }} animate={{ y: 0 }} exit={{ y: '-101%' }} transition={ease} />
          <motion.span aria-hidden className={cx(lid, 'bottom-0 rounded-t-[50%_18%]')} initial={{ y: '101%' }} animate={{ y: 0 }} exit={{ y: '101%' }} transition={ease} />
          <motion.span className="absolute inset-0 grid place-content-center justify-items-center gap-3 px-6 text-center" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: reduced ? 0 : 0.3, duration: 0.15 } }} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
            <motion.span key={step} className="flex flex-col items-center gap-2" initial={reduced ? false : { scale: 0.86 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
              {step > 0 && <Face who={step === 1 ? 'luru' : 'lara'} className="size-20 border-2 border-[#5b3a26]/20" />}
              <span role="status" className="font-display text-[32px] font-bold leading-tight">{say[0]}</span>
            </motion.span>
            <Soft className="text-[14px] opacity-75">{step === 0 ? '目をつぶって、まってるよ' : 'タップすると、すぐさがせるよ'}</Soft>
          </motion.span>
        </motion.button>
      )}
    </AnimatePresence>
  )
}
