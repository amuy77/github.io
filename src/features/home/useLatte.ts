import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { LatteEvent, ShopScene } from './shop3d/shopScene'
import { ASLEEP, EMPTY_LATTES, MODES, costOf, drinkById, encodeOps, latteOf, MAX_CODE, nameRow, randomOps, readLattes, remarkOf, serve, trimmings, writeLattes, type DrinkId, type Latte, type LatteBook, type LatteRow, type Mode, type Op, type Secret, type What } from './latte'
import type { PadTool } from './drawPad'
import { LattePad } from './lattePad'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** のみものをえらぶ → かく → 「これ、な〜に？」 → できあがり */
export type LatteStep = 'drink' | 'draw' | 'ask' | 'done'
export interface Served {
  row: LatteRow
  latte: Latte
  secret: Secret | null
  isNew: boolean
  shells: number
  what: What | null
  /** LaRa は寝ている（起こさない） */
  asleep: boolean
  remark: { key: string; line: string }
}

export interface LatteOptions {
  /** かいたラテを覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面 */
  shellKey: string | null
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** 3D の世界を作り直すきっかけ（作り直したら、お絵かきラテの画面は終わる） */
  remake: unknown
  /** 「お絵かきラテのことは、もう知っている」を覚えておく場所 */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだ遊んだことがない人に（はじめの 1 回だけ。お店の中にいるときに） */
  onHint: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 170_000
/** 返事をしてから、LaRa がひとくちのむまで */
const SIP_AFTER_MS = 1500
export const ASK = { key: 'latte.ask', line: 'これ、な〜に？' }

/**
 * お絵かきラテの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは latte.ts、かくところは lattePad.ts、
 * 絵は 3D の世界（ShopScene の setLatteOn・setLatteStage・sipLatte と、カップでのできごとの onLatte）、画面は LatteUI.tsx。
 * 記録は「できあがり！」を押したときに、その場でする（「これ、な〜に？」に答えると、名前がつく。答えなくても、のこる）。
 * 途中でおわっても、かきかけは、開いている間のこしておく。この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useLatte(sceneRef: RefObject<ShopScene | null>, opts: LatteOptions) {
  const { storeKey, remake, hintKey } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<LatteBook>(() => (storeKey ? readLattes(storeKey) : EMPTY_LATTES))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readLattes(storeKey) : EMPTY_LATTES) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readLattes(storeKey))
    window.addEventListener('lara-lattes', on)
    return () => window.removeEventListener('lara-lattes', on)
  }, [storeKey])

  const [on, setOnState] = useState(false)
  const onRef = useRef(false)
  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v) }, [])
  const [step, setStepState] = useState<LatteStep>('drink')
  const stepRef = useRef<LatteStep>('drink')
  const setStep = useCallback((s: LatteStep) => { stepRef.current = s; setStepState(s); sceneRef.current?.setLatteStage(s) }, [sceneRef])
  const pad = useRef<LattePad | null>(null)
  /** いまの絵と、「もどす」でもどるところ（おまかせは、まとめて 1 回） */
  const [latte, setLatte] = useState<Latte>({ drink: 'milk', ops: [] })
  const past = useRef<(readonly Op[])[]>([])
  /** さいごに「おまかせ」がかいた絵（そのままなら、つぎの「おまかせ」で、別のもように） */
  const auto = useRef<readonly Op[] | null>(null)
  const [full, setFull] = useState(false)
  const [tool, setToolState] = useState<PadTool>({ k: 'line', c: 0, s: 0, m: 0 })
  const toolRef = useRef(tool)
  const [served, setServedState] = useState<Served | null>(null)
  const servedRef = useRef<Served | null>(null)
  const setServed = useCallback((r: Served | null) => { servedRef.current = r; setServedState(r) }, [])
  const timer = useRef(0)
  /** キーボードの目印の場所（null: 使っていない）と、かいている間か */
  const cursor = useRef<[number, number] | null>(null)
  const [pen, setPenState] = useState(false)
  const penRef = useRef(false)
  const setPen = useCallback((v: boolean) => { penRef.current = v; setPenState(v) }, [])

  // カウンターの小さなカップは、いちばんあたらしい絵のまま（家族がかいたものを受け取ったときも・世界を作り直したときも）
  const newest = book.list.at(-1)?.s ?? ''
  useEffect(() => { sceneRef.current?.setLatteMini(latteOf(storeKey ? readLattes(storeKey) : EMPTY_LATTES)) }, [sceneRef, storeKey, newest, remake])

