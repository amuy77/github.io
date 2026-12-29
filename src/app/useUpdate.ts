import { useSyncExternalStore } from 'react'
import { updateStore } from './updateCheck'

/** 新しい版が公開されているか（まだ確かめていない・いちばん新しい・もっと新しい版がある） */
export const useUpdateState = () => useSyncExternalStore(updateStore.subscribe, updateStore.state)
/** 「更新」を押して、入れかえている間か */
export const useUpdating = () => useSyncExternalStore(updateStore.subscribe, updateStore.updating)
