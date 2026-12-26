import type { QueryClient } from '@tanstack/react-query'
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client'

/** 読んだものを端末に残しておく場所（お店のアプリ・LaRa Club） */
export const SHOP_CACHE_KEY = 'lara.query-cache', CLUB_CACHE_KEY = 'lara-club.query-cache'

/** ログインしていなくても見られるもの（お客さんのメニュー・お店のカレンダー）。LaRa Club では、ログアウトしても残す */
export const OPEN_TO_ALL = ['public-menu', 'public-calendar'] as const

/** 残した中身を、いますぐ消す（ログアウトしたとき）。端末への書き出しは 1〜2 秒おきなので、待たずに端末のほうも書きかえる。keep: 残すもの（だれでも見られるメニュー） */
export function forgetKept(qc: QueryClient, storageKey: string, keep: readonly string[] = []) {
  qc.getMutationCache().clear()
  qc.removeQueries({ predicate: (q) => !keep.includes(q.queryKey[0] as string) })
  try {
    const c = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as PersistedClient | null
    const queries = c?.clientState.queries.filter((q) => keep.includes(q.queryKey[0] as string)) ?? []
    if (c && queries.length) localStorage.setItem(storageKey, JSON.stringify({ ...c, clientState: { mutations: [], queries } }))
    else localStorage.removeItem(storageKey)
  } catch { try { localStorage.removeItem(storageKey) } catch { /* 使えない端末 */ } }
}

/** 端末に残す中身に、だれのものかの印をつける。ちがう人がログインしているときは、使わずに捨てる */
export function ownedPersister(base: Persister, owner: () => string): Persister {
  return {
    persistClient: (c) => base.persistClient({ ...c, buster: `${c.buster}:${owner()}` }),
    restoreClient: async () => {
      const c = await base.restoreClient(), mark = `:${owner()}`
      if (!c) return undefined
      if (c.buster.endsWith(mark)) return { ...c, buster: c.buster.slice(0, -mark.length) }
      await base.removeClient()
      return undefined
    },
    removeClient: () => base.removeClient(),
  }
}
