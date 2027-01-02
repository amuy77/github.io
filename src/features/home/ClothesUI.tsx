import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { IconBook, IconImage, IconShell, IconTurnBack } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { saveFile } from '@/lib/saveFile'
import { ClothesArt, ColorArt, CrayonArt, PrintArt } from './ClothesArt'
import { ClothesBookSheet } from './ClothesBookSheet'
import { clothesFileName, makeClothesCard } from './clothesCard'
import { ASK, COLORS, CUTS, PAINTS, PRINTS, WHERES, clothesName, startWith } from './clothes'
import { MODES, STAMPS } from './latte'
import { ModeArt, StampArt, ToolArt } from './LatteArt'
import { itemLine } from './shop3d/laraVoice'
import { SIDE_PANEL } from './sidePanel'
import { sound } from './sound'
import { useKeyNext } from './useKeyNext'
import type { ClothesPlay, Made } from './useClothes'

export const CLOTHES_NAME = 'おようふくづくり'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900 [@media(max-width:359px)]:px-2 [@media(max-width:359px)]:tracking-[-0.06em]'
/** 幅 320 でも、横向きの右のパネル（幅 320）でも、ボタンの字が折れないように */
const ROW = '[@media(max-width:359px)]:px-2 [@media(min-width:360px)_and_(max-width:429px)]:px-2.5 [@media(max-height:559px)_and_(min-width:600px)]:px-3', NO_ICON = '[@media(max-width:359px)]:hidden [@media(max-height:559px)_and_(min-width:600px)]:hidden'
/** 低い画面では、ふくが見えるように、はぶく */
const LOW_HIDE = '[@media(max-height:640px)]:hidden'
const CELL = 'hit flex min-h-11 flex-col items-center justify-center rounded-card border-2 px-0.5 py-1 text-[12px] font-bold leading-tight transition-colors'
const TIGHT = '[@media(max-width:359px)]:tracking-[-0.08em] [@media(max-height:559px)_and_(min-width:600px)]:tracking-[-0.08em]'
const pickedCell = (on: boolean) => cx(CELL, on ? 'border-green-600 bg-oat-100' : 'border-line bg-paper')
/** 矢印キーで 1 回に動く長さ（かくところのまん中からはしまでが 1） */
const STEP = 0.07
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }

/** LaRa が言うこと: 大きい字と、その下の小さい字 */
function words({ step, tool, full, made }: ClothesPlay): [string, string] {
  if (step === 'cut') return ['どんなふくを、つくる〜？', 'えらぶと、ロープにかかるよ']
  if (step === 'cloth') return ['ぬのを、えらんでね', '色と、もようを、くみあわせてね']
  if (step === 'go') return made?.asleep ? ['どこに、きていくふく？', 'いまは、ねているよ。おきたら、きるね'] : [itemLine(ASK.key, ASK.line), 'ふくの名前になるよ']
  if (full) return ['もう、かくところがない〜', '「もどす」か、「できあがり！」だよ']
  return tool.k === 'stamp' ? ['ちょんと、さわってね', 'ふくに、ワッペンがつくよ'] : ['ゆびで、かいてね', 'ふくに、なにをかいてもいいよ〜']
}

/**
 * おようふくづくりの間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉。
 * 形をえらぶ → ぬのをえらぶ → 3D の大きなふくに、指でかく（道具と色は、ここ）→「どこに、きていく〜？」→ できあがり
 */
