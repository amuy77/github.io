import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { ASLEEP, BLANK, EMPTY_STARS, figureOf, finish, inSky, join, linesOf, readStars, renameStar, secretById, skyFor, starName, tapStar, wordsOf, writeStars, type Draw, type Finished, type NameCode, type StarBook } from './stars'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** つなぐ → できあがりを、いっしょに見ている → 名前をつける */
export type StarStep = 'draw' | 'looking' | 'done'

export interface StarsOptions {
  /** 作った星座を覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面 */
  shellKey: string | null
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** 3D の世界を作り直すきっかけ（作り直したら、星つなぎの画面は終わる） */
  remake: unknown
  /** 「星つなぎのことは、もう知っている」を覚えておく場所 */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだ作ったことがない人に（はじめの 1 回だけ。外にいるときに） */
  onHint: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 130_000
/** できあがりを、いっしょに見ている時間 */
const LOOK_MS = 1700
/** 「もどす」で、もどれる数 */
const UNDO = 60

/**
 * 星つなぎの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは stars.ts、
 * 絵は 3D の世界（ShopScene の setStars・setStarsOn・lookStars と、さわったときの onStars）、画面は StarsUI.tsx。
 * 途中でおわっても、つなぎかけは、開いている間のこしておく。
 * この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useStars(sceneRef: RefObject<ShopScene | null>, opts: StarsOptions) {
  const { storeKey, remake, hintKey, day } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<StarBook>(() => (storeKey ? readStars(storeKey) : EMPTY_STARS))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readStars(storeKey) : EMPTY_STARS) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readStars(storeKey))
    window.addEventListener('lara-stars', on)
    return () => window.removeEventListener('lara-stars', on)
  }, [storeKey])

  const [on, setOnState] = useState(false)
  const onRef = useRef(false)
  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v) }, [])
  const [step, setStepState] = useState<StarStep>('draw')
  const stepRef = useRef<StarStep>('draw')
  const setStep = useCallback((s: StarStep) => { stepRef.current = s; setStepState(s) }, [])
  const [sky, setSkyState] = useState(0)
  const skyRef = useRef(0)
  const setSky = useCallback((k: number) => { skyRef.current = k; setSkyState(k) }, [])
  const [draw, setDrawState] = useState<Draw>(BLANK)
  const drawRef = useRef<Draw>(BLANK)
  const setDraw = useCallback((d: Draw) => { drawRef.current = d; setDrawState(d) }, [])
  /** 「もどす」のための、前の形（線がふえる・消えるたびに 1 つ） */
  const [past, setPastState] = useState<readonly Draw[]>([])
  const pastRef = useRef<readonly Draw[]>([])
  const setPast = useCallback((p: readonly Draw[]) => { pastRef.current = p; setPastState(p) }, [])
  /** 線が、もういっぱい */
  const [full, setFull] = useState(false)
  const [done, setDone] = useState<Finished | null>(null)
  /** ちがう空にした回数（つなぐ前だけ） */
  const turned = useRef(0)
  const timer = useRef(0)
  const ended = useRef<Finished | null>(null)

  // テントの板: 遊んでいる間は、いまの空。ふだんは、さいごに作った星座（家族が作ったものを受け取ったときも・世界を作り直したときも）
  const last = book.list[book.list.length - 1]
  const board = useMemo(() => (on ? { k: sky, draw } : last ? { k: last.k, draw: { lines: linesOf(last.s), pen: null } } : { k: skyFor(day, 0), draw: BLANK }), [on, sky, draw, last, day])
  useEffect(() => { sceneRef.current?.setStars(board.k, board.draw) }, [sceneRef, board, remake])

  // はれた夜の空には、あたらしい 3 つが出る（「夜空を見る」で）
  const tonight = useMemo(() => inSky(book).map((r) => ({ figure: figureOf(r), name: starName(r.w) })), [book])
  useEffect(() => { sceneRef.current?.setSkyFigures(tonight) }, [sceneRef, tonight, remake])

