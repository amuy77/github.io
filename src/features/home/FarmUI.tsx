import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { IconBook, IconCheck, IconShell, IconSprout } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { CropArt } from './CropArt'
import { CROPS, farmCount, nextBeds, totalGot, type Crop, type FarmBook } from './farm'
import { sound } from './sound'
import type { Farm, FarmNote } from './useFarm'
import { itemLine } from './shop3d/laraVoice'

export const FARM_NAME = 'はたけ'
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900'
const ART_BG = { background: 'linear-gradient(#f4f7e6, #e2ecca)' }
const STAGE = { 1: 'めが出たところ', 2: 'そだっているところ', 3: 'とれる' } as const

/** LaRa が言うこと: 大きい字と、その下の小さい字 */
function words(farm: Farm): [string, string] {
  const { note, view, ripe, book } = farm
  const until = (left: number) => (left <= 1 ? '明日には、とれるよ' : `あと ${left} 日くらいで、とれるよ`)
  if (note?.kind === 'sown') return [`${note.crop.name}のたねを、まいたよ`, until(note.left)]
  if (note?.kind === 'wait') return [note.stage === 1 ? `${note.crop.name}は、ねむってるところ` : `${note.crop.name}、大きくなってる`, until(note.left)]
  const empty = view.some((b) => b === null)
  if (ripe) return [ripe === 1 ? 'できたやさいが、あるよ' : `できたやさいが、${ripe} つあるよ`, 'やさいをタップすると、とれるよ']
  if (empty) return ['たねをえらんで、土をタップしてね', totalGot(book) ? 'かれないから、いつ見に来てもだいじょうぶ' : 'かれないから、ゆっくりでいいよ']
  const soon = Math.min(...view.map((b) => b?.left ?? 99))
  return ['みんな、そだってるところだよ', until(soon)]
}

/**
 * 畑の画面の間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉。
 * まく・水をやる・とるのは、3D の畑をタップ。ここでは、たねをえらぶ・とれたものを見る・図かん
 */
