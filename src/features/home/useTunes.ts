import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { ASLEEP, EMPTY_TUNES, SEMI, addTone, finish, isNote, readTunes, writeTunes, type DanceId, type Finished, type Score, type Tune, type TuneBook } from './tunes'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** 貝をたたく → おどりと、はやさをえらぶ（えらぶたびに、LaRa がおどる）→ できた！の、じゃーん → できあがり */
export type TuneStep = 'make' | 'dance' | 'cheer' | 'done'

export interface TunesOptions {
  /** 作った歌を覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面 */
  shellKey: string | null
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** 3D の世界を作り直すきっかけ（作り直したら、音あそびの画面は終わる） */
  remake: unknown
  /** 「音あそびのことは、もう知っている」を覚えておく場所 */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだ作ったことがない人に（はじめの 1 回だけ。外にいるときに） */
  onHint: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 140_000
/** じゃーん、のあと、できあがりのカードが出るまで */
const CHEER_MS = 1300
/** 「もどす」で、もどれる数 */
const UNDO = 40
const FIRST: Omit<Tune, 's'> = { d: 'pyon', v: 1 }

/**
 * 音あそびの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは tunes.ts、
 * 絵とおどりは 3D の世界（ShopScene の setTunesOn・hitTune・playTune と、貝をたたいたときの onTunes）、画面は TunesUI.tsx。
 * 途中でおわっても、作りかけは、開いている間のこしておく。
 * この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useTunes(sceneRef: RefObject<ShopScene | null>, opts: TunesOptions) {
  const { storeKey, remake, hintKey } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<TuneBook>(() => (storeKey ? readTunes(storeKey) : EMPTY_TUNES))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readTunes(storeKey) : EMPTY_TUNES) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readTunes(storeKey))
    window.addEventListener('lara-tunes', on)
    return () => window.removeEventListener('lara-tunes', on)
  }, [storeKey])

  const [on, setOnState] = useState(false)
  const onRef = useRef(false)
  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v) }, [])
  const [step, setStepState] = useState<TuneStep>('make')
  const stepRef = useRef<TuneStep>('make')
  const setStep = useCallback((s: TuneStep) => { stepRef.current = s; setStepState(s) }, [])
  const [score, setScoreState] = useState<Score>('')
  const scoreRef = useRef<Score>('')
  const setScore = useCallback((s: Score) => { scoreRef.current = s; setScoreState(s) }, [])
  const [style, setStyleState] = useState(FIRST)
  const styleRef = useRef(FIRST)
  const setStyle = useCallback((s: typeof FIRST) => { styleRef.current = s; setStyleState(s) }, [])
  const [past, setPastState] = useState<readonly Score[]>([])
  const pastRef = useRef<readonly Score[]>([])
  const setPast = useCallback((p: readonly Score[]) => { pastRef.current = p; setPastState(p) }, [])
  /** 音が、もういっぱい（たたくと鳴るけれど、ふえない） */
  const [full, setFull] = useState(false)
  const [done, setDone] = useState<Finished | null>(null)
  /** いま鳴らした歌（つづけて同じ歌でも、べつのものとして）。歌の絵の、光るところに使う */
  const [played, setPlayed] = useState<Tune | null>(null)
  const timer = useRef(0)
  const ended = useRef<Finished | null>(null)

  // LaRa が、散歩のとちゅうで鳴らす歌（家族が作ったものを受け取ったときも・世界を作り直したときも）
  const last = book.list[book.list.length - 1] ?? null
  useEffect(() => { sceneRef.current?.setNewTune(last) }, [sceneRef, last, remake])

