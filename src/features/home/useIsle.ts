import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import type { DigMark } from './shop3d/islePieces'
import { A_DAY, EMPTY_ISLE, buriedOn, cellSpot, digAt, foundOn, partsOn, readIsle, totalFound, unearth, writeIsle, type IsleBook, type Near, type Unearthed } from './isle'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** パネルに出すこと: ほっているところ / 近さ / 見つけた */
export type IsleNote = { kind: 'digging' } | { kind: 'near'; near: Near } | ({ kind: 'got' } & Omit<Unearthed, 'book'>)

export interface IsleOptions {
  /** 見つけたものを覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面（見つけたときの貝がらは、ここへ足す） */
  shellKey: string | null
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** どこに何がうまっているかを決めるもと（家族で同じ・ずっと変わらないもの） */
  seed: string
  /** 3D の世界を作り直すきっかけ（作り直したら、小島の画面は終わる） */
  remake: unknown
  /** 「小島のことは、もう知っている」を覚えておく場所 */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだ小島へ行ったことがない人に（はじめの 1 回だけ） */
  onHint: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 90_000

/**
 * 小島のたからさがしの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは isle.ts、絵は 3D の世界（ShopScene の setIsle・setIsleOn・setDigs・digAt・isleShow）、画面は IsleUI.tsx。
 * 砂を押す → LaRa がほる（digAt）→ ほりおわったら（dug）、見つかったか、どれくらい近いか。
 * この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useIsle(sceneRef: RefObject<ShopScene | null>, opts: IsleOptions) {
  const { storeKey, day, seed, remake, hintKey } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<IsleBook>(() => (storeKey ? readIsle(storeKey) : EMPTY_ISLE))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readIsle(storeKey) : EMPTY_ISLE) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readIsle(storeKey))
    window.addEventListener('lara-isle', on)
    return () => window.removeEventListener('lara-isle', on)
  }, [storeKey])

  const [on, setOnState] = useState(false)
  const onRef = useRef(false)
  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v) }, [])
  const [note, setNote] = useState<IsleNote | null>(null)

  // 船についているぶひんを、3D の世界に映す（サーバーの記録と合わせたとき・世界を作り直したときも）
  const parts = partsOn(totalFound(book))
  useEffect(() => { sceneRef.current?.setIsle(parts) }, [sceneRef, parts, remake])

  // 今日ほったところ（開いている間だけ覚える）と、目じるし。だれかが見つけたら、残りの宝までの近さに変わる
  const [digs, setDigs] = useState<{ day: string; at: readonly [number, number][] }>({ day, at: [] })
  if (digs.day !== day) setDigs({ day, at: [] })
  const left = A_DAY - foundOn(book, day).length
  const marks = useMemo<DigMark[]>(() => digs.at.map(([x, z]) => {
    // 宝が出たあな・もうぜんぶ見つけたあとは、あなだけ
    const near = left ? digAt(book, day, seed, x, z) : null
    return { x, z, near: near && 'near' in near ? near.near : 0 }
  }), [digs, book, day, seed, left])
  useEffect(() => { if (on) sceneRef.current?.setDigs(marks) }, [sceneRef, on, marks])

  // まだ小島へ行ったことがない人に、1 回だけ教える
  const learn = useFirstHint(sceneRef, { lesson: 'isle', hintKey, after: HINT_AFTER_MS, remake, busy: () => onRef.current || !optsRef.current.storeKey || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、小島の画面は終わり
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setOnState(false); setNote(null) }
  useEffect(() => { onRef.current = false }, [remake])

  /** 小島の画面を始める（カメラが小島へ。LaRa は来られるなら、橋をわたって走ってくる） */
  const start = useCallback(() => {
    if (!optsRef.current.storeKey || onRef.current) return
    learn()
    sceneRef.current?.setIsleOn(true)
    setNote(null); setOn(true)
  }, [sceneRef, setOn, learn])
  /** おわる */
  const stop = useCallback(() => {
    if (!onRef.current) return
    sceneRef.current?.setIsleOn(false)
    setNote(null); setOn(false)
  }, [sceneRef, setOn])

  /** 砂のその場所を、ほってもらう */
  const tap = useCallback((x: number, z: number) => {
    const o = optsRef.current, s = sceneRef.current
    if (!o.storeKey || !onRef.current || !s) return
    s.isleHide()
    if (foundOn(readIsle(o.storeKey), o.day).length >= A_DAY) { setNote(null); return }
    setNote({ kind: 'digging' })
    s.digAt(x, z)
  }, [sceneRef])
  /** ますの番号で（キーボード・読み上げ）。ますの中に宝があれば、かならず見つかる */
  const tapCell = useCallback((i: number) => {
    const o = optsRef.current
    if (o.storeKey) tap(...cellSpot(readIsle(o.storeKey), o.day, o.seed, i))
  }, [tap])
  /** ほりおわった */
  const dug = useCallback((x: number, z: number) => {
    const o = optsRef.current, s = sceneRef.current
    if (!o.storeKey || !o.shellKey || !onRef.current) return
    // 覚えてあるものから読む（家族のだれかが、同じ宝を先に見つけていても、正しく進む）
    const now = readIsle(o.storeKey), r = digAt(now, o.day, o.seed, x, z), got = 'hit' in r ? unearth(now, o.day, o.seed, r.hit) : null
    setDigs((d) => ({ day: o.day, at: [...(d.day === o.day ? d.at : []), [x, z]] }))
    if (!got) { const near = 'near' in r ? r.near : 1; setNote({ kind: 'near', near }); if (near > 1) sound.play({ kind: 'emote', ch: near === 3 ? '!' : '♪' }); return }
    writeIsle(o.storeKey, got.book)
    writeShells(o.shellKey, earn(readShells(o.shellKey), got.shells))
    const spot = 'hit' in r ? buriedOn(o.day, o.seed)[r.hit] : { x, z }
    s?.isleShow(got.relic.id, spot.x, spot.z)
    sound.play({ kind: 'open' })
    setNote({ kind: 'got', relic: got.relic, isNew: got.isNew, shells: got.shells, part: got.part, left: got.left })
    sound.voice(itemLine(`isle.${got.relic.id}`, got.relic.line), voicePitch())
  }, [sceneRef])
  /** 見つけた宝ものをしまって、つづける */
  const more = useCallback(() => { sceneRef.current?.isleHide(); setNote(null) }, [sceneRef])

  return useMemo(() => ({
    /** 小島の画面の間 */
    on,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    /** 今日、あといくつうまっているか */
    left,
    book, note, parts, start, stop, tap, tapCell, dug, more,
  }), [on, storeKey, left, book, note, parts, start, stop, tap, tapCell, dug, more])
}
export type Isle = ReturnType<typeof useIsle>
