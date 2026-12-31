import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { IconBook, IconImage, IconShell, IconTurnBack } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { saveFile } from '@/lib/saveFile'
import { DrinkArt, LatteArt, ModeArt, StampArt, ToolArt } from './LatteArt'
import { LatteBookSheet } from './LatteBookSheet'
import { latteFileName, makeLatteCard } from './latteCard'
import { DRINKS, MODES, SAUCES, STAMPS, WHATS, latteName } from './latte'
import { itemLine } from './shop3d/laraVoice'
import { SIDE_PANEL } from './sidePanel'
import { sound } from './sound'
import { useKeyNext } from './useKeyNext'
import { ASK, type LattePlay, type Served } from './useLatte'

export const LATTE_NAME = 'お絵かきラテ'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900 [@media(max-width:359px)]:px-2 [@media(max-width:359px)]:tracking-[-0.06em]'
/** 幅 320 でも、横向きの右のパネル（幅 320）でも、ボタンの字が折れないように */
const ROW = '[@media(max-width:359px)]:px-2 [@media(min-width:360px)_and_(max-width:429px)]:px-2.5 [@media(max-height:559px)_and_(min-width:600px)]:px-3', NO_ICON = '[@media(max-width:359px)]:hidden [@media(max-height:559px)_and_(min-width:600px)]:hidden'
/** 低い画面では、カップが見えるように、はぶく */
const LOW_HIDE = '[@media(max-height:640px)]:hidden'
const CELL = 'hit flex min-h-11 flex-col items-center justify-center rounded-card border-2 px-0.5 py-1 text-[12px] font-bold leading-tight transition-colors'
const pickedCell = (on: boolean) => cx(CELL, on ? 'border-green-600 bg-oat-100' : 'border-line bg-paper')
/** 矢印キーで 1 回に動く長さ（カップのまん中からふちまでが 1） */
const STEP = 0.07
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }

/** LaRa が言うこと: 大きい字と、その下の小さい字 */
function words({ step, tool, full, served }: LattePlay): [string, string] {
  if (step === 'drink') return ['なにを、のむ〜？', 'えらぶと、カップにそそぐよ']
  if (step === 'ask') return served?.asleep ? ['これは、なんの絵？', 'LaRa は、ねているよ'] : [itemLine(ASK.key, ASK.line), 'LaRa に、おしえてあげてね']
  if (full) return ['ソースが、なくなっちゃった〜', '「もどす」か、「できあがり！」だよ']
  return tool.k === 'pull' ? ['ソースを、なぞってね', '線が、つ〜っとのびるよ'] : tool.k === 'stamp' ? ['ちょんと、さわってね', 'カップに、こなの絵がつくよ'] : ['ゆびで、かいてね', 'カップに、なにをかいてもいいよ〜']
}

/**
 * お絵かきラテの間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉。
 * のみものをえらぶ → 3D のカップに、指でかく（道具と色は、ここ）→「これ、な〜に？」→ できあがり
 */
