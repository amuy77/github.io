import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { IconBook, IconCheck, IconShell } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { itemLine } from './shop3d/laraVoice'
import { sound } from './sound'
import { SIDE_PANEL } from './sidePanel'
import { SweetArt, TopArt } from './SweetArt'
import { SweetsBookSheet } from './SweetsBookSheet'
import { BASES, CREAMS, TOPS, TOP_MAX, type Baked } from './sweets'
import type { Sweets, SweetStep } from './useSweets'

export const SWEETS_NAME = 'おかしづくり'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900 [@media(max-width:359px)]:px-2 [@media(max-width:359px)]:tracking-[-0.06em]'
const ART_BG = { background: 'linear-gradient(#fdeee2, #fbe3cf)' }
const PICK = 'flex min-h-11 w-full flex-col items-center justify-center rounded-card border border-line bg-paper pb-1 pt-0.5 text-center'
/** ボタンの名前は、折らずに 1 行で（幅 320 では、字の間を少しつめる） */
const NAME = 'whitespace-nowrap text-[14px] font-bold leading-tight [@media(max-width:359px)]:tracking-[-0.06em]'
/** 低いスマホ（縦向き）では、おかしがかくれないように、絵を小さくする */
const ART = 'h-14 w-auto max-w-full [@media(max-height:640px)]:h-9', TOP = 'mt-0.5 h-8 w-auto [@media(max-height:640px)]:h-6'
/** 幅 320 でも、横向きの右のパネル（幅 320）でも、ボタンが 3 つならぶように */
const SLIM = '[@media(max-width:359px)]:px-3 [@media(max-height:559px)_and_(min-width:600px)]:px-3', NO_ICON = '[@media(max-width:359px)]:hidden [@media(max-height:559px)_and_(min-width:600px)]:hidden'

/** LaRa が言うこと: 大きい字と、その下の小さい字 */
function words({ step, full }: Sweets): [string, string] {
  if (step === 'base') return ['どのおかしにする？', 'すきなのを、タップしてね']
  if (step === 'cream') return ['クリームは、何いろ？', 'どんな味かは、食べてからのおたのしみ']
  if (step === 'eating') return ['もぐもぐ…', 'どんな味かな']
  if (full) return ['もう、いっぱいだよ〜', '「できた！」で、いただきまーす']
  return ['すきなだけ、のせてね', 'おかしをタップすると、そこにのるよ']
}
const STEPS: readonly SweetStep[] = ['base', 'cream', 'top']

/**
 * おかしづくりの間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉。
 * かたち → クリーム → のせるもの → できた！。つくりかけは、おわっても のこっている
 */
