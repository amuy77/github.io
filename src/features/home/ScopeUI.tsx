import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { IconBook, IconCheck, IconShell } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { ScopeArt } from './ScopeArt'
import { THINGS, scopeCount, type ScopeBook, type ScopeThing } from './scope'
import { scopeLens } from './shop3d/scopeLens'
import { itemLine } from './shop3d/laraVoice'
import { sound } from './sound'
import type { Scope, ScopeNote } from './useScope'

export const SCOPE_NAME = '見はらし台'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900'
/** 横向きのスマホでは、パネルを右に（レンズは左。場所は shop3d/scopeLens.ts） */
const SIDE = '[@media(max-height:559px)_and_(min-width:600px)]:mr-0 [@media(max-height:559px)_and_(min-width:600px)]:ml-auto [@media(max-height:559px)_and_(min-width:600px)]:w-[min(320px,45vw)]'
const ART_BG = { background: 'linear-gradient(#e9f4f6, #cfe6ea)' }
const SIGN = { left: 'もっと、左のほう〜', right: 'もっと、右のほう〜', up: 'もうちょっと、上〜', down: 'もうちょっと、下〜', near: 'あ、いま何か見えた！' } as const

/** LaRa が言うこと: 大きい字と、その下の小さい字 */
function words(scope: Scope): [string, string] {
  const { seeing, again, note } = scope
  if (!seeing) return ['ぼうえんきょう、のぞいてみるね', '丸いところに、海が見えるよ']
  const sign = note.kind === 'look' ? note.sign : null
  if (sign) return [SIGN[sign], sign === 'near' ? 'まん中に、そーっと入れてみて' : '指で引っぱると、見わたせるよ']
  return [again ? `さっきの${again.name}、まだいるよ` : 'どこかに、何かいるよ〜', '指で引っぱると、見わたせるよ']
}

/**
 * ぼうえんきょうの丸いレンズ（3D の絵の上に、まわりを暗くして重ねる）。指は、下の 3D へそのまま通す。
 * 3D の世界の箱と、同じ場所・同じ大きさに置くこと（レンズのまん中を、カメラと同じ数字で決めているので）
 */
export function ScopeLens({ scope }: { scope: Scope }) {
  const ref = useRef<HTMLDivElement>(null), reduced = useReducedMotion()
  const [size, setSize] = useState<[number, number] | null>(null)
  const { on, seeing } = scope
  useEffect(() => {
    const el = ref.current
    if (!on || !el) return
    const fit = () => setSize([el.clientWidth, el.clientHeight])
    const ro = new ResizeObserver(fit); ro.observe(el); fit()
    return () => ro.disconnect()
  }, [on])
  if (!on) return null
  const [w, h] = size ?? [0, 0], { cx: x, cy: y, r } = scopeLens(w || 1, h || 1)
  return (
    <div ref={ref} aria-hidden data-testid="scope-lens" data-on={seeing ? '' : undefined}
      className={cx('pointer-events-none absolute inset-0 overflow-hidden', !reduced && 'transition-opacity duration-300', seeing ? 'opacity-100' : 'opacity-0')}>
      {w > 0 && (
        <svg width={w} height={h} className="block">
          <defs>
            <radialGradient id="scope-edge" gradientUnits="userSpaceOnUse" cx={x} cy={y} r={r}><stop offset="0.72" stopColor="#1d2b33" stopOpacity="0" /><stop offset="1" stopColor="#1d2b33" stopOpacity="0.42" /></radialGradient>
          </defs>
          <path fillRule="evenodd" fill="#33261f" d={`M0 0H${w}V${h}H0ZM${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`} />
          <circle cx={x} cy={y} r={r} fill="url(#scope-edge)" />
          <circle cx={x} cy={y} r={r + 6} fill="none" stroke="#9fd4c7" strokeWidth="13" />
          <circle cx={x} cy={y} r={r + 15} fill="none" stroke="#e9b04f" strokeWidth="5" />
          <circle cx={x} cy={y} r={r} fill="none" stroke="#1d2b33" strokeOpacity="0.35" strokeWidth="3" />
          <path d={`M${x - r * 0.82} ${y - r * 0.36}A${r * 0.9} ${r * 0.9} 0 0 1 ${x - r * 0.3} ${y - r * 0.84}`} fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth={Math.max(4, r * 0.035)} strokeLinecap="round" />
        </svg>
      )}
    </div>
  )
}