export function LattePanel({ latte }: { latte: LattePlay }) {
  const [bookOpen, setBookOpen] = useState(false)
  const { on, step, tool, served, pen } = latte
  const box = useKeyNext(on, step)
  if (!on) return null
  const [line, sub] = words(latte)
  const click = () => sound.play({ kind: 'click' })
  const stop = <Button variant="secondary" size={step === 'done' ? 'md' : 'sm'} className={cx('shrink-0', step === 'done' && 'flex-1', step === 'done' && ROW)} onClick={() => { click(); latte.stop() }}>おわる</Button>
  const color = SAUCES[tool.c].color
  return (
    <>
      <div ref={box} role="group" aria-label={LATTE_NAME} data-testid="latte-panel" data-step={step} data-ops={latte.latte.ops.length}
        className={cx('pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur', SIDE_PANEL)}>
        {step === 'done' && served ? <DoneCard served={served} /> : (
          <div className="flex items-start gap-3">
            <div role="status" className="min-w-0 flex-1">
              <Soft as="p" className="text-[16px] font-bold leading-snug">{line}</Soft>
              <Soft as="p" className={cx('mt-0.5 text-[14px] leading-snug text-muted', step === 'draw' && LOW_HIDE)}>{sub}</Soft>
            </div>
            {stop}
          </div>
        )}
        {step === 'drink' && (
          <div role="group" aria-label="のみもの" className="mt-2.5 grid grid-cols-5 gap-1.5">
            {DRINKS.map((d, i) => (
              <button key={d.id} type="button" data-next={i === 0 || undefined} data-testid={`latte-drink-${d.id}`} onClick={() => latte.pickDrink(d.id)} className={cx(CELL, 'border-line bg-paper py-2')}>
                <DrinkArt id={d.id} className="h-9 w-full" /><span className="mt-1 whitespace-nowrap [@media(max-width:359px)]:tracking-[-0.06em]">{d.short}</span>
              </button>
            ))}
          </div>
        )}
        {step === 'draw' && (
          <>
            {/* 指では、3D のカップにかく。これは、キーボードでかく人のため（選んだときだけ見える） */}
            <button type="button" data-next data-testid="latte-keys" aria-pressed={pen}
              className="key-only mt-2 min-h-11 w-full rounded-card border-2 border-green-600 bg-oat-100 px-2 py-1.5 text-[14px] font-bold"
              onFocus={() => latte.keys(true)} onBlur={() => latte.keys(false)}
              onKeyDown={(e) => {
                const go = ARROWS[e.key]
                if (go) { e.preventDefault(); latte.steer(...go) } else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); latte.penKey() }
              }}>{pen ? '矢印でかく・スペースでとめる' : '矢印でうごかす・スペースでかく'}</button>
            <div className="mt-2 grid grid-cols-4 gap-1.5 [@media(max-height:640px)]:mt-1.5">
              <button type="button" aria-pressed={tool.k === 'line'} data-testid="latte-tool-line" onClick={() => latte.setTool({ k: 'line' })} className={pickedCell(tool.k === 'line')}><ToolArt k="line" color={color} className="h-5" />ソース</button>
              <button type="button" aria-pressed={tool.k === 'pull'} data-testid="latte-tool-pull" onClick={() => latte.setTool({ k: 'pull' })} className={pickedCell(tool.k === 'pull')}><ToolArt k="pull" color={color} className="h-5" />のばす</button>
              <button type="button" aria-pressed={tool.k === 'stamp'} data-testid="latte-tool-stamp" onClick={() => latte.setTool({ k: 'stamp' })} className={pickedCell(tool.k === 'stamp')}><ToolArt k="stamp" color={STAMPS[tool.s].color} className="h-5" />こな</button>
              <button type="button" data-testid="latte-mode" data-mode={tool.m} onClick={latte.turnMode} className={cx(CELL, tool.m ? 'border-mustard-500 bg-oat-100' : 'border-line bg-paper')}><ModeArt m={tool.m} className="h-5" />{MODES[tool.m].name}</button>
            </div>
            <div className="mt-1.5 min-h-12">
              {tool.k === 'line' && (
                <div role="group" aria-label="ソース" className="grid grid-cols-6 gap-1">
                  {SAUCES.map((s, i) => (
                    <button key={s.id} type="button" aria-pressed={tool.c === i} data-testid={`latte-sauce-${s.id}`} onClick={() => latte.setTool({ c: i })} className={cx(pickedCell(tool.c === i), '[@media(max-width:359px)]:tracking-[-0.08em]')}>
                      <span className="size-5 rounded-full border border-espresso-900/25" style={{ background: s.color }} /><span className="mt-0.5 whitespace-nowrap">{s.name}</span>
                    </button>
                  ))}
                </div>
              )}
              {tool.k === 'stamp' && (
                <div role="group" aria-label="こなの形" className="grid grid-cols-6 gap-1">
                  {STAMPS.map((s, i) => (
                    <button key={s.id} type="button" aria-pressed={tool.s === i} data-testid={`latte-stamp-${s.id}`} onClick={() => latte.setTool({ s: i })} className={cx(pickedCell(tool.s === i), '[@media(max-width:359px)]:tracking-[-0.08em]')}>
                      <StampArt i={i} className="h-5" /><span className="mt-0.5 whitespace-nowrap">{s.name}</span>
                    </button>
                  ))}
                </div>
              )}
              {tool.k === 'pull' && <p className="flex min-h-12 items-center justify-center text-[14px] text-muted"><Soft>まん中から、外へ。外から、まん中へ</Soft></p>}
            </div>
            <div className="mt-2 flex items-center gap-2 [@media(max-height:640px)]:mt-1.5 [@media(max-width:359px)]:gap-1.5">
              <Button variant="secondary" className={cx('shrink-0', ROW)} icon={<IconTurnBack size={16} className={NO_ICON} />} data-testid="latte-undo" onClick={latte.undo}>もどす</Button>
              <Button variant="secondary" className={cx('shrink-0', ROW)} data-testid="latte-surprise" onClick={latte.surprise}>おまかせ</Button>
              <Button className={cx('flex-1 whitespace-nowrap', ROW)} data-testid="latte-done" onClick={latte.done}>できあがり！</Button>
            </div>
          </>
        )}
        {step === 'ask' && (
          <div role="group" aria-label={line} className="mt-2.5 grid grid-cols-4 gap-1.5">
            {WHATS.map((w, i) => (
              <button key={w.id} type="button" data-next={i === 0 || undefined} data-testid={`latte-what-${w.id}`} onClick={() => latte.answer(w)} className="hit min-h-11 whitespace-nowrap rounded-card border-2 border-line bg-paper px-0.5 text-[14px] font-bold [@media(max-width:359px)]:tracking-[-0.04em]">{w.name}</button>
            ))}
          </div>
        )}
        {step === 'done' && served && (
          <>
            <div className="mt-2.5 flex items-center gap-2">
              <SaveButton served={served} />
              <Button className={cx('flex-1 whitespace-nowrap', ROW)} data-next data-testid="latte-again" onClick={latte.again}>もう 1 ぱい</Button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              {stop}
              <Button variant="secondary" className={cx('flex-1', ROW)} icon={<IconBook size={18} className={NO_ICON} />} data-testid="latte-book-open" onClick={() => { click(); setBookOpen(true) }}>図かん</Button>
            </div>
          </>
        )}
      </div>
      <LatteBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={latte.book} />
    </>
  )
}

