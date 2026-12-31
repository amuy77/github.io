import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import type { FlightEvent } from './shop3d/kiteFlight'
import { ASLEEP, EMPTY_KITES, FIRST_KITE, decode, encode, flyingOf, launch, meet, meetById, randomKite, readKites, remarkOf, stopsFor, windOf, writeKites, type Kite, type KiteBook, type KiteCtx, type KiteRow, type MeetId, type Secret } from './kites'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** たこを作る → とばす → できあがり（島ぜんたいを見ている） */
export type KiteStep = 'make' | 'fly' | 'done'
export interface Met { id: MeetId; isNew: boolean }
export interface Flight {
  row: KiteRow
  kite: Kite
  secret: Secret | null
  isNew: boolean
  /** 会ったもの（会った順） */
  met: readonly Met[]
  /** もらった貝がら（会うたびに、ふえる） */
  shells: number
  /** LaRa は寝ている（起こさない） */
  asleep: boolean
  remark: { key: string; line: string }
}

export interface KitesOptions {
  /** あげたたこを覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面 */
  shellKey: string | null
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** いまの時間帯・天気・月（空で会えるものが変わる） */
  now: () => KiteCtx
  /** 本物の風（m/s）。分からなければ null */
  wind: number | null
  /** 3D の世界を作り直すきっかけ（作り直したら、たこあげの画面は終わる） */
  remake: unknown
  /** 「たこあげのことは、もう知っている」を覚えておく場所 */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだあげたことがない人に（はじめの 1 回だけ。外にいるときに） */
  onHint: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 150_000

/**
 * たこあげの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは kites.ts、
 * 絵と、とばす動きは 3D の世界（ShopScene の setKitesOn・flyKite と、空でのできごとの onKites）、画面は KitesUI.tsx。
 * 記録は、あげたとき・会ったときに、その場でする（とちゅうで、ほかの画面へ行っても・アプリを閉じても、のこる）。
 * この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useKites(sceneRef: RefObject<ShopScene | null>, opts: KitesOptions) {
  const { storeKey, remake, hintKey } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<KiteBook>(() => (storeKey ? readKites(storeKey) : EMPTY_KITES))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readKites(storeKey) : EMPTY_KITES) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readKites(storeKey))
    window.addEventListener('lara-kites', on)
    return () => window.removeEventListener('lara-kites', on)
  }, [storeKey])

  const [on, setOnState] = useState(false)
  const onRef = useRef(false)
  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v) }, [])
  const [step, setStepState] = useState<KiteStep>('make')
  const stepRef = useRef<KiteStep>('make')
  const setStep = useCallback((s: KiteStep) => { stepRef.current = s; setStepState(s) }, [])
  const [kite, setKiteState] = useState<Kite>(FIRST_KITE)
  const kiteRef = useRef<Kite>(FIRST_KITE)
  const setKite = useCallback((k: Kite) => { kiteRef.current = k; setKiteState(k) }, [])
  const [flight, setFlightState] = useState<Flight | null>(null)
  const flightRef = useRef<Flight | null>(null)
  const setFlight = useCallback((f: Flight | null) => { flightRef.current = f; setFlightState(f) }, [])

  // 島の空に浮かんでいるたこ（家族があげたものを受け取ったときも・世界を作り直したときも）と、本物の風
  const wind = windOf(opts.wind), floating = book.list.slice(-3).map((x) => x.k).join()
  useEffect(() => { sceneRef.current?.setKites(flyingOf(storeKey ? readKites(storeKey) : EMPTY_KITES), wind.sway) }, [sceneRef, storeKey, floating, wind.sway, remake])

  const learn = useFirstHint(sceneRef, { lesson: 'kites', hintKey, after: HINT_AFTER_MS, remake, busy: () => onRef.current || !optsRef.current.storeKey || sceneRef.current?.currentArea() !== 'outside' || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、たこあげの画面は終わり
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setOnState(false) }
  useEffect(() => { onRef.current = false }, [remake])

  /** たこあげを始める（カメラが、たこの台へ。LaRa も来る）。はじめのたこは、この前あげたもの */
  const start = useCallback(() => {
    const key = optsRef.current.storeKey
    if (!key || onRef.current) return
    learn()
    const last = readKites(key).list.at(-1), k = last ? decode(last.k) : null
    if (k && encode(kiteRef.current) === encode(FIRST_KITE)) setKite(k)
    setFlight(null); setStep('make')
    sceneRef.current?.setKitesOn(true)
    sceneRef.current?.showKite(kiteRef.current)
    setOn(true)
  }, [sceneRef, setOn, setStep, setKite, setFlight, learn])
  /** おわる */
  const stop = useCallback(() => {
    if (!onRef.current) return
    sceneRef.current?.setKitesOn(false)
    setFlight(null); setOn(false); setStep('make')
  }, [sceneRef, setOn, setStep, setFlight])

