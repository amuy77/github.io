import { useEffect, useRef } from 'react'
import { cx } from '@/lib/cx'
import { COLORS, PAINTS, type Clothes } from './clothes'
import { SHEET, paintCloth, paintClothes } from './clothesPaint'

/** ふくの絵（前から見た形）。大きさは className で（横 5: たて 3） */
export function ClothesArt({ clothes, px = 240, className }: { clothes: Clothes; px?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const c = ref.current?.getContext('2d'); if (c) paintClothes(c, px / SHEET.w, clothes) }, [clothes, px])
  return <canvas ref={ref} width={px} height={Math.round((px * SHEET.h) / SHEET.w)} aria-hidden className={cx('block', className)} />
}
/** ぬのの色 */
export function ColorArt({ i, className }: { i: number; className?: string }) {
  return <span aria-hidden className={cx('block rounded-full border border-espresso-900/25', className)} style={{ background: COLORS[i].color }} />
}
/** もよう（えらんだ色の、ぬののはぎれ） */
export function PrintArt({ color, i, className }: { color: number; i: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const c = ref.current?.getContext('2d'); if (c) { c.setTransform(440, 0, 0, 440, 44, 0); paintCloth(c, color, i, -0.1, 0, 0.2, 0.14); c.setTransform(1, 0, 0, 1, 0, 0) } }, [color, i])
  return <canvas ref={ref} width={88} height={62} aria-hidden className={cx('block rounded-[6px] border border-espresso-900/25', className)} />
}
/** クレヨン */
export function CrayonArt({ c, className }: { c: number; className?: string }) {
  const p = PAINTS[c]
  return (
    <svg viewBox="0 0 24 24" className={cx('block', className)} aria-hidden>
      <g transform="rotate(38 12 12)" stroke="#7a5a48" strokeWidth="1.1" strokeLinejoin="round"><path d="M8.500 8 12 1.500 15.500 8z" fill={p.color} /><rect x="8" y="8" width="8" height="14" rx="1.200" fill={p.color} /><path d="M8 11h8M8 18.500h8" stroke="#7a5a48" strokeOpacity=".5" /></g>
    </svg>
  )
}
