import { useEffect, useRef } from 'react'
import { getSupabase } from '@/lib/supabase/client'
import { useSession } from '@/features/auth/useSession'
import { useShopMembers } from '@/features/settings/shopHooks'
import { isMissingTable } from '@/features/publicMenu/api'
import { useToast } from '@/components/ui/Toast'
import { startPlayLoop } from './playLoop'
import { playLocal, shopLocal, syncPlay, type PlayKeys, type PlayStore } from './playSync'

/** お店側のホームが、このスマホに覚えている場所（menu と buddy は、お客さんの LaRa Club だけのもの。お店側では使わない） */
export const SHOP_PLAY_KEYS: PlayKeys = {
  finds: 'lara.album', fish: 'lara.fish', shells: 'lara.shells', room: 'lara.room', yard: 'lara.yard', farm: 'lara.farm', scope: 'lara.scope', isle: 'lara.isle', hide: 'lara.hide', sweets: 'lara.sweets', castle: 'lara.castle', stars: 'lara.stars', tunes: 'lara.tunes', kites: 'lara.kites', rolls: 'lara.rolls', lattes: 'lara.lattes', clothes: 'lara.clothes',
  guests: 'lara.guests', events: 'lara.events', gacha: 'lara.gacha', ball: 'lara.home.ballBest', menu: 'lara.menu', buddy: 'lara.buddy', mark: 'lara.play',
}
/** 開いている間、ほかの人が遊んだ分を見に行く間 */
const WATCH_MS = 60_000

/** お店の 1 行（shop_play。お店の人みんなで使う） */
const storeOf = (shopId: string, onTable: (there: boolean) => void): PlayStore => ({
  async load() {
    const { data, error } = await getSupabase().from('shop_play').select('data, rev').eq('shop_id', shopId).maybeSingle()
    if (error) { if (isMissingTable(error)) onTable(false); throw error }
    return data as { data: unknown; rev: number } | null
  },
  async save(data, rev) {
    const t = getSupabase().from('shop_play')
    if (!rev) {
      const { error } = await t.insert({ shop_id: shopId, data })
      if (error?.code === '23505') return false   // ほかの人が先に作っていた
      if (error) throw error
      return true
    }
    const { data: rows, error } = await t.update({ data }).eq('shop_id', shopId).eq('rev', rev).select('rev')
    if (error) throw error
    return (rows ?? []).length > 0
  },
})
/** 2 つのタブが同時に合わせないように、順番に（使えないブラウザでは、そのまま） */
const inTurn = (fn: () => Promise<unknown>) => (navigator.locks ? navigator.locks.request('lara-shop-play', fn) : fn())

/**
 * お店の人みんなの LaRa の島を、ひとつにする（だれかのスマホで置いたソファや、つった魚が、ほかの人のスマホにも出る）。
 * 遊びはいつも、このスマホの記録で動く（圏外でも遊べる）。サーバーとは、開いたとき・戻ってきたとき・遊んで少したったときに合わせるだけ。
 * 合わせられなくても（圏外・データベースの更新の前）、だまって次の機会を待つ。お客さんの LaRa Club の分は club/PlaySyncProvider.tsx
 */
export function useShopPlaySync() {
  const { userId } = useSession()
  const members = useShopMembers().data
  const shopId = members?.find((m) => m.user_id === userId)?.shop_id ?? null, two = members?.length === 2
  const toast = useToast()
  const refs = useRef({ toast, two })
  useEffect(() => { refs.current = { toast, two } })
  useEffect(() => {
    if (!shopId) return
    let alive = true, table = true
    const local = shopLocal(playLocal(SHOP_PLAY_KEYS, () => alive)), store = storeOf(shopId, (there) => { table = there })
    const once = async (pull: boolean) => {
      // 表がまだ無い（データベースの更新の前）: 次にアプリを開くまで、もう聞かない
      if (!table) return true
      try {
        let ok = false
        await inTurn(async () => {
          if (!alive) return
          const first = local.mark().base === null, mine = local.read(), played = !!(mine.fish || mine.shells || mine.room || mine.yard || mine.farm)
          ok = (await syncPlay(local, store, pull)) === 'ok'
          // べつべつに遊んでいた島が、はじめてひとつになった（サーバーに、だれかの島がもうあった）
          if (alive && ok && first && played && local.mark().rev > 1) {
            refs.current.toast(refs.current.two ? 'ふたりの島が、ひとつになったよ〜' : 'みんなの島が、ひとつになったよ〜', 'success')
          }
        })
        return ok
      } catch { return false /* 圏外など: 次の機会に */ }
    }
    const loop = startPlayLoop(once, WATCH_MS)
    return () => { alive = false; loop.stop() }
  }, [shopId])
}
