import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import { isMissingTable } from '@/features/publicMenu/api'
import type { ShopScene } from './shop3d/shopScene'
import { noteTopic, topicSoon } from './talkPace'
import { TREE_LOOK } from './shop3d/outside'
import { terraceStep } from './terrace'
import { readTreeSeen, treeNews, writeTreeSeen, type TreeStage } from './tree'

/**
 * LaRa の木の、みんなの来店の合計（club_trees の grown。ぴったりの数ではなく、5% くらいのきざみ）。まだ読めていなければ null。
 * - on: 読みに行ってよいか（LaRa Club を始める前のお店側では、読まずに 0 = 種を植えたところ）
 * - sample: 見本の会員証のときの、作りものの数（データベースには聞かない）
 */
export function useTreeVisits(on: boolean, sample: number | null = null): number | null {
  const q = useQuery({
    queryKey: qk.laraTree,
    enabled: on && sample === null,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_trees').select('grown').limit(1).maybeSingle()
      // まだだれも来ていない（行が無い）・データベースの更新の前: 種を植えたところ
      if (error) { if (isMissingTable(error)) return 0; throw error }
      return (data as { grown: number } | null)?.grown ?? 0
    },
  })
  return sample ?? (on ? q.data ?? null : 0)
}

export interface TreeGrowthOptions {
  /** 前に見た数を覚えておく場所（お店側と LaRa Club で別） */
  seenKey: string
  /** 「木が大きくなったみたい」を今日もう言ったか、を覚えておく場所 */
  hintKey: string
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** 動きを減らす設定: 待たずに、すぐ今の姿にする（LaRa も言わない） */
  still: boolean
  /** いまは言わない方がいいとき。その間は待つ（テラスの家具が届いているときも、そちらが先） */
  busy: () => boolean
  /** 段が上がったところを、目の前で見せた。LaRa にひとこと言ってもらう（news は低い順） */
  onNews: (news: Exclude<TreeStage, 'seed'>[], scene: ShopScene) => void
  /** 段が上がっているのに、木が画面に見えていないとき。LaRa に「見にいこう」と言ってもらう（1 日 1 回） */
  onHint: (scene: ShopScene) => void
}

/**
 * LaRa の木が育ったところを、目の前で見せる（お店側のホームと LaRa Club の「LaRa のお店」で同じ。見せ方の決まりはテラスの家具と同じ = terraceStep）。
 * - 段の中で少し大きくなった分は、だまって今の大きさにする
 * - 段が上がっていたら、前に見た姿で出しておいて、木が見えていて LaRa の手があいたときに、ぽんと育てる
 * - はじめて見る人には、今の姿をそのまま出す（もう大きい木を、育ったばかりのように言わない）
 * now: 今の合計（まだ読めていない間は null。その間は前に見た姿のまま。一度も見ていなければ、木は出さない）
 */
export function useTreeGrowth(sceneRef: RefObject<ShopScene | null>, now: number | null, opts: TreeGrowthOptions): { shown: () => number | undefined } {
  const shownRef = useRef<number | null | undefined>(undefined)
  if (shownRef.current === undefined) shownRef.current = readTreeSeen(opts.seenKey)
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const { still, day, hintKey } = opts
  useEffect(() => {
    if (now == null) return
    // 木は小さくしない: 前に見た数より少なく読めても、前のまま
    const from = shownRef.current, want = Math.max(from ?? 0, now)
    const show = () => { shownRef.current = want; writeTreeSeen(optsRef.current.seenKey, want); sceneRef.current?.setCounts({ tree: want }) }
    const news = from == null ? [] : treeNews(from, want)
    if (!news.length || still) { show(); return }
    const start = Date.now()
    let led = false
    const id = window.setInterval(() => {
      const scene = sceneRef.current
      if (!scene || document.hidden) return
      const reveal = () => { window.clearInterval(id); noteTopic(); show(); optsRef.current.onNews(news, scene) }
      const area = scene.currentArea()
      if (area === 'inside') led = false
      let told = false
      try { told = localStorage.getItem(hintKey) === day } catch { /* 覚えていなければ、もう一度言うだけ */ }
      const quiet = !optsRef.current.busy() && !topicSoon(), inView = scene.treeInView()
      const step = terraceStep({ area, inView, quiet, led, arrived: scene.residentStatus().arrived, near: scene.residentNear(TREE_LOOK[0], TREE_LOOK[1]), canHint: !told && Date.now() - start >= 9000 })
      if (step === 'show') reveal()
      else if (step === 'hint') {
        try { localStorage.setItem(hintKey, day) } catch { /* 覚えられなくても言う */ }
        noteTopic()
        optsRef.current.onHint(scene)
      }
      else if (step === 'lead' && quiet) { if (scene.leadTo(TREE_LOOK)) led = true; else if (inView) reveal() }
      else if (step === 'again') led = false
    }, 1000)
    return () => window.clearInterval(id)
  }, [now, still, day, hintKey, sceneRef])
  /** いま見せている数（お店の絵を作り直すときに、同じ姿で置き直す）。まだ一度も見せていなければ undefined */
  const shown = useCallback(() => shownRef.current ?? undefined, [])
  return useMemo(() => ({ shown }), [shown])
}
