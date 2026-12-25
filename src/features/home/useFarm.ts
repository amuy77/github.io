import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { EMPTY_FARM, cropById, farmView, harvest, readFarm, seedsFor, sow, writeFarm, type Crop, type CropId, type FarmBook, type Harvest } from './farm'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { noteTopic, topicSoon } from './talkPace'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** パネルに出すこと: まいた / まだそだっているところ / とれた */
export type FarmNote =
  | { kind: 'sown'; crop: Crop; left: number }
  | { kind: 'wait'; crop: Crop; left: number; stage: 1 | 2 }
  | ({ kind: 'got' } & Omit<Harvest, 'book'>)

export interface FarmOptions {
  /** 畑の記録を覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面（とれたときの貝がらは、ここへ足す） */
  shellKey: string | null
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** おもしろい形になるかを決めるもと（家族で同じ・ずっと変わらないもの） */
  seed: string
  /** 3D の世界を作り直すきっかけ（作り直したら、畑の画面は終わる） */
  remake: unknown
  /** 「畑のことは、もう知っている」/「今日はもう、できたよと言った」を覚えておく場所 */
  hintKey: string
  readyKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだ畑をさわったことがない人に（はじめの 1 回だけ） */
  onHint: (scene: ShopScene) => void
  /** 何かとれるようになっているとき（1 日 1 回だけ） */
  onReady: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 40_000, READY_AFTER_MS = 14_000

/**
 * はたけの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは farm.ts、絵は 3D の世界（ShopScene の setFarm / setFarmOn / farmAct）、画面は FarmUI.tsx。
 * うねを押したときにすることは 1 つだけ: 土なら、えらんでいるたねをまく / そだっていれば、水をやる（見た目だけ。早くはならない）/ できていれば、とる。
 * この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useFarm(sceneRef: RefObject<ShopScene | null>, opts: FarmOptions) {
  const { storeKey, day, remake, hintKey, readyKey } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<FarmBook>(() => (storeKey ? readFarm(storeKey) : EMPTY_FARM))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readFarm(storeKey) : EMPTY_FARM) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readFarm(storeKey))
    window.addEventListener('lara-farm', on)
    return () => window.removeEventListener('lara-farm', on)
  }, [storeKey])

  // いまの姿を、3D の世界に映す（日付が変わったとき・サーバーの記録と合わせたとき・世界を作り直したときも）
  const viewKey = JSON.stringify(farmView(book, day))
  const view = useMemo(() => JSON.parse(viewKey) as ReturnType<typeof farmView>, [viewKey])
  useEffect(() => { sceneRef.current?.setFarm(view) }, [sceneRef, view, remake])
  const ripe = view.filter((b) => b?.stage === 3).length

  const [on, setOnState] = useState(false)
  const onRef = useRef(false)
  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v) }, [])
  const [note, setNote] = useState<FarmNote | null>(null)

  // えらんでいるたね: 前にえらんだもの。もうまけない時期なら、いまのいちばん前のもの
  const month = Number(day.slice(5, 7))
  const seeds = useMemo(() => seedsFor(month), [month])
  const [picked, setPicked] = useState<CropId | null>(null)
  const seed = seeds.find((c) => c.id === picked)?.id ?? seeds[0].id
  const seedRef = useRef(seed)
  useEffect(() => { seedRef.current = seed })

  // まだ畑をさわったことがない人に、1 回だけ教える
  const learn = useFirstHint(sceneRef, { lesson: 'farm', hintKey, after: HINT_AFTER_MS, remake, busy: () => onRef.current || !optsRef.current.storeKey || opts.busy(), onHint: opts.onHint })
  // とれるものがあったら、1 日 1 回だけ教える
  const hasRipe = ripe > 0
  useEffect(() => {
    if (!hasRipe) return
    const from = Date.now() + READY_AFTER_MS
    const id = window.setInterval(() => {
      const s = sceneRef.current
      if (!s || Date.now() < from || document.hidden || onRef.current || optsRef.current.busy() || topicSoon()) return
      window.clearInterval(id)
      try { if (localStorage.getItem(readyKey) === day) return; localStorage.setItem(readyKey, day) } catch { /* 覚えられなければ、もう一度言うだけ */ }
      noteTopic()
      optsRef.current.onReady(s)
    }, 1000)
    return () => window.clearInterval(id)
  }, [sceneRef, hasRipe, day, readyKey, remake])

  // 3D の世界を作り直したら、畑の画面は終わり
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setOnState(false); setNote(null) }
  useEffect(() => { onRef.current = false }, [remake])

  /** 畑の画面を始める（カメラが畑へ。LaRa は来られるなら見に来る） */
  const start = useCallback(() => {
    const o = optsRef.current
    if (!o.storeKey || onRef.current) return
    learn()
    // 来たのだから、今日はもう「できたよ」と言わなくていい
    try { localStorage.setItem(o.readyKey, o.day) } catch { /* 覚えられなければ、もう一度言うだけ */ }
    sceneRef.current?.setFarmOn(true)
    setNote(null); setOn(true)
  }, [sceneRef, setOn, learn])
  /** おわる */
  const stop = useCallback(() => {
    if (!onRef.current) return
    sceneRef.current?.setFarmOn(false)
    setNote(null); setOn(false)
  }, [sceneRef, setOn])
  /** まくたねをえらぶ */
  const pick = useCallback((id: CropId) => { setPicked(id); setNote(null) }, [])

  /** うねを押した: まく・水をやる・とる */
  const tap = useCallback((bed: number) => {
    const o = optsRef.current, scene = sceneRef.current
    if (!o.storeKey || !o.shellKey || !onRef.current) return
    // 覚えてあるものから読む（続けて押しても、家族のだれかがとったあとでも、正しく進む）
    const now = readFarm(o.storeKey), b = farmView(now, o.day)[bed]
    if (b === undefined) return
    if (b === null) {
      const next = sow(now, bed, seedRef.current, o.day), crop = cropById(seedRef.current)
      if (!next || !crop) return
      writeFarm(o.storeKey, next)
      scene?.farmAct('sow', bed)
      sound.play({ kind: 'plop' })
      setNote({ kind: 'sown', crop, left: crop.days })
      return
    }
    const crop = cropById(b.crop)
    if (!crop) return
    if (b.stage < 3) {
      scene?.farmAct('water', bed)
      sound.play({ kind: 'sweep' })
      setNote({ kind: 'wait', crop, left: b.left, stage: b.stage as 1 | 2 })
      return
    }
    const got = harvest(now, bed, o.day, o.seed)
    if (!got) return
    scene?.farmAct('pick', bed)
    writeFarm(o.storeKey, got.book)
    writeShells(o.shellKey, earn(readShells(o.shellKey), got.shells))
    sound.play({ kind: 'boing' })
    sound.play({ kind: 'shell', up: true })
    setNote({ kind: 'got', crop: got.crop, odd: got.odd, isNew: got.isNew, oddNew: got.oddNew, shells: got.shells, more: got.more })
    sound.voice(itemLine(`farm.${crop.id}${got.odd ? '.odd' : ''}`, got.odd ? crop.odd.line : crop.line), voicePitch())
  }, [sceneRef])

  return useMemo(() => ({
    /** 畑の画面の間 */
    on,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    book, view, seeds, seed, note, ripe,
    start, stop, pick, tap,
  }), [on, storeKey, book, view, seeds, seed, note, ripe, start, stop, pick, tap])
}
export type Farm = ReturnType<typeof useFarm>
