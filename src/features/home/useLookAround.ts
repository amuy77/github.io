import { useCallback, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { useFirstHint, type FirstHintOptions } from './useFirstHint'

export type LookAroundOptions = Omit<FirstHintOptions, 'after' | 'lesson'>

/** はじめのひとことを言うまで待つ時間（あいさつ・花壇・浜辺・テラスの話が先） */
const HINT_AFTER_MS = 20_000

/**
 * 指でお店と島を見わたす（shop3d/lookAround.ts）ための、画面側の部品（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。
 * まわす・ぜんたい のボタンは LookPad.tsx。
 * - turned: いつもの向き・場所から動いている（「向きを戻す」を出す）
 * - onLook: 3D の世界から「動いた / 戻った」を受け取る（ShopScene の onLook に渡す）
 * - reset: 「向きを戻す」
 * - low / lookBottom: 下のボタンの枠に low を付けると、その高さを 3D の世界が聞きに来る（ShopScene の lookBottom に渡す）。
 *   「ぜんたい」で、島がボタンにかくれないように。夜空のボタンや「向きを戻す」で段がふえたら、収め直してもらう
 * まだ一度も動かしたことがない人には、LaRa の手があいたときに 1 回だけ教える。自分で動かせた人には言わない
 */
export function useLookAround(sceneRef: RefObject<ShopScene | null>, opts: LookAroundOptions) {
  const [turned, setTurned] = useState(false)
  // まだ動かしたことがない人には、LaRa がはじめの 1 回だけ教える。自分で動かせた人には言わない
  const learn = useFirstHint(sceneRef, { ...opts, lesson: 'look', after: HINT_AFTER_MS })
  const onLook = useCallback((t: boolean) => { setTurned(t); if (t) learn() }, [learn])
  const reset = useCallback(() => sceneRef.current?.resetLook(), [sceneRef])

  // 3D の世界を作り直したら、いつもの向きから始まる
  const { remake } = opts
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setTurned(false) }

  const lowEl = useRef<HTMLElement | null>(null), lowWatch = useRef<ResizeObserver | null>(null)
  const low = useCallback((node: HTMLElement | null) => {
    lowWatch.current?.disconnect(); lowWatch.current = null
    lowEl.current = node
    // 見はじめたときにも 1 回呼ばれる。枠がなくなったとき（模様替えの間）は、こちらから知らせる
    if (node && typeof ResizeObserver !== 'undefined') { lowWatch.current = new ResizeObserver(() => sceneRef.current?.refitAll()); lowWatch.current.observe(node) }
    else sceneRef.current?.refitAll()
  }, [sceneRef])
  const lookBottom = useCallback(() => lowEl.current?.offsetHeight ?? null, [])

  return { turned, onLook, reset, low, lookBottom }
}