export function ClothesPanel({ clothes: play }: { clothes: ClothesPlay }) {
  const [bookOpen, setBookOpen] = useState(false)
  const { on, step, clothes, tool, made, pen } = play
  const box = useKeyNext(on, step)
  if (!on) return null
  const [line, sub] = words(play)
  const click = () => sound.play({ kind: 'click' })
  const stop = <Button variant="secondary" size={step === 'done' ? 'md' : 'sm'} className={cx('shrink-0', step === 'done' && 'flex-1', step === 'done' && ROW)} onClick={() => { click(); play.stop() }}>おわる</Button>
  return (
    <>
      <div ref={box} role="group" aria-label={CLOTHES_NAME} data-testid="clothes-panel" data-step={step} data-ops={clothes.ops.length}
        className={cx('pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur', SIDE_PANEL)}>
        {step === 'done' && made ? <DoneCard made={made} /> : (
          <div className="flex items-start gap-3">
            <div role="status" className="min-w-0 flex-1">
              <Soft as="p" className="text-[16px] font-bold leading-snug">{line}</Soft>
              <Soft as="p" className={cx('mt-0.5 text-[14px] leading-snug text-muted', (step === 'draw' || step === 'cloth') && LOW_HIDE)}>{sub}</Soft>
            </div>
            {stop}
          </div>
        )}
        {step === 'cut' && (
          <div role="group" aria-label="ふくの形" className="mt-2.5 grid grid-cols-4 gap-1.5">
            {CUTS.map((c, i) => (
              <button key={c.id} type="button" data-next={i === 0 || undefined} data-testid={`clothes-cut-${c.id}`} onClick={() => play.pickCut(i)} className={cx(CELL, 'border-line bg-paper py-2')}>
                <ClothesArt clothes={play.fresh ? startWith(i) : { ...clothes, cut: i }} className="w-full max-w-24" /><span className={cx('mt-1 whitespace-nowrap', TIGHT)}>{c.name}</span>
              </button>
            ))}
          </div>
        )}
        {step === 'cloth' && (
          <>
            <div role="group" aria-label="ぬのの色" className="mt-2.5 grid grid-cols-6 gap-1 [@media(max-height:640px)]:mt-1.5">
              {COLORS.map((c, i) => (
                <button key={c.id} type="button" aria-pressed={clothes.color === i} data-testid={`clothes-color-${c.id}`} onClick={() => play.pickCloth({ color: i })} className={cx(pickedCell(clothes.color === i), TIGHT)}>
                  <ColorArt i={i} className="size-5" /><span className="mt-0.5 whitespace-nowrap">{c.name}</span>
                </button>
              ))}
            </div>
            <div role="group" aria-label="もよう" className="mt-1.5 grid grid-cols-6 gap-1">
              {PRINTS.map((p, i) => (
                <button key={p.id} type="button" aria-pressed={clothes.print === i} data-testid={`clothes-print-${p.id}`} onClick={() => play.pickCloth({ print: i })} className={cx(pickedCell(clothes.print === i), TIGHT)}>
                  <PrintArt color={clothes.color} i={i} className="h-6 w-9 max-w-full" /><span className="mt-0.5 whitespace-nowrap">{p.name}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2 [@media(max-height:640px)]:mt-1.5">
              <Button variant="secondary" className={cx('shrink-0', ROW)} icon={<IconTurnBack size={16} className={NO_ICON} />} data-testid="clothes-back" onClick={play.undo}>形へもどる</Button>
              <Button className={cx('flex-1 whitespace-nowrap', ROW)} data-next data-testid="clothes-next" onClick={play.next}>絵をかく</Button>
            </div>
          </>
        )}
        {step === 'draw' && (
          <>
            {/* 指では、3D のふくにかく。これは、キーボードでかく人のため（選んだときだけ見える） */}
            <button type="button" data-next data-testid="clothes-keys" aria-pressed={pen}
              className="key-only mt-2 min-h-11 w-full rounded-card border-2 border-green-600 bg-oat-100 px-2 py-1.5 text-[14px] font-bold"
              onFocus={() => play.keys(true)} onBlur={() => play.keys(false)}
              onKeyDown={(e) => {
                const go = ARROWS[e.key]
                if (go) { e.preventDefault(); play.steer(...go) } else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); play.penKey() }
              }}>{pen ? '矢印でかく・スペースでとめる' : '矢印でうごかす・スペースでかく'}</button>
            <div className="mt-2 grid grid-cols-3 gap-1.5 [@media(max-height:640px)]:mt-1.5">
              <button type="button" aria-pressed={tool.k === 'line'} data-testid="clothes-tool-line" onClick={() => play.setTool({ k: 'line' })} className={pickedCell(tool.k === 'line')}><CrayonArt c={tool.c} className="h-5" />クレヨン</button>
              <button type="button" aria-pressed={tool.k === 'stamp'} data-testid="clothes-tool-stamp" onClick={() => play.setTool({ k: 'stamp' })} className={pickedCell(tool.k === 'stamp')}><ToolArt k="stamp" color={STAMPS[tool.s].color} className="h-5" />ワッペン</button>
              <button type="button" data-testid="clothes-mode" data-mode={tool.m} onClick={play.turnMode} className={cx(CELL, tool.m ? 'border-mustard-500 bg-oat-100' : 'border-line bg-paper')}><ModeArt m={tool.m} className="h-5" />{MODES[tool.m].name}</button>
            </div>
            <div className="mt-1.5">
              {tool.k === 'stamp' ? (
                <div role="group" aria-label="ワッペンの形" className="grid grid-cols-6 gap-1">
                  {STAMPS.map((s, i) => (
                    <button key={s.id} type="button" aria-pressed={tool.s === i} data-testid={`clothes-stamp-${s.id}`} onClick={() => play.setTool({ s: i })} className={cx(pickedCell(tool.s === i), TIGHT)}>
                      <StampArt i={i} className="h-5" /><span className="mt-0.5 whitespace-nowrap">{s.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div role="group" aria-label="クレヨンの色" className="grid grid-cols-6 gap-1">
                  {PAINTS.map((s, i) => (
                    <button key={s.id} type="button" aria-pressed={tool.c === i} data-testid={`clothes-paint-${s.id}`} onClick={() => play.setTool({ c: i })} className={cx(pickedCell(tool.c === i), TIGHT)}>
                      <span className="size-5 rounded-full border border-espresso-900/25" style={{ background: s.color }} /><span className="mt-0.5 whitespace-nowrap">{s.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-2 flex items-center gap-2 [@media(max-height:640px)]:mt-1.5 [@media(max-width:359px)]:gap-1.5">
              <Button variant="secondary" className={cx('shrink-0', ROW)} icon={<IconTurnBack size={16} className={NO_ICON} />} data-testid="clothes-undo" onClick={play.undo}>もどす</Button>
              <Button variant="secondary" className={cx('shrink-0', ROW)} data-testid="clothes-surprise" onClick={play.surprise}>おまかせ</Button>
              <Button className={cx('flex-1 whitespace-nowrap', ROW)} data-testid="clothes-done" onClick={play.done}>できあがり！</Button>
            </div>
          </>
        )}
        {step === 'go' && (
          <div role="group" aria-label={line} className="mt-2.5 grid grid-cols-3 gap-1.5">
            {WHERES.map((w, i) => (
              <button key={w.id} type="button" data-next={i === 0 || undefined} data-testid={`clothes-where-${w.id}`} onClick={() => play.answer(w)} className="hit min-h-11 whitespace-nowrap rounded-card border-2 border-line bg-paper px-0.5 text-[14px] font-bold">{w.name}</button>
            ))}
          </div>
        )}
        {step === 'done' && made && (
          <>
            <div className="mt-2.5 flex items-center gap-2">
              <ClothesSave made={made} />
              <Button className={cx('flex-1 whitespace-nowrap', ROW)} data-next data-testid="clothes-again" onClick={play.again}>もう 1 まい</Button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              {stop}
              <Button variant="secondary" className={cx('flex-1', ROW)} icon={<IconBook size={18} className={NO_ICON} />} data-testid="clothes-book-open" onClick={() => { click(); setBookOpen(true) }}>図かん</Button>
            </div>
          </>
        )}
      </div>
      <ClothesBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={play.book} storeKey={play.storeKey} day={play.day} own={play.own} />
    </>
  )
}

/** 「絵をのこす」: 画像にして、スマホに残す */
export function ClothesSave({ made, wide }: { made: Pick<Made, 'row' | 'clothes'>; wide?: boolean }) {
  const [state, setState] = useState<'' | 'busy' | 'saved' | 'error'>('')
  const save = async () => {
    if (state === 'busy') return
    sound.play({ kind: 'click' }); setState('busy')
    try {
      const { row, clothes } = made, how = await saveFile(await makeClothesCard(clothes, clothesName(row), row.day), clothesFileName(row.day))
      setState(how === 'cancel' ? '' : 'saved')
    } catch { setState('error') }
  }
  return (
    <Button variant="secondary" className={cx(wide ? 'w-full' : 'flex-1', 'whitespace-nowrap', ROW)} icon={<IconImage size={18} className={NO_ICON} />} data-testid="clothes-save" onClick={() => void save()}>
      <span role="status">{state === 'saved' ? 'のこしたよ' : state === 'error' ? 'もう一度' : '絵をのこす'}</span>
    </Button>
  )
}

/** できあがりのカード: ふく・名前・もらった貝がら・LaRa の返事 */
function DoneCard({ made }: { made: Made }) {
  const reduced = useReducedMotion()
  const { secret, isNew, shells, row, clothes, remark } = made, name = clothesName(row)
  return (
    <div role="status" aria-label={`${name}、できあがり！`} data-testid="clothes-made" data-secret={secret?.id} data-where={row.w}>
      <p>{secret ? <span className={BADGE}>{isNew ? '見つけた！' : ''}{secret.name}</span> : <span className="text-[14px] font-bold text-muted">できあがり！</span>}</p>
      <div className="mt-1 flex items-center gap-2.5">
        <motion.div className="shrink-0" initial={reduced ? false : { scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }}><ClothesArt clothes={clothes} className="w-20 [@media(max-height:640px)]:w-16" /></motion.div>
        <p className="font-display min-w-0 flex-1 text-[20px] font-bold leading-tight [@media(max-width:359px)]:text-[18px] [@media(max-height:559px)_and_(min-width:600px)]:text-[18px]" data-testid="clothes-name"><Soft>{name}</Soft></p>
        {shells > 0 && <span className="flex shrink-0 items-center gap-1 text-[14px] font-bold text-muted" data-testid="clothes-shells"><IconShell size={16} aria-hidden /><span className="[@media(max-width:359px)]:sr-only [@media(max-height:559px)_and_(min-width:600px)]:sr-only">貝がら</span> +{shells}</span>}
      </div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(remark.key, remark.line)}」</p>
    </div>
  )
}
