import { useState } from 'react'
import { SectionTitle } from '@/components/ui/Page'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ImageThumb } from '@/components/ui/ImageThumb'
import { Soft } from '@/components/ui/Soft'
import { photoUrl } from '@/lib/images/upload'
import type { RecipeRow } from '@/lib/supabase/database.types'
import { CookMode } from './CookMode'

/** レシピの中身（写真・作るモード・材料・作り方・メモ）。自分のレシピの画面と、ほかの人のを見るだけの画面で使う */
export function RecipeBody({ recipe: r }: { recipe: RecipeRow }) {
  const [lightbox, setLightbox] = useState(false)
  const [cooking, setCooking] = useState(false)
  return (
    <>
      {r.hero_image && (
        <button type="button" onClick={() => setLightbox(true)} className="overflow-hidden rounded-card border border-line"><ImageThumb src={photoUrl(r.hero_image, 'full')} className="aspect-[4/3]" /></button>
      )}
      {/* 作るとき: 材料と作り方だけを大きな字で。倍量・画面が消えない */}
      {(r.ingredients.length > 0 || r.steps.length > 0) && (
        <Button full size="lg" variant="secondary" icon={<span aria-hidden>👩‍🍳</span>} onClick={() => setCooking(true)}>作るモード（大きな字・倍量）</Button>
      )}
      <Card className="flex flex-col gap-3">
        <SectionTitle className="mt-0">材料</SectionTitle>
        {r.ingredients.length === 0 ? <Soft as="p" className="text-sm text-muted">材料はまだ書いてないよ</Soft> : (
          <ul className="flex flex-col">
            {r.ingredients.map((ing, i) => (
              <li key={i} className="flex items-baseline gap-2 border-b border-dashed border-line py-2 text-[15px] last:border-b-0">
                <span className="min-w-0 flex-1">{ing.name}</span>
                <span className="max-w-[60%] text-right font-bold tabular-nums">{ing.amount}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="flex flex-col gap-3">
        <SectionTitle className="mt-0">作り方</SectionTitle>
        {r.steps.length === 0 ? <Soft as="p" className="text-sm text-muted">手順はまだ書いてないよ</Soft> : (
          <ol className="flex flex-col gap-3">
            {r.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
                <span className="font-display grid size-7 shrink-0 place-items-center rounded-full bg-green-600 text-[13px] font-bold text-white">{i + 1}</span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
        )}
      </Card>
      {r.notes && <Card><SectionTitle className="mt-0">メモ</SectionTitle><p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed">{r.notes}</p></Card>}
      {cooking && <CookMode recipe={r} onClose={() => setCooking(false)} />}
      {lightbox && r.hero_image && (
        <button type="button" className="fixed inset-0 z-[80] grid place-items-center bg-espresso-900/90 p-4" onClick={() => setLightbox(false)} aria-label="閉じる">
          <img src={photoUrl(r.hero_image, 'full') ?? ''} alt="" className="max-h-full max-w-full rounded-card object-contain" />
        </button>
      )}
    </>
  )
}
