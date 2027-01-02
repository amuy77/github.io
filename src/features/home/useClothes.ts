import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { addDays } from '@/lib/dates'
import type { ClothesEvent, ShopScene } from './shop3d/shopScene'
import { ASK, ASLEEP, EMPTY_CLOTHES, MAX_CODE, decode, encode, goTo, hungOn, randomOps, readClothes, remarkOf, sew, startWith, trimmings, wearIt, wornOn, writeClothes, type Clothes, type ClothesBook, type ClothesRow, type Secret, type Where } from './clothes'
import { ClothesPad } from './clothesPaint'
import type { PadTool } from './drawPad'
import { MODES, costOf, encodeOps, type Mode, type Op } from './latte'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'
import { itemLine, voicePitch } from './shop3d/laraVoice'

/** 形をえらぶ → ぬのをえらぶ → かく → 「どこに、きていく〜？」 → できあがり */
export type ClothesStep = 'cut' | 'cloth' | 'draw' | 'go' | 'done'
export interface Made {
  row: ClothesRow
  clothes: Clothes
  secret: Secret | null
  isNew: boolean
  shells: number
  where: Where | null
  /** LaRa は寝ている（起こさない。おきたら、きる） */
  asleep: boolean
  remark: { key: string; line: string }
}

export interface ClothesOptions {
  /** 作ったふくを覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面 */
  shellKey: string | null
  /** 今日の日付（YYYY-MM-DD） */
  day: string
  /** LaRa が、自分でえらんで、作ったふくをきてもいいか（着せ替えを「おまかせ」にしているとき） */
  own: boolean
  /** 3D の世界を作り直すきっかけ（作り直したら、おようふくづくりの画面は終わる） */
  remake: unknown
  /** 「おようふくづくりのことは、もう知っている」を覚えておく場所 */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・寝ている など） */
  busy: () => boolean
  /** まだ遊んだことがない人に（はじめの 1 回だけ。外にいるときに） */
  onHint: (scene: ShopScene) => void
}
const HINT_AFTER_MS = 180_000
const FIRST = startWith(0)

/**
 * おようふくづくりの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは clothes.ts、かくところは clothesPaint.ts、
 * 絵は 3D の世界（ShopScene の setClothesOn・showClothes・wearClothes と、できごとの onClothes）、画面は ClothesUI.tsx。
 * 記録は「できあがり！」を押したときに、その場でする（「どこに、きていく〜？」に答えると、名前がかわる。答えなくても、のこる）。
 * LaRa がその日きている作ったふくと、ロープにほしてあるふくも、ここから 3D の世界へ。途中でおわっても、作りかけは、開いている間のこしておく。
 * この hook は、3D の世界を作る useEffect と useShells より**あと**に呼ぶこと
 */
