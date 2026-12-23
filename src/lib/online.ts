import { useSyncExternalStore } from 'react'

function subscribe(cb: () => void) {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

// 読みこみ中のわく（Skeleton）が、いま画面にいくつ出ているか
let places = 0
const watchers = new Set<() => void>()
const tell = () => watchers.forEach((f) => f())
/** わくが出たら呼ぶ。返ってきた関数を、消えるときに呼ぶ */
export function holdPlace(): () => void {
  places++; tell()
  return () => { places--; tell() }
}
/** まだ読めていないところが、画面にあるか */
export function useHasPlaceholder(): boolean {
  return useSyncExternalStore((f) => { watchers.add(f); return () => watchers.delete(f) }, () => places > 0, () => false)
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true)
}
