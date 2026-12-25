import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { readShells, type ShopItem } from './shells'
import { autoYard, packYard, readYard, writeYard, yardShown, type YardPiece, type YardState } from './yard'

export interface YardOptions {
  /** 置き方を覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null */
  storeKey: string | null
  /** 持ちもの（貝がらの帳面）を覚えてある場所。買ったばかりのものも、ここから読む */
  shellKey: string | null
  /** いまの持ちもの（useShells の book.owned） */
  owned: Readonly<Record<string, string>>
  /** 3D の世界を作り直すきっかけ */
  remake: unknown
  /** 「原っぱに物を置けることは、もう知っている」を覚えておく場所 */
  hintKey: string
}
const EMPTY: YardState = { put: {} }
/** 買ったものを見せに原っぱへカメラが行くとき、品が現れるまで待つ秒 */
const SHOW_WAIT = 0.75

/**
 * 原っぱに物を置く（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは yard.ts、画面は YardUI.tsx。
 * 置き方を 3D の世界（ShopScene の setYard）に映す。この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useYard(sceneRef: RefObject<ShopScene | null>, opts: YardOptions) {
  const { storeKey, owned, remake } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const [saved, setSaved] = useState<YardState>(() => (storeKey ? readYard(storeKey) : EMPTY))
  const [savedKey, setSavedKey] = useState(storeKey)
  if (savedKey !== storeKey) { setSavedKey(storeKey); setSaved(storeKey ? readYard(storeKey) : EMPTY) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setSaved(readYard(storeKey))
    window.addEventListener('lara-yard', on)
    return () => window.removeEventListener('lara-yard', on)
  }, [storeKey])

  // いま見せる並び（持っていないもの・重なったものは外してある）を、3D の世界に映す（世界を作り直したときも）
  const shownKey = JSON.stringify(yardShown(saved, owned))
  const list = useMemo(() => JSON.parse(shownKey) as YardPiece[], [shownKey])
  useEffect(() => { if (storeKey) sceneRef.current?.setYard(list) }, [sceneRef, storeKey, list, remake])

  const [edit, setEdit] = useState(false)
  /** マスを押したとき（YardUI.tsx が入れる） */
  const cellRef = useRef<(c: number, r: number) => void>(() => {})
  useEffect(() => { sceneRef.current?.setYardEdit(edit ? (c, r) => cellRef.current(c, r) : null) }, [sceneRef, edit, remake])

  const known = () => { try { localStorage.setItem(optsRef.current.hintKey, '1') } catch { /* 覚えられなければ、次も言うだけ */ } }
  return {
    /** まだ出せない（会員を読み込み中 など） */
    ready: !!storeKey,
    /** いま置いてある物 */
    list,
    /** 物を置く画面の間 */
    edit,
    cellRef,
    start: useCallback(() => { known(); setEdit(true) }, []),
    stop: useCallback(() => setEdit(false), []),
    /** 並びを替えて、覚える */
    save: useCallback((next: readonly YardPiece[]) => { const o = optsRef.current; if (o.storeKey) writeYard(o.storeKey, packYard(next)) }, []),
    /** はじめて原っぱの物を手に入れたときに 1 回だけ true（LaRa が立て札のことを教える）。聞いたら、もう言わない */
    hintOnce: useCallback((): boolean => {
      try { if (localStorage.getItem(optsRef.current.hintKey) != null) return false } catch { return false }
      known()
      return true
    }, []),
    /** 買ったあと: 原っぱの空いているところに 1 つ置いて、カメラが見に行く。piece = 置いた物（いっぱいなら null）、wait = 見せている時間（ms） */
    bought: useCallback((item: ShopItem): { piece: YardPiece | null; wait: number } => {
      const o = optsRef.current, s = sceneRef.current
      if (!o.storeKey || !o.shellKey || item.kind !== 'yard') return { piece: null, wait: 0 }
      const own = readShells(o.shellKey).owned, put = autoYard(yardShown(readYard(o.storeKey), own), item.id)
      if (!put) return { piece: null, wait: 0 }
      const wait = s?.showYard(put.piece) ?? 0
      s?.setYard(yardShown(packYard(put.list), own), wait ? SHOW_WAIT : 0)
      writeYard(o.storeKey, packYard(put.list))
      return { piece: put.piece, wait }
    }, [sceneRef]),
  }
}
export type Yard = ReturnType<typeof useYard>
