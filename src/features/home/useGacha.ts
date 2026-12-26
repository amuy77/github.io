import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { DUP_SHELLS, EMPTY_GACHA, GACHA_T, capsuleColor, pull, readGacha, turnsLeft, writeGacha, type GachaBook } from './gacha'
import { earn, readShells, receive, songsOwned, wearShown, writeShells, type ShellBook, type ShopItem } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** いまの場面: off（していない）/ ready（まわす前）/ turning（まわして、カプセルが開くまで）/ got（出たものを見せている） */
export type GachaStage = 'off' | 'ready' | 'turning' | 'got'
/** 出たもの。dup = もう持っていたので、貝がら（shells）になった */
export interface GachaGot { item: ShopItem; dup: boolean; shells: number }

export interface GachaOptions {
  /** 何回まわしたかを覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらと持ちものを覚えておく場所（出たものは、ここへ足す） */
  shellKey: string | null
  /** いまの持ちもの（useShells の book） */
  book: ShellBook
  day: string
  /** お店に来た日の数（LaRa Club はスタンプの数、お店側は記録をつけた日の数）。まだ読めていない間は null */
  total: number | null
  /** 何が出るかを決めるもと（会員番号など。人ごとにちがって、ずっと変わらないもの） */
  seed: string
  /** 動きを減らす設定: まわる動きは無しで、すぐ見せる */
  still: boolean
  /** 3D の世界を作り直すきっかけ（作り直したら、ガチャは終わる） */
  remake: unknown
  /** 「ガチャがあることは、もう知っている」を覚えておく場所（お店側と LaRa Club で別） */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだまわしたことがなくて、まわせる人に: LaRa に「お店の前のガチャ、まわせるよ」と言ってもらう（はじめの 1 回だけ） */
  onHint: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 16_000

/**
 * 来店ガチャの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは gacha.ts、絵は 3D の世界（ShopScene の setGacha / turnGacha）、画面は GachaUI.tsx。
 * 覚えるのは、カプセルが開いたとき（1 回まわしたこと・出たもの・貝がらを、いっしょに）。開く前にアプリを閉じたら、まわしていないのと同じ
 * （何が出るかは決まっているので、次に開いても同じものが出る）。この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useGacha(sceneRef: RefObject<ShopScene | null>, opts: GachaOptions) {
  const { storeKey, book: shells, total, remake, hintKey } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const [stage, setStageState] = useState<GachaStage>('off')
  const stageRef = useRef<GachaStage>('off')
  const setStage = useCallback((s: GachaStage) => { stageRef.current = s; setStageState(s) }, [])
  const [got, setGot] = useState<GachaGot | null>(null)
  const timers = useRef<number[]>([])
  const clear = useCallback(() => { for (const id of timers.current) window.clearTimeout(id); timers.current = [] }, [])

  // 何回まわしたか（端末に覚えてある）。まわしたとき・サーバーの記録と合わせたときに読み直す
  const [book, setBook] = useState<GachaBook>(() => (storeKey ? readGacha(storeKey) : EMPTY_GACHA))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readGacha(storeKey) : EMPTY_GACHA) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readGacha(storeKey))
    window.addEventListener('lara-gacha', on)
    return () => window.removeEventListener('lara-gacha', on)
  }, [storeKey])
  const ready = !!storeKey && total !== null
  const left = ready ? turnsLeft(total, book) : 0

  // まわせる日は、機械の三日月が光る。身につけるものと、うたも、3D の世界に映す（世界を作り直したときも）
  const can = left > 0
  useEffect(() => { sceneRef.current?.setGachaReady(can) }, [sceneRef, can, remake])
  const wearKey = wearShown(shells).join(','), songKey = songsOwned(shells).join(',')
  useEffect(() => { sceneRef.current?.setWear(wearKey ? wearKey.split(',') : []) }, [sceneRef, wearKey, remake])
  useEffect(() => { sceneRef.current?.setSongs(songKey ? songKey.split(',') : []) }, [sceneRef, songKey, remake])

  // まだまわしたことがない人に、1 回だけ教える（まわせるときだけ）
  const learn = useFirstHint(sceneRef, { lesson: 'gacha', hintKey, after: HINT_AFTER_MS, remake, busy: () => !can || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、ガチャは終わり
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setStageState('off'); setGot(null) }
  useEffect(() => { stageRef.current = 'off'; clear(); return clear }, [remake, clear])

  /** ガチャを始める（カメラが機械へ。LaRa は来られるなら見に来る） */
  const start = useCallback(() => {
    const o = optsRef.current
    if (!o.storeKey || o.total === null || stageRef.current !== 'off') return
    learn()
    sceneRef.current?.setGacha(true)
    setGot(null); setStage('ready')
  }, [sceneRef, setStage, learn])

  /** おわる */
  const stop = useCallback(() => {
    clear()
    if (stageRef.current === 'off') return
    sound.play({ kind: 'song', id: null })
    sceneRef.current?.setGacha(false)
    setGot(null); setStage('off')
  }, [sceneRef, setStage, clear])

  /** 1 回まわす */
  const turn = useCallback(() => {
    const o = optsRef.current, scene = sceneRef.current
    if (!o.storeKey || !o.shellKey || o.total === null || !scene || (stageRef.current !== 'ready' && stageRef.current !== 'got')) return
    const b = readGacha(o.storeKey)
    if (turnsLeft(o.total, b) <= 0) { setGot(null); setStage('ready'); return }
    const p = pull(o.seed, b, readShells(o.shellKey).owned)
    clear()
    sound.play({ kind: 'song', id: null })
    setGot(null); setStage('turning')
    scene.turnGacha(capsuleColor(p.item))
    const later = (fn: () => void, sec: number) => { timers.current.push(window.setTimeout(fn, sec * 1000)) }
    if (!o.still) {
      later(() => sound.play({ kind: 'crank' }), GACHA_T.crank)
      later(() => sound.play({ kind: 'crank' }), GACHA_T.crank2)
      later(() => sound.play({ kind: 'capsule' }), GACHA_T.drop)
      later(() => { sound.play({ kind: 'open' }); sceneRef.current?.gachaCheer(p.dup) }, GACHA_T.open)
    } else later(() => sound.play({ kind: 'open' }), 0)
    later(() => {
      const now = optsRef.current
      if (!now.storeKey || !now.shellKey) return
      writeGacha(now.storeKey, p.book)
      const had = readShells(now.shellKey)
      writeShells(now.shellKey, p.dup ? earn(had, DUP_SHELLS) : receive(had, p.item.id, now.day))
      setGot({ item: p.item, dup: p.dup, shells: p.dup ? DUP_SHELLS : 0 }); setStage('got')
      sound.voice(itemLine(`shop.${p.item.id}`, p.item.line), voicePitch())
    }, o.still ? 0.3 : GACHA_T.show)
  }, [sceneRef, setStage, clear])

  /** LaRa のうたをきく */
  const sing = useCallback((id: string) => sceneRef.current?.sing(id), [sceneRef])

  return useMemo(() => ({
    stage, got,
    /** ガチャをしている（下のボタンをガチャのパネルに替える・LaRa のひとりごとを止める） */
    on: stage !== 'off',
    /** あと何回まわせるか */
    left,
    /** 始められる（会員とスタンプが読めている） */
    ready,
    start, stop, turn, sing,
  }), [stage, got, left, ready, start, stop, turn, sing])
}
export type Gacha = ReturnType<typeof useGacha>
