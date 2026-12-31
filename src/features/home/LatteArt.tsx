import { useEffect, useRef } from 'react'
import { cx } from '@/lib/cx'
import { MODES, STAMPS, drinkById, type DrinkId, type Latte, type Mode } from './latte'
import { paintLatte } from './lattePaint'

/** かいたラテの絵（まるい、泡の面）。大きさは className で */
export function LatteArt({ latte, px = 192, className }: { latte: Latte; px?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const c = ref.current?.getContext('2d'); if (c) paintLatte(c, px, latte) }, [latte, px])
  return <canvas ref={ref} width={px} height={px} aria-hidden className={cx('block aspect-square rounded-full border-2 border-paper shadow-card', className)} />
}

/** のみもの（カップに入った絵） */
export function DrinkArt({ id, className }: { id: DrinkId; className?: string }) {
  const d = drinkById(id)
  return (
    <svg viewBox="0 0 48 40" className={cx('block', className)} aria-hidden>
      <path d="M38 14c8-2 10 12-3 11" fill="none" stroke="#cdb493" strokeWidth="3" />
      <path d="M5 10h34c0 14-6 24-17 24S5 24 5 10z" fill="#fff" stroke="#cdb493" strokeWidth="2" />
      <ellipse cx="22" cy="10.5" rx="17" ry="6.5" fill={d.rim} stroke="#cdb493" strokeWidth="2" /><ellipse cx="22" cy="10.5" rx="13.5" ry="4.6" fill={d.foam} />
    </svg>
  )
}

const TAU = Math.PI * 2
const at = (a: number, r: number) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`
/** こなの形（lattePaint.ts の shape と同じ形を、小さく） */
export function StampArt({ i, className }: { i: number; className?: string }) {
  const s = STAMPS[i], o = { fill: s.color, stroke: s.dark, strokeWidth: 1.1, strokeLinejoin: 'round' as const }
  return (
    <svg viewBox="-13 -13 26 26" className={cx('block', className)} aria-hidden>
      {s.id === 'heart' && <path d="M0 9.500C-15 0-9.5-11.5 0-4.500C9.5-11.5 15 0 0 9.500z" {...o} />}
      {s.id === 'star' && <path d={`M${Array.from({ length: 10 }, (_, k) => at((k / 10) * TAU, k % 2 ? 4.8 : 11)).join('L')}z`} {...o} />}
      {s.id === 'moon' && <path d="M-10.5-4A10.5 10.5 0 0 0 10.5-4Q0 6-10.5-4z" {...o} />}
      {s.id === 'flower' && <>{Array.from({ length: 5 }, (_, k) => { const [x, y] = at((k / 5) * TAU, 6).split(' '); return <circle key={k} cx={x} cy={y} r="4.5" {...o} /> })}<circle r="3" fill="#ffe07a" /></>}
      {s.id === 'paw' && <><ellipse cx="0" cy="4" rx="6" ry="5" {...o} />{[[-7.5, -2], [-2.8, -6.5], [2.8, -6.5], [7.5, -2]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx="2.3" ry="3" {...o} />)}</>}
      {s.id === 'clover' && <>{Array.from({ length: 4 }, (_, k) => <path key={k} d="M0-1C-8-4.5-6.5-13 0-9.500C6.5-13 8-4.5 0-1z" transform={`rotate(${45 + k * 90})`} {...o} />)}<path d="M0 0Q0 8 3 11.5" fill="none" stroke={s.dark} strokeWidth="1.5" strokeLinecap="round" /></>}
    </svg>
  )
}
/** かきかた: ふつう・かがみ・くるくる */
export function ModeArt({ m, className }: { m: Mode; className?: string }) {
  const leaf = 'M0-2.500C-3.5-5-3-9.5 0-11C3-9.5 3.5-5 0-2.500z'
  return (
    <svg viewBox="-12 -12 24 24" className={cx('block', className)} fill="#e4566f" aria-hidden>
      {m === 0 && <path d={leaf} transform="translate(0 11.5) scale(1.7)" />}
      {m === 1 && <><path d="M0-10V10" stroke="#2f5d50" strokeWidth="1.5" strokeDasharray="2.5 2.5" />{[-1, 1].map((s) => <path key={s} d={leaf} transform={`translate(${s * 6} 7) rotate(${s * 18})`} />)}</>}
      {m === 2 && Array.from({ length: MODES[2].n }, (_, k) => <path key={k} d={leaf} transform={`rotate(${k * 60})`} />)}
    </svg>
  )
}
/** ソースのしずく / つまようじ / こなのふるい */
export function ToolArt({ k, color, className }: { k: 'line' | 'pull' | 'stamp'; color: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cx('block', className)} aria-hidden>
      {k === 'line' && <><path d="M8 3h8l1.5 5v11a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V8z" transform="rotate(180 12 12)" fill={color} stroke="#7a5a48" strokeWidth="1.2" /><path d="M12 21v2" stroke={color} strokeWidth="2" strokeLinecap="round" /></>}
      {k === 'pull' && <><path d="M4 16c4-6 6 4 9-1s4-5 7-4" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" /><path d="M20 3 9.5 15.5" stroke="#c99a62" strokeWidth="2.2" strokeLinecap="round" /></>}
      {k === 'stamp' && <><path d="M12 19.500C2.5 13 5.5 4.5 12 9C18.5 4.5 21.5 13 12 19.500z" fill={color} /><g fill={color} opacity=".6"><circle cx="4" cy="6" r="1" /><circle cx="20" cy="17" r="1" /><circle cx="19" cy="4.5" r="1.2" /><circle cx="4.5" cy="18.5" r="1.2" /></g></>}
    </svg>
  )
}
