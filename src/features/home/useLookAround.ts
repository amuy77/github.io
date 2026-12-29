import { useCallback, useState, type RefObject } from 'react'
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

  return { turned, onLook, reset }
}
