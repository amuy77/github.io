import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { IconBook, IconCheck, IconMusic, IconShell } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { TunesArt } from './TunesArt'
import { TunesBookSheet } from './TunesBookSheet'
import { DANCES, MAX, SPEEDS, TONES, isNote, sayScore, tuneName, type Finished } from './tunes'
import { usePlayhead } from './usePlayhead'
import { itemLine } from './shop3d/laraVoice'
import { SIDE_PANEL } from './sidePanel'
import { sound } from './sound'
import type { TunesPlay } from './useTunes'

export const TUNES_NAME = '貝がらの音あそび'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900 [@media(max-width:359px)]:px-2 [@media(max-width:359px)]:tracking-[-0.06em]'
/** 幅 320 でも、横向きの右のパネル（幅 320）でも、ボタンが 3 つならぶように */
const ROW = '[@media(max-width:359px)]:px-2 [@media(max-height:559px)_and_(min-width:600px)]:px-3', NO_ICON = '[@media(max-width:359px)]:hidden [@media(max-height:559px)_and_(min-width:600px)]:hidden'
/** 低い画面では、LaRa が見えるように、はぶく */
const LOW_HIDE = '[@media(max-height:640px)]:hidden'
/** えらぶところの、ひとつ（おどり・はやさ） */
const PICK = 'hit min-h-11 rounded-card border px-1 text-[16px] font-bold leading-tight transition-colors'

/** LaRa が言うこと: 大きい字と、その下の小さい字 */
function words({ step, full, score }: TunesPlay): [string, string] {
  if (step === 'cheer') return ['じゃ〜ん！', 'いい歌、できたねぇ']
  if (step === 'dance') return ['どのおどりにする〜？', 'えらぶたびに、歌がかわるよ']
  if (full) return ['もう、いっぱい〜', '「おどって！」をおしてね']
  if (!score) return ['貝がら、たたいてみよ〜', '右にいくほど、高い音だよ']
  return ['いいねぇ。もっと〜', score.length < MAX ? `あと ${MAX - score.length} こ、ならべられるよ` : 'ぜんぶ、ならんだよ']
}

/**
 * 音あそびの間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉。
 * 貝は、上の 3D の台でたたく。→ おどりと、はやさをえらぶ → できた！
 */