export function SweetsPanel({ sweets }: { sweets: Sweets }) {
  const [bookOpen, setBookOpen] = useState(false)
  const { on, step, draft, done } = sweets
  // キーボードで選んでいるとき（かくれたボタンで開いたときも）は、ボタンが入れかわっても、つづきを押せるところへ。指のときは動かさない
  const keys = useRef(false), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const down = (e: Event) => { keys.current = e.type === 'keydown' && !(e.target instanceof Element && e.target.closest('input, textarea')) }
    document.addEventListener('keydown', down, true); document.addEventListener('pointerdown', down, true)
    return () => { document.removeEventListener('keydown', down, true); document.removeEventListener('pointerdown', down, true) }
  }, [])
  useEffect(() => { if (on && keys.current) box.current?.querySelector<HTMLElement>('[data-next]')?.focus() }, [on, step])
  if (!on) return null
  const [line, sub] = words(sweets), i = STEPS.indexOf(step)
  const click = () => sound.play({ kind: 'click' })
  const stop = <Button variant="secondary" size={done ? 'md' : 'sm'} className={cx('shrink-0', done && SLIM)} onClick={() => { click(); sweets.stop() }}>おわる</Button>
  return (
    <>
      <div ref={box} role="group" aria-label={SWEETS_NAME} data-testid="sweets-panel" data-step={step} data-tops={draft.tops.length}
        className={cx('pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur', SIDE_PANEL)}>
        {done ? <DoneCard done={done} /> : (
          <div className="flex items-start gap-3">
            <div role="status" className="min-w-0 flex-1">
              <Soft as="p" className="text-[16px] font-bold leading-snug">{line}</Soft>
              <Soft as="p" className="mt-0.5 text-[14px] leading-snug text-muted [@media(max-height:640px)_and_(max-width:599px)]:sr-only">{sub}</Soft>
            </div>
            {step !== 'eating' && stop}
          </div>
        )}
        {step === 'base' && <Picks label="かたち" cols="grid-cols-3">{BASES.map((b, n) => (
          <button key={b.id} type="button" className={cx(PICK, draft.base === b.id && 'border-mustard-400 bg-mustard-300/30')} data-next={n ? undefined : ''} data-testid={`sweets-base-${b.id}`} onClick={() => sweets.pickBase(b.id)}>
            <SweetArt sweet={{ base: b.id, cream: draft.base === b.id ? draft.cream : null, tops: [] }} className={ART} /><span className={NAME}>{b.name}</span>
          </button>))}</Picks>}
        {step === 'cream' && <Picks label="クリームの色" cols="grid-cols-3">{CREAMS.map((c, n) => (
          <button key={c.id} type="button" className={cx(PICK, draft.cream === c.id && 'border-mustard-400 bg-mustard-300/30')} data-next={n ? undefined : ''} data-testid={`sweets-cream-${c.id}`} onClick={() => sweets.pickCream(c.id)}>
            <SweetArt sweet={{ base: draft.base, cream: c.id, tops: [] }} className={ART} /><span className={NAME}>{c.name}</span>
          </button>))}</Picks>}
        {step === 'top' && <Picks label="のせるもの" cols="grid-cols-4">{TOPS.map((t, n) => (
          <button key={t.id} type="button" disabled={sweets.full} className={cx(PICK, 'disabled:opacity-45', sweets.pick === t.id && draft.tops.length > 0 && 'border-mustard-400 bg-mustard-300/30')} data-next={n ? undefined : ''} data-testid={`sweets-top-${t.id}`} onClick={() => sweets.put(t.id)}>
            <TopArt id={t.id} className={TOP} /><span className={NAME}>{t.name}</span>
          </button>))}</Picks>}
        {(i > 0 || done) && (
          <div className="mt-2.5 flex items-center gap-2">
            {done ? stop : <Button variant="secondary" className={SLIM} onClick={sweets.goBack}>戻る</Button>}
            {step === 'top' && <Button variant="secondary" className={SLIM} disabled={!draft.tops.length} data-testid="sweets-take" onClick={sweets.take}>ひとつとる</Button>}
            {step === 'top' && <Button className={cx('flex-1', SLIM)} icon={<IconCheck size={18} className={NO_ICON} />} data-testid="sweets-ready" onClick={sweets.serve}>できた！</Button>}
            {done && <Button variant="secondary" className={SLIM} icon={<IconBook size={18} className={NO_ICON} />} data-testid="sweets-book-open" onClick={() => { click(); setBookOpen(true) }}>図かん</Button>}
            {done && <Button className={cx('flex-1', SLIM)} data-next data-testid="sweets-again" onClick={sweets.again}>もうひとつ</Button>}
          </div>
        )}
        {step === 'top' && <p className="sr-only" role="status">{TOP_MAX} このうち {draft.tops.length} こ、のっているよ</p>}
      </div>
      <SweetsBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={sweets.book} />
    </>
  )
}
const Picks = ({ label, cols, children }: { label: string; cols: string; children: ReactNode }) => <div role="group" aria-label={label} className={cx('mt-2.5 grid gap-2 [@media(max-width:359px)]:gap-1.5', cols)}>{children}</div>

/** できあがりのカード: 絵・名前・もらった貝がら・LaRa のひとこと */
function DoneCard({ done }: { done: Baked }) {
  const reduced = useReducedMotion()
  const { secret, isNew, shells, name, taste, sweet } = done
  return (
    <div role="status" aria-label={`${name}ができた`} data-testid="sweets-done" data-secret={secret?.id}>
      <div className="flex items-center gap-3 [@media(max-width:359px)]:gap-2">
        <motion.div className="w-[34%] max-w-36 shrink-0 [@media(max-width:359px)]:w-[24%] rounded-card p-1.5" style={ART_BG}
          initial={reduced ? false : { scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
          <SweetArt sweet={sweet} className="block h-auto w-full" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5">
            {secret ? <span className={BADGE}>{isNew ? 'ひみつのおかし、見つけた！' : 'ひみつのおかし'}</span> : <span className="text-[14px] font-bold text-muted">できたよ！</span>}
          </p>
          <p className="font-display mt-1 text-[20px] font-bold leading-tight"><Soft>{name}</Soft></p>
          {shells > 0
            ? <p className="mt-1 flex items-center gap-1 text-[14px] font-bold text-muted" data-testid="sweets-shells"><IconShell size={16} aria-hidden />貝がら +{shells}</p>
            : <Soft as="p" className="mt-1 text-[14px] text-muted">ショーケースに、ならべたよ</Soft>}
        </div>
      </div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(taste.key, taste.line)}」</p>
    </div>
  )
}
