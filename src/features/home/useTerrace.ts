import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { TERRACE_LOOK } from './shop3d/outside'
import { readTerraceSeen, terraceNews, writeTerraceSeen, type TerraceItem } from './terrace'

export interface TerraceGrowthOptions {
  /** 前に見た数を覚えておく場所（お店側と LaRa Club で別） */
  seenKey: string
  /** 「テラスに何か届いたよ」を今日もう言ったか、を覚えておく場所 */
  hintKey: string
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** 動きを減らす設定: 待たずに、すぐ今の姿にする（LaRa も言わない） */
  still: boolean
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・話しかけている など）。その間は待つ */
  busy: () => boolean
  /** 届いた家具を、目の前で見せたところ。LaRa にひとこと言ってもらう（arrived は届いた順） */
  onNews: (arrived: TerraceItem[], scene: ShopScene) => void
  /** 届いているのに、テラスが画面に見えていないとき。LaRa に「見にいこう」と言ってもらう（1 日 1 回） */
  onHint: (scene: ShopScene) => void
}

/**
 * テラスの家具を、届いたときに目の前で見せる（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。
 * お店を開いたら、まず前に見たときの数で出しておく。前より増えていたら、
 * - テラスが画面に見えていて LaRa の手があいているとき: 「ぽん」と出して、LaRa がひとこと言う
 * - テラスが見えていないとき（スマホでお店の中を見ている など）: LaRa が 1 日 1 回「テラスに何か届いたよ。『そと』から見にいこう」と教える。
 *   LaRa が外に出たら、その家具のそばまで自分で歩いていく（カメラがついていくので、テラスが見える）。着いたら見せる
 * 前に見た数は端末に覚えておくので、同じ家具を何度も言わない。
 * - now: 今の家具の数（まだ数が読めていない間は null。その間は前に見た数のまま）
 */
export function useTerraceGrowth(sceneRef: RefObject<ShopScene | null>, now: number | null, opts: TerraceGrowthOptions): { shown: () => number } {
  const shownRef = useRef<number | null | undefined>(undefined)
  if (shownRef.current === undefined) shownRef.current = readTerraceSeen(opts.seenKey)
  // 呼び出し側の関数（busy / onNews / onHint）は、いつも最新のものを使う
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const { still, day, hintKey } = opts
  useEffect(() => {
    if (now == null) return
    const show = () => { shownRef.current = now; writeTerraceSeen(optsRef.current.seenKey, now); sceneRef.current?.setCounts({ terrace: now }) }
    const from = shownRef.current ?? 0
    const arrived = terraceNews(from, now)
    // 前に見たまま・前より少ない（別の人で入り直した など）・動きを減らす設定: 何も言わずに、今の姿にする
    if (!arrived.length || still) { show(); return }
    // 届いている: テラスが見えていて、LaRa の手があくまで待つ。見えていなければ、1 日 1 回だけ教える
    const start = Date.now()
    let led = false
    const id = window.setInterval(() => {
      const scene = sceneRef.current
      if (!scene || document.hidden || optsRef.current.busy()) return
      const area = scene.currentArea()
      // 案内している途中は、LaRa が着くまで待つ（途中で別の場所へ呼ばれたら、そこに着いたときに見えていれば見せる）
      if (scene.terraceInView(from) && !(led && area === 'outside' && !scene.residentStatus().arrived)) {
        window.clearInterval(id)
        show()
        optsRef.current.onNews(arrived, scene)
        return
      }
      // LaRa が外にいるのに見えていない: その家具のそばまで、LaRa が自分で歩いていく（1 回だけ）
      if (area === 'outside') { if (!led) led = scene.leadTo(TERRACE_LOOK[from]); return }
      if (area !== 'inside' || Date.now() - start < 9000) return
      let told = false
      try { told = localStorage.getItem(hintKey) === day } catch { /* 覚えていなければ、もう一度言うだけ */ }
      if (told) return
      try { localStorage.setItem(hintKey, day) } catch { /* 覚えられなくても言う */ }
      optsRef.current.onHint(scene)
    }, 1000)
    return () => window.clearInterval(id)
  }, [now, still, day, hintKey, sceneRef])
  /** いま見せている家具の数（お店の絵を作り直すときに、同じ数で置き直す） */
  const shown = useCallback(() => shownRef.current ?? 0, [])
  return useMemo(() => ({ shown }), [shown])
}
