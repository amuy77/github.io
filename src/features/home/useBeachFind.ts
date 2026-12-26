import { useEffect, useRef, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { noteTopic, topicSoon } from './talkPace'
import { BEACH_SPOTS, beachSpot } from './beach'

/** 指で押せる大きさ（44px）の半分。候補のまわりも空いているかを見る */
const HALF = 22

export interface BeachFindOptions {
  day: string
  /** 今日はまだ拾っていない（拾ったあとは false。消える動きは 3D の側がするので、ここでは片づけない） */
  waiting: boolean
  /** 3D の世界を作り直すきっかけ（作り直したら置き直す） */
  remake: unknown
  /** 「今日はもう教えた」を覚えておく場所（お店側と LaRa Club で別） */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・話しかけている・寝ている など） */
  busy: () => boolean
  /** 落ちているのに気づいた: LaRa にひとこと言ってもらう（1 日 1 回） */
  onHint: (scene: ShopScene) => void
}

/**
 * 浜辺に落ちているもの（1 日 1 つ）を、3D の砂浜に置く（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。
 * 画面の形で見えている砂浜がちがうので、いま画面に見えていて、ボタンなどの下になっていない候補の中から、その日の場所を選ぶ。
 * 置いたあと、まだ拾われていなければ、LaRa の手があいたときに 1 日 1 回だけ「何か光ってるよ」と教える（小さな光だけでは気づきにくいので）。
 * この hook は、3D の世界を作る useEffect より**あと**に呼ぶこと（作られたあとの世界に置くので）
 */
export function useBeachFind(sceneRef: RefObject<ShopScene | null>, boxRef: RefObject<HTMLElement | null>, opts: BeachFindOptions) {
  const { day, waiting, remake } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  useEffect(() => {
    if (!waiting) return
    let hint = 0
    // 画面の並びとカメラが落ち着いてから選ぶ
    const id = window.setTimeout(() => {
      const scene = sceneRef.current, el = boxRef.current
      if (!scene || !el) return
      // 3D の絵（canvas）がいちばん上に出ている所だけ。ボタンや吹き出しの下は数えない（さわれない飾りの重なりは elementFromPoint が飛ばす）
      const free = (x: number, y: number) => { const hit = document.elementFromPoint(x, y); return !!hit && hit.tagName === 'CANVAS' && el.contains(hit) }
      const ok = BEACH_SPOTS.map((_, i) => i).filter((i) => {
        const p = scene.groundScreenPos(...BEACH_SPOTS[i])
        return free(p.x, p.y) && free(p.x - HALF, p.y) && free(p.x + HALF, p.y) && free(p.x, p.y - HALF * 2) && free(p.x, p.y + HALF)
      })
      scene.setTreasure(beachSpot(day, ok))
      // 1 日 1 回、気づいて教える。置いてすぐではなく、ひと呼吸おいてから（あいさつや花壇の話が先）
      const o = optsRef.current
      let said: string | null = null
      try { said = localStorage.getItem(o.hintKey) } catch { /* 覚えていなければ、もう一度言うだけ */ }
      if (said === day) return
      const from = Date.now() + 6000
      hint = window.setInterval(() => {
        const s = sceneRef.current
        if (!s || s !== scene) { window.clearInterval(hint); return }
        if (!s.treasureWaiting()) { window.clearInterval(hint); return }
        if (Date.now() < from || document.hidden || optsRef.current.busy() || topicSoon()) return
        window.clearInterval(hint)
        noteTopic()
        try { localStorage.setItem(optsRef.current.hintKey, day) } catch { /* noop */ }
        optsRef.current.onHint(s)
      }, 1000)
    }, 700)
    return () => { window.clearTimeout(id); window.clearInterval(hint) }
  }, [day, waiting, remake, sceneRef, boxRef])
}