  /** かたち・色・もよう・しっぽを、かえる（すぐに、台のたこが変わる） */
  const change = useCallback((part: Partial<Kite>) => {
    if (stepRef.current !== 'make') return
    const next = { ...kiteRef.current, ...part }
    sound.play({ kind: 'topping', n: 3 })
    setKite(next); sceneRef.current?.showKite(next, true)
  }, [sceneRef, setKite])
  /** おまかせ */
  const surprise = useCallback(() => {
    if (stepRef.current !== 'make') return
    const next = randomKite(kiteRef.current)
    sound.play({ kind: 'rustle' })
    setKite(next); sceneRef.current?.showKite(next, true)
  }, [sceneRef, setKite])

  /** あげる！（記録は、ここで） */
  const fly = useCallback(() => {
    const o = optsRef.current, scene = sceneRef.current
    if (!onRef.current || stepRef.current === 'fly' || !scene || !o.storeKey || !o.shellKey) return
    if (stepRef.current === 'done') scene.kitesMake()
    // 覚えてあるものから読む（家族のだれかが、同じときにあげていても、へらない）
    const was = readKites(o.storeKey), k = kiteRef.current, r = launch(was, o.day, k)
    const asleep = scene.flyKite(k, stopsFor(o.now(), was)) === 'asleep'
    sound.play({ kind: 'cast' })
    setFlight({ row: r.row, kite: k, secret: r.secret, isNew: r.isNew, met: [], shells: r.shells, asleep, remark: asleep ? ASLEEP : remarkOf(k) })
    setStep('fly')
    writeKites(o.storeKey, r.book)
    if (r.shells) writeShells(o.shellKey, earn(readShells(o.shellKey), r.shells))
  }, [sceneRef, setStep, setFlight])
  /** 空でのできごと（3D の世界から） */
  const event = useCallback((e: FlightEvent) => {
    const o = optsRef.current, f = flightRef.current
    if (!onRef.current || stepRef.current !== 'fly' || !f || !o.storeKey || !o.shellKey) return
    if (e.kind === 'top') {
      setStep('done')
      sound.play({ kind: 'open' })
      if (!f.asleep) sound.voice(itemLine(f.remark.key, f.remark.line), voicePitch())
      return
    }
    const r = meet(readKites(o.storeKey), o.day, e.id)
    sound.play({ kind: 'link', n: 2 + f.met.length * 2 })
    if (!f.asleep) sound.voice(itemLine(`kites.met.${e.id}`, meetById(e.id)?.line ?? ''), voicePitch())
    setFlight({ ...f, met: [...f.met, { id: e.id, isNew: r.isNew }], shells: f.shells + r.shells })
    writeKites(o.storeKey, r.book)
    if (r.shells) writeShells(o.shellKey, earn(readShells(o.shellKey), r.shells))
  }, [setFlight, setStep])
  /** もっと上へ: つぎのものまで、ひとりでに飛ぶ */
  const up = useCallback(() => {
    if (stepRef.current !== 'fly') return
    sound.play({ kind: 'click' }); sceneRef.current?.kiteUp()
  }, [sceneRef])
  /** ここまで: 島ぜんたいが見えるところへ */
  const enough = useCallback(() => {
    if (stepRef.current !== 'fly') return
    sound.play({ kind: 'click' }); sceneRef.current?.kitesTop()
  }, [sceneRef])
  /** もうひとつ作る（いまのたこから、はじめる） */
  const again = useCallback(() => {
    if (stepRef.current !== 'done') return
    sound.play({ kind: 'click' })
    sceneRef.current?.kitesMake()
    setFlight(null); setStep('make')
  }, [sceneRef, setStep, setFlight])

  return useMemo(() => ({
    /** たこあげの画面の間 */
    on,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    book, step, kite, flight, wind: wind.name,
    start, stop, change, surprise, fly, event, up, enough, again,
  }), [on, storeKey, book, step, kite, flight, wind.name, start, stop, change, surprise, fly, event, up, enough, again])
}
export type KitesPlay = ReturnType<typeof useKites>