  const learn = useFirstHint(sceneRef, { lesson: 'tunes', hintKey, after: HINT_AFTER_MS, remake, busy: () => onRef.current || !optsRef.current.storeKey || sceneRef.current?.currentArea() !== 'outside' || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、音あそびの画面は終わり
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setOnState(false) }

  /** じゃーん、が終わって、できあがりのカードへ */
  const reveal = useCallback((quiet = false) => {
    window.clearTimeout(timer.current)
    const r = ended.current
    if (stepRef.current !== 'cheer' || !r) return
    setDone(r); setStep('done')
    if (quiet) return
    sound.voice(itemLine(r.remark.key, r.remark.line), voicePitch())
  }, [setStep])
  useEffect(() => { onRef.current = false; return () => reveal(true) }, [remake, reveal])

  const wipe = useCallback(() => { setScore(''); setPast([]); setFull(false) }, [setScore, setPast])

  /** 音あそびを始める（カメラが台へ。LaRa も来る）。作りかけがあれば、つづきから */
  const start = useCallback(() => {
    if (!optsRef.current.storeKey || onRef.current) return
    learn()
    setDone(null); setStep('make')
    sceneRef.current?.setTunesOn(true)
    setOn(true)
  }, [sceneRef, setOn, setStep, learn])
  /** おわる */
  const stop = useCallback(() => {
    if (!onRef.current) return
    reveal(true)
    if (stepRef.current === 'done') { wipe(); setStyle(FIRST) }
    sceneRef.current?.setTunesOn(false)
    setDone(null); setOn(false); setStep('make')
  }, [sceneRef, setOn, setStep, setStyle, reveal, wipe])

  const change = useCallback((next: Score) => { setPast([...pastRef.current, scoreRef.current].slice(-UNDO)); setScore(next) }, [setPast, setScore])
  const sing = useCallback((t: Tune) => { setPlayed({ ...t }); sceneRef.current?.playTune(t) }, [sceneRef])
  /** 貝をたたいた（3D の貝・キーボードのボタン）。いつでも鳴る。音がならぶのは、たたく段のときだけ */
  const tap = useCallback((i: number, late = 0) => {
    if (!onRef.current || stepRef.current === 'done') return
    sound.play({ kind: 'kai', n: SEMI[i] ?? 0, late })
    sceneRef.current?.hitTune(i)
    if (stepRef.current !== 'make') return
    const next = addTone(scoreRef.current, i)
    if (next === 'full') setFull(true)
    else change(next)
  }, [sceneRef, change])
  /** やすみを 1 つ */
  const rest = useCallback(() => {
    if (stepRef.current !== 'make') return
    const next = addTone(scoreRef.current, null)
    if (next === 'full') { setFull(true); return }
    if (next === scoreRef.current) return
    sound.play({ kind: 'click' }); change(next)
  }, [change])
  const undo = useCallback(() => {
    const was = pastRef.current[pastRef.current.length - 1]
    if (stepRef.current !== 'make' || was === undefined) return
    sound.play({ kind: 'click' })
    setPast(pastRef.current.slice(0, -1)); setFull(false); setScore(was)
  }, [setPast, setScore])
  /** はじめから（「もどす」で、もどせる） */
  const clear = useCallback(() => {
    if (stepRef.current !== 'make' || !scoreRef.current) return
    sound.play({ kind: 'click' }); setFull(false); change('')
  }, [change])

  /** 音ができた → LaRa に、おどってもらう */
  const dance = useCallback(() => {
    if (stepRef.current !== 'make' || ![...scoreRef.current].some(isNote)) return
    setFull(false); setStep('dance')
    sceneRef.current?.setTunesStage('dance')
    sing({ s: scoreRef.current, ...styleRef.current })
  }, [sceneRef, setStep, sing])
  /** おどりか、はやさをえらぶ → すぐに、それでおどって見せる */
  const choose = useCallback((s: { d?: DanceId; v?: number }) => {
    if (stepRef.current !== 'dance') return
    const next = { ...styleRef.current, ...s }
    setStyle(next)
    sing({ s: scoreRef.current, ...next })
  }, [setStyle, sing])
  /** もういちど聞く（できあがったあとは、できた歌を） */
  const replay = useCallback(() => {
    if (stepRef.current === 'done' && ended.current) sing(ended.current.row)
    else if (stepRef.current === 'dance') sing({ s: scoreRef.current, ...styleRef.current })
  }, [sing])
  /** 音をたす: たたくところへもどる */
  const back = useCallback(() => {
    if (stepRef.current !== 'dance') return
    sound.play({ kind: 'click' }); setStep('make')
    sceneRef.current?.setTunesStage('make')
  }, [sceneRef, setStep])

  /** できた！ 記録は、押したときにすませる（じゃーん、の間に、ほかの画面へ行っても・アプリを閉じても、のこる） */
  const ready = useCallback(() => {
    const o = optsRef.current
    if (stepRef.current !== 'dance' || !o.storeKey || !o.shellKey) return
    // 覚えてあるものから読む（家族のだれかが、同じときに作っていても、へらない）
    const r = finish(readTunes(o.storeKey), o.day, { s: scoreRef.current, ...styleRef.current })
    if (!r) return
    // 寝ているときは、起こさない
    const how = sceneRef.current?.setTunesStage('done') ?? 'come'
    sceneRef.current?.cheerTune()
    sound.play({ kind: 'fin' })
    ended.current = how === 'asleep' ? { ...r, remark: ASLEEP } : r
    setStep('cheer')
    writeTunes(o.storeKey, r.book)
    if (r.shells) writeShells(o.shellKey, earn(readShells(o.shellKey), r.shells))
    timer.current = window.setTimeout(() => reveal(), CHEER_MS)
  }, [sceneRef, setStep, reveal])
  /** もうひとつ作る */
  const again = useCallback(() => {
    if (stepRef.current !== 'done') return
    sound.play({ kind: 'click' })
    sceneRef.current?.setTunesStage('make')
    wipe(); setStyle(FIRST); setDone(null); setStep('make')
  }, [sceneRef, setStep, setStyle, wipe])

  return useMemo(() => ({
    /** 音あそびの画面の間 */
    on,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    book, step, score, style, full, done, played, canUndo: past.length > 0,
    start, stop, tap, rest, undo, clear, dance, choose, replay, back, finish: ready, again,
  }), [on, storeKey, book, step, score, style, full, done, played, past, start, stop, tap, rest, undo, clear, dance, choose, replay, back, ready, again])
}
export type TunesPlay = ReturnType<typeof useTunes>
