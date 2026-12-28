import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { ASLEEP, EMPTY_DRAFT, EMPTY_SWEETS, TOP_MAX, addTop, bake, creamById, readSweets, shelfOf, writeSweets, type BaseId, type Baked, type CreamId, type Draft, type Sweet, type SweetBook, type TopId } from './sweets'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** かたち → クリーム → のせるもの → LaRa が食べている → できあがり */
export type SweetStep = 'base' | 'cream' | 'top' | 'eating' | 'done'

export interface SweetsOptions {
  /** 作ったおかしを覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面 */
  shellKey: string | null
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** 3D の世界を作り直すきっかけ（作り直したら、おかしづくりの画面は終わる） */
  remake: unknown
  /** 「おかしづくりのことは、もう知っている」を覚えておく場所 */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだ作ったことがない人に（はじめの 1 回だけ。ショーケースが見えている、お店の中にいるときに） */
  onHint: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 110_000
/** LaRa が、ひとくち食べている時間 */
const EAT_MS = 2200

/**
 * LaRa とおかしづくりの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは sweets.ts、
 * 絵は 3D の世界（ShopScene の setSweets・setSweetsOn・setSweet・eatSweet・showSweets）、画面は SweetsUI.tsx。
 * 途中でおわっても、つくりかけは、開いている間のこしておく。
 * この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useSweets(sceneRef: RefObject<ShopScene | null>, opts: SweetsOptions) {
  const { storeKey, remake, hintKey } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<SweetBook>(() => (storeKey ? readSweets(storeKey) : EMPTY_SWEETS))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readSweets(storeKey) : EMPTY_SWEETS) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readSweets(storeKey))
    window.addEventListener('lara-sweets', on)
    return () => window.removeEventListener('lara-sweets', on)
  }, [storeKey])

  const [on, setOnState] = useState(false)
  const onRef = useRef(false)
  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v) }, [])
  const [step, setStepState] = useState<SweetStep>('base')
  const stepRef = useRef<SweetStep>('base')
  const setStep = useCallback((s: SweetStep) => { stepRef.current = s; setStepState(s) }, [])
  // 作ったおかしを、ショーケースに並べる（サーバーの記録と合わせたとき・世界を作り直したときも）。食べている間は待って、食べおわってから出す
  const shelf = useMemo(() => shelfOf(book), [book]), eating = step === 'eating'
  useEffect(() => { if (!eating) sceneRef.current?.setSweets(shelf.at, shelf.fresh) }, [sceneRef, shelf, remake, eating])
  const [draft, setDraftState] = useState<Draft>(EMPTY_DRAFT)
  const draftRef = useRef<Draft>(EMPTY_DRAFT)
  const setDraft = useCallback((d: Draft) => { draftRef.current = d; setDraftState(d); sceneRef.current?.setSweet(d) }, [sceneRef])
  const [done, setDone] = useState<Baked | null>(null)
  /** いま、おかしをタップしたらのるもの（さいごに押したもの） */
  const [pick, setPick] = useState<TopId>('star')
  const pickRef = useRef<TopId>('star')
  const timer = useRef(0)
  /** できあがったおかし（記録は、もうすんでいる。食べおわったら見せる） */
  const baked = useRef<Baked | null>(null)

