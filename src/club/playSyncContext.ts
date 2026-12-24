import { createContext, useContext } from 'react'
import type { ShopId } from './finds'

export interface PlaySync {
  /** いま遊んでいるのは、だれのお店か（自分だけのお店か、家族でいっしょのお店）。会員がまだ分からない間は null */
  shop: ShopId | null
  /** 遊びはじめてよい（はじめてのスマホでは、サーバーの記録が届くのを少しだけ待つ） */
  ready: boolean
  /** サーバーにも覚えてある */
  saved: boolean
  /** いますぐ合わせる（家族とつながる前・ぬける前に、遊んだばかりの分も送っておく）。圏外でも、少しだけ待って先へ進む */
  flush: () => Promise<void>
}
export const PlaySyncContext = createContext<PlaySync>({ shop: null, ready: true, saved: false, flush: async () => {} })
/** 遊んだ記録を、サーバーにも覚えられているか（club/PlaySyncProvider.tsx が合わせている） */
export const usePlaySync = () => useContext(PlaySyncContext)
