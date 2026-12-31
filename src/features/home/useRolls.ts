import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { RollsEvent, ShopScene } from './shop3d/shopScene'
import { ASLEEP, EMPTY_ROLLS, FIRST_COURSE, courseOf, encode, nextPiece, randomCourse, readRolls, remarkOf, roll, setRow, writeRolls, type BallId, type Course, type CourseRow, type PieceId, type RollBook, type Secret } from './rolls'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** しかけをならべる → ころがす → できあがり */
export type RollStep = 'make' | 'roll' | 'done'
/** えらんでいるところ: 0〜4 = 上からの段、-1 = 玉 */
export type RollPick = number
export interface Rolling {
  row: CourseRow
  course: Course
  secret: Secret | null
  isNew: boolean
  shells: number
  /** ころがした玉の数と、受け皿に入った数 */
  balls: number
  goals: number
  /** LaRa は寝ている（起こさない） */
  asleep: boolean
  remark: { key: string; line: string }
}

export interface RollsOptions {
  /** 作ったコースを覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面 */
  shellKey: string | null
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** 3D の世界を作り直すきっかけ（作り直したら、ころころコースの画面は終わる） */
  remake: unknown
  /** 「ころころコースのことは、もう知っている」を覚えておく場所 */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだ遊んだことがない人に（はじめの 1 回だけ。外にいるときに） */
  onHint: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 160_000

/**
 * ころころコースの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは rolls.ts、
 * 絵と玉の動きは 3D の世界（ShopScene の setRollsOn・rollGo と、板でのできごとの onRolls）、画面は RollsUI.tsx。
 * 記録は、ころがしたときに、その場でする（とちゅうで、ほかの画面へ行っても・アプリを閉じても、のこる）。
 * この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useRolls(sceneRef: RefObject<ShopScene | null>, opts: RollsOptions) {
  const { storeKey, remake, hintKey } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<RollBook>(() => (storeKey ? readRolls(storeKey) : EMPTY_ROLLS))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readRolls(storeKey) : EMPTY_ROLLS) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readRolls(storeKey))
    window.addEventListener('lara-rolls', on)
    return () => window.removeEventListener('lara-rolls', on)
  }, [storeKey])

  const [on, setOnState] = useState(false)
  const onRef = useRef(false)
  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v) }, [])
  const [step, setStepState] = useState<RollStep>('make')
  const stepRef = useRef<RollStep>('make')
  const setStep = useCallback((s: RollStep) => { stepRef.current = s; setStepState(s) }, [])
  const [course, setCourseState] = useState<Course>(FIRST_COURSE)
  const courseRef = useRef<Course>(FIRST_COURSE)
  const [pick, setPickState] = useState<RollPick>(0)
  const pickRef = useRef<RollPick>(0)
  const [run, setRunState] = useState<Rolling | null>(null)
  const runRef = useRef<Rolling | null>(null)
  const setRun = useCallback((r: Rolling | null) => { runRef.current = r; setRunState(r) }, [])

  // 浜べの板は、いちばんあたらしいコースのまま（家族が作ったものを受け取ったときも・世界を作り直したときも）
  const newest = book.list.at(-1)?.c ?? ''
  useEffect(() => { if (!onRef.current) sceneRef.current?.showCourse(courseOf(storeKey ? readRolls(storeKey) : EMPTY_ROLLS)) }, [sceneRef, storeKey, newest, remake, on])

  const learn = useFirstHint(sceneRef, { lesson: 'rolls', hintKey, after: HINT_AFTER_MS, remake, busy: () => onRef.current || !optsRef.current.storeKey || sceneRef.current?.currentArea() !== 'outside' || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、ころころコースの画面は終わり
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setOnState(false) }
  useEffect(() => { onRef.current = false }, [remake])

  /** 板を、いまえらんでいるとおりに */
  const put = useCallback((c: Course, at: RollPick, pop: boolean) => {
    courseRef.current = c; setCourseState(c); pickRef.current = at; setPickState(at)
    sceneRef.current?.showCourse(c, at, pop)
  }, [sceneRef])

