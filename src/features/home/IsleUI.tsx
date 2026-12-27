import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { IconBook, IconCheck, IconShell, IconShovel } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { IsleArt } from './IsleArt'
import { IsleBookSheet } from './IsleBookSheet'
import { A_DAY, SHIP_PARTS, digCells, nextPart, totalFound, type Near } from './isle'
import { sound } from './sound'
import type { Isle, IsleNote } from './useIsle'
import { itemLine } from './shop3d/laraVoice'

export const ISLE_NAME = '小島のたからさがし'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900'
const ART_BG = { background: 'linear-gradient(#e9f4f6, #f3e6c6)' }
const NEAR: Record<Near, [string, string]> = {
  3: ['あつあつ！すぐそばだよ', 'まわりを、ほってみよう'],
  2: ['あったかい。近くにあるよ', 'もう少しだよ'],
  1: ['ひんやり。ここじゃないみたい', 'はなれたところを、ほってみよう'],
}
/** 砂に立てた目じるしの玉と、同じ色（islePieces.ts の cold / warm / hot） */
const BALL: Record<Near, string> = { 1: '#7fb8dc', 2: '#f2c14e', 3: '#ee6b4a' }

/** LaRa が言うこと: 大きい字と、その下の小さい字 */
function words({ note, left, book }: Isle): [string, string] {
  if (note?.kind === 'digging') return ['ほりほり…', '何が出るかな']
  if (!left) return ['きょうは、ぜんぶ見つけたよ', 'あしたも、また何かうまってるよ']
  if (note?.kind === 'near') return NEAR[note.near]
  const n = left === A_DAY ? `砂の中に、${left} つうまってるよ` : `あと ${left} つ、うまってるよ`
  return [n, totalFound(book) ? '砂をタップすると、ほってみるよ' : '砂をタップしてね。何回ほっても、だいじょうぶ']
}

/**
 * 小島の画面の間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉。
 * ほるのは、3D の砂をタップ。ここでは、近さを聞く・見つけたものを見る・図かん
 */