/** 「絵をのこす」: 画像にして、スマホに残す */
export function SaveButton({ served, wide }: { served: Pick<Served, 'row' | 'latte'>; wide?: boolean }) {
  const [state, setState] = useState<'' | 'busy' | 'saved' | 'error'>('')
  const save = async () => {
    if (state === 'busy') return
    sound.play({ kind: 'click' }); setState('busy')
    try {
      const { row, latte } = served, how = await saveFile(await makeLatteCard(latte, latteName(row), row.day), latteFileName(row.day))
      setState(how === 'cancel' ? '' : 'saved')
    } catch { setState('error') }
  }
  return (
    <Button variant="secondary" className={cx(wide ? 'w-full' : 'flex-1', 'whitespace-nowrap', ROW)} icon={<IconImage size={18} className={NO_ICON} />} data-testid="latte-save" onClick={() => void save()}>
      <span role="status">{state === 'saved' ? 'のこしたよ' : state === 'error' ? 'もう一度' : '絵をのこす'}</span>
    </Button>
  )
}

/** できあがりのカード: 絵・名前・もらった貝がら・LaRa の返事 */
function DoneCard({ served }: { served: Served }) {
  const reduced = useReducedMotion()
  const { secret, isNew, shells, row, latte, remark } = served, name = latteName(row)
  return (
    <div role="status" aria-label={`${name}、できあがり！`} data-testid="latte-served" data-secret={secret?.id} data-what={row.w}>
      <p>{secret ? <span className={BADGE}>{isNew ? '見つけた！' : ''}{secret.name}</span> : <span className="text-[14px] font-bold text-muted">できあがり！</span>}</p>
      <div className="mt-1 flex items-center gap-2.5">
        <motion.div className="shrink-0" initial={reduced ? false : { scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }}><LatteArt latte={latte} className="size-14 [@media(max-height:640px)]:size-11" /></motion.div>
        <p className="font-display min-w-0 flex-1 text-[20px] font-bold leading-tight" data-testid="latte-name"><Soft>{name}</Soft></p>
        {shells > 0 && <span className="flex shrink-0 items-center gap-1 text-[14px] font-bold text-muted" data-testid="latte-shells"><IconShell size={16} aria-hidden />貝がら +{shells}</span>}
      </div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(remark.key, remark.line)}」</p>
    </div>
  )
}
