import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { IconBook, IconRoll, IconShell } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { MAX_BALLS } from './rollPath'
import { BallArt, CourseArt, PieceArt } from './RollsArt'
import { RollsBookSheet } from './RollsBookSheet'
import { BALLS, PIECES, ballById, courseName, pieceById } from './rolls'
import { itemLine } from './shop3d/laraVoice'
import { SIDE_PANEL } from './sidePanel'
import { sound } from './sound'
import { useKeyNext } from './useKeyNext'
import type { Rolling, RollsPlay } from './useRolls'

export const ROLLS_NAME = 'ころころコース'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900 [@media(max-width:359px)]:px-2 [@media(max-width:359px)]:tracking-[-0.06em]'
/** 幅 320 でも、横向きの右のパネル（幅 320）でも、ボタンの字が折れないように */
const ROW = '[@media(max-width:359px)]:px-2 [@media(max-height:559px)_and_(min-width:600px)]:px-3', NO_ICON = '[@media(max-width:359px)]:hidden [@media(max-height:559px)_and_(min-width:600px)]:hidden'
/** 低い画面では、板が見えるように、はぶく */
const LOW_HIDE = '[@media(max-height:640px)]:hidden'
const CELL = 'hit flex min-h-11 flex-col items-center justify-center rounded-card border-2 px-1 py-1 transition-colors'

/** LaRa が言うこと: 大きい字と、その下の小さい字 */
function words({ step, run }: RollsPlay): [string, string] {
  if (step === 'make') return ['どんなコースにする〜？', '板をタップしても、えらべるよ']
  return run && run.balls >= MAX_BALLS ? ['いっぱい、ころころ〜！', 'もう、玉がないよ'] : ['ころころ〜', '板をタップすると、もう 1 こ']
}

/**
 * ころころコースの間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉。
 * しかけを 5 段ならべる → ころがす（ころがっている間に、玉を足せる）→ できあがり
 */
