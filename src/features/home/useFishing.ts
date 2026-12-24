import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { baitLeft, castPlan, isBig, readFishBook, recordCatch, rollFish, rollSize, writeFishBook, type Fish, type FishBook, type FishCtx } from './fishing'
import { catchShells, earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/**
 * 釣りのいまの場面:
 * off（していない）/ ready（投げる前）/ cast（うきが飛んでいる）/ wait（待っている）/ bite（沈んだ。いま引く）/ landing（釣り上げている）/ got（釣れた）
 */
export type FishStage = 'off' | 'ready' | 'cast' | 'wait' | 'bite' | 'landing' | 'got'
/** 投げる前に LaRa が言うこと: はじめ / 早すぎた / 遅かった */
export type FishNote = 'start' | 'early' | 'late'
/** shells = この 1 匹でもらえた貝がら（features/home/shells.ts） */
export interface FishCatch { fish: Fish; size: number | null; isNew: boolean; isBest: boolean; big: boolean; shells: number }

export interface FishingOptions {
  /** 図鑑を覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（釣りは始められない） */
  storeKey: string | null
  /** 貝がらを覚えておく場所（釣れたら、ここへ足す） */
  shellKey: string | null
  day: string
  /** いまの海（時間帯・天気・月）。何が釣れるかが変わる */
  sea: () => Omit<FishCtx, 'visited'>
  /** 今日はお店に来た（スタンプを押した）/ 記録をつけた: えさがふえて、来た日だけの生きものがまじる */
  visited: boolean
  /** 動きを減らす設定: ちょんちょん無しで、すぐ沈んで、ゆっくり待ってくれる */
  still: boolean
  /** 3D の世界を作り直すきっかけ（作り直したら、釣りは終わる） */
  remake: unknown
  /** 「釣りができることは、もう知っている」を覚えておく場所（お店側と LaRa Club で別） */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・話しかけている・寝ている など） */
  busy: () => boolean
  /** まだ釣りをしたことがない人に: LaRa に「桟橋で釣りができるよ」と言ってもらう（はじめの 1 回だけ） */
  onHint: (scene: ShopScene) => void
  /** 島のお客さんに「見せて」と頼まれている魚（その日は出やすい。useGuest の wish） */
  wish?: () => string | null
}
/** はじめのひとことを言うまで待つ時間（あいさつ・花壇・浜辺・テラス・見まわす話が先） */
const HINT_AFTER_MS = 24_000

/** うきが飛んでいる時間（秒。shopScene の cast の動きと同じ） */
const CAST_S = 0.8
/** 釣り上げる動きの時間（秒）。終わってから、釣れたものを見せる */
const LAND_S = 0.85
/** 近づいてくる影の大きさ（大きな魚ほど大きい。何が来たか、少しだけ分かる） */
export const shadowScale = (f: Fish) => Math.min(1.7, Math.max(0.7, 0.55 + (f.size ? f.size[1] : 30) / 90))

const EMPTY_BOOK: FishBook = { caught: {}, day: null, used: 0, more: 0, taught: false }

/**
 * 釣りの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。絵は 3D の世界（ShopScene の fishSet / fishNibble）が動かす。
 * 投げる → ちょんちょん（まだ）→ 沈む（いま！）→ ひく。早すぎても遅くても逃げられるけれど、えさは減らない。逃げられるたびに、待ってくれる時間が長くなる
 */
export function useFishing(sceneRef: RefObject<ShopScene | null>, opts: FishingOptions) {
  const { storeKey, day, visited, remake } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const [stage, setStageState] = useState<FishStage>('off')
  const stageRef = useRef<FishStage>('off')
  const setStage = useCallback((s: FishStage) => { stageRef.current = s; setStageState(s) }, [])
  const [note, setNote] = useState<FishNote>('start')
  const [got, setGot] = useState<FishCatch | null>(null)
  const timers = useRef<number[]>([])
  const cur = useRef<Fish | null>(null)
  const misses = useRef(0)
  const clear = useCallback(() => { for (const id of timers.current) window.clearTimeout(id); timers.current = [] }, [])
  const later = useCallback((fn: () => void, sec: number) => { timers.current.push(window.setTimeout(fn, sec * 1000)) }, [])
  // 釣りができることを、もう知っているか（自分で始めた人には言わない）
  const known = useRef(false)
  const learn = useCallback(() => {
    if (known.current) return
    known.current = true
    try { localStorage.setItem(optsRef.current.hintKey, '1') } catch { /* 覚えられなければ、次も言うだけ */ }
  }, [])
  useEffect(() => {
    try { known.current = localStorage.getItem(optsRef.current.hintKey) != null } catch { known.current = false }
    if (known.current) return
    const from = Date.now() + HINT_AFTER_MS
    const id = window.setInterval(() => {
      const s = sceneRef.current
      if (known.current) { window.clearInterval(id); return }
      if (!s || !optsRef.current.storeKey || Date.now() < from || document.hidden || optsRef.current.busy()) return
      window.clearInterval(id)
      learn()
      optsRef.current.onHint(s)
    }, 1000)
    return () => window.clearInterval(id)
  }, [remake, sceneRef, learn])

  // 図鑑（端末に覚えてある）。釣れたとき・別の画面で変わったときに読み直す
  const [book, setBook] = useState<FishBook>(() => (storeKey ? readFishBook(storeKey) : EMPTY_BOOK))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readFishBook(storeKey) : EMPTY_BOOK) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readFishBook(storeKey))
    window.addEventListener('lara-fish', on)
    return () => window.removeEventListener('lara-fish', on)
  }, [storeKey])

  // 3D の世界を作り直したら、釣りは終わり（新しい世界は、竿が置いてあるところから）
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setStageState('off'); setGot(null) }
  useEffect(() => { stageRef.current = 'off'; clear(); return clear }, [remake, clear])

  /** 逃げられた（early: 沈む前に引いた / late: 間に合わなかった）。えさは減らない */
  const miss = useCallback((why: 'early' | 'late') => {
    clear()
    misses.current += 1
    sceneRef.current?.fishSet('miss')
    sound.play({ kind: 'away' })
    setNote(why); setStage('ready')
  }, [sceneRef, setStage, clear])

  /** 釣りを始める（カメラが桟橋へ。LaRa は来られるなら見に来る） */
  const start = useCallback(() => {
    if (!optsRef.current.storeKey || stageRef.current !== 'off') return
    learn()
    sceneRef.current?.setFishing(true)
    misses.current = 0
    setGot(null); setNote('start'); setStage('ready')
  }, [sceneRef, setStage, learn])

  /** やめる */
  const stop = useCallback(() => {
    clear()
    sceneRef.current?.setFishing(false)
    setGot(null); setStage('off')
  }, [sceneRef, setStage, clear])

  /** うきを投げる */
  const cast = useCallback(() => {
    const o = optsRef.current, scene = sceneRef.current
    if (!o.storeKey || !scene || (stageRef.current !== 'ready' && stageRef.current !== 'got')) return
    const b = readFishBook(o.storeKey)
    if (baitLeft(b, o.day, o.visited) <= 0) { setGot(null); setStage('ready'); return }
    const fish = rollFish({ ...o.sea(), visited: o.visited }, b, Math.random, o.wish?.() ?? null)
    const plan = castPlan(fish, misses.current, Math.random, o.still)
    cur.current = fish
    clear()
    setGot(null); setStage('cast')
    scene.fishSet('cast', shadowScale(fish))
    sound.play({ kind: 'cast' })
    const fly = o.still ? 0 : CAST_S
    later(() => setStage('wait'), fly)
    for (const n of plan.nibbles) later(() => { sceneRef.current?.fishNibble(); sound.play({ kind: 'nibble' }) }, fly + n)
    later(() => {
      setStage('bite')
      sceneRef.current?.fishSet('bite')
      sound.play({ kind: 'bite' })
      later(() => miss('late'), plan.window)
    }, fly + plan.biteAt)
  }, [sceneRef, setStage, miss, clear, later])

  /** ひく！ */
  const pull = useCallback(() => {
    const o = optsRef.current, fish = cur.current
    if (stageRef.current === 'wait') { miss('early'); return }
    if (stageRef.current !== 'bite' || !fish || !o.storeKey) return
    clear()
    const size = rollSize(fish)
    const r = recordCatch(readFishBook(o.storeKey), fish, size, o.day)
    writeFishBook(o.storeKey, { ...r.book, taught: true })
    // 釣れたら、貝がらももらえる（めずらしいほど多い）
    const shells = o.shellKey ? catchShells(fish, size, r.isNew) : 0
    if (o.shellKey && shells) writeShells(o.shellKey, earn(readShells(o.shellKey), shells))
    misses.current = 0
    sceneRef.current?.fishSet('catch')
    sound.play({ kind: 'reel' })
    setStage('landing')
    later(() => {
      setGot({ fish, size, isNew: r.isNew, isBest: r.isBest, big: isBig(fish, size), shells })
      setStage('got')
      sound.voice(itemLine(`fish.${fish.id}`, fish.line), voicePitch())
    }, o.still ? 0.2 : LAND_S)
  }, [sceneRef, setStage, miss, clear, later])

  return {
    stage, note, got, book,
    /** 釣りをしている（下のボタンを釣りのパネルに替える・LaRa のひとりごとを止める） */
    on: stage !== 'off',
    /** 今日のえさの残り */
    bait: baitLeft(book, day, visited),
    /** まだ始められない（会員を読み込み中 など） */
    ready: !!storeKey,
    start, stop, cast, pull,
  }
}
export type Fishing = ReturnType<typeof useFishing>
