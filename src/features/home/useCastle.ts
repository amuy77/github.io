import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { ASLEEP, EMPTY_BOOK, castleOf, countOf, dig, finish as finishCastle, freshCastle, isDeco, put as putPiece, readCastle, saveCastle, spotFor, standCastle, writeCastle, type Castle, type CastleBook, type Finished, type PieceId } from './castle'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** すなをつむ ⇄ かざる → LaRa が見にきている → できあがり */
export type CastleStep = 'sand' | 'deco' | 'looking' | 'done'
/** 手に持っているもの（ますをタップしたら、することになるもの）。shovel = とる */
export type Tool = PieceId | 'shovel'
/** 置けなかったときのわけ（パネルで、ひとこと）。full = どこにも、もう置くところが無い */
export type CastleNote = 'high' | 'dry' | 'full' | null

export interface CastleOptions {
  /** お城を覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面 */
  shellKey: string | null
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** 3D の世界を作り直すきっかけ（作り直したら、お城づくりの画面は終わる） */
  remake: unknown
  /** 「お城づくりのことは、もう知っている」を覚えておく場所 */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだ作ったことがない人に（はじめの 1 回だけ。外にいるときに） */
  onHint: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 120_000
/** LaRa が、お城のまわりを見にくる時間 */
const LOOK_MS = 2400
/** 「ひとつもどす」で、もどせる数 */
const UNDO = 60

/**
 * すなのお城づくりの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは castle.ts、
 * 絵は 3D の世界（ShopScene の setCastle・setCastleOn・lookCastle）、画面は CastleUI.tsx。
 * ひとつ置くたびに覚えるので、とちゅうでおわっても、アプリを閉じても、浜辺にのこっている。
 * この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useCastle(sceneRef: RefObject<ShopScene | null>, opts: CastleOptions) {
  const { storeKey, remake, hintKey } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<CastleBook>(() => (storeKey ? readCastle(storeKey) : EMPTY_BOOK))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readCastle(storeKey) : EMPTY_BOOK) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readCastle(storeKey))
    window.addEventListener('lara-castle', on)
    return () => window.removeEventListener('lara-castle', on)
  }, [storeKey])
  // 浜辺のお城（サーバーの記録と合わせたとき・世界を作り直したときも）
  const castle = useMemo(() => castleOf(book), [book])
  useEffect(() => { sceneRef.current?.setCastle(castle) }, [sceneRef, castle, remake])

  const [on, setOnState] = useState(false)
  const onRef = useRef(false)
  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v) }, [])
  const [step, setStepState] = useState<CastleStep>('sand')
  const stepRef = useRef<CastleStep>('sand')
  const setStep = useCallback((s: CastleStep) => { stepRef.current = s; setStepState(s) }, [])
  const [tool, setToolState] = useState<Tool>('kabe')
  const toolRef = useRef<Tool>('kabe')
  const setTool = useCallback((t: Tool) => { toolRef.current = t; setToolState(t) }, [])
  /** まだ何も置いていない（ボタンも、ますも、さわっていない）か。選んだしるしは、さわってから出す */
  const [touched, setTouched] = useState(false)
  const [note, setNote] = useState<CastleNote>(null)
  const [done, setDone] = useState<Finished | null>(null)
  /** 「ひとつもどす」のための、前の形（この画面を開いている間だけ） */
  const [past, setPastState] = useState<readonly Castle[]>([])
  const pastRef = useRef<readonly Castle[]>([])
  const setPast = useCallback((p: readonly Castle[]) => { pastRef.current = p; setPastState(p) }, [])
  const timer = useRef(0)
  const ended = useRef<Finished | null>(null)

