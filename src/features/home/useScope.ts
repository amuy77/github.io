import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ScopeSign, ShopScene } from './shop3d/shopScene'
import { EMPTY_SCOPE, find, readScope, scopeAt, spotOf, thingNow, writeScope, type ScopeBook, type ScopeCtx, type ScopeThing } from './scope'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** パネルに出すこと: どっちを見るとよいか / 見つけた（shells が 0 なら、この時間帯に、もう見つけていたもの） */
export type ScopeNote = { kind: 'look'; sign: Exclude<ScopeSign, 'in' | 'found'> | null } | { kind: 'found'; thing: ScopeThing; isNew: boolean; shells: number }

export interface ScopeOptions {
  /** 見つけたものを覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面（見つけたときの貝がらは、ここへ足す） */
  shellKey: string | null
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** 何が、どこに見えるかを決めるもと（家族で同じ・ずっと変わらないもの） */
  seed: string
  /** いまの時間帯・本物の天気・月 */
  now: () => ScopeCtx
  /** 3D の世界を作り直すきっかけ（作り直したら、のぞくのは終わる） */
  remake: unknown
  /** 「見はらし台のことは、もう知っている」を覚えておく場所 */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだのぞいたことがない人に（はじめの 1 回だけ） */
  onHint: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 75_000
/** LaRa の「もっと右」が、ちかちか変わらないように、これだけは同じ言葉を出しておく（ミリ秒） */
const SIGN_MS = 1_100

/**
 * 見はらし台のぼうえんきょうの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは scope.ts、画面は ScopeUI.tsx、
 * のぞくカメラと「まん中に来たか」は 3D の世界（ShopScene の setScope / onScope）。
 * この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useScope(sceneRef: RefObject<ShopScene | null>, opts: ScopeOptions) {
  const { storeKey, remake, hintKey } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<ScopeBook>(() => (storeKey ? readScope(storeKey) : EMPTY_SCOPE))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readScope(storeKey) : EMPTY_SCOPE) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readScope(storeKey))
    window.addEventListener('lara-scope', on)
    return () => window.removeEventListener('lara-scope', on)
  }, [storeKey])

  const [on, setOnState] = useState(false)
  const onRef = useRef(false)
  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v) }, [])
  /** カメラが着いて、レンズが出ている */
  const [seeing, setSeeing] = useState(false)
  /** もう見つけたものが、まだいる（はじめの言葉が変わる） */
  const [again, setAgain] = useState<ScopeThing | null>(null)
  const [note, setNote] = useState<ScopeNote>({ kind: 'look', sign: null })
  const cur = useRef<{ thing: ScopeThing; at: string } | null>(null)
  const pace = useRef<{ at: number; timer: number }>({ at: 0, timer: 0 })
  useEffect(() => { const p = pace.current; return () => window.clearTimeout(p.timer) }, [])

  // まだのぞいたことがない人に、1 回だけ教える
  const learn = useFirstHint(sceneRef, { lesson: 'scope', hintKey, after: HINT_AFTER_MS, remake, busy: () => onRef.current || !optsRef.current.storeKey || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、のぞくのは終わり
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setOnState(false); setSeeing(false) }
  useEffect(() => { onRef.current = false }, [remake])

  /** のぞく（カメラが、さくの向こうの海へ。LaRa は来られるなら見に来る） */
  const start = useCallback(() => {
    const o = optsRef.current, scene = sceneRef.current
    if (!o.storeKey || !scene || onRef.current) return
    learn()
    const c = o.now(), at = scopeAt(o.day, c.part), was = readScope(o.storeKey), thing = thingNow(o.seed, at, c, was), got = was.last?.at === at
    cur.current = { thing, at }
    window.clearTimeout(pace.current.timer); pace.current.at = 0
    setAgain(got ? thing : null); setNote({ kind: 'look', sign: null }); setSeeing(false); setOn(true)
    scene.setScope({ id: thing.id, ...spotOf(o.seed, at, thing) })
  }, [sceneRef, setOn, learn])
  /** おわる */
  const stop = useCallback(() => {
    if (!onRef.current) return
    window.clearTimeout(pace.current.timer)
    sceneRef.current?.setScope(null)
    setSeeing(false); setOn(false)
  }, [sceneRef, setOn])

  /** 3D の世界からの知らせ（onScope）: 着いた・もっと右・見つけた */
  const sign = useCallback((s: ScopeSign) => {
    const o = optsRef.current, c = cur.current, p = pace.current
    if (!onRef.current || !c || !o.storeKey || !o.shellKey) return
    if (s === 'in') { setSeeing(true); p.at = performance.now() + 1_400; return }   // はじめの言葉を、少し読めるように
    window.clearTimeout(p.timer)
    if (s !== 'found') {
      const put = () => { p.at = performance.now(); setNote({ kind: 'look', sign: s }) }
      const wait = p.at + SIGN_MS - performance.now()
      if (wait <= 0) put(); else p.timer = window.setTimeout(put, wait)
      return
    }
    // 覚えてあるものから読む（家族のだれかが、ほかのスマホで先に見つけていても、正しく進む）
    const was = readScope(o.storeKey), got = find(was, c.at, o.day, c.thing.id)
    if (got) {
      writeScope(o.storeKey, got.book)
      writeShells(o.shellKey, earn(readShells(o.shellKey), got.shells))
      sound.play({ kind: 'shell', up: true })
    }
    sound.play({ kind: 'mark' })
    setNote({ kind: 'found', thing: c.thing, isNew: !!got?.isNew, shells: got?.shells ?? 0 })
    sound.voice(itemLine(`scope.${c.thing.id}`, c.thing.line), voicePitch())
    try { navigator.vibrate?.(12) } catch { /* noop */ }
  }, [])
  const nudge = useCallback((to: 'left' | 'right' | 'up' | 'down') => sceneRef.current?.scopeNudge(to), [sceneRef])

  return useMemo(() => ({
    /** のぞいている間 */
    on,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    seeing, again, book, note,
    start, stop, sign, nudge,
  }), [on, storeKey, seeing, again, book, note, start, stop, sign, nudge])
}
export type Scope = ReturnType<typeof useScope>
