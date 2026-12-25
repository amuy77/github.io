import { useCallback, useEffect, useRef, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { noteTopic, topicSoon } from './talkPace'
import { gardenNews, readGardenSeen, writeGardenSeen, type GardenNews } from './garden'

export interface GardenGrowthOptions {
  /** 前に見た姿を覚えておく場所（お店側と LaRa Club で別） */
  seenKey: string
  /** まだ一度も見せていないときに出しておく姿（植えたばかりの花壇） */
  start: number[]
  /** 動きを減らす設定: 待たずに、すぐ今の姿にする（LaRa も言わない） */
  still: boolean
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・話しかけている など）。その間は育てるのを待つ */
  busy: () => boolean
  /** 育ったところ。LaRa にひとこと言ってもらう（'intro' は、はじめて見せるとき） */
  onNews: (news: GardenNews | 'intro', scene: ShopScene) => void
}

/**
 * 花壇を育てて見せる（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。
 * お店を開いたら、まず前に見たときの姿で出しておく。前より育っていたら、花壇が画面に見えていて LaRa の手があいているときに、
 * 今の姿まで「ぽん」と育てて、LaRa がひとこと言う。前に見た姿は端末に覚えておくので、同じ育ち方を何度も言わない。
 * - now: 今の 12 マスの段階（まだ数が読めていない間は null。その間は前に見た姿のまま）
 * 戻り値: お店の絵を作るとき（作り直すとき）に出しておく姿を返す関数
 */
export function useGardenGrowth(sceneRef: RefObject<ShopScene | null>, now: number[] | null, opts: GardenGrowthOptions): () => number[] {
  const shownRef = useRef<number[] | null | undefined>(undefined)
  if (shownRef.current === undefined) shownRef.current = readGardenSeen(opts.seenKey)
  // 呼び出し側の関数（busy / onNews）は、いつも最新のものを使う
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const key = now ? now.join(',') : ''
  const still = opts.still
  useEffect(() => {
    if (!key) return
    const want = key.split(',').map(Number)
    const show = () => { shownRef.current = want; writeGardenSeen(optsRef.current.seenKey, want); sceneRef.current?.setCounts({ garden: want }) }
    const shown = shownRef.current ?? null
    const news = shown === null ? 'intro' : gardenNews(shown, want)
    // 前に見たまま・前より少ない（別の人で入り直した など）・動きを減らす設定: 何も言わずに、今の姿にする
    if (!news || still) { show(); return }
    // 育っている: 花壇が見えていて、LaRa の手があくまで待つ
    const id = window.setInterval(() => {
      const scene = sceneRef.current
      if (!scene || document.hidden || !scene.gardenInView() || optsRef.current.busy() || topicSoon()) return
      window.clearInterval(id)
      noteTopic()
      show()
      optsRef.current.onNews(news, scene)
    }, 1000)
    return () => window.clearInterval(id)
  }, [key, still, sceneRef])
  return useCallback(() => shownRef.current ?? optsRef.current.start, [])
}
