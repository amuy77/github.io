import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { CropArt } from './CropArt'
import { CROPS, farmCount, nextBeds, totalGot, type Crop, type FarmBook } from './farm'
import { Soft } from '@/components/ui/Soft'

const ART_BG = { background: 'linear-gradient(#f4f7e6, #e2ecca)' }

/** やさい図かん: とれたものは絵と名前、まだのものは影絵と、まけるとき。押すとくわしく */
export function FarmBookSheet({ open, onClose, book }: { open: boolean; onClose: () => void; book: FarmBook }) {
  const [picked, setPicked] = useState<Crop | null>(null)
  const n = farmCount(book), next = nextBeds(totalGot(book)), rec = picked ? book.got[picked.id] : undefined
  return (
    <>
      <Sheet open={open} onClose={onClose} title="やさい図かん" tall>
        <div data-testid="farm-book">
          <Soft as="p" className="text-[16px] font-bold">{n.got ? `${n.all} しゅるいのうち、${n.got} しゅるい とれたよ` : `${n.all} しゅるい、とれるよ`}</Soft>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">きせつで、まけるたねがかわるよ。ときどき、おもしろい形のがとれるよ。</Soft>
          {next && <Soft as="p" className="mt-0.5 text-[14px] text-muted" data-testid="farm-next">あと {next.left} ことれると、土が {next.more} つふえるよ。</Soft>}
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
                    <Soft as="p" className="text-[14px] font-bold leading-tight">{has ? (odd ? picked.odd.name : picked.name) : odd ? 'おもしろい形？' : '？？？'}</Soft>
                  </div>
                )
              })}
            </div>
            <Soft as="p" className="mt-3 text-[16px] leading-relaxed">{rec ? picked.note : 'まだとれていないやさい。'}</Soft>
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