  const learn = useFirstHint(sceneRef, { lesson: 'castle', hintKey, after: HINT_AFTER_MS, remake, busy: () => onRef.current || !optsRef.current.storeKey || sceneRef.current?.currentArea() !== 'outside' || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、お城づくりの画面は終わり
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setOnState(false) }

  /** 見おわった */
  const reveal = useCallback((quiet = false) => {
    window.clearTimeout(timer.current)
    const r = ended.current
    if (stepRef.current !== 'looking' || !r) return
    setDone(r); setStep('done')
    if (quiet) return
    sound.play({ kind: 'open' })
    sound.voice(itemLine(r.remark.key, r.remark.line), voicePitch())
  }, [setStep])
  // ほかの画面へ行ったとき・世界を作り直したときは、見おわったことにする
  useEffect(() => { onRef.current = false; return () => reveal(true) }, [remake, reveal])

  /** お城づくりを始める（カメラが浜辺へ。LaRa も来る）。お城があれば、つづきから */
  const start = useCallback(() => {
    if (!optsRef.current.storeKey || onRef.current) return
    learn()
    setDone(null); setStep('sand'); setTool('kabe'); setTouched(false); setNote(null); setPast([])
    sceneRef.current?.setCastleOn(true)
    setOn(true)
  }, [sceneRef, setOn, setStep, setTool, setPast, learn])
  /** おわる */
  const stop = useCallback(() => {
    if (!onRef.current) return
    reveal(true)
    sceneRef.current?.setCastleOn(false)
    setDone(null); setOn(false); setStep('sand')
  }, [sceneRef, setOn, setStep, reveal])

  /** 形をかえて、覚える。覚えてあるものから読む（家族のだれかが、同じときに作っていても、へらない） */
  const keep = useCallback((next: (b: CastleBook) => CastleBook) => {
    const key = optsRef.current.storeKey
    if (key) writeCastle(key, next(readCastle(key)))
  }, [])
  const now = useCallback(() => { const key = optsRef.current.storeKey; return castleOf(key ? readCastle(key) : EMPTY_BOOK) }, [])
  const change = useCallback((was: Castle, next: Castle, i: number, how: 'put' | 'dig') => {
    setPast([...pastRef.current, was].slice(-UNDO)); setNote(null)
    sceneRef.current?.castleAct(how, i)
    keep((b) => saveCastle(b, optsRef.current.day, next))
  }, [sceneRef, keep, setPast])
  const building = () => stepRef.current === 'sand' || stepRef.current === 'deco'

  /** ひとつ置く。i: タップしたます（無ければ、よさそうなところへ） */
  const place = useCallback((id: PieceId, i: number | null) => {
    if (!building()) return
    setTool(id); setTouched(true)
    const c = now(), spot = i ?? spotFor(c, id)
    const next = spot === null ? 'full' : putPiece(c, id, spot)
    if (spot === null || typeof next === 'string') {
      sound.play({ kind: 'emote', ch: '…' })
      setNote(next === 'same' ? null : (next as CastleNote))
      return
    }
    sound.play(isDeco(id) ? { kind: 'topping', n: 1 + (countOf(next) % 10) } : { kind: id === 'hori' ? 'plop' : 'sand' })
    change(c, next, spot, 'put')
  }, [change, now, setTool])
  /** ボタンを押した */
  const press = useCallback((t: Tool) => {
    if (t !== 'shovel') { place(t, null); return }
    sound.play({ kind: 'click' })
    setTool(t); setTouched(true); setNote(null)
  }, [place, setTool])
  /** 3D のますをタップした */
  const tap = useCallback((i: number) => {
    if (!building()) return
    const t = toolRef.current
    if (t !== 'shovel') { place(t, i); return }
    const c = now(), next = dig(c, i)
    if (!next) { sound.play({ kind: 'emote', ch: '…' }); return }
    sound.play({ kind: 'dig' })
    change(c, next, i, 'dig')
  }, [change, now, place])
  /** ひとつもどす */
  const undo = useCallback(() => {
    const was = pastRef.current[pastRef.current.length - 1]
    if (!building() || !was) return
    sound.play({ kind: 'click' })
    setPast(pastRef.current.slice(0, -1)); setNote(null)
    keep((b) => saveCastle(b, optsRef.current.day, was))
  }, [keep, setPast])
  /** すな ⇄ かざり */
  const turn = useCallback(() => {
    if (!building()) return
    sound.play({ kind: 'click' })
    const to = stepRef.current === 'sand' ? 'deco' : 'sand'
    setStep(to); setTool(to === 'sand' ? 'kabe' : 'hata'); setTouched(false); setNote(null)
  }, [setStep, setTool])

  /** できた！ → LaRa が見にくる。記録は、押したときにすませる（見ているとちゅうで、ほかの画面へ行っても・アプリを閉じても、のこる） */
  const ready = useCallback(() => {
    const o = optsRef.current
    if (!building() || !o.storeKey || !o.shellKey) return
    const r = finishCastle(readCastle(o.storeKey), o.day)
    if (!r) return
    sound.play({ kind: 'click' })
    // 寝ているときは、起こさない
    const how = sceneRef.current?.lookCastle(true) ?? 'come'
    ended.current = how === 'asleep' ? { ...r, remark: ASLEEP } : r
    setNote(null); setStep('looking')
    writeCastle(o.storeKey, r.book)
    if (r.shells) writeShells(o.shellKey, earn(readShells(o.shellKey), r.shells))
    timer.current = window.setTimeout(() => reveal(), LOOK_MS)
  }, [sceneRef, setStep, reveal])
  const back = useCallback(() => {
    sceneRef.current?.lookCastle(false)
    setDone(null); setStep('sand'); setTool('kabe'); setTouched(false); setNote(null); setPast([])
  }, [sceneRef, setStep, setTool, setPast])
  /** このお城の、つづきをつくる */
  const more = useCallback(() => { sound.play({ kind: 'click' }); back() }, [back])
  /** あたらしいお城をつくる（いまのお城は、アルバムにのこる） */
  const fresh = useCallback(() => {
    sound.play({ kind: 'sand' })
    keep((b) => freshCastle(b)); back()
  }, [keep, back])
  /** アルバムのお城を、浜辺に立てる */
  const stand = useCallback((id: string) => {
    sound.play({ kind: 'sand' })
    keep((b) => standCastle(b, id)); back()
  }, [keep, back])

  const count = countOf(castle)
  return useMemo(() => ({
    /** お城づくりの画面の間 */
    on,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    book, castle, count, step, tool: touched ? tool : null, note, done, canUndo: past.length > 0,
    start, stop, press, tap, undo, turn, finish: ready, more, fresh, stand,
  }), [on, storeKey, book, castle, count, step, tool, touched, note, done, past, start, stop, press, tap, undo, turn, ready, more, fresh, stand])
}
export type CastlePlay = ReturnType<typeof useCastle>