export function IslePanel({ isle }: { isle: Isle }) {
  const [bookOpen, setBookOpen] = useState(false)
  const got = isle.note?.kind === 'got' ? isle.note : null
  // キーボードでほっているときは、ボタンが入れかわっても、つづきを押せるところへ（指のときは動かさない）
  const keys = useRef(false), box = useRef<HTMLDivElement>(null), found = !!got
  useEffect(() => { if (keys.current) box.current?.querySelector<HTMLElement>(found ? '[data-next]' : '[data-cell]')?.focus() }, [found])
  if (!isle.on) return null
  const next = nextPart(totalFound(isle.book))
  const [line, sub] = words(isle), near = isle.note?.kind === 'near' ? isle.note.near : 0
  const click = () => sound.play({ kind: 'click' })
  return (
    <>
      <div ref={box} role="group" aria-label={ISLE_NAME} data-testid="isle-panel" data-note={isle.note?.kind ?? ''} data-near={near || ''} data-left={isle.left}
        className="pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur">
        {got ? <FoundCard got={got} /> : (
          <div className="flex items-start gap-3">
            <div role="status" className="min-w-0 flex-1">
              {/* 近さ: 砂の目じるしと、同じ色・同じ数の玉 */}
              {near > 0 && <p aria-hidden className="mb-1 flex gap-1" data-testid="isle-balls">{Array.from({ length: near }, (_, i) => <span key={i} className="size-3 rounded-full" style={{ background: BALL[near as Near] }} />)}</p>}
              <Soft as="p" className="text-[16px] font-bold leading-snug">{line}</Soft>
              <Soft as="p" className="mt-0.5 text-[14px] leading-snug text-muted">{sub}</Soft>
              {next !== null && isle.note?.kind !== 'digging' && !near && totalFound(isle.book) > 0 && <Soft as="p" className="mt-0.5 text-[14px] leading-snug text-muted" data-testid="isle-next">{`あと ${next} つで、船のぶひんが出てくるよ`}</Soft>}
            </div>
            {/* 今日の 3 つのうち、見つけた数（近さの玉とまちがえないように、四角） */}
            <p className="flex shrink-0 items-center gap-1 pt-0.5" role="img" aria-label={`今日は、${A_DAY} つのうち ${A_DAY - isle.left} つ見つけた`}>
              {Array.from({ length: A_DAY }, (_, i) => <span key={i} className={i < A_DAY - isle.left ? 'grid size-6 place-items-center rounded-md bg-mustard-400 text-espresso-900' : 'size-6 rounded-md border-2 border-dashed border-line'}>{i < A_DAY - isle.left && <IconCheck size={14} aria-hidden />}</span>)}
            </p>
          </div>
        )}
        {/* 見えないけれど、キーボードと読み上げでは押せる（砂は、指でしか押せないので） */}
        {isle.left > 0 && !got && (
          <div role="group" aria-label="ほるところ" className="flex flex-wrap gap-2">
            {digCells().map((c) => <Button key={c.i} size="sm" variant="secondary" className="key-only mt-2" data-cell data-testid={`isle-cell-${c.i}`} onClick={() => { keys.current = true; isle.tapCell(c.i) }}>{`${c.name}をほる`}</Button>)}
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {got && got.left > 0 && <Button variant="secondary" onClick={() => { click(); isle.stop() }}>おわる</Button>}
          <Button variant="secondary" icon={got && got.left > 0 ? undefined : <IconBook size={18} />} data-testid="isle-book-open" onClick={() => { click(); setBookOpen(true) }}>図かん</Button>
          {got && got.left > 0
            ? <Button className="flex-1" icon={<IconShovel size={18} />} data-next data-testid="isle-more" onClick={() => { click(); isle.more() }}>もっとさがす</Button>
            : <Button className="flex-1" icon={<IconCheck size={18} />} data-next onClick={() => { click(); isle.stop() }}>おわる</Button>}
        </div>
      </div>
      <IsleBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={isle.book} />
    </>
  )
}

/** 見つけた！のカード: 絵・名前・もらった貝がら・LaRa のひとこと・いっしょに出てきた船のぶひん */
function FoundCard({ got }: { got: Extract<IsleNote, { kind: 'got' }> }) {
  const reduced = useReducedMotion()
  const { relic, isNew, shells, part, left } = got
  return (
    <div role="status" aria-label={`${relic.name}を見つけた`} data-testid="isle-got" data-relic={relic.id} data-part={part?.id}>
      <div className="flex items-center gap-3">
        <motion.div key={`${relic.id}-${left}`} className="w-[34%] max-w-36 shrink-0 rounded-card p-1.5" style={ART_BG}
          initial={reduced ? false : { scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
          <IsleArt id={relic.id} className="block h-auto w-full" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5">
            {isNew ? <span className={BADGE}>はじめて！</span> : <span className="text-[14px] font-bold text-muted">見つけた！</span>}
            {relic.often === 1 && <span className={BADGE}>めずらしい！</span>}
          </p>
          <p className="font-display mt-1 text-[20px] font-bold leading-tight"><Soft>{relic.name}</Soft></p>
          <p className="mt-1 flex items-center gap-1 text-[14px] font-bold text-muted" data-testid="isle-shells"><IconShell size={16} aria-hidden />貝がら +{shells}</p>
        </div>
      </div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(`isle.${relic.id}`, relic.line)}」</p>
      {part && (
        <div className="mt-2 rounded-card bg-oat-50 px-3 py-2" data-testid="isle-part">
          <Soft as="p" className="text-[14px] font-bold leading-snug">{part.id === SHIP_PARTS[SHIP_PARTS.length - 1].id ? `船の「${part.name}」も出てきた。船が、なおったよ！` : `船の「${part.name}」も出てきたよ！`}</Soft>
          <Soft as="p" className="mt-0.5 text-[14px] leading-snug text-muted">{itemLine(`ship.${part.id}`, part.line)}</Soft>
        </div>
      )}
      {!left && <Soft as="p" className="mt-1 text-[14px] font-bold leading-snug" data-testid="isle-done">きょうは、ぜんぶ見つけたよ。あしたも、また何かうまってるよ</Soft>}
    </div>
  )
}