  const learn = useFirstHint(sceneRef, { lesson: 'latte', hintKey, after: HINT_AFTER_MS, remake, busy: () => onRef.current || !optsRef.current.storeKey || sceneRef.current?.currentArea() !== 'inside' || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、お絵かきラテの画面は終わり
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setOnState(false) }
  useEffect(() => { onRef.current = false; return () => window.clearTimeout(timer.current) }, [remake])

  /** 絵を、これに（かくところも、いっしょに） */
  const show = useCallback((l: Latte) => { pad.current?.set(l); setLatte(l); setFull(!!pad.current?.full) }, [])
  const setTool = useCallback((t: Partial<PadTool>) => {
    if (stepRef.current !== 'draw') return
    sound.play({ kind: 'click' })
    const next = { ...toolRef.current, ...t }
    toolRef.current = next; setToolState(next)
    if (pad.current) pad.current.tool = next
    if (cursor.current) sceneRef.current?.latteCursor(cursor.current, penRef.current)
  }, [sceneRef])

  /** 始める（カメラがカウンターへ。LaRa も来る）。かきかけがあれば、つづきから */
  const start = useCallback(() => {
    const scene = sceneRef.current
    if (!optsRef.current.storeKey || onRef.current || !scene) return
    learn()
    const draft = pad.current?.latte, going = stepRef.current === 'draw' && !!draft?.ops.length
    const p = (pad.current ??= new LattePad())
    p.tool = toolRef.current
    setServed(null); cursor.current = null; setPen(false)
    scene.setLatteOn(true); scene.setLattePad(p)
    if (!going) { past.current = []; auto.current = null; show({ drink: latteOf(readLattes(optsRef.current.storeKey)).drink, ops: [] }) }
    setStep(going ? 'draw' : 'drink')
    setOn(true)
  }, [sceneRef, setOn, setStep, setServed, setPen, show, learn])
  /** おわる */
  const stop = useCallback(() => {
    if (!onRef.current) return
    window.clearTimeout(timer.current)
    if (penRef.current) { pad.current?.up(-1, false); setPen(false) }
    sceneRef.current?.setLatteOn(false)
    setServed(null); setOn(false)
    if (stepRef.current !== 'draw') setStep('drink')
  }, [sceneRef, setOn, setStep, setServed, setPen])

  /** のみものをえらぶ（カップに注いで、かくところへ） */
  const pickDrink = useCallback((drink: DrinkId) => {
    if (stepRef.current !== 'drink') return
    sound.play({ kind: 'latte', h: 'pour' })
    past.current = []; auto.current = null
    show({ drink, ops: [] }); sceneRef.current?.pourLatte(drink)
    setStep('draw')
  }, [sceneRef, setStep, show])

  /** 変わる前の絵を、覚えておいて、つぎの絵に */
  const change = useCallback((ops: readonly Op[]) => { past.current.push(latteRefOps(pad.current)); show({ drink: pad.current!.latte.drink, ops }) }, [show])
  /** カップでのできごと（3D の世界から） */
  const event = useCallback((e: LatteEvent) => {
    const p = pad.current
    if (!onRef.current || stepRef.current !== 'draw' || !p) return
    if (e.kind === 'full') { sound.play({ kind: 'emote', ch: '…' }); return }
    const now = p.latte
    past.current.push(now.ops.slice(0, -1)); setLatte(now); setFull(p.full)
  }, [])
  /** ひとつもどす。何もかいていなければ、のみものをえらぶところへ */
  const undo = useCallback(() => {
    const p = pad.current
    if (stepRef.current !== 'draw' || !p || p.drawing) return
    sound.play({ kind: 'click' })
    const was = past.current.pop()
    if (was) show({ drink: p.latte.drink, ops: was })
    else { sceneRef.current?.latteCursor(null); cursor.current = null; setStep('drink') }
  }, [sceneRef, setStep, show])
  /** おまかせ: まだ何もかいていなければ、もよう。自分でかいた絵には、まわりに、かざり（絵は、そのまま） */
  const surprise = useCallback(() => {
    const p = pad.current
    if (stepRef.current !== 'draw' || !p || p.drawing) return
    const now = p.latte, mine = now.ops.length > 0 && encodeOps(now.ops) !== encodeOps(auto.current ?? [])
    if (mine) {
      const add = trimmings(now)
      if (encodeOps(now.ops).length + add.reduce((n, o) => n + costOf(o), 0) > MAX_CODE - 1) { sound.play({ kind: 'emote', ch: '…' }); return }
      sound.play({ kind: 'latte', h: 'stamp' }); change([...now.ops, ...add]); return
    }
    let next = randomOps(now.drink)
    for (let i = 0; i < 8 && encodeOps(next) === encodeOps(now.ops); i++) next = randomOps(now.drink)
    sound.play({ kind: 'latte', h: 'stamp' }); auto.current = next; change(next)
  }, [change])

  /** キーボードでかく: 矢印で動かす（かいている間は、線になる） */
  const steer = useCallback((dx: number, dy: number) => {
    const p = pad.current
    if (stepRef.current !== 'draw' || !p) return
    const [x, y] = cursor.current ?? [0, 0], nx = x + dx, ny = y + dy, r = Math.max(1, Math.hypot(nx, ny) / 0.94)
    cursor.current = [nx / r, ny / r]
    if (penRef.current) p.move(-1, ...cursor.current)
    sceneRef.current?.latteCursor(cursor.current, penRef.current)
  }, [sceneRef])
  /** スペース: かきはじめる / おわる（こなは、ぺたん） */
  const penKey = useCallback(() => {
    const p = pad.current
    if (stepRef.current !== 'draw' || !p) return
    const at = (cursor.current ??= [0, 0])
    if (penRef.current) { setPen(false); if (p.up(-1)) event({ kind: 'stroke' }) }
    else if (!p.down(-1, ...at)) { if (p.full) event({ kind: 'full' }); return }
    else {
      sound.play({ kind: 'latte', h: p.tool.k })
      if (p.tool.k === 'stamp') { if (p.up(-1)) event({ kind: 'stroke' }) } else setPen(true)
    }
    sceneRef.current?.latteCursor(at, penRef.current)
  }, [sceneRef, event, setPen])
  /** 目印を出す（使いはじめた）・しまう（ほかのボタンへ行った。かいている途中なら、そこでおわり） */
  const keys = useCallback((focus: boolean) => {
    if (focus) { cursor.current ??= [0, 0]; if (stepRef.current === 'draw') sceneRef.current?.latteCursor(cursor.current, false); return }
    if (penRef.current) { setPen(false); if (pad.current?.up(-1)) event({ kind: 'stroke' }) }
    sceneRef.current?.latteCursor(null)
  }, [sceneRef, event, setPen])

  /** 返事をして、少ししたら、LaRa がひとくちのむ */
  const finish = useCallback((r: Served) => {
    setServed(r); setStep('done')
    sound.play({ kind: 'open' })
    if (r.asleep) return
    sound.voice(itemLine(r.remark.key, r.remark.line), voicePitch())
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      if (onRef.current && stepRef.current === 'done' && sceneRef.current?.sipLatte(drinkById(r.latte.drink).foam) === 'sip') sound.play({ kind: 'latte', h: 'sip' })
    }, SIP_AFTER_MS)
  }, [sceneRef, setServed, setStep])
  /** できあがり！（記録は、ここで。覚えてあるものから読むので、家族のだれかが同じときに遊んでいても、へらない） */
  const done = useCallback(() => {
    const o = optsRef.current, p = pad.current
    if (!onRef.current || stepRef.current !== 'draw' || !p || !o.storeKey || !o.shellKey) return
    if (penRef.current) keys(false)
    const l = p.latte, r = serve(readLattes(o.storeKey), o.day, l), asleep = !!sceneRef.current?.asleep()
    writeLattes(o.storeKey, r.book)
    if (r.shells) writeShells(o.shellKey, earn(readShells(o.shellKey), r.shells))
    const out: Served = { row: r.row, latte: l, secret: r.secret, isNew: r.isNew, shells: r.shells, what: null, asleep, remark: asleep ? ASLEEP : remarkOf(r.secret, r.isNew, null) }
    cursor.current = null; past.current = []; auto.current = null
    if (!l.ops.length) { finish(out); return }   // 何もかいていないときは、聞かない
    setServed(out); setStep('ask')
    sound.play({ kind: 'emote', ch: '!' })
    if (!asleep) sound.voice(itemLine(ASK.key, ASK.line), voicePitch())
  }, [sceneRef, setStep, setServed, finish, keys])
  /** 「これ、な〜に？」に答える（絵の名前になる） */
  const answer = useCallback((w: What) => {
    const r = servedRef.current, key = optsRef.current.storeKey
    if (stepRef.current !== 'ask' || !r || !key) return
    writeLattes(key, nameRow(readLattes(key), r.row.id, w))
    finish({ ...r, row: { ...r.row, w: w.c }, what: w, remark: r.asleep ? ASLEEP : remarkOf(r.secret, r.isNew, w) })
  }, [finish])
  /** もう 1 ぱい */
  const again = useCallback(() => {
    if (stepRef.current !== 'done') return
    window.clearTimeout(timer.current)
    sound.play({ kind: 'click' })
    setServed(null); show({ drink: pad.current!.latte.drink, ops: [] }); setStep('drink')
  }, [setStep, setServed, show])

  return useMemo(() => ({
    /** お絵かきラテの画面の間 */
    on,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    book, step, latte, full, tool, pen, served,
    start, stop, pickDrink, setTool, undo, surprise, done, answer, again, event, steer, penKey, keys,
    /** かきかた（ふつう → かがみ → くるくる → ふつう） */
    turnMode: () => setTool({ m: ((toolRef.current.m + 1) % MODES.length) as Mode }),
  }), [on, storeKey, book, step, latte, full, tool, pen, served, start, stop, pickDrink, setTool, undo, surprise, done, answer, again, event, steer, penKey, keys])
}
const latteRefOps = (p: LattePad | null): readonly Op[] => p?.latte.ops ?? []
export type LattePlay = ReturnType<typeof useLatte>
