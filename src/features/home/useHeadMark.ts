import { useEffect, useRef, useState, type RefObject } from 'react'

export type Point = { x: number; y: number }

/**
 * だれか（LaRa・島のお客さん）の頭の上に出すしるしの場所（3D の画面の中の座標）。歩くのについていくよう、ときどき見直す。
 * 画面の外・上のボタンの帯・下のボタンの帯にかかるときは null（そのときは、しるしを出さない）
 */
export function useHeadMark(on: boolean, boxRef: RefObject<HTMLElement | null>, at: () => Point | null | undefined, every = 250): Point | null {
  const [pos, setPos] = useState<Point | null>(null)
  const atRef = useRef(at)
  useEffect(() => { atRef.current = at })
  useEffect(() => {
    if (!on) return
    const place = () => {
      const p = atRef.current(), box = boxRef.current?.getBoundingClientRect()
      if (!p || !box) { setPos(null); return }
      const x = Math.round(p.x - box.left), y = Math.round(p.y - box.top)
      const inside = x > 40 && x < box.width - 40 && y > 130 && y < box.height - 70
      setPos((was) => (!inside ? null : was && Math.abs(was.x - x) < 3 && Math.abs(was.y - y) < 3 ? was : { x, y }))
    }
    place()
    const id = window.setInterval(place, every)
    return () => window.clearInterval(id)
  }, [on, boxRef, every])
  return on ? pos : null
}
