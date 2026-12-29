import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { IconCheck } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { IsleArt } from './IsleArt'
import { RELICS, SHIP_PARTS, isleCount, nextPart, partsOn, totalFound, type IsleBook, type Relic } from './isle'

const ART_BG = { background: 'linear-gradient(#e9f4f6, #f3e6c6)' }
const OFTEN = { 3: 'よく出る', 2: 'ときどき出る', 1: 'めったに出ない' } as const

/** 島のたから: 見つけたものは絵と名前、まだのものは影絵と、出やすさ。押すとくわしく。下に、船のぶひん */
export function IsleBookSheet({ open, onClose, book }: { open: boolean; onClose: () => void; book: IsleBook }) {
  const [picked, setPicked] = useState<Relic | null>(null)
  const n = isleCount(book), rec = picked ? book.got[picked.id] : undefined
  const total = totalFound(book), on = partsOn(total), next = nextPart(total)
  return (
    <>
      <Sheet open={open} onClose={onClose} title="島のたから" tall>
        <div data-testid="isle-book">
          <Soft as="p" className="text-[16px] font-bold">{n.got ? `${n.all} このうち、${n.got} こ見つけたよ` : `たからものが、${n.all} こあるよ`}</Soft>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">小島の砂の中に、毎日ちがうものが、3 つうまっているよ。</Soft>
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {RELICS.map((r) => {
              const g = book.got[r.id]
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => setPicked(r)} data-relic={r.id} data-got={g ? '' : undefined}
                    className={cx('flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center', g ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    <IsleArt id={r.id} silhouette={!g} className="block h-auto w-full" />
                    <Soft className="mt-0.5 text-[14px] font-bold leading-tight">{g ? r.name : '？？？'}</Soft>
                    <Soft className="mt-0.5 text-[12px] leading-tight text-muted">{g ? `${g.n} こ` : OFTEN[r.often]}</Soft>
                  </button>
                </li>
              )
            })}
          </ul>
          <h3 className="mt-6 text-[16px] font-bold">船のぶひん</h3>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">{next === null ? 'ぜんぶそろって、船がなおったよ。' : `たからをさがしていると、いっしょに出てくるよ。あと ${next} つで、次のぶひん。`}</Soft>
          <ol className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5" data-testid="isle-parts" data-on={on}>
            {SHIP_PARTS.map((p, i) => (
              <li key={p.id} className="flex items-center gap-2 text-[16px]">
                <span className={cx('grid size-6 shrink-0 place-items-center rounded-full', i < on ? 'bg-green-600 text-white' : 'border-2 border-dashed border-line')} aria-hidden>{i < on && <IconCheck size={14} />}</span>
                <span className={i < on ? 'font-bold' : 'text-muted'}>{i < on ? <Soft>{p.name}</Soft> : <><span aria-hidden>？？？</span><span className="sr-only">まだ</span></>}</span>
              </li>
            ))}
          </ol>
        </div>
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? (rec ? picked.name : '？？？') : ''}>
        {picked && (
          <div data-testid="isle-detail" data-relic={picked.id}>
            <div className="mx-auto max-w-64 rounded-card p-3" style={ART_BG}><IsleArt id={picked.id} silhouette={!rec} className="block h-auto w-full" /></div>
            <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{rec ? picked.note : 'まだ見つけていないもの。'}</Soft>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
              <dt className="text-muted">出やすさ</dt><dd className="font-bold">{OFTEN[picked.often]}</dd>
              {rec && (<><dt className="text-muted">見つけた数</dt><dd className="font-bold">{rec.n} こ</dd>
                {rec.first && (<><dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd></>)}</>)}
            </dl>
          </div>
        )}
      </Sheet>
    </>
  )
}
