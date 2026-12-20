import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'

export interface LookAroundOptions {
  /** 「見まわせることは、もう知っている」を覚えておく場所（お店側と LaRa Club で別） */
  hintKey: string
  /** 3D の世界を作り直すきっかけ（作り直したら、いつもの向きから） */
  remake: unknown
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・話しかけている・寝ている など） */
  busy: () => boolean
  /** まだ回したことがない人に: LaRa に「指でなぞると見まわせるよ」と言ってもらう（はじめの 1 回だけ） */
  onHint: (scene: ShopScene) => void
}

/** はじめのひとことを言うまで待つ時間（あいさつ・花壇・浜辺・テラスの話が先） */
const HINT_AFTER_MS = 14_000

/**
 * 指でお店と島を見まわす（shop3d/lookAround.ts）ための、画面側の部品（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。
 * - turned: いつもの向きから動いている（「向きを戻す」を出す）
 * - onLook: 3D の世界から「動いた / 戻った」を受け取る（ShopScene の onLook に渡す）
 * - reset: 「向きを戻す」
 * まだ一度も回したことがない人には、LaRa の手があいたときに 1 回だけ教える。自分で回せた人には言わない
 */
export function useLookAround(sceneRef: RefObject<ShopScene | null>, opts: LookAroundOptions) {
  const [turned, setTurned] = useState(false)
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const known = useRef(false)
  const learn = useCallback(() => {
    if (known.current) return
    known.current = true
    try { localStorage.setItem(optsRef.current.hintKey, '1') } catch { /* 覚えられなければ、次も言うだけ */ }
  }, [])
  const onLook = useCallback((t: boolean) => { setTurned(t); if (t) learn() }, [learn])
  const reset = useCallback(() => sceneRef.current?.resetLook(), [sceneRef])

  // 3D の世界を作り直したら、いつもの向きから始まる
  const { remake } = opts
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setTurned(false) }
  useEffect(() => {
    try { known.current = localStorage.getItem(optsRef.current.hintKey) != null } catch { known.current = false }
    if (known.current) return
    const from = Date.now() + HINT_AFTER_MS
    const id = window.setInterval(() => {
      const s = sceneRef.current
      if (known.current) { window.clearInterval(id); return }
      if (!s || Date.now() < from || document.hidden || optsRef.current.busy()) return
      window.clearInterval(id)
      learn()
      optsRef.current.onHint(s)
    }, 1000)
    return () => window.clearInterval(id)
  }, [remake, sceneRef, learn])

  return { turned, onLook, reset }
}
