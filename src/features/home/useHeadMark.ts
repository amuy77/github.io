import { useEffect, useRef, useState, type RefObject } from 'react'

export type Point = { x: number; y: number }

/** 画面のはしから、しるしまでのすきま（px） */
const EDGE = 8

/**
 * 頭の位置（x, y）から、しるしを出す場所を決める。half: しるしの幅の半分（px）。
 * 画面のはしにいるときは、しるしが切れないよう内側へ寄せる（スマホでは、夜 LaRa が寝るところが右のはしぎりぎり）。
 * 画面の外・上のボタンの帯・下のボタンの帯にかかるときは null
 */
export function placeMark(x: number, y: number, box: { width: number; height: number }, half: number): Point | null {
  if (!(x > 0 && x < box.width && y > 130 && y < box.height - 70)) return null
  const side = Math.min(half + EDGE, box.width / 2)
  return { x: Math.min(Math.max(x, side), box.width - side), y }
}

/**
 * だれか（LaRa・島のお客さん）の頭の上に出すしるしの場所（3D の画面の中の座標）。歩くのについていくよう、ときどき見直す。
 * 場所の決め方は placeMark（null のときは、しるしを出さない）
 */
export function useHeadMark(on: boolean, boxRef: RefObject<HTMLElement | null>, at: () => Point | null | undefined, half: number, every = 250): Point | null {
  const [pos, setPos] = useState<Point | null>(null)
  const atRef = useRef(at)
  useEffect(() => { atRef.current = at })
  useEffect(() => {
    if (!on) return
    const place = () => {
      const p = atRef.current(), box = boxRef.current?.getBoundingClientRect()
      if (!p || !box) { setPos(null); return }
      const next = placeMark(Math.round(p.x - box.left), Math.round(p.y - box.top), box, half)
      setPos((was) => (next && was && Math.abs(was.x - next.x) < 3 && Math.abs(was.y - next.y) < 3 ? was : next))
    }
    place()
    const id = window.setInterval(place, every)
    return () => window.clearInterval(id)
  }, [on, boxRef, half, every])
  return on ? pos : null
}
