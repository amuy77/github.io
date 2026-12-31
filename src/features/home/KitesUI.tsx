import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { IconBook, IconKite, IconShell } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { KiteArt, MeetArt } from './KitesArt'
import { KitesBookSheet } from './KitesBookSheet'
import { COLORS, PRINTS, SHAPES, STOPS, TAILS, kiteName, meetById, type Kite } from './kites'
import { itemLine } from './shop3d/laraVoice'
import { SIDE_PANEL } from './sidePanel'
import { sound } from './sound'
import type { Flight, KitesPlay } from './useKites'
import { useKeyNext } from './useKeyNext'

export const KITES_NAME = 'たこあげ'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900 [@media(max-width:359px)]:px-2 [@media(max-width:359px)]:tracking-[-0.06em]'
/** 幅 320 でも、横向きの右のパネル（幅 320）でも、ボタンの字が折れないように */
const ROW = '[@media(max-width:359px)]:px-2 [@media(max-height:559px)_and_(min-width:600px)]:px-3', NO_ICON = '[@media(max-width:359px)]:hidden [@media(max-height:559px)_and_(min-width:600px)]:hidden'
/** 低い画面では、LaRa とたこが見えるように、はぶく */
const LOW_HIDE = '[@media(max-height:640px)]:hidden'

/** 作るところの、4 つの部品 */
const TABS = [
  { key: 'shape', name: 'かたち', list: SHAPES },
  { key: 'color', name: '色', list: COLORS },
  { key: 'print', name: 'もよう', list: PRINTS },
  { key: 'tail', name: 'しっぽ', list: TAILS },
] as const
type Tab = (typeof TABS)[number]['key']

/** LaRa が言うこと: 大きい字と、その下の小さい字 */
function words({ step, flight, wind }: KitesPlay): [string, string] {
  if (step === 'make') return ['どんなたこにする〜？', `いまは、${wind}だよ`]
  const last = flight?.met.at(-1), m = last && meetById(last.id)
  if (!flight || !m) return ['それ〜っ！', 'なぞった方へ、とぶよ']
  return [`${m.name}に、会った！`, flight.asleep ? 'むにゃ…' : itemLine(`kites.met.${m.id}`, m.line)]
}

/**
 * たこあげの間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉。
 * たこを作る → とばす（空を、指でなぞる。「もっと上へ」でも）→ 島ぜんたいを見ながら、できあがり
 */
export function KitesPanel({ kites }: { kites: KitesPlay }) {
  const [bookOpen, setBookOpen] = useState(false), [tab, setTab] = useState<Tab>('shape')
  const { on, step, kite, flight } = kites
  const box = useKeyNext(on, step)
  if (!on) return null
  const [line, sub] = words(kites), now = TABS.find((t) => t.key === tab)!
  const click = () => sound.play({ kind: 'click' })
  const stop = <Button variant="secondary" size={step === 'done' ? 'md' : 'sm'} className={cx('shrink-0', step === 'done' && 'flex-1', step === 'done' && ROW)} onClick={() => { click(); kites.stop() }}>おわる</Button>
  return (
    <>
      <div ref={box} role="group" aria-label={KITES_NAME} data-testid="kites-panel" data-step={step} data-kite={`${kite.shape}/${kite.color}/${kite.print}/${kite.tail}`}
        className={cx('pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur', SIDE_PANEL)}>
        {step === 'done' && flight ? <DoneCard flight={flight} /> : (
          <div className="flex items-start gap-3">
            <div role="status" className="min-w-0 flex-1">
              <Soft as="p" className="text-[16px] font-bold leading-snug">{line}</Soft>
              <Soft as="p" className={cx('mt-0.5 text-[14px] leading-snug text-muted', step === 'make' && LOW_HIDE)}>{sub}</Soft>
            </div>
            {step === 'make' ? stop : <Slots flight={flight} />}
          </div>
        )}
        {step === 'make' && (
          <>
            <div role="group" aria-label="えらぶところ" className="mt-2 grid grid-cols-4 gap-1.5">
              {TABS.map((t) => (
                <button key={t.key} type="button" aria-pressed={tab === t.key} data-testid={`kites-tab-${t.key}`} onClick={() => { click(); setTab(t.key) }}
                  className={cx('hit min-h-11 rounded-card border px-0.5 text-[14px] font-bold transition-colors', tab === t.key ? 'border-green-600 bg-green-600 text-white' : 'border-line bg-paper')}>{t.name}</button>
              ))}
            </div>
            <div role="group" aria-label={now.name} className="mt-2 grid min-h-[132px] auto-rows-fr grid-cols-5 gap-1.5 [@media(max-height:640px)]:min-h-[114px]">
              {now.list.map((p) => {
                const it: Kite = { ...kite, [now.key]: p.id }, mine = kite[now.key] === p.id
                return (
                  <button key={p.id} type="button" aria-pressed={mine} data-testid={`kites-${now.key}-${p.id}`} onClick={() => kites.change({ [now.key]: p.id })}
                    className={cx('hit flex min-h-11 flex-col items-center justify-center rounded-card border-2 pb-1 pt-1 transition-colors', mine ? 'border-green-600 bg-oat-100' : 'border-line bg-paper')}>
                    <KiteArt kite={it} tail={now.key === 'tail'} className={cx('w-full', now.list.length > 5 ? 'h-9 [@media(max-height:640px)]:h-7' : now.key === 'tail' ? 'h-20 [@media(max-height:640px)]:h-16' : 'h-14 [@media(max-height:640px)]:h-12')} />
                    <span className="mt-0.5 whitespace-nowrap text-[12px] font-bold leading-tight [@media(max-width:359px)]:tracking-[-0.08em] [@media(max-height:559px)_and_(min-width:600px)]:tracking-[-0.06em]">{p.name}</span>
                  </button>
                )
              })}
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <Button variant="secondary" className={ROW} data-testid="kites-surprise" onClick={kites.surprise}>おまかせ</Button>
              <Button className={cx('flex-1', ROW)} icon={<IconKite size={18} />} data-next data-testid="kites-fly" onClick={kites.fly}>あげる！</Button>
            </div>
          </>
        )}
        {step === 'fly' && (
          <div className="mt-2.5 flex items-center gap-2">
            <Button variant="secondary" className={ROW} data-testid="kites-enough" onClick={kites.enough}>ここまで</Button>
            <Button className={cx('flex-1', ROW)} data-next data-testid="kites-up" disabled={(flight?.met.length ?? 0) >= STOPS} onClick={kites.up}>もっと上へ</Button>
          </div>
        )}
        {step === 'done' && (
          <>
            <div className="mt-2.5 flex items-center gap-2">
              <Button variant="secondary" className={cx('flex-1', ROW)} data-testid="kites-refly" onClick={kites.fly}>もう 1 回</Button>
              <Button className={cx('flex-1', ROW)} data-next data-testid="kites-again" onClick={kites.again}>もうひとつ</Button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              {stop}
              <Button variant="secondary" className={cx('flex-1', ROW)} icon={<IconBook size={18} className={NO_ICON} />} data-testid="kites-book-open" onClick={() => { click(); setBookOpen(true) }}>図かん</Button>
            </div>
          </>
        )}
      </div>
      <KitesBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={kites.book} />
    </>
  )
}