  const learn = useFirstHint(sceneRef, { lesson: 'sweets', hintKey, after: HINT_AFTER_MS, remake, busy: () => onRef.current || !optsRef.current.storeKey || sceneRef.current?.currentArea() !== 'inside' || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、おかしづくりの画面は終わり
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setOnState(false) }

  /** 食べおわった */
  const finish = useCallback((quiet = false) => {
    window.clearTimeout(timer.current)
    const r = baked.current
    if (stepRef.current !== 'eating' || !r) return
    setDone(r); setStep('done'); setDraft(EMPTY_DRAFT)
    if (quiet) return
    sceneRef.current?.showSweets(true)
    sound.play({ kind: 'open' })
    sound.voice(itemLine(r.taste.key, r.taste.line), voicePitch())
  }, [sceneRef, setDraft, setStep])

  // ほかの画面へ行ったとき・世界を作り直したときは、食べおわったことにする
  useEffect(() => { onRef.current = false; return () => finish(true) }, [remake, finish])

  /** おかしづくりを始める（カメラがカウンターへ。LaRa も来る）。つくりかけがあれば、つづきから */
  const start = useCallback(() => {
    if (!optsRef.current.storeKey || onRef.current) return
    learn()
    if (stepRef.current === 'done' || stepRef.current === 'eating') { setDone(null); setStep('base') }
    sceneRef.current?.setSweetsOn(true)
    sceneRef.current?.setSweet(draftRef.current)
    setOn(true)
  }, [sceneRef, setOn, setStep, learn])
  /** おわる */
  const stop = useCallback(() => {
    if (!onRef.current) return
    finish(true)
    sceneRef.current?.setSweetsOn(false)
    setDone(null); setOn(false)
    if (stepRef.current === 'done') setStep('base')
  }, [sceneRef, setOn, setStep, finish])

  const pickBase = useCallback((base: BaseId) => {
    if (stepRef.current !== 'base') return
    sound.play({ kind: 'tap' })
    // かたちをかえたら、のせるものは、はじめから
    setDraft(draftRef.current.base === base ? draftRef.current : { base, cream: null, tops: [] })
    setStep('cream')
  }, [setDraft, setStep])
  const pickCream = useCallback((cream: CreamId) => {
    if (stepRef.current !== 'cream') return
    sound.play({ kind: 'squeeze' })
    setDraft({ ...draftRef.current, cream }); setStep('top')
  }, [setDraft, setStep])
  /** ひとつのせる。at: タップした場所（無ければ、空いているところへ） */
  const put = useCallback((id: TopId, at?: readonly [number, number]) => {
    const d = draftRef.current
    if (stepRef.current !== 'top' || !d.base || !d.cream) return
    pickRef.current = id; setPick(id)
    const next = addTop(d as Sweet, id, at)
    if (!next) { sound.play({ kind: 'emote', ch: '…' }); return }
    sound.play({ kind: 'topping', n: next.tops.length })
    setDraft(next)
  }, [setDraft])
  /** 3D のおかしをタップした */
  const tap = useCallback((u: number, v: number) => put(pickRef.current, [u, v]), [put])
  /** さいごの 1 つをとる */
  const take = useCallback(() => {
    const d = draftRef.current
    if (stepRef.current !== 'top' || !d.tops.length) return
    sound.play({ kind: 'click' })
    setDraft({ ...d, tops: d.tops.slice(0, -1) })
  }, [setDraft])
  /** ひとつ前へ（選んだものは、そのまま） */
  const goBack = useCallback(() => {
    sound.play({ kind: 'click' })
    if (stepRef.current === 'top') setStep('cream'); else if (stepRef.current === 'cream') setStep('base')
  }, [setStep])
  /** できた！ → LaRa が、ひとくち食べる。記録は、押したときにすませる（食べている途中で、ほかの画面へ行っても・アプリを閉じても、のこる） */
  const ready = useCallback(() => {
    const o = optsRef.current, d = draftRef.current
    if (stepRef.current !== 'top' || !o.storeKey || !o.shellKey || !d.base || !d.cream) return
    sound.play({ kind: 'munch' })
    // 寝ているときは、起こさない
    const how = sceneRef.current?.eatSweet(creamById(d.cream).hex) ?? 'eat'
    // 覚えてあるものから読む（家族のだれかが、同じときに作っていても、へらない）
    const made = bake(readSweets(o.storeKey), o.day, { base: d.base, cream: d.cream, tops: d.tops })
    baked.current = how === 'asleep' ? { ...made, taste: ASLEEP } : made
    setStep('eating')
    writeSweets(o.storeKey, made.book)
    if (made.shells) writeShells(o.shellKey, earn(readShells(o.shellKey), made.shells))
    timer.current = window.setTimeout(() => finish(), EAT_MS)
  }, [sceneRef, setStep, finish])
  /** もうひとつ作る */
  const again = useCallback(() => {
    sound.play({ kind: 'click' })
    sceneRef.current?.showSweets(false)
    setDone(null); setStep('base')
  }, [sceneRef, setStep])

  return useMemo(() => ({
    /** おかしづくりの画面の間 */
    on,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    book, step, draft, done, pick, full: draft.tops.length >= TOP_MAX,
    start, stop, pickBase, pickCream, put, tap, take, goBack, serve: ready, again,
  }), [on, storeKey, book, step, draft, done, pick, start, stop, pickBase, pickCream, put, tap, take, goBack, ready, again])
}
export type Sweets = ReturnType<typeof useSweets>