export function RollsPanel({ rolls }: { rolls: RollsPlay }) {
  const [bookOpen, setBookOpen] = useState(false)
  const { on, step, course, pick, run } = rolls
  const box = useKeyNext(on, step)
  if (!on) return null
  const [line, sub] = words(rolls)
  const click = () => sound.play({ kind: 'click' })
  const stop = <Button variant="secondary" size={step === 'done' ? 'md' : 'sm'} className={cx('shrink-0', step === 'done' && 'flex-1', step === 'done' && ROW)} onClick={() => { click(); rolls.stop() }}>おわる</Button>
  const tab = (at: number) => cx('hit flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-card border-2 px-0.5 py-1 text-[14px] font-bold leading-none transition-colors', pick === at ? 'border-green-600 bg-oat-100' : 'border-line bg-paper')
  return (
    <>
      <div ref={box} role="group" aria-label={ROLLS_NAME} data-testid="rolls-panel" data-step={step} data-course={[course.ball, ...course.rows].join('/')}
        className={cx('pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur', SIDE_PANEL)}>
        {step === 'done' && run ? <DoneCard run={run} /> : (
          <div className="flex items-start gap-3">
            <div role="status" className="min-w-0 flex-1">
              <Soft as="p" className="text-[16px] font-bold leading-snug">{line}</Soft>
              <Soft as="p" className={cx('mt-0.5 text-[14px] leading-snug text-muted', step === 'make' && LOW_HIDE)}>{sub}</Soft>
            </div>
            {stop}
          </div>
        )}
        {step === 'make' && (
          <>
            <div role="group" aria-label="えらぶところ" className="mt-2 grid grid-cols-6 gap-1">
              <button type="button" aria-pressed={pick === -1} aria-label={`玉、${ballById(course.ball).name}`} data-testid="rolls-tab-ball" onClick={() => rolls.choose(-1)} className={tab(-1)}>
                <BallArt id={course.ball} className="size-4" /><span>玉</span>
              </button>
              {course.rows.map((id, i) => (
                <button key={i} type="button" aria-pressed={pick === i} aria-label={`上から ${i + 1} だん目、${pieceById(id).name}`} data-testid={`rolls-tab-${i}`} onClick={() => rolls.choose(i)} className={tab(i)}>
                  <PieceArt id={id} className={cx('h-4 w-full', i % 2 === 1 && '-scale-x-100')} /><span>{i + 1}</span>
                </button>
              ))}
            </div>
            {pick < 0 ? (
              <div role="group" aria-label="玉" className="mt-2 grid min-h-[116px] auto-rows-fr grid-cols-3 gap-1.5 [@media(max-height:640px)]:min-h-[98px]">
                {BALLS.map((b) => (
                  <button key={b.id} type="button" aria-pressed={course.ball === b.id} data-testid={`rolls-ball-${b.id}`} onClick={() => rolls.setBall(b.id)} className={cx(CELL, course.ball === b.id ? 'border-green-600 bg-oat-100' : 'border-line bg-paper')}>
                    <BallArt id={b.id} className="size-6 [@media(max-height:640px)]:size-5" />
                    <span className="mt-0.5 whitespace-nowrap text-[12px] font-bold leading-tight">{b.name}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div role="group" aria-label={`上から ${pick + 1} だん目のしかけ`} className="mt-2 grid min-h-[116px] auto-rows-fr grid-cols-4 gap-1.5 [@media(max-height:640px)]:min-h-[98px]">
                {PIECES.map((p) => {
                  const mine = course.rows[pick] === p.id
                  return (
                    <button key={p.id} type="button" aria-pressed={mine} data-testid={`rolls-piece-${p.id}`} onClick={() => rolls.setPiece(p.id)} className={cx(CELL, mine ? 'border-green-600 bg-oat-100' : 'border-line bg-paper')}>
                      <PieceArt id={p.id} className="h-7 w-full [@media(max-height:640px)]:h-5" />
                      <span className="mt-0.5 whitespace-nowrap text-[12px] font-bold leading-tight">{p.name}</span>
                    </button>
                  )
                })}
              </div>
            )}
            <div className="mt-2.5 flex items-center gap-2">
              <Button variant="secondary" className={ROW} data-testid="rolls-surprise" onClick={rolls.surprise}>おまかせ</Button>
              <Button className={cx('flex-1', ROW)} icon={<IconRoll size={18} />} data-next data-testid="rolls-go" onClick={rolls.go}>ころがす！</Button>
            </div>
          </>
        )}
        {step === 'roll' && run && (
          <Button className={cx('mt-2.5 w-full', ROW)} data-next data-testid="rolls-more" disabled={run.balls >= MAX_BALLS} onClick={rolls.more}>もう 1 こ<span className="ml-1.5 font-normal" data-testid="rolls-balls">（いま {run.balls} こ）</span></Button>
        )}
        {step === 'done' && (
          <>
            <div className="mt-2.5 flex items-center gap-2">
              <Button variant="secondary" className={cx('flex-1', ROW)} data-testid="rolls-reroll" onClick={rolls.go}>もう 1 回</Button>
              <Button className={cx('flex-1', ROW)} data-next data-testid="rolls-again" onClick={rolls.again}>ならべかえる</Button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              {stop}
              <Button variant="secondary" className={cx('flex-1', ROW)} icon={<IconBook size={18} className={NO_ICON} />} data-testid="rolls-book-open" onClick={() => { click(); setBookOpen(true) }}>図かん</Button>
            </div>
          </>
        )}
      </div>
      <RollsBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={rolls.book} />
    </>
  )
}

/** できあがりのカード: コースの名前・もらった貝がら・玉の数・LaRa のひとこと */
function DoneCard({ run }: { run: Rolling }) {
  const reduced = useReducedMotion()
  const { secret, isNew, shells, row, course, balls, remark } = run, name = courseName(row.c)
  return (
    <div role="status" aria-label={`${name}、ゴール！`} data-testid="rolls-done" data-secret={secret?.id}>
      <p>
        {secret ? <span className={BADGE}>{isNew ? 'ひみつのコース、見つけた！' : 'ひみつのコース'}</span> : <span className="text-[14px] font-bold text-muted">{balls > 1 ? `${balls} こ、ぜんぶゴール！` : 'ゴール！'}</span>}
      </p>
      <div className="mt-1 flex items-center gap-2.5">
        <motion.div className="shrink-0" initial={reduced ? false : { scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }}><CourseArt course={course} className="h-14 [@media(max-height:640px)]:h-11" /></motion.div>
        <p className="font-display min-w-0 flex-1 text-[20px] font-bold leading-tight" data-testid="rolls-done-name"><Soft>{name}</Soft></p>
        {shells > 0 && <span className="flex shrink-0 items-center gap-1 text-[14px] font-bold text-muted" data-testid="rolls-shells"><IconShell size={16} aria-hidden />貝がら +{shells}</span>}
      </div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(remark.key, remark.line)}」</p>
    </div>
  )
}
