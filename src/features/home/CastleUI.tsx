import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { IconBook, IconCheck, IconShell } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { CastleArt, PieceArt } from './CastleArt'
import { CastleBookSheet } from './CastleBookSheet'
import { DECOS, SANDS, type Finished } from './castle'
import { itemLine } from './shop3d/laraVoice'
import { SIDE_PANEL } from './sidePanel'
import { sound } from './sound'
import type { CastlePlay } from './useCastle'

export const CASTLE_NAME = 'すなのお城づくり'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900 [@media(max-width:359px)]:px-2 [@media(max-width:359px)]:tracking-[-0.06em]'
const CASTLE_BG = { background: 'linear-gradient(#dff1f5, #f6ead0)' }
const PICK = 'flex min-h-11 w-full flex-col items-center justify-center rounded-card border border-line bg-paper pb-1 pt-0.5 text-center'
/** ボタンの名前は、折らずに 1 行で（幅 320 では、字の間を少しつめる） */
const NAME = 'whitespace-nowrap text-[14px] font-bold leading-tight [@media(max-width:359px)]:tracking-[-0.06em]'
/** 低いスマホ（縦向き）では、お城がかくれないように、絵を小さくする */
const ART = 'h-9 w-auto [@media(max-height:640px)]:h-7'
/** 幅 320 でも、横向きの右のパネル（幅 320）でも、ボタンが 3 つならぶように */
const SLIM = '[@media(max-width:359px)]:px-3 [@media(max-height:559px)_and_(min-width:600px)]:px-3', NO_ICON = '[@media(max-width:359px)]:hidden [@media(max-height:559px)_and_(min-width:600px)]:hidden'

/** LaRa が言うこと: 大きい字と、その下の小さい字 */
function words({ step, count, note, tool }: CastlePlay): [string, string] {
  if (step === 'looking') return ['どれどれ〜？', 'いま、見にいくね']
  if (note === 'high') return ['もう、てっぺんだよ〜', 'ほかのところに、のせてみて']
  if (note === 'dry') return ['水は、しみこんじゃうみたい', '何もないところに、入れてみて']
  if (note === 'full') return ['もう、いっぱいだよ〜', '「できた！」で、見にいくね']
  if (tool === 'shovel') return ['どこをほる〜？', 'とりたいところを、タップしてね']
  if (step === 'deco') return ['何をかざる？', 'お城をタップすると、そこにつくよ']
  return count ? ['どんどん、つんでいこ〜', 'すなをタップすると、そこにのるよ'] : ['すなで、お城つくろ〜', 'どれか、おしてみてね']
}

/**
 * すなのお城づくりの間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉。
 * すなをつむ ⇄ かざる → できた！。お城は、おわっても、浜辺にのこっている
 */
