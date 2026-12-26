import { useCallback, useEffect, useRef, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { noteTopic, topicSoon } from './talkPace'
import { readBouquetSeen, writeBouquetSeen } from './bouquets'

/** 飾る場所が画面の外にあるとき、見えるのを待つ長さ（秒） */
const LOOK_WAIT = 25

export interface BouquetOptions {
  /** 前に見た数を覚えておく場所（お店側と LaRa Club で別） */
  seenKey: string
  /** 動きを減らす設定: 待たずに、すぐ今の姿にする（LaRa も言わない） */
  still: boolean
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など）。その間は、飾るのを待つ */
  busy: () => boolean
  /** 飾ったところ。LaRa にひとこと言ってもらう（'intro' は、はじめての花束。どうするとふえるかを教える） */
  onNews: (news: 'intro' | 'new', scene: ShopScene) => void
}

/**
 * 花束を、できたときに目の前で飾る（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは bouquets.ts。
 * お店を開いたら、まず前に見たときの数で出しておく。前よりふえていたら、お店の中にいて、飾る場所が画面に見えていて、
 * LaRa の手があいているときに「ぽん」と飾って、ひとこと言う。いくつもふえていたら、まとめて飾って、言うのは 1 回だけ。
 * - now: 今の数（まだ読めていない間は null。その間は前に見た数のまま）
 * 戻り値: いま飾ってある数を返す関数（お店の絵を作り直すとき・花壇のひとことに使う）
 */
export function useBouquets(sceneRef: RefObject<ShopScene | null>, now: number | null, opts: BouquetOptions): () => number {
  const shownRef = useRef<number | null | undefined>(undefined)
  if (shownRef.current === undefined) shownRef.current = readBouquetSeen(opts.seenKey)
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const still = opts.still
  useEffect(() => {
    if (now == null) return
    const show = () => { shownRef.current = now; writeBouquetSeen(optsRef.current.seenKey, now); sceneRef.current?.setCounts({ bouquets: now }) }
    const from = shownRef.current ?? 0
    // 前に見たまま・前より少ない（別の人で入り直した など）・動きを減らす設定: 何も言わずに、今の姿にする
    if (now <= from || still) { show(); return }
    let waited = 0
    const id = window.setInterval(() => {
      const scene = sceneRef.current
      if (!scene || document.hidden || scene.currentArea() !== 'inside' || optsRef.current.busy() || topicSoon()) return
      // 飾る場所が見えるまで、少し待つ（向きを変えて見ている人には、いつまでも出ないので、LaRa が言って飾る）
      if (!scene.bouquetInView(now) && waited++ < LOOK_WAIT) return
      window.clearInterval(id)
      noteTopic()
      show()
      optsRef.current.onNews(from === 0 ? 'intro' : 'new', scene)
    }, 1000)
    return () => window.clearInterval(id)
  }, [now, still, sceneRef])
  return useCallback(() => shownRef.current ?? 0, [])
}