/** のぞいている間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉 */
export function ScopePanel({ scope }: { scope: Scope }) {
  const [bookOpen, setBookOpen] = useState(false)
  if (!scope.on) return null
  const { note } = scope, [line, sub] = words(scope)
  const click = () => sound.play({ kind: 'click' })
  return (
    <>
      <div role="group" aria-label={SCOPE_NAME} data-testid="scope-panel" data-note={note.kind === 'found' ? 'found' : note.sign ?? ''}
        className={cx('pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur', SIDE)}>
        {note.kind === 'found' ? <FoundCard got={note} /> : (
          <div role="status">
            <p className="text-[16px] font-bold leading-snug">{line}</p>
            <p className="mt-0.5 text-[14px] leading-snug text-muted">{sub}</p>
          </div>
        )}
        {/* 見えないけれど、キーボードと読み上げでは押せる（向きは、指でしか変えられないので） */}
        {note.kind !== 'found' && (
          <div role="group" aria-label="向き" className="flex flex-wrap gap-2">
            {([['left', '左を見る'], ['right', '右を見る'], ['up', '上を見る'], ['down', '下を見る']] as const).map(([to, label]) => (
              <Button key={to} size="sm" variant="secondary" className="key-only mt-2" onClick={() => scope.nudge(to)}>{label}</Button>
            ))}
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button variant="secondary" className="max-[359px]:!px-3" icon={<IconBook size={18} />} data-testid="scope-book-open" onClick={() => { click(); setBookOpen(true) }}>見つけたもの</Button>
          <Button className="flex-1 max-[359px]:!px-3" icon={<IconCheck size={18} />} onClick={() => { click(); scope.stop() }}>おわる</Button>
        </div>
      </div>
      <ScopeBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={scope.book} />
    </>
  )
}

/** 見つけた！のカード: 絵・名前・もらった貝がら・LaRa のひとこと */
function FoundCard({ got }: { got: Extract<ScopeNote, { kind: 'found' }> }) {
  const reduced = useReducedMotion(), { thing, isNew, shells } = got
  return (
    <div role="status" aria-label={`${thing.name}を見つけた`} data-testid="scope-got" data-thing={thing.id}>
      <div className="flex items-center gap-3">
        <motion.div className="w-[30%] max-w-32 shrink-0 rounded-card p-1.5" style={ART_BG}
          initial={reduced ? false : { scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
          <ScopeArt id={thing.id} className="block h-auto w-full" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <p>{isNew ? <span className={BADGE}>はじめて！</span> : <span className="text-[14px] font-bold text-muted">見つけた！</span>}</p>
          <p className="font-display mt-1 text-[20px] font-bold leading-tight">{thing.name}</p>
          {shells > 0 && <p className="mt-1 flex items-center gap-1 text-[14px] font-bold text-muted" data-testid="scope-shells"><IconShell size={16} aria-hidden />貝がら +{shells}</p>}
        </div>
      </div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(`scope.${thing.id}`, thing.line)}」</p>
    </div>
  )
}

/** 「朝と昼・はれの日」を、言葉の切れ目だけで折り返せるように分ける */
const phrases = (s: string) => s.match(/[^・、]+[・、]?/g) ?? [s]

/** 見つけたもの: 見つけたものは絵と名前、まだのものは影絵と、見えるとき。押すとくわしく */
export function ScopeBookSheet({ open, onClose, book }: { open: boolean; onClose: () => void; book: ScopeBook }) {
  const [picked, setPicked] = useState<ScopeThing | null>(null)
  const n = scopeCount(book), rec = picked ? book.seen[picked.id] : undefined
  return (
    <>
      <Sheet open={open} onClose={onClose} title="見つけたもの" tall>
        <div data-testid="scope-book">
          <p className="text-[16px] font-bold">{n.all} このうち、{n.got} こ見つけたよ</p>
          <p className="mt-0.5 text-[14px] text-muted">時間と、天気と、きせつで、見えるものがかわるよ。見のがしても、また来るよ。</p>
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {THINGS.map((t) => {
              const r = book.seen[t.id]
              return (
                <li key={t.id}>
                  <button type="button" onClick={() => setPicked(t)} data-thing={t.id} data-got={r ? '' : undefined}
                    className={cx('flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center', r ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    <ScopeArt id={t.id} silhouette={!r} className="block h-auto w-full" />
                    <span className="mt-0.5 text-[14px] font-bold leading-tight">{r ? t.name : '？？？'}</span>
                    <span className="mt-0.5 text-[12px] leading-tight text-muted">{r ? `${r.n} 回` : phrases(t.when).map((w) => <span key={w} className="inline-block">{w}</span>)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? (rec ? picked.name : '？？？') : ''}>
        {picked && (
          <div data-testid="scope-detail" data-thing={picked.id}>
            <div className="mx-auto max-w-64 rounded-card p-3" style={ART_BG}><ScopeArt id={picked.id} silhouette={!rec} className="block h-auto w-full" /></div>
            <p className="mt-3 text-[16px] leading-relaxed">{rec ? picked.note : 'まだ見つけていないもの。'}</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">見えるとき</dt><dd className="font-bold">{picked.when}</dd>
              {rec && (<><dt className="text-muted">見つけた数</dt><dd className="font-bold">{rec.n} 回</dd>
                {rec.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}</>)}
            </dl>
          </div>
        )}
      </Sheet>
    </>
  )
}