  /** 始める（カメラが、板の前へ。LaRa も来る）。はじめのならびは、この前のコース */
  const start = useCallback(() => {
    const key = optsRef.current.storeKey
    if (!key || onRef.current) return
    learn()
    setRun(null); setStep('make')
    sceneRef.current?.setRollsOn(true)
    put(encode(courseRef.current) === encode(FIRST_COURSE) ? courseOf(readRolls(key)) : courseRef.current, 0, false)
    setOn(true)
  }, [sceneRef, setOn, setStep, setRun, put, learn])
  /** おわる */
  const stop = useCallback(() => {
    if (!onRef.current) return
    sceneRef.current?.setRollsOn(false)
    setRun(null); setOn(false); setStep('make')
  }, [sceneRef, setOn, setStep, setRun])

  /** 段（-1 = 玉）を、えらぶ */
  const choose = useCallback((at: RollPick) => {
    if (stepRef.current !== 'make') return
    sound.play({ kind: 'click' })
    put(courseRef.current, at, false)
  }, [put])
  /** えらんでいる段の、しかけをかえる（すぐに、板がかわる） */
  const setPiece = useCallback((p: PieceId, at: RollPick = pickRef.current) => {
    if (stepRef.current !== 'make' || at < 0) return
    sound.play({ kind: 'topping', n: 1 + at })
    put(setRow(courseRef.current, at, p), at, true)
  }, [put])
  const setBall = useCallback((ball: BallId) => {
    if (stepRef.current !== 'make') return
    sound.play({ kind: 'capsule' })
    put({ ...courseRef.current, ball }, -1, true)
  }, [put])
  /** おまかせ */
  const surprise = useCallback(() => {
    if (stepRef.current !== 'make') return
    sound.play({ kind: 'rustle' })
    put(randomCourse(courseRef.current), pickRef.current, true)
  }, [put])

  /** ころがす！（記録は、ここで） */
  const go = useCallback(() => {
    const o = optsRef.current, scene = sceneRef.current
    if (!onRef.current || stepRef.current === 'roll' || !scene || !o.storeKey || !o.shellKey) return
    // 覚えてあるものから読む（家族のだれかが、同じときに遊んでいても、へらない）
    const c = courseRef.current, r = roll(readRolls(o.storeKey), o.day, c), asleep = scene.rollGo() === 'asleep'
    sound.play({ kind: 'capsule' })
    setRun({ row: r.row, course: c, secret: r.secret, isNew: r.isNew, shells: r.shells, balls: 1, goals: 0, asleep, remark: asleep ? ASLEEP : remarkOf(c) })
    setStep('roll')
    writeRolls(o.storeKey, r.book)
    if (r.shells) writeShells(o.shellKey, earn(readShells(o.shellKey), r.shells))
  }, [sceneRef, setStep, setRun])
  /** もう 1 こ、ころがす */
  const more = useCallback(() => {
    const f = runRef.current
    if (stepRef.current !== 'roll' || !f || !sceneRef.current?.rollAdd()) return
    sound.play({ kind: 'capsule' })
    setRun({ ...f, balls: f.balls + 1 })
  }, [sceneRef, setRun])
  /** 板でのできごと（3D の世界から） */
  const event = useCallback((e: RollsEvent) => {
    if (!onRef.current) return
    // ちょんとさわった段をえらぶ。もう一度さわると、つぎのしかけへ
    if (e.kind === 'row') { if (e.i === pickRef.current) setPiece(nextPiece(courseRef.current.rows[e.i]), e.i); else choose(e.i); return }
    if (e.kind === 'go') { go(); return }
    if (e.kind === 'add') { more(); return }
    const f = runRef.current
    if (stepRef.current !== 'roll' || !f) return
    if (e.kind === 'goal') { setRun({ ...f, goals: f.goals + 1 }); return }
    setStep('done')
    sound.play({ kind: 'open' })
    if (!f.asleep) sound.voice(itemLine(f.remark.key, f.remark.line), voicePitch())
  }, [choose, setPiece, go, more, setRun, setStep])
  /** ならべかえる（いまのコースから、はじめる） */
  const again = useCallback(() => {
    if (stepRef.current !== 'done') return
    sound.play({ kind: 'click' })
    sceneRef.current?.rollsMake()
    setRun(null); setStep('make')
    put(courseRef.current, pickRef.current, false)
  }, [sceneRef, setStep, setRun, put])

  return useMemo(() => ({
    /** ころころコースの画面の間 */
    on,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    book, step, course, pick, run,
    start, stop, choose, setPiece, setBall, surprise, go, more, event, again,
  }), [on, storeKey, book, step, course, pick, run, start, stop, choose, setPiece, setBall, surprise, go, more, event, again])
}
export type RollsPlay = ReturnType<typeof useRolls>
