import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { isRoomKind, readShells, type ShopItem } from './shells'
import { autoPlace, ownedRoomItems, placeAt, readRoom, roomShown, setStyle, writeRoom, type RoomSlot, type RoomState, type StyleKind } from './room'

export interface RoomOptions {
  /** 置き方を覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null */
  storeKey: string | null
  /** 持ちもの（貝がらの帳面）を覚えてある場所。買ったばかりのものも、ここから読む */
  shellKey: string | null
  /** いまの持ちもの（useShells の book.owned） */
  owned: Readonly<Record<string, string>>
  /** 3D の世界を作り直すきっかけ（作り直したら、家具とかべ紙を置き直す） */
  remake: unknown
  /** 「模様替えができることは、もう知っている」を覚えておく場所（お店側と LaRa Club で別） */
  hintKey: string
}
const EMPTY: RoomState = { wall: null, floor: null, rug: null, spots: {} }
/** 買ったものを見せにお店の中へカメラが戻るとき、品が現れるまで待つ秒（カメラが着くころ） */
const SHOW_WAIT = 0.75

/**
 * 模様替え（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは room.ts、画面は RoomUI.tsx。
 * 置き方を 3D の世界（ShopScene の setRoom）に映す。この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useRoom(sceneRef: RefObject<ShopScene | null>, opts: RoomOptions) {
  const { storeKey, owned, remake } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const [saved, setSaved] = useState<RoomState>(() => (storeKey ? readRoom(storeKey) : EMPTY))
  const [savedKey, setSavedKey] = useState(storeKey)
  if (savedKey !== storeKey) { setSavedKey(storeKey); setSaved(storeKey ? readRoom(storeKey) : EMPTY) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setSaved(readRoom(storeKey))
    window.addEventListener('lara-room', on)
    return () => window.removeEventListener('lara-room', on)
  }, [storeKey])

  // いま見せる置き方（持っていないもの・こわれた中身は外してある）を、3D の世界に映す（世界を作り直したときも）
  const shownKey = JSON.stringify(roomShown(saved, owned))
  const room = useMemo(() => JSON.parse(shownKey) as RoomState, [shownKey])
  useEffect(() => {
    const s = sceneRef.current
    if (!s || !storeKey) return
    s.setRoom(room)
  }, [sceneRef, storeKey, room, remake])

  // 模様替えの間: 置き場所のしるしを出して、お店の中を見せる
  const [edit, setEdit] = useState(false)
  useEffect(() => { sceneRef.current?.setRoomEdit(edit) }, [sceneRef, edit, remake])

  /** いまの置き方（持ちものは、覚えてあるものを読み直す: 買ったばかりのものも入っている）を変えて、覚える */
  const change = useCallback((fn: (r: RoomState, owned: Readonly<Record<string, string>>) => RoomState) => {
    const o = optsRef.current
    if (!o.storeKey || !o.shellKey) return
    const own = readShells(o.shellKey).owned
    writeRoom(o.storeKey, fn(roomShown(readRoom(o.storeKey), own), own))
  }, [])

  return {
    /** まだ出せない（会員を読み込み中 など） */
    ready: !!storeKey,
    /** いまの置き方 */
    room,
    /** お店の中のものを、ひとつでも持っている（「模様替え」を出す） */
    has: useMemo(() => ownedRoomItems(owned).length > 0, [owned]),
    /** 模様替えの間 */
    edit,
    start: useCallback(() => {
      try { localStorage.setItem(optsRef.current.hintKey, '1') } catch { /* 覚えられなければ、次も言うだけ */ }
      setEdit(true)
    }, []),
    /** はじめて家具を買ったときに 1 回だけ true（LaRa が「模様替え」のことを教える）。聞いたら、もう言わない */
    hintOnce: useCallback((): boolean => {
      try {
        if (localStorage.getItem(optsRef.current.hintKey) != null) return false
        localStorage.setItem(optsRef.current.hintKey, '1')
        return true
      } catch { return false }
    }, []),
    stop: useCallback(() => setEdit(false), []),
    /** 置き場所に置く（itemId = null で、しまう） */
    place: useCallback((slotId: string, itemId: string | null) => change((r, own) => placeAt(r, slotId, itemId, own)), [change]),
    /** かべ紙・ゆか・ラグを替える（null = いつもの） */
    setStyle: useCallback((kind: StyleKind, id: string | null) => change((r, own) => setStyle(r, kind, id, own)), [change]),
    /**
     * カタログで買ったあと: 家具とかべ飾りは、空いている場所に置く（空きが無ければ、しまっておく）。かべ紙・ゆか・ラグは、すぐ替える。
     * LaRa が外にいるときは、少しの間お店の中を見せる。slot = 置いた場所（置けなかったら null）、wait = お店の中を見せている時間（ms）
     */
    bought: useCallback((item: ShopItem): { slot: RoomSlot | null; wait: number } => {
      const o = optsRef.current, s = sceneRef.current
      if (!o.storeKey || !o.shellKey || !isRoomKind(item.kind)) return { slot: null, wait: 0 }
      const own = readShells(o.shellKey).owned, cur = roomShown(readRoom(o.storeKey), own)
      let next = cur, slot: RoomSlot | null = null
      if (item.kind === 'furn' || item.kind === 'art') { const p = autoPlace(cur, item.id, own); if (p) { next = p.room; slot = p.slot } }
      else next = setStyle(cur, item.kind, item.id, own)
      if (next === cur) return { slot: null, wait: 0 }
      const wait = s?.showRoom() ?? 0
      // 品は、カメラがお店の中に着くころに現れる
      s?.setRoom(next, wait ? SHOW_WAIT : 0)
      writeRoom(o.storeKey, next)
      return { slot, wait }
    }, [sceneRef]),
  }
}
export type Room = ReturnType<typeof useRoom>
