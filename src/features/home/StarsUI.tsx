import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { IconBook, IconCheck, IconShell } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { StarNameSheet } from './StarNameSheet'
import { StarsArt } from './StarsArt'
import { StarsBookSheet } from './StarsBookSheet'
import { figureOf, starName, starNames, type Finished } from './stars'
import { itemLine } from './shop3d/laraVoice'
import { SIDE_PANEL } from './sidePanel'
import { sound } from './sound'
import type { StarsPlay } from './useStars'

export const STARS_NAME = '星つなぎ'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900 [@media(max-width:359px)]:px-2 [@media(max-width:359px)]:tracking-[-0.06em]'
/** 幅 320 でも、横向きの右のパネル（幅 320）でも、ボタンが 3 つならぶように */
/** 「はじめから・もどす・できた！」は、幅 320 でも 1 列に */
const ROW = '[@media(max-width:359px)]:px-2.5 [@media(max-height:559px)_and_(min-width:600px)]:px-3'
const SLIM = '[@media(max-width:359px)]:px-3 [@media(max-height:559px)_and_(min-width:600px)]:px-3', NO_ICON = '[@media(max-width:359px)]:hidden [@media(max-height:559px)_and_(min-width:600px)]:hidden'

/** LaRa が言うこと: 大きい字と、その下の小さい字 */
function words({ step, full, draw }: StarsPlay): [string, string] {
  if (step === 'looking') return ['わぁ、光った〜', 'なにに見えるかなぁ']
  if (full) return ['線が、もういっぱい〜', '「できた！」で、いっしょに見よ']
  const { lines, pen } = draw
  if (!lines.length) return pen === null ? ['星と星を、つないでみよ〜', '星から星へ、ゆびでなぞってね'] : ['つぎは、どの星〜？', 'つぎの星をタップしても、つながるよ']
  return pen === null ? ['なにに見えるかなぁ', '好きなところまで、つないでね'] : ['つぎは、どの星〜？', 'おなじ星をタップすると、はなれるよ']
}

/**
 * 星つなぎの間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉。
 * 星は、上の 3D の板でつなぐ。できた！ → 名前をつける
 */
