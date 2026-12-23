import type { Persister } from '@tanstack/react-query-persist-client'

/** お店のアプリが、読んだものを端末に残しておく場所 */
export const SHOP_CACHE_KEY = 'lara.query-cache'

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