/** とばしているあいだ: 空で待っているもの 3 つ（会うと、絵が入る） */
function Slots({ flight }: { flight: Flight | null }) {
  const reduced = useReducedMotion(), met = flight?.met ?? []
  return (
    <ul className="flex shrink-0 gap-1" aria-label={`空で会ったもの ${met.length} / ${STOPS}`} data-testid="kites-slots">
      {Array.from({ length: STOPS }, (_, i) => (
        <li key={i} className={cx('grid size-10 place-items-center rounded-full border-2', met[i] ? 'border-mustard-500 bg-oat-50' : 'border-dashed border-line')}>
          {met[i] && <motion.span initial={reduced ? false : { scale: 0.3 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}><MeetArt id={met[i].id} className="size-7" /></motion.span>}
        </li>
      ))}
    </ul>
  )
}

/** できあがりのカード: たこの名前・もらった貝がら・空で会ったもの・LaRa のひとこと */
function DoneCard({ flight }: { flight: Flight }) {
  const reduced = useReducedMotion()
  const { secret, isNew, shells, row, kite, met, remark } = flight, name = kiteName(row.k)
  return (
    <div role="status" aria-label={`${name}を、あげたよ`} data-testid="kites-done" data-secret={secret?.id}>
      <p>
        {secret ? <span className={BADGE}>{isNew ? 'ひみつのたこ、見つけた！' : 'ひみつのたこ'}</span> : <span className="text-[14px] font-bold text-muted">空まで、とどいたよ！</span>}
      </p>
      <div className="mt-1 flex items-center gap-2">
        <motion.div className="shrink-0" initial={reduced ? false : { scale: 0.6, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }}><KiteArt kite={kite} tail={false} className="size-11 [@media(max-height:640px)]:size-9" /></motion.div>
        <p className="font-display min-w-0 flex-1 text-[20px] font-bold leading-tight" data-testid="kites-done-name"><Soft>{name}</Soft></p>
        {shells > 0 && <span className="flex shrink-0 items-center gap-1 text-[14px] font-bold text-muted" data-testid="kites-shells"><IconShell size={16} aria-hidden />貝がら +{shells}</span>}
      </div>
      {met.length > 0 && (
        <ul className="mt-3.5 grid grid-cols-3 gap-1.5" aria-label="空で会ったもの">
          {met.map((m) => (
            <li key={m.id} className="relative flex flex-col items-center rounded-card bg-oat-50 px-1 pb-1 pt-2.5 text-center" data-met={m.id} data-new={m.isNew ? '' : undefined}>
              <MeetArt id={m.id} className="size-8 [@media(max-height:640px)]:size-6" />
              <Soft className="mt-0.5 text-[12px] font-bold leading-tight">{meetById(m.id)?.name ?? ''}</Soft>
              {m.isNew && <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-chip bg-mustard-300 px-1.5 text-[11px] font-bold leading-[18px] text-espresso-900">はじめて</span>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(remark.key, remark.line)}」</p>
    </div>
  )
}