export function useClothes(sceneRef: RefObject<ShopScene | null>, opts: ClothesOptions) {
  const { storeKey, remake, hintKey, day, own } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<ClothesBook>(() => (storeKey ? readClothes(storeKey) : EMPTY_CLOTHES))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readClothes(storeKey) : EMPTY_CLOTHES) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readClothes(storeKey))
    window.addEventListener('lara-clothes', on)
    return () => window.removeEventListener('lara-clothes', on)
  }, [storeKey])

  const [on, setOnState] = useState(false)
  const onRef = useRef(false)
  const setOn = useCallback((v: boolean) => { onRef.current = v; setOnState(v) }, [])
  const [step, setStepState] = useState<ClothesStep>('cut')
  const stepRef = useRef<ClothesStep>('cut')
  const setStep = useCallback((s: ClothesStep) => { stepRef.current = s; setStepState(s) }, [])
  const pad = useRef<ClothesPad | null>(null)
  /** いまのふくと、「もどす」でもどるところ（おまかせは、まとめて 1 回） */
  const [clothes, setClothesState] = useState<Clothes>(FIRST)
  const now = useRef<Clothes>(FIRST)
  const setClothes = useCallback((c: Clothes) => { now.current = c; setClothesState(c) }, [])
  /** ぬのを、まだえらんでいない（形をえらぶと、その形の、はじめのぬのになる） */
  const [fresh, setFreshState] = useState(true)
  const freshRef = useRef(true)
  const setFresh = useCallback((v: boolean) => { freshRef.current = v; setFreshState(v) }, [])
  const past = useRef<(readonly Op[])[]>([])
  /** さいごに「おまかせ」がかいた絵（そのままなら、つぎの「おまかせ」で、別の絵に） */
  const auto = useRef<readonly Op[] | null>(null)
  const [full, setFull] = useState(false)
  const [tool, setToolState] = useState<PadTool>({ k: 'line', c: 1, s: 0, m: 0 })
  const toolRef = useRef(tool)
  const [made, setMadeState] = useState<Made | null>(null)
  const madeRef = useRef<Made | null>(null)
  const setMade = useCallback((r: Made | null) => { madeRef.current = r; setMadeState(r) }, [])
  /** キーボードの目印の場所（null: 使っていない）と、かいている間か */
  const cursor = useRef<[number, number] | null>(null)
  const [pen, setPenState] = useState(false)
  const penRef = useRef(false)
  const setPen = useCallback((v: boolean) => { penRef.current = v; setPenState(v) }, [])

  // LaRa がきている、作ったふく（遊びの間は、できあがって、きおわってから）と、ロープにほしてあるふく
  const worn = useMemo(() => wornOn(book, day, own), [book, day, own])
  const wornCode = worn?.row.s ?? '', hung = useMemo(() => hungOn(book, worn?.row.id), [book, worn]), hungCode = hung.map(encode).join(' ')
  const settled = !on || step === 'done'
  useEffect(() => { if (settled) sceneRef.current?.setResidentMade(wornCode ? decode(wornCode) : null) }, [sceneRef, wornCode, settled, remake])
  useEffect(() => { sceneRef.current?.setHung(hungCode.split(' ').flatMap((s) => decode(s) ?? [])) }, [sceneRef, hungCode, remake])

  const learn = useFirstHint(sceneRef, { lesson: 'clothes', hintKey, after: HINT_AFTER_MS, remake, busy: () => onRef.current || !optsRef.current.storeKey || sceneRef.current?.currentArea() !== 'outside' || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、おようふくづくりの画面は終わり
  const [built, setBuilt] = useState(remake)
  if (built !== remake) { setBuilt(remake); setOnState(false) }
  useEffect(() => { onRef.current = false }, [remake])

  /** 絵を、これに（かくところも、いっしょに） */
  const draw = useCallback((ops: readonly Op[]) => { pad.current?.load(ops); setClothes({ ...now.current, ops }); setFull(!!pad.current?.full) }, [setClothes])
  const setTool = useCallback((t: Partial<PadTool>) => {
    if (stepRef.current !== 'draw') return
    sound.play({ kind: 'click' })
    const next = { ...toolRef.current, ...t }
    toolRef.current = next; setToolState(next)
    if (pad.current) pad.current.tool = next
    if (cursor.current) sceneRef.current?.clothesCursor(cursor.current, penRef.current)
  }, [sceneRef])

  /** 始める（カメラが物干しへ。LaRa も来る）。作りかけがあれば、つづきから */
  const start = useCallback(() => {
    const scene = sceneRef.current
    if (!optsRef.current.storeKey || onRef.current || !scene) return
    learn()
    const p = (pad.current ??= new ClothesPad()), going = stepRef.current === 'draw' && p.drawn.length > 0
    p.tool = toolRef.current
    setMade(null); cursor.current = null; setPen(false)
    scene.setClothesOn(true); scene.setClothesPad(p)
    if (!going) { past.current = []; auto.current = null; setFresh(true); setClothes(FIRST); draw([]) }
    const s: ClothesStep = going ? 'draw' : 'cut'
    setStep(s); scene.setClothesStage(s === 'draw' ? 'draw' : 'pick', now.current)
    setOn(true)
  }, [sceneRef, setOn, setStep, setMade, setPen, setFresh, setClothes, draw, learn])
  /** おわる。作ったふくの行き先がきまっていれば、LaRa は、本当にそこへ行く */
  const stop = useCallback(() => {
    if (!onRef.current) return
    if (penRef.current) { pad.current?.up(-1, false); setPen(false) }
    const scene = sceneRef.current, r = madeRef.current
    scene?.setClothesOn(false)
    if (r?.where && !r.asleep && stepRef.current === 'done') scene?.wearTo(r.where.id)
    setMade(null); setOn(false)
    if (stepRef.current !== 'draw') setStep('cut')
  }, [sceneRef, setOn, setStep, setMade, setPen])

  /** 形をえらぶ（えらんだら、ぬのへ） */
  const pickCut = useCallback((cut: number) => {
    if (stepRef.current !== 'cut') return
    sound.play({ kind: 'clothes', h: 'cloth' })
    setClothes(freshRef.current ? startWith(cut) : { ...now.current, cut }); sceneRef.current?.showClothes(now.current, true)
    setStep('cloth')
  }, [sceneRef, setStep, setClothes])
  const pickCloth = useCallback((c: Partial<Pick<Clothes, 'color' | 'print'>>) => {
    if (stepRef.current !== 'cloth') return
    sound.play({ kind: 'clothes', h: 'cloth' })
    setFresh(false); setClothes({ ...now.current, ...c }); sceneRef.current?.showClothes(now.current, true)
  }, [sceneRef, setClothes, setFresh])
  const go = useCallback((s: 'cut' | 'cloth' | 'draw') => { setStep(s); sceneRef.current?.setClothesStage(s === 'draw' ? 'draw' : 'pick', now.current) }, [sceneRef, setStep])
  /** ぬのから: つぎへ（かく）・もどる（形） */
  const next = useCallback(() => { if (stepRef.current === 'cloth') { sound.play({ kind: 'click' }); go('draw') } }, [go])

  /** 変わる前の絵を、覚えておいて、つぎの絵に */
  const change = useCallback((ops: readonly Op[]) => { past.current.push(now.current.ops); draw(ops) }, [draw])
  /** 3D の世界でのできごと */
  const event = useCallback((e: ClothesEvent) => {
    const p = pad.current
    if (!onRef.current) return
    if (e.kind === 'worn') {
      // きて、出てきたところで、聞く（もう答えていたら、聞かない）
      if (stepRef.current === 'go') sound.voice(itemLine(ASK.key, ASK.line), voicePitch())
      return
    }
    if (stepRef.current !== 'draw' || !p) return
    if (e.kind === 'full') { sound.play({ kind: 'emote', ch: '…' }); return }
    const ops = p.drawn
    past.current.push(ops.slice(0, -1)); setClothes({ ...now.current, ops }); setFull(p.full)
  }, [setClothes])
  /** ひとつもどす。何もかいていなければ、ぬのへ。ぬのなら、形へ */
  const undo = useCallback(() => {
    const p = pad.current
    if (stepRef.current === 'cloth') { sound.play({ kind: 'click' }); go('cut'); return }
    if (stepRef.current !== 'draw' || !p || p.drawing) return
    sound.play({ kind: 'click' })
    const was = past.current.pop()
    if (was) draw(was)
    else { cursor.current = null; go('cloth') }
  }, [go, draw])
  /** おまかせ: まだ何もかいていなければ、絵。自分でかいた絵には、まわりに、ワッペン（絵は、そのまま） */
  const surprise = useCallback(() => {
    const p = pad.current
    if (stepRef.current !== 'draw' || !p || p.drawing) return
    const ops = now.current.ops, mine = ops.length > 0 && encodeOps(ops) !== encodeOps(auto.current ?? [])
    if (mine) {
      const add = trimmings()
      if (encodeOps(ops).length + add.reduce((n, o) => n + costOf(o), 0) > MAX_CODE - 4) { sound.play({ kind: 'emote', ch: '…' }); return }
      sound.play({ kind: 'clothes', h: 'stamp' }); change([...ops, ...add]); return
    }
    let out = randomOps(now.current)
    for (let i = 0; i < 8 && encodeOps(out) === encodeOps(ops); i++) out = randomOps(now.current)
    sound.play({ kind: 'clothes', h: 'stamp' }); auto.current = out; change(out)
  }, [change])

  /** キーボードでかく: 矢印で動かす（かいている間は、線になる） */
  const steer = useCallback((dx: number, dy: number) => {
    const p = pad.current
    if (stepRef.current !== 'draw' || !p) return
    const [x, y] = cursor.current ?? [0, 0], keep = (v: number) => Math.max(-0.94, Math.min(0.94, v))
    cursor.current = [keep(x + dx), keep(y + dy)]
    if (penRef.current) p.move(-1, ...cursor.current)
    sceneRef.current?.clothesCursor(cursor.current, penRef.current)
  }, [sceneRef])
  /** スペース: かきはじめる / おわる（ワッペンは、ぺたん） */
  const penKey = useCallback(() => {
    const p = pad.current
    if (stepRef.current !== 'draw' || !p) return
    const at = (cursor.current ??= [0, 0])
    if (penRef.current) { setPen(false); if (p.up(-1)) event({ kind: 'stroke' }) }
    else if (!p.down(-1, ...at)) { if (p.full) event({ kind: 'full' }); return }
    else {
      sound.play({ kind: 'clothes', h: p.tool.k === 'stamp' ? 'stamp' : 'line' })
      if (p.tool.k === 'stamp') { if (p.up(-1)) event({ kind: 'stroke' }) } else setPen(true)
    }
    sceneRef.current?.clothesCursor(at, penRef.current)
  }, [sceneRef, event, setPen])
  /** 目印を出す（使いはじめた）・しまう（ほかのボタンへ行った。かいている途中なら、そこでおわり） */
  const keys = useCallback((focus: boolean) => {
    if (focus) { cursor.current ??= [0, 0]; if (stepRef.current === 'draw') sceneRef.current?.clothesCursor(cursor.current, false); return }
    if (penRef.current) { setPen(false); if (pad.current?.up(-1)) event({ kind: 'stroke' }) }
    sceneRef.current?.clothesCursor(null)
  }, [sceneRef, event, setPen])

  /** できあがり！（記録は、ここで。覚えてあるものから読むので、家族のだれかが同じときに遊んでいても、へらない） */
  const done = useCallback(() => {
    const o = optsRef.current, scene = sceneRef.current
    if (!onRef.current || stepRef.current !== 'draw' || !scene || !o.storeKey || !o.shellKey) return
    if (penRef.current) keys(false)
    const c = now.current, r = sew(readClothes(o.storeKey), o.day, c), asleep = scene.wearClothes(c) === 'asleep'
    // 夜おそくに作ったふくは、おきてから（つぎの日に）きる
    writeClothes(o.storeKey, asleep && new Date().getHours() >= 12 ? wearIt(r.book, addDays(o.day, 1), r.row.id) : r.book)
    if (r.shells) writeShells(o.shellKey, earn(readShells(o.shellKey), r.shells))
    cursor.current = null; past.current = []; auto.current = null
    setMade({ row: r.row, clothes: c, secret: r.secret, isNew: r.isNew, shells: r.shells, where: null, asleep, remark: ASLEEP })
    setStep('go')
    sound.play({ kind: 'emote', ch: '!' })
  }, [sceneRef, setStep, setMade, keys])
  /** 「どこに、きていく〜？」に答える（ふくの名前になる） */
  const answer = useCallback((w: Where) => {
    const r = madeRef.current, key = optsRef.current.storeKey
    if (stepRef.current !== 'go' || !r || !key) return
    writeClothes(key, goTo(readClothes(key), r.row.id, w))
    const remark = r.asleep ? ASLEEP : remarkOf(r.secret, r.isNew, w)
    setMade({ ...r, row: { ...r.row, w: w.c }, where: w, remark }); setStep('done')
    sound.play({ kind: 'open' })
    if (!r.asleep) sound.voice(itemLine(remark.key, remark.line), voicePitch())
  }, [setMade, setStep])
  /** もう 1 まい */
  const again = useCallback(() => {
    if (stepRef.current !== 'done') return
    sound.play({ kind: 'click' })
    setMade(null); setFresh(true); setClothes(FIRST); draw([]); go('cut')
  }, [setMade, setFresh, setClothes, draw, go])

  return useMemo(() => ({
    /** おようふくづくりの画面の間 */
    on,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    storeKey, day, own, book, step, clothes, fresh, full, tool, pen, made,
    /** LaRa がきている、作ったふく */
    worn,
    start, stop, pickCut, pickCloth, next, setTool, undo, surprise, done, answer, again, event, steer, penKey, keys,
    /** かきかた（ふつう → かがみ → くるくる → ふつう） */
    turnMode: () => setTool({ m: ((toolRef.current.m + 1) % MODES.length) as Mode }),
  }), [on, storeKey, day, own, book, step, clothes, fresh, full, tool, pen, made, worn, start, stop, pickCut, pickCloth, next, setTool, undo, surprise, done, answer, again, event, steer, penKey, keys])
}
export type ClothesPlay = ReturnType<typeof useClothes>
