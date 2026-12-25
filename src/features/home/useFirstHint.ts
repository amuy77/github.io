import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { today } from '@/lib/dates'
import type { ShopScene } from './shop3d/shopScene'
import { lessonNow, type Lesson } from './talkPace'

export interface FirstHintOptions {
  /** 何の案内か（いくつか待っているときの順番と、間のあけ方は talkPace.ts） */
  lesson: Lesson
  /** 「もう知っている」を覚えておく場所（お店側と LaRa Club で別） */
  hintKey: string
  /** 開いてから、これだけ待ってから言う（ミリ秒。あいさつ・花壇・浜辺・テラスの話が先）。ほかのことを言ったばかりなら、もっとあと */
  after: number
  /** 3D の世界を作り直すきっかけ（作り直したら、数え直す） */
  remake: unknown
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・話しかけている・寝ている など） */
  busy: () => boolean
  /** まだしたことがない人に: LaRa に教えてもらう（はじめの 1 回だけ） */
  onHint: (scene: ShopScene) => void
}

/**
 * できること（LaRa をタップして話す・外をタップしておさんぽ・指で見まわす・つり・畑 など）を、LaRa がはじめの 1 回だけ教える。
 * いっぺんには言わない: 間をあけて、1 日に 3 つまで（talkPace.ts）
 * 返ってくる learn は「自分でできた」。先にできた人には言わない
 */
export function useFirstHint(sceneRef: RefObject<ShopScene | null>, opts: FirstHintOptions) {
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const known = useRef(false)
  const learn = useCallback(() => {
    if (known.current) return
    known.current = true
    try { localStorage.setItem(optsRef.current.hintKey, '1') } catch { /* 覚えられなければ、次も言うだけ */ }
  }, [])
  const { remake } = opts
  useEffect(() => {
    try { known.current = localStorage.getItem(optsRef.current.hintKey) != null } catch { known.current = false }
    if (known.current) return
    const from = Date.now() + optsRef.current.after
    const id = window.setInterval(() => {
      const s = sceneRef.current
      if (known.current) { window.clearInterval(id); return }
      if (!s || Date.now() < from || document.hidden || optsRef.current.busy() || !lessonNow(optsRef.current.lesson, today())) return
      window.clearInterval(id)
      learn()
      optsRef.current.onHint(s)
    }, 1000)
    return () => window.clearInterval(id)
  }, [remake, sceneRef, learn])
  return learn
}