export function CastlePanel({ castle }: { castle: CastlePlay }) {
  const [bookOpen, setBookOpen] = useState(false)
  const { on, step, done, tool, count } = castle
  // キーボードで選んでいるとき（かくれたボタンで開いたときも）は、ボタンが入れかわっても、つづきを押せるところへ。指のときは動かさない
  const keys = useRef(false), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const down = (e: Event) => { keys.current = e.type === 'keydown' && !(e.target instanceof Element && e.target.closest('input, textarea')) }
    document.addEventListener('keydown', down, true); document.addEventListener('pointerdown', down, true)
    return () => { document.removeEventListener('keydown', down, true); document.removeEventListener('pointerdown', down, true) }
  }, [])
  useEffect(() => { if (on && keys.current) box.current?.querySelector<HTMLElement>('[data-next]')?.focus() }, [on, step])
  if (!on) return null
  const [line, sub] = words(castle), building = step === 'sand' || step === 'deco'
  const click = () => sound.play({ kind: 'click' })
  const stop = <Button variant="secondary" size={done ? 'md' : 'sm'} className={cx('shrink-0', done && 'flex-1', done && SLIM)} onClick={() => { click(); castle.stop() }}>おわる</Button>
  return (
    <>
      <div ref={box} role="group" aria-label={CASTLE_NAME} data-testid="castle-panel" data-step={step} data-count={count}
        className={cx('pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur', SIDE_PANEL)}>
        {step === 'done' && done ? <DoneCard done={done} /> : (
          <div className="flex items-start gap-3">
            <div role="status" className="min-w-0 flex-1">
              <Soft as="p" className="text-[16px] font-bold leading-snug">{line}</Soft>
              <Soft as="p" className="mt-0.5 text-[14px] leading-snug text-muted [@media(max-height:640px)_and_(max-width:599px)]:sr-only">{sub}</Soft>
            </div>
            {building && stop}
          </div>
        )}
        {building && (
          <div role="group" aria-label={step === 'sand' ? 'すな' : 'かざり'} className="mt-2.5 grid grid-cols-4 gap-2 [@media(max-width:359px)]:gap-1.5">
            {[...(step === 'sand' ? SANDS : DECOS), SHOVEL].map((p, n) => (
              <button key={p.id} type="button" className={cx(PICK, tool === p.id && 'border-mustard-400 bg-mustard-300/30')} aria-pressed={p.id === 'shovel' ? tool === 'shovel' : undefined}
                data-next={n ? undefined : ''} data-testid={`castle-${p.id}`} onClick={() => castle.press(p.id)}>
                <PieceArt id={p.id} className={ART} /><span className={NAME}>{p.name}</span>
              </button>
            ))}
          </div>
        )}
        {building && (
          <div className="mt-2.5 flex items-center gap-2">
            <Button variant="secondary" className={SLIM} data-testid="castle-turn" onClick={castle.turn}>{step === 'sand' ? 'かざりへ' : 'すなへ'}</Button>
            <Button variant="secondary" className={SLIM} disabled={!castle.canUndo} data-testid="castle-undo" onClick={castle.undo}>もどす</Button>
            <Button className={cx('flex-1', SLIM)} icon={<IconCheck size={18} className={NO_ICON} />} disabled={!count} data-testid="castle-ready" onClick={castle.finish}>できた！</Button>
          </div>
        )}
        {step === 'done' && (
          <>
            <div className="mt-2.5 flex items-center gap-2">
              <Button variant="secondary" className={cx('flex-1', SLIM)} data-testid="castle-fresh" onClick={castle.fresh}>あたらしいお城</Button>
              <Button className={cx('flex-1', SLIM)} data-next data-testid="castle-more" onClick={castle.more}>つづける</Button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              {stop}
              <Button variant="secondary" className={cx('flex-1', SLIM)} icon={<IconBook size={18} className={NO_ICON} />} data-testid="castle-book-open" onClick={() => { click(); setBookOpen(true) }}>図かん</Button>
            </div>
          </>
        )}
        {building && <p className="sr-only" role="status">いま、{count} こ、つかっているよ</p>}
      </div>
      <CastleBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={castle.book} onStand={(id) => { setBookOpen(false); castle.stand(id) }} />
    </>
  )
}
const SHOVEL = { id: 'shovel', name: 'シャベル' } as const

/** できあがりのカード: 絵・名前・もらった貝がら・LaRa のひとこと */
function DoneCard({ done }: { done: Finished }) {
  const reduced = useReducedMotion()
  const { secret, isNew, shells, name, remark, castle } = done
  return (
    <div role="status" aria-label={`${name}ができた`} data-testid="castle-done" data-secret={secret?.id}>
      <div className="flex items-center gap-3 [@media(max-width:359px)]:gap-2">
        <motion.div className="w-[34%] max-w-36 shrink-0 [@media(max-width:359px)]:w-[24%] rounded-card p-1.5" style={CASTLE_BG}
          initial={reduced ? false : { scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
          <CastleArt castle={castle} className="block h-auto w-full" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5">
            {secret ? <span className={BADGE}>{isNew ? 'ひみつのお城、見つけた！' : 'ひみつのお城'}</span> : <span className="text-[14px] font-bold text-muted">できたよ！</span>}
          </p>
          <p className="font-display mt-1 text-[20px] font-bold leading-tight"><Soft>{name}</Soft></p>
          {shells > 0
            ? <p className="mt-1 flex items-center gap-1 text-[14px] font-bold text-muted" data-testid="castle-shells"><IconShell size={16} aria-hidden />貝がら +{shells}</p>
            : <Soft as="p" className="mt-1 text-[14px] text-muted">あしたも、ここにあるよ</Soft>}
        </div>
      </div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(remark.key, remark.line)}」</p>
    </div>
  )
}