export function StarsPanel({ stars }: { stars: StarsPlay }) {
  const [bookOpen, setBookOpen] = useState(false)
  const [naming, setNaming] = useState<string | null>(null)
  const { on, step, done, draw } = stars
  // キーボードで選んでいるとき（かくれたボタンで開いたときも）は、ボタンが入れかわっても、つづきを押せるところへ。指のときは動かさない
  const keys = useRef(false), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const down = (e: Event) => { keys.current = e.type === 'keydown' && !(e.target instanceof Element && e.target.closest('input, textarea')) }
    document.addEventListener('keydown', down, true); document.addEventListener('pointerdown', down, true)
    return () => { document.removeEventListener('keydown', down, true); document.removeEventListener('pointerdown', down, true) }
  }, [])
  useEffect(() => { if (on && keys.current) box.current?.querySelector<HTMLElement>('[data-next]')?.focus() }, [on, step])
  if (!on) return null
  const [line, sub] = words(stars), n = draw.lines.length, row = naming ? stars.book.list.find((x) => x.id === naming) ?? null : null
  const click = () => sound.play({ kind: 'click' })
  const stop = <Button variant="secondary" size={done ? 'md' : 'sm'} className={cx('shrink-0', done && 'flex-1', done && SLIM)} onClick={() => { click(); stars.stop() }}>おわる</Button>
  return (
    <>
      <div ref={box} role="group" aria-label={STARS_NAME} data-testid="stars-panel" data-step={step} data-count={n}
        className={cx('pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur', SIDE_PANEL)}>
        {step === 'done' && done ? <DoneCard done={done} /> : (
          <div className="flex items-start gap-3">
            <div role="status" className="min-w-0 flex-1">
              <Soft as="p" className="text-[16px] font-bold leading-snug">{line}</Soft>
              <Soft as="p" className="mt-0.5 text-[14px] leading-snug text-muted">{sub}</Soft>
            </div>
            {step === 'draw' && stop}
          </div>
        )}
        {/* 見えないけれど、キーボードと読み上げでは押せる（星は、指でしかさわれないので） */}
        {step === 'draw' && (
          <div role="group" aria-label="星" className="flex flex-wrap gap-2">
            {starNames(stars.sky).map((name, i) => (
              <Button key={i} size="sm" variant="secondary" className="key-only mt-2" aria-pressed={draw.pen === i} data-next={i ? undefined : ''} data-testid={`stars-star-${i}`} onClick={() => stars.touch('tap', i)}>{name}</Button>
            ))}
          </div>
        )}
        {step === 'draw' && (
          <div className="mt-2.5 flex items-center gap-2 [@media(max-width:359px)]:gap-1.5">
            <Button variant="secondary" className={ROW} data-testid="stars-clear" onClick={stars.clear}>{n ? 'はじめから' : 'ちがう空'}</Button>
            <Button variant="secondary" className={ROW} disabled={!stars.canUndo} data-testid="stars-undo" onClick={stars.undo}>もどす</Button>
            <Button className={cx('flex-1', ROW)} icon={<IconCheck size={18} className={NO_ICON} />} disabled={!n} data-testid="stars-ready" onClick={stars.finish}>できた！</Button>
          </div>
        )}
        {step === 'done' && done && (
          <>
            <div className="mt-2.5 flex items-center gap-2">
              <Button variant="secondary" className={cx('flex-1', SLIM)} data-testid="stars-again" onClick={stars.again}>もうひとつ</Button>
              <Button className={cx('flex-1', SLIM)} data-next data-testid="stars-name" onClick={() => { click(); setNaming(done.row.id) }}>名前をつける</Button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              {stop}
              <Button variant="secondary" className={cx('flex-1', SLIM)} icon={<IconBook size={18} className={NO_ICON} />} data-testid="stars-book-open" onClick={() => { click(); setBookOpen(true) }}>図かん</Button>
            </div>
          </>
        )}
        {step === 'draw' && <p className="sr-only" role="status">いま、線は {n} 本だよ</p>}
      </div>
      <StarsBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={stars.book} onRename={(id) => { click(); setNaming(id) }} />
      <StarNameSheet open={!!row} row={row} onClose={() => setNaming(null)} onName={(w) => { if (row) stars.rename(row.id, w) }} />
    </>
  )
}

/** できあがりのカード: 絵・名前・もらった貝がら・LaRa のひとこと */
function DoneCard({ done }: { done: Finished }) {
  const reduced = useReducedMotion()
  const { secret, isNew, shells, row, remark } = done, name = starName(row.w)
  return (
    <div role="status" aria-label={`${name}ができた`} data-testid="stars-done" data-secret={secret?.id}>
      <div className="flex items-center gap-3 [@media(max-width:359px)]:gap-2">
        <motion.div className="w-[34%] max-w-36 shrink-0 [@media(max-width:359px)]:w-[24%]" initial={reduced ? false : { scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
          <StarsArt figure={figureOf(row)} className="block h-auto w-full" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5">
            {secret ? <span className={BADGE}>{isNew ? 'ひみつの星座、見つけた！' : 'ひみつの星座'}</span> : <span className="text-[14px] font-bold text-muted">できたよ！</span>}
          </p>
          <p className="font-display mt-1 text-[20px] font-bold leading-tight" data-testid="stars-done-name"><Soft>{name}</Soft></p>
          {shells > 0
            ? <p className="mt-1 flex items-center gap-1 text-[14px] font-bold text-muted" data-testid="stars-shells"><IconShell size={16} aria-hidden />貝がら +{shells}</p>
            : <Soft as="p" className="mt-1 text-[14px] text-muted">はれた夜の空にも、出てくるよ</Soft>}
        </div>
      </div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(remark.key, remark.line)}」</p>
    </div>
  )
}
