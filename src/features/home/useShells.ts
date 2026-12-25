import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { addBait, readFishBook, writeFishBook } from './fishing'
import { BAIT_PACK, ITEMS, baitOpen, buy, buyBait, dailyCatalog, dailyRoomCatalog, dailyYardCatalog, decorShown, floatShown, gainVisit, isForSale, readShells, setDecorOn, setFloat, writeShells, type ShellBook, type ShopItem } from './shells'

export interface ShellsOptions {
  /** 貝がらと持ちものを覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null */
  storeKey: string | null
  /** つり図鑑を覚えておく場所（えさのおかわりは、こちらに足す） */
  fishKey: string | null
  day: string
  /** 今日はお店に来た（スタンプを押した）/ 記録をつけた: おまけの貝がらがもらえる（1 日 1 回） */
  visited: boolean
  /** 3D の世界を作り直すきっかけ（作り直したら、飾りとうきを置き直す） */
  remake: unknown
  /** 「カタログがあることは、もう知っている」を覚えておく場所（お店側と LaRa Club で別） */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・話しかけている・寝ている・釣りをしている など） */
  busy: () => boolean
  /** カタログをまだ開いたことがない人に: いちばん安い品が買えるだけたまったら、LaRa に 1 回だけ教えてもらう */
  onHint: (scene: ShopScene) => void
}
const EMPTY: ShellBook = { n: 0, owned: {}, off: [], float: null, day: null, find: false, visit: false, bait: false, seen: false }
/** いちばん安い品の値段（これだけたまったら、カタログのことを教える） */
const CHEAPEST = Math.min(...ITEMS.filter(isForSale).map((i) => i.price))
/** 「+3」を見せておく時間 */
const PLUS_MS = 2600
const HINT_AFTER_MS = 12_000

/**
 * 貝がらとカタログ（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは shells.ts、画面は ShellsUI.tsx。
 * 買った飾りとうきを 3D の世界（ShopScene の setDecor / setFloat）に映す。この hook は、3D の世界を作る useEffect より**あと**に呼ぶこと
 */
export function useShells(sceneRef: RefObject<ShopScene | null>, opts: ShellsOptions) {
  const { storeKey, day, visited, remake } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const [book, setBook] = useState<ShellBook>(() => (storeKey ? readShells(storeKey) : EMPTY))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readShells(storeKey) : EMPTY) }
  // ふえたとき（釣れた・拾った・おまけ）は、貝がらの数のそばに「+3」を少しの間見せる
  const [plus, setPlus] = useState<{ n: number; id: number } | null>(null)
  const last = useRef<{ key: string | null; n: number }>({ key: storeKey, n: book.n })
  useEffect(() => {
    if (!storeKey) return
    // quiet: ほかのスマホの分と合わせただけ（いまもらったわけではないので「+3」は出さない）
    const on = (e: Event) => {
      const b = readShells(storeKey), quiet = e instanceof CustomEvent && !!(e.detail as { quiet?: boolean } | null)?.quiet
      const was = last.current
      if (!quiet && was.key === storeKey && b.n > was.n) setPlus((p) => ({ n: b.n - was.n, id: (p?.id ?? 0) + 1 }))
      last.current = { key: storeKey, n: b.n }
      setBook(b)
    }
    last.current = { key: storeKey, n: readShells(storeKey).n }
    window.addEventListener('lara-shells', on)
    return () => window.removeEventListener('lara-shells', on)
  }, [storeKey])
  useEffect(() => {
    if (!plus) return
    const id = window.setTimeout(() => setPlus(null), PLUS_MS)
    return () => window.clearTimeout(id)
  }, [plus])

  // 来た日のおまけ（1 日 1 回）
  useEffect(() => {
    if (!storeKey || !visited) return
    const next = gainVisit(readShells(storeKey), day)
    if (next) writeShells(storeKey, next)
  }, [storeKey, day, visited])

  // 買った飾りとうきを、3D の世界に映す（世界を作り直したときも）
  const decor = decorShown(book), float = floatShown(book)
  const decorKey = decor.join(',')
  useEffect(() => {
    const s = sceneRef.current
    if (!s || !storeKey) return
    s.setDecor(decorKey ? decorKey.split(',') : [])
    s.setFloat(float)
  }, [sceneRef, storeKey, decorKey, float, remake])

  // カタログをまだ開いたことがない人に、1 回だけ教える
  const known = useRef(false)
  useEffect(() => {
    try { known.current = localStorage.getItem(optsRef.current.hintKey) != null } catch { known.current = false }
    if (known.current) return
    const from = Date.now() + HINT_AFTER_MS
    const id = window.setInterval(() => {
      const s = sceneRef.current, o = optsRef.current
      if (known.current) { window.clearInterval(id); return }
      if (!s || !o.storeKey || Date.now() < from || document.hidden || o.busy()) return
      const b = readShells(o.storeKey)
      if (b.seen) { known.current = true; window.clearInterval(id); return }
      if (b.n < CHEAPEST) return
      window.clearInterval(id)
      known.current = true
      try { localStorage.setItem(o.hintKey, '1') } catch { /* 覚えられなければ、次も言うだけ */ }
      o.onHint(s)
    }, 1000)
    return () => window.clearInterval(id)
  }, [remake, sceneRef])

  const change = useCallback((fn: (b: ShellBook) => ShellBook | null): boolean => {
    const key = optsRef.current.storeKey
    if (!key) return false
    const next = fn(readShells(key))
    if (!next) return false
    writeShells(key, next)
    return true
  }, [])

  return {
    book,
    /** まだ出せない（会員を読み込み中 など） */
    ready: !!storeKey,
    /** いま持っている貝がら */
    n: book.n,
    /** ふえたばかりの数（少しの間だけ） */
    plus,
    /** 今日のカタログ（島とつりのもの 4 つ） */
    catalog: dailyCatalog(day),
    /** 今日のカタログ（お店の中のもの 4 つ。模様替えで使う） */
    roomCatalog: dailyRoomCatalog(day),
    /** 今日のカタログ（原っぱのもの 4 つ） */
    yardCatalog: dailyYardCatalog(day),
    /** 今日は、えさのおかわりができる */
    baitOpen: baitOpen(book, day),
    /** カタログを開いた（LaRa は、もう教えなくていい） */
    opened: useCallback(() => {
      known.current = true
      try { localStorage.setItem(optsRef.current.hintKey, '1') } catch { /* noop */ }
      change((b) => (b.seen ? null : { ...b, seen: true }))
    }, [change]),
    /** 買う（できたら true）。飾りはすぐ島に置かれ、うきはすぐ替わる（お店の中のものを置くのは useRoom の bought） */
    buy: useCallback((item: ShopItem) => change((b) => buy(b, item.id, optsRef.current.day)), [change]),
    /** えさのおかわり（1 日 1 回。できたら true） */
    buyBait: useCallback(() => {
      const o = optsRef.current
      if (!o.fishKey || !change((b) => buyBait(b, o.day))) return false
      writeFishBook(o.fishKey, addBait(readFishBook(o.fishKey), o.day, BAIT_PACK.n))
      return true
    }, [change]),
    /** 飾りを置く / しまう */
    setDecorOn: useCallback((id: string, on: boolean) => { change((b) => setDecorOn(b, id, on)) }, [change]),
    /** うきを替える（null = いつものうき） */
    setFloat: useCallback((id: string | null) => { change((b) => setFloat(b, id)) }, [change]),
  }
}
export type Shells = ReturnType<typeof useShells>
