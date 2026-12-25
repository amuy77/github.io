import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { ScopeArt } from './ScopeArt'
import { THINGS, scopeCount, type ScopeBook, type ScopeThing } from './scope'

const ART_BG = { background: 'linear-gradient(#e9f4f6, #cfe6ea)' }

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
