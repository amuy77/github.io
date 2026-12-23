import { createContext, useContext } from 'react'

export interface PlaySync {
  /** 遊びはじめてよい（はじめてのスマホでは、サーバーの記録が届くのを少しだけ待つ） */
  ready: boolean
  /** サーバーにも覚えてある */
  saved: boolean
}
export const PlaySyncContext = createContext<PlaySync>({ ready: true, saved: false })
/** 遊んだ記録を、サーバーにも覚えられているか（club/PlaySyncProvider.tsx が合わせている） */
export const usePlaySync = () => useContext(PlaySyncContext)