  const learn = useFirstHint(sceneRef, { lesson: 'stars', hintKey, after: HINT_AFTER_MS, remake, busy: () => onRef.current || !optsRef.current.storeKey || sceneRef.current?.currentArea() !== 'outside' || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、星つなぎの画面は終わり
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

  const wipe = useCallback(() => { setDraw(BLANK); setPast([]); setFull(false) }, [setDraw, setPast])
  /** あたらしい空へ。今日作った数で、変わる */
  const nextSky = useCallback(() => {
    const { storeKey: key, day: d } = optsRef.current, b = key ? readStars(key) : EMPTY_STARS
    setSky(skyFor(d, (b.day === d ? b.n : 0) + turned.current)); wipe()
  }, [setSky, wipe])

  /** 星つなぎを始める（カメラがテントへ。LaRa も来る）。つなぎかけがあれば、つづきから */
  const start = useCallback(() => {
    if (!optsRef.current.storeKey || onRef.current) return
    learn()
    setDone(null); setStep('draw')
    if (!drawRef.current.lines.length) { turned.current = 0; nextSky() }
    sceneRef.current?.setStarsOn(true)
    setOn(true)
  }, [sceneRef, setOn, setStep, nextSky, learn])
  /** おわる */
  const stop = useCallback(() => {
    if (!onRef.current) return
    reveal(true)
    if (stepRef.current === 'done') wipe()
    else setDraw({ ...drawRef.current, pen: null })
    sceneRef.current?.setStarsOn(false)
    setDone(null); setOn(false); setStep('draw')
  }, [sceneRef, setDraw, setOn, setStep, reveal, wipe])

  /** 線がふえたら、前の形を覚えておく */
  const change = useCallback((next: Draw | 'full') => {
    const was = drawRef.current
    if (next === 'full') { sound.play({ kind: 'emote', ch: '…' }); setFull(true); return }
    const grew = next.lines.length - was.lines.length
    if (grew) setPast([...pastRef.current, was].slice(-UNDO))
    if (grew > 0) sound.play({ kind: 'link', n: next.lines.length })
    else if (next.pen !== was.pen) sound.play({ kind: next.pen === null ? 'click' : 'tap' })
    setFull(false); setDraw(next)
  }, [setDraw, setPast])
  /** 星をさわった（3D の板・キーボードのボタン） */
  const touch = useCallback((kind: 'tap' | 'hold' | 'reach' | 'up', i: number | null) => {
    if (!onRef.current || stepRef.current !== 'draw') return
    const d = drawRef.current
    if (kind === 'tap') change(tapStar(d, i))
    else if (kind === 'up') setDraw({ ...d, pen: null })
    else if (i !== null) change(kind === 'hold' ? { ...d, pen: i } : join(d, i))
  }, [change, setDraw])
  /** ひとつもどす。タップでつなげている途中なら、前の星から、つづきができる（指をはなしたあとなら、どの星も選んでいないまま） */
  const undo = useCallback(() => {
    const was = pastRef.current[pastRef.current.length - 1]
    if (stepRef.current !== 'draw' || !was) return
    sound.play({ kind: 'click' })
    setPast(pastRef.current.slice(0, -1)); setFull(false); setDraw(drawRef.current.pen === null ? { ...was, pen: null } : was)
  }, [setDraw, setPast])
  /** 線があるときは、ぜんぶ消す（「もどす」で、もどせる）。まだ無いときは、ちがう空にする */
  const clear = useCallback(() => {
    if (stepRef.current !== 'draw') return
    sound.play({ kind: 'click' })
    if (drawRef.current.lines.length) { setPast([...pastRef.current, drawRef.current].slice(-UNDO)); setFull(false); setDraw(BLANK) }
    else { turned.current++; nextSky() }
  }, [setDraw, setPast, nextSky])

  /** できた！ → いっしょに見る。記録は、押したときにすませる（見ている途中で、ほかの画面へ行っても・アプリを閉じても、のこる） */
  const ready = useCallback(() => {
    const o = optsRef.current
    if (stepRef.current !== 'draw' || !o.storeKey || !o.shellKey) return
    // 覚えてあるものから読む（家族のだれかが、同じときに作っていても、へらない）
    const r = finish(readStars(o.storeKey), o.day, skyRef.current, drawRef.current.lines)
    if (!r) return
    sound.play({ kind: 'star' })
    setDraw({ ...drawRef.current, pen: null }); setFull(false)
    // 寝ているときは、起こさない
    const how = sceneRef.current?.lookStars(true) ?? 'come'
    ended.current = how === 'asleep' ? { ...r, remark: ASLEEP } : r
    setStep('looking')
    writeStars(o.storeKey, r.book)
    if (r.shells) writeShells(o.shellKey, earn(readShells(o.shellKey), r.shells))
    timer.current = window.setTimeout(() => reveal(), LOOK_MS)
  }, [sceneRef, setDraw, setStep, reveal])
  /** 名前をつける（図かんからなら、前に作った星座にも）。いま作ったものなら、LaRa が、その名前に、ひとこと言う */
  const rename = useCallback((id: string, w: NameCode) => {
    const key = optsRef.current.storeKey, r = ended.current, thing = wordsOf(w)?.thing
    if (!key) return
    const next = renameStar(readStars(key), id, w), row = next.list.find((x) => x.id === id)
    if (!row) return
    writeStars(key, next)
    sound.play({ kind: 'link', n: 5 })
    if (stepRef.current !== 'done' || r?.row.id !== id) return
    const secret = secretById(r.secret?.id ?? '')
    const named = { ...r, book: next, row, remark: r.remark.key === ASLEEP.key ? r.remark : thing ? { key: `stars.as.${thing.id}`, line: thing.line } : secret ? { key: `stars.${secret.id}`, line: secret.line } : r.remark }
    ended.current = named; setDone(named)
    sound.voice(itemLine(named.remark.key, named.remark.line), voicePitch())
  }, [])
  /** もうひとつ作る（ちがう空で） */
  const again = useCallback(() => {
    if (stepRef.current !== 'done') return
    sound.play({ kind: 'click' })
    sceneRef.current?.lookStars(false)
    turned.current = 0; nextSky()
    setDone(null); setStep('draw')
  }, [sceneRef, setStep, nextSky])

  return useMemo(() => ({
    /** 星つなぎの画面の間 */
    on,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    /** いちばんあたらしい星座の名前（まだなら null）。夜空を見たときに、LaRa が見つける */
    newest: tonight[0]?.name ?? null,
    book, step, sky, draw, full, done, canUndo: past.length > 0,
    start, stop, touch, undo, clear, finish: ready, rename, again,
  }), [on, storeKey, tonight, book, step, sky, draw, full, done, past, start, stop, touch, undo, clear, ready, rename, again])
}
export type StarsPlay = ReturnType<typeof useStars>
