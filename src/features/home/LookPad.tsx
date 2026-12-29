import { useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { IconIsland, IconSpinLeft, IconSpinRight } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import type { ShopScene } from './shop3d/shopScene'

/** なぞったことにする、指の動き（px）。これより小さければ、ボタンを押しただけ */
const DRAG_PX = 6
const KEY_BTN = 'key-only pointer-events-auto h-11 rounded-chip border border-line bg-paper px-3 text-[14px] font-bold text-espresso-900 shadow-card'

/**
 * 3D の世界を見わたすボタン（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは shop3d/lookAround.ts。
 * - まわす（左 / 右）: 押すと 8 分の 1 周。ボタンの上からなぞると、指についてぐるっと回る（上下は見下ろす角）
 * - ぜんたい: 島ぜんたいが入るところまで引く（戻るのは「向きを戻す」）
 * 見ている場所を動かすのは、世界をなぞるだけ（ボタンは置かない）。キーボードの人のために、見えないボタンを残す
 */
export function LookPad({ sceneRef, onTap, className }: { sceneRef: RefObject<ShopScene | null>; onTap?: () => void; className?: string }) {
  const drag = useRef<{ id: number; x: number; y: number; moved: number } | null>(null)
  /** なぞった直後の click は、押したことにしない */
  const dragged = useRef(false)
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    dragged.current = false
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* もう離れている指 */ }
  }
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    d.x = e.clientX; d.y = e.clientY; d.moved += Math.hypot(dx, dy)
    if (d.moved < DRAG_PX) return
    dragged.current = true
    sceneRef.current?.turnByDrag(dx, dy)
  }
  const up = (e: ReactPointerEvent<HTMLButtonElement>) => { if (drag.current?.id === e.pointerId) drag.current = null }
  const turn = (dir: 1 | -1) => {
    if (dragged.current) { dragged.current = false; return }
    onTap?.(); sceneRef.current?.turnBy(dir)
  }
  const spin = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up }
  const step = (dx: -1 | 0 | 1, dy: -1 | 0 | 1) => { onTap?.(); sceneRef.current?.panStep(dx, dy) }
  return (
    <div className={cx('flex flex-col items-end gap-1.5', className)} data-testid="look-pad">
      <div role="group" aria-label="見わたす" className="pointer-events-auto flex w-[92px] select-none flex-col overflow-hidden rounded-card border border-line bg-paper/95 text-espresso-900 shadow-card backdrop-blur">
        <div className="flex touch-none">
          <button type="button" aria-label="左へまわす" className="grid h-11 flex-1 place-items-center active:bg-oat-100" onClick={() => turn(-1)} {...spin}><IconSpinLeft size={22} /></button>
          <button type="button" aria-label="右へまわす" className="grid h-11 flex-1 place-items-center active:bg-oat-100" onClick={() => turn(1)} {...spin}><IconSpinRight size={22} /></button>
        </div>
        <span aria-hidden className="-mt-1 pb-1.5 text-center text-[11px] font-bold leading-none text-muted">まわす</span>
        <div className="h-px bg-line" />
        <button type="button" className="flex min-h-11 flex-col items-center justify-center gap-0.5 py-1.5 active:bg-oat-100" onClick={() => { onTap?.(); sceneRef.current?.lookAll() }}>
          <IconIsland size={22} />
          <span className="text-[11px] font-bold leading-none">ぜんたい</span>
        </button>
      </div>
      {/* キーボード: 見ている場所を動かす（指では、世界をなぞる） */}
      <button type="button" className={KEY_BTN} onClick={() => step(-1, 0)}>左へうごかす</button>
      <button type="button" className={KEY_BTN} onClick={() => step(1, 0)}>右へうごかす</button>
      <button type="button" className={KEY_BTN} onClick={() => step(0, 1)}>おくへうごかす</button>
      <button type="button" className={KEY_BTN} onClick={() => step(0, -1)}>てまえへうごかす</button>
    </div>
  )
}