export function FarmPanel({ farm }: { farm: Farm }) {
  const [bookOpen, setBookOpen] = useState(false)
  if (!farm.on) return null
  const { note, view, seeds, seed } = farm
  const got = note?.kind === 'got' ? note : null
  const [line, sub] = words(farm)
  const empty = view.some((b) => b === null)
  const click = () => sound.play({ kind: 'click' })
  return (
    <>
      <div role="group" aria-label={FARM_NAME} data-testid="farm-panel" data-seed={seed} data-note={note?.kind ?? ''}
        className="pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur">
        {got ? <HarvestCard got={got} /> : (
          <div role="status">
            <p className="text-[16px] font-bold leading-snug">{line}</p>
            <p className="mt-0.5 text-[14px] leading-snug text-muted">{sub}</p>
          </div>
        )}
        {/* たねの棚: 土が空いている間だけ。いまの時期にまけるものが並ぶ */}
        {empty && !got && (
          <ul className="scroll-x -mx-3 mt-2 flex gap-2 px-3 pb-1" aria-label="まくたね" data-testid="farm-seeds">
            {seeds.map((c) => (
              <li key={c.id} className="shrink-0">
                <button type="button" aria-pressed={c.id === seed} data-crop={c.id} onClick={() => { click(); farm.pick(c.id) }}
                  className={cx('flex h-full w-[88px] flex-col items-center rounded-card border bg-paper px-1 pb-1.5 pt-1 text-center', c.id === seed ? 'border-2 border-green-600' : 'border-line')}>
                  <span className="block w-full rounded-card" style={ART_BG}><CropArt id={c.id} className="mx-auto block h-auto w-[56px]" /></span>
                  <span className="mt-1 text-[14px] font-bold leading-tight">{c.name}</span>
                  <span className="mt-auto text-[14px] text-muted">{c.days} 日</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {/* 見えないけれど、キーボードと読み上げでは押せる（畑は、指でしか押せないので） */}
        <div role="group" aria-label="うね" className="flex flex-wrap gap-2">
          {view.map((b, i) => (
            <Button key={i} size="sm" variant="secondary" className="key-only mt-2" data-testid={`farm-bed-${i}`} data-stage={b?.stage ?? 0} data-crop={b?.crop ?? ''} onClick={() => farm.tap(i)}>
              {`${i + 1} ばんの土: ${b ? `${CROPS.find((c) => c.id === b.crop)?.name}、${STAGE[b.stage]}` : 'まだ何もない'}`}
            </Button>
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {/* とれたあと、まだ土が空いていれば「たねをまく」（たねの棚が、また出る） */}
          {got && empty && <Button variant="secondary" onClick={() => { click(); farm.stop() }}>おわる</Button>}
          <Button variant="secondary" icon={got && empty ? undefined : <IconBook size={18} />} data-testid="farm-book-open" onClick={() => { click(); setBookOpen(true) }}>図かん</Button>
          {got && empty
            ? <Button className="flex-1" icon={<IconSprout size={18} />} data-testid="farm-again" onClick={() => { click(); farm.pick(seed) }}>たねをまく</Button>
            : <Button className="flex-1" icon={<IconCheck size={18} />} onClick={() => { click(); farm.stop() }}>おわる</Button>}
        </div>
      </div>
      <FarmBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={farm.book} />
    </>
  )
}

/** とれた！のカード: 絵・名前・もらった貝がら・LaRa のひとこと */
function HarvestCard({ got }: { got: Extract<FarmNote, { kind: 'got' }> }) {
  const reduced = useReducedMotion()
  const { crop, odd, isNew, oddNew, shells, more } = got
  const name = odd ? crop.odd.name : crop.name
  return (
    <div role="status" aria-label={`${name}がとれた`} data-testid="farm-got" data-crop={crop.id} data-odd={odd ? '' : undefined}>
      <div className="flex items-center gap-3">
        <motion.div key={`${crop.id}-${odd}`} className="w-[34%] max-w-36 shrink-0 rounded-card p-1.5" style={ART_BG}
          initial={reduced ? false : { scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
          <CropArt id={crop.id} odd={odd} className="block h-auto w-full" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5">
            {isNew || oddNew ? <span className={BADGE}>はじめて！</span> : <span className="text-[14px] font-bold text-muted">とれた！</span>}
            {odd && <span className={BADGE}>おもしろい形！</span>}
          </p>
          <p className="font-display mt-1 text-[20px] font-bold leading-tight">{name}</p>
          <p className="mt-1 flex items-center gap-1 text-[14px] font-bold text-muted" data-testid="farm-shells"><IconShell size={16} aria-hidden />貝がら +{shells}</p>
        </div>
      </div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(`farm.${crop.id}${odd ? '.odd' : ''}`, odd ? crop.odd.line : crop.line)}」</p>
      {more > 0 && <p className="mt-1 text-[14px] font-bold leading-snug" data-testid="farm-more">土が {more} つふえたよ。もっとまけるね</p>}
    </div>
  )
}

/** やさい図かん: とれたものは絵と名前、まだのものは影絵と、まけるとき。押すとくわしく */
export function FarmBookSheet({ open, onClose, book }: { open: boolean; onClose: () => void; book: FarmBook }) {
  const [picked, setPicked] = useState<Crop | null>(null)
  const n = farmCount(book), next = nextBeds(totalGot(book)), rec = picked ? book.got[picked.id] : undefined
  return (
    <>
      <Sheet open={open} onClose={onClose} title="やさい図かん" tall>
        <div data-testid="farm-book">
          <p className="text-[16px] font-bold">{n.all} しゅるいのうち、{n.got} しゅるい とれたよ</p>
          <p className="mt-0.5 text-[14px] text-muted">きせつで、まけるたねがかわるよ。ときどき、おもしろい形のがとれるよ。</p>
          {next && <p className="mt-0.5 text-[14px] text-muted" data-testid="farm-next">あと {next.left} ことれると、土が {next.more} つふえるよ。</p>}
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {CROPS.map((c) => {
              const r = book.got[c.id], o = book.odd[c.id]
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setPicked(c)} data-crop={c.id} data-got={r ? '' : undefined}
                    className={cx('flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center', r ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    <CropArt id={c.id} silhouette={!r} className="block h-auto w-full" />
                    <span className="mt-0.5 text-[14px] font-bold leading-tight">{r ? c.name : '？？？'}</span>
                    <span className="mt-0.5 text-[12px] leading-tight text-muted">{r ? `${r.n} こ` : c.when}</span>
                    {o && <span className="mt-1 rounded-chip bg-mustard-300 px-2 text-[12px] font-bold text-espresso-900">おもしろい形</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? (rec ? picked.name : '？？？') : ''}>
        {picked && (
          <div data-testid="farm-detail" data-crop={picked.id}>
            <div className="grid grid-cols-2 gap-2">
              {[false, true].map((odd) => {
                const has = odd ? !!book.odd[picked.id] : !!rec
                return (
                  <div key={String(odd)} className="rounded-card p-2 text-center" style={ART_BG}>
                    <CropArt id={picked.id} odd={odd} silhouette={!has} className="block h-auto w-full" />
                    <p className="text-[14px] font-bold leading-tight">{has ? (odd ? picked.odd.name : picked.name) : odd ? 'おもしろい形？' : '？？？'}</p>
                  </div>
                )
              })}
            </div>
            <p className="mt-3 text-[16px] leading-relaxed">{rec ? picked.note : 'まだとれていないやさい。'}</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">まけるとき</dt><dd className="font-bold">{picked.when}</dd>
              <dt className="text-muted">とれるまで</dt><dd className="font-bold">{picked.days} 日</dd>
              {rec && (<><dt className="text-muted">とれた数</dt><dd className="font-bold">{rec.n} こ</dd>
                {rec.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}</>)}
            </dl>
          </div>
        )}
      </Sheet>
    </>
  )
}