export function TunesPanel({ tunes }: { tunes: TunesPlay }) {
  const [bookOpen, setBookOpen] = useState(false)
  const { on, step, score, style, done } = tunes, { at, start, stop: rest } = usePlayhead()
  // キーボードで選んでいるとき（かくれたボタンで開いたときも）は、ボタンが入れかわっても、つづきを押せるところへ。指のときは動かさない
  const keys = useRef(false), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const down = (e: Event) => { keys.current = e.type === 'keydown' && !(e.target instanceof Element && e.target.closest('input, textarea')) }
    document.addEventListener('keydown', down, true); document.addEventListener('pointerdown', down, true)
    return () => { document.removeEventListener('keydown', down, true); document.removeEventListener('pointerdown', down, true) }
  }, [])
  useEffect(() => { if (on && keys.current) box.current?.querySelector<HTMLElement>('[data-next]')?.focus() }, [on, step])
  // 歌の絵も、鳴っているところを光らせる: おどってもらう・えらびなおす・もういちど、のたびに（played が変わる）
  const { played } = tunes
  useEffect(() => { if (played) start(played) }, [played, start])
  useEffect(() => { if (!on || step === 'make' || step === 'cheer') rest() }, [on, step, rest])
  if (!on) return null
  const [line, sub] = words(tunes), any = [...score].some(isNote)
  const click = () => sound.play({ kind: 'click' })
  const stop = <Button variant="secondary" size={done ? 'md' : 'sm'} className={cx('shrink-0', done && 'flex-1', done && ROW)} onClick={() => { click(); tunes.stop() }}>おわる</Button>
  return (
    <>
      <div ref={box} role="group" aria-label={TUNES_NAME} data-testid="tunes-panel" data-step={step} data-score={score} data-at={at}
        className={cx('pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur', SIDE_PANEL)}>
        {step === 'done' && done ? <DoneCard done={done} at={at} /> : (
          <div className="flex items-start gap-3">
            <div role="status" className="min-w-0 flex-1">
              <Soft as="p" className="text-[16px] font-bold leading-snug">{line}</Soft>
              <Soft as="p" className={cx('mt-0.5 text-[14px] leading-snug text-muted', step === 'dance' && LOW_HIDE)}>{sub}</Soft>
            </div>
            {step !== 'cheer' && stop}
          </div>
        )}
        {step !== 'done' && <TunesArt score={score} room={MAX} at={at} className={cx('mt-2 h-auto', step === 'dance' && LOW_HIDE)} />}
        {/* 見えないけれど、キーボードと読み上げでは押せる（貝は、指でしかさわれないので） */}
        {step === 'make' && (
          <div role="group" aria-label="貝がら" className="flex flex-wrap gap-2">
            {TONES.map((name, i) => (
              <Button key={i} size="sm" variant="secondary" className="key-only mt-2" data-next={i ? undefined : ''} data-testid={`tunes-kai-${i}`} onClick={() => tunes.tap(i)}>{i === 7 ? '高いド' : name}</Button>
            ))}
          </div>
        )}
        {step === 'make' && (
          <div className="mt-2.5 flex items-center gap-2 [@media(max-width:359px)]:gap-1.5">
            <Button variant="secondary" className={ROW} disabled={!tunes.canUndo} data-testid="tunes-undo" onClick={tunes.undo}>もどす</Button>
            {score.length >= MAX
              ? <Button variant="secondary" className={ROW} data-testid="tunes-clear" onClick={tunes.clear}>はじめから</Button>
              : <Button variant="secondary" className={ROW} disabled={!score} data-testid="tunes-rest" onClick={tunes.rest}>やすみ</Button>}
            <Button className={cx('flex-1', ROW)} icon={<IconMusic size={18} className={NO_ICON} />} disabled={!any} data-testid="tunes-dance" onClick={tunes.dance}>おどって！</Button>
          </div>
        )}
        {step === 'dance' && (
          <>
            <div role="group" aria-label="おどり" className="mt-2 grid grid-cols-2 gap-2">
              {DANCES.map((d, i) => (
                <button key={d.id} type="button" aria-pressed={style.d === d.id} data-next={i ? undefined : ''} data-testid={`tunes-dance-${d.id}`} onClick={() => tunes.choose({ d: d.id })}
                  className={cx(PICK, style.d === d.id ? 'border-green-600 bg-green-600 text-white' : 'border-line bg-paper')}>{d.name}</button>
              ))}
            </div>
            <div role="group" aria-label="はやさ" className="mt-2 grid grid-cols-3 gap-2">
              {SPEEDS.map((s, v) => (
                <button key={v} type="button" aria-pressed={style.v === v} data-testid={`tunes-speed-${v}`} onClick={() => tunes.choose({ v })}
                  className={cx(PICK, style.v === v ? 'border-green-600 bg-green-600 text-white' : 'border-line bg-paper')}>{s.name}</button>
              ))}
            </div>
            <div className="mt-2.5 flex items-center gap-2 [@media(max-width:359px)]:gap-1.5">
              <Button variant="secondary" className={ROW} data-testid="tunes-back" onClick={tunes.back}>音をたす</Button>
              <Button variant="secondary" className={ROW} data-testid="tunes-replay" onClick={tunes.replay}>もう 1 回</Button>
              <Button className={cx('flex-1', ROW)} icon={<IconCheck size={18} className={NO_ICON} />} data-testid="tunes-ready" onClick={tunes.finish}>できた！</Button>
            </div>
          </>
        )}
        {step === 'done' && done && (
          <>
            <div className="mt-2.5 flex items-center gap-2">
              <Button variant="secondary" className={cx('flex-1', ROW)} data-testid="tunes-replay" onClick={tunes.replay}>もう 1 回</Button>
              <Button className={cx('flex-1', ROW)} data-next data-testid="tunes-again" onClick={tunes.again}>もうひとつ</Button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              {stop}
              <Button variant="secondary" className={cx('flex-1', ROW)} icon={<IconBook size={18} className={NO_ICON} />} data-testid="tunes-book-open" onClick={() => { click(); setBookOpen(true) }}>図かん</Button>
            </div>
          </>
        )}
        {step === 'make' && <p className="sr-only" role="status">{score ? `いま: ${sayScore(score)}` : ''}</p>}
      </div>
      <TunesBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={tunes.book} />
    </>
  )
}

/** できあがりのカード: 名前・もらった貝がら・歌の絵・LaRa のひとこと */
function DoneCard({ done, at }: { done: Finished; at: number }) {
  const reduced = useReducedMotion()
  const { secret, isNew, shells, row, remark } = done, name = tuneName(row)
  return (
    <div role="status" aria-label={`${name}ができた`} data-testid="tunes-done" data-secret={secret?.id}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {secret ? <span className={BADGE}>{isNew ? 'ひみつの歌、見つけた！' : 'ひみつの歌'}</span> : <span className="text-[14px] font-bold text-muted">できたよ！</span>}
        {shells > 0 && <span className="flex items-center gap-1 text-[14px] font-bold text-muted" data-testid="tunes-shells"><IconShell size={16} aria-hidden />貝がら +{shells}</span>}
      </p>
      <p className="font-display mt-1 text-[20px] font-bold leading-tight" data-testid="tunes-done-name"><Soft>{name}</Soft></p>
      <motion.div className="mt-2" initial={reduced ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 18 }}>
        <TunesArt score={row.s} at={at} wide={12} className="h-auto [@media(max-height:640px)]:h-14" />
      </motion.div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(remark.key, remark.line)}」</p>
    </div>
  )
}
