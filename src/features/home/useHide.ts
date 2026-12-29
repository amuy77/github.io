import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { HideEvent, ShopScene } from './shop3d/shopScene'
import { HIDE_PALMS, HIDE_SPOTS, camOf } from './shop3d/hideSpots'
import { EMPTY_HIDE, HINTS, findAt, pickSpot, readHide, whichWay, writeHide, type Found, type HideBook, type HideHint, type HideId } from './hide'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import { useFirstHint } from './useFirstHint'

/** count: 目をつぶって「もういいかーい」/ seek: さがしている / done: 2 人とも見つけた */
export type HidePhase = 'off' | 'count' | 'seek' | 'done'
type Way = ReturnType<typeof whichWay>
/** パネルに出すこと: まちがえた（palm: ヤシの木だった。way: さがしている子は、どっち）/ LaRa を見つけた / LuRu を見つけた */
export type HideNote = { kind: 'miss'; palm: boolean; who: 'lara' | 'luru'; way: Way } | ({ kind: 'lara' } & Omit<Found, 'book'>) | { kind: 'luru'; line: string }
export interface HideOptions {
  /** 見つけた場所を覚えておくところ（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（始められない） */
  storeKey: string | null
  /** 貝がらの帳面 */
  shellKey: string | null
  day: string
  /** 3D の世界を作り直すきっかけ（作り直したら、かくれんぼは終わる） */
  remake: unknown
  /** 「かくれんぼのことは、もう知っている」を覚えておく場所 */
  hintKey: string
  busy: () => boolean
  onHint: (scene: ShopScene) => void
  /** いっしょに遊ぶ友達（LuRu。主役が LuRu なら LaRa）が来た。セリフの係（useFriend）へ知らせる */
  onJoin: () => void
}
const HINT_AFTER_MS = 100_000
/** 「もういいかーい」の時間: 目をつぶりきるまで（この間に、2 人がかくれる）/ 目をあけるまで */
export const COUNT_MS = { shut: 450, open: 3400 }
/** かけ声（もういいかーい → まーだだよ → もういいよ）: その行が画面に出てから、次へ進むまで。合わせて COUNT_MS.open */
const COUNT_STEP_MS = [1300, 1000, COUNT_MS.open - 2300] as const
/** 見つかったときの LuRu（ヤシの木のまねは、かんぺきだと思っている） */
export const LURU_FOUND = ['なんで分かったと！？', 'ヤシの木にしか見えんはずやじ', 'てげ、うまくまねしちょったとに', '風のゆれ方まで、まねしちょったとに'] as const
const LURU_VOICE = 380, LARA_VOICE = 560

/**
 * かくれんぼの進め方（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは hide.ts、絵は 3D の世界（ShopScene の setHideOn・hideRound・hideHint・hideFound）。
 * この hook は、3D の世界を作る useEffect と useShells・useFriend より**あと**に呼ぶこと
 */
export function useHide(sceneRef: RefObject<ShopScene | null>, opts: HideOptions) {
  const { storeKey, remake, hintKey } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  const [book, setBook] = useState<HideBook>(() => (storeKey ? readHide(storeKey) : EMPTY_HIDE))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readHide(storeKey) : EMPTY_HIDE) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readHide(storeKey))
    window.addEventListener('lara-hide', on)
    return () => window.removeEventListener('lara-hide', on)
  }, [storeKey])

  const [phase, setPhaseState] = useState<HidePhase>('off')
  const phaseRef = useRef<HidePhase>('off')
  const setPhase = useCallback((p: HidePhase) => { phaseRef.current = p; setPhaseState(p) }, [])
  const [note, setNote] = useState<HideNote | null>(null)
  const [got, setGot] = useState({ lara: false, luru: false })
  const [hint, setHint] = useState<HideHint>(0)
  /** 目をつぶっている間のかけ声: 0 もういいかーい（あなた）/ 1 まーだだよ（LuRu）/ 2 もういいよ（LaRa） */
  const [count, setCount] = useState<0 | 1 | 2>(0)
  /** さがしている子が、画面のどっちにいるか（-1 左・0 見えている・1 右） */
  const [side, setSide] = useState<-1 | 0 | 1>(0)
  /** いまの回: だれが、どこに */
  const run = useRef<{ spot: HideId; palm: number; lara: boolean; luru: boolean; placed: boolean } | null>(null)
  const last = useRef<{ spots: HideId[]; palm: number; line: number }>({ spots: [], palm: -1, line: -1 })
  const timers = useRef<number[]>([])
  const clear = useCallback(() => { for (const t of timers.current) window.clearTimeout(t); timers.current = [] }, [])
  const later = useCallback((ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)) }, [])
  useEffect(() => clear, [clear])

  const learn = useFirstHint(sceneRef, { lesson: 'hide', hintKey, after: HINT_AFTER_MS, remake, busy: () => phaseRef.current !== 'off' || !optsRef.current.storeKey || opts.busy(), onHint: opts.onHint })

  // 3D の世界を作り直したら、かくれんぼは終わり
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setPhaseState('off'); setNote(null) }
  useEffect(() => { phaseRef.current = 'off'; run.current = null; clear() }, [remake, clear])

  /** 2 人が、かくれる（目をつぶっている間に） */
  const place = useCallback(() => {
    const r = run.current
    if (!r || r.placed) return
    r.placed = true
    sceneRef.current?.hideRound(r.spot, r.palm)
  }, [sceneRef])
  /** 目をあけて、さがし始める */
  const open = useCallback(() => {
    if (phaseRef.current !== 'count') return
    clear(); place(); setPhase('seek')
    for (const [h, s] of HINTS) later(s * 1000, () => {
      if (phaseRef.current !== 'seek' || run.current?.lara || sceneRef.current?.hideHint(h) === false) return
      setHint(h)
      if (h >= 2) sound.play({ kind: 'giggle' })
    })
  }, [clear, later, place, sceneRef, setPhase])
  const begin = useCallback(() => {
    const o = optsRef.current, l = last.current
    if (!o.storeKey) return
    clear()
    const spot = pickSpot(readHide(o.storeKey), l.spots)
    // LuRu は、LaRa から少しはなれた木のとなり。さっきと同じ木は、さける
    const x = HIDE_SPOTS[spot].at[0], palms = HIDE_PALMS.filter((p) => p.i !== l.palm && Math.abs(p.stand[0] - x) > 3)
    const palm = palms[Math.floor(Math.random() * palms.length)].i
    last.current = { ...l, spots: [spot, ...l.spots].slice(0, 2), palm }
    run.current = { spot, palm, lara: false, luru: false, placed: false }
    setNote(null); setGot({ lara: false, luru: false }); setHint(0); setSide(0); setCount(0); setPhase('count')
    later(COUNT_MS.shut, place)
  }, [clear, later, place, setPhase])
  // かけ声は、前の行が画面に出てから、次までの時間をはかる。別々の時計にしない:
  // 重い端末で 1 秒止まっても、行をとばさない・最後の「もういいよ」の前に目をあけない
  useEffect(() => {
    if (phase !== 'count') return
    const id = window.setTimeout(() => {
      if (count === 2) { open(); return }
      setCount(count === 0 ? 1 : 2)
      if (count === 0) sound.voice('まーだだよー', LURU_VOICE); else sound.voice('もういいよー', LARA_VOICE)
    }, COUNT_STEP_MS[count])
    return () => window.clearTimeout(id)
  }, [phase, count, open])

  /** かくれんぼを始める */
  const start = useCallback(() => {
    if (!optsRef.current.storeKey || phaseRef.current !== 'off' || !sceneRef.current) return
    learn()
    sceneRef.current.setHideOn(true)
    optsRef.current.onJoin()
    begin()
  }, [sceneRef, learn, begin])
  /** おわる */
  const stop = useCallback(() => {
    if (phaseRef.current === 'off') return
    clear(); run.current = null
    sceneRef.current?.setHideOn(false)
    setNote(null); setPhase('off')
  }, [sceneRef, clear, setPhase])

  /** 3D のほうで、どこかを押した（場所・ヤシの木）・さがしている子の向きが変わった */
  const onHide = useCallback((e: HideEvent) => {
    const o = optsRef.current, r = run.current, s = sceneRef.current
    if (!r || !s || phaseRef.current === 'off') return
    if (e.kind === 'side') { setSide(e.side); return }
    if (phaseRef.current !== 'seek' || e.kind === 'none' || !o.storeKey || !o.shellKey) return
    const end = () => { setGot({ lara: r.lara, luru: r.luru }); setHint(0); if (r.lara && r.luru) { clear(); setPhase('done') } }
    if (e.kind === 'spot' && e.id === r.spot) {
      if (r.lara) return
      r.lara = true
      const f = findAt(readHide(o.storeKey), o.day, r.spot)
      writeHide(o.storeKey, f.book)
      if (f.shells) writeShells(o.shellKey, earn(readShells(o.shellKey), f.shells))
      s.hideFound('lara'); sound.play({ kind: 'open' }); sound.voice(f.place.line, LARA_VOICE)
      setNote({ kind: 'lara', place: f.place, isNew: f.isNew, shells: f.shells }); end()
      return
    }
    if (e.kind === 'palm' && e.i === r.palm) {
      if (r.luru) return
      r.luru = true
      const i = (last.current.line + 1 + Math.floor(Math.random() * (LURU_FOUND.length - 1))) % LURU_FOUND.length
      last.current.line = i
      s.hideFound('luru'); sound.play({ kind: 'open' }); sound.voice(LURU_FOUND[i], LURU_VOICE)
      setNote({ kind: 'luru', line: LURU_FOUND[i] }); end()
      return
    }
    // いなかった: 物がゆれて、どっちにいるかを言う
    const who = r.lara ? 'luru' : 'lara', to = r.lara ? HIDE_PALMS[r.palm].stand[0] : HIDE_SPOTS[r.spot].at[0]
    const from = e.kind === 'spot' ? HIDE_SPOTS[e.id].at[0] : HIDE_PALMS[e.i].at[0]
    if (e.kind === 'spot') s.hideMiss(e.id); else s.hideMissPalm(e.i)
    sound.play({ kind: 'rustle' })
    setNote({ kind: 'miss', palm: e.kind === 'palm', who, way: whichWay(to - from) })
  }, [sceneRef, clear, setPhase])
  /** キーボード・読み上げで、その場所を（カメラも、そこへ動く） */
  const look = useCallback((e: { kind: 'spot'; id: HideId } | { kind: 'palm'; i: number }) => {
    sceneRef.current?.hideTo(e.kind === 'spot' ? camOf(e.id) : HIDE_PALMS[e.i].at[0])
    onHide(e)
  }, [sceneRef, onHide])
  /** 矢じるし: さがしている子のほうへ */
  const follow = useCallback(() => {
    const r = run.current
    if (r) sceneRef.current?.hideTo(r.lara ? HIDE_PALMS[r.palm].stand[0] : camOf(r.spot))
  }, [sceneRef])

  return useMemo(() => ({
    on: phase !== 'off', phase, count,
    /** 始められる（会員が分かっている） */
    ready: !!storeKey,
    book, note, got, hint,
    /** 画面のはしに出す矢じるし（0 = 出さない）: LaRa がなかなか見つからないとき・あとは LuRu だけのとき */
    arrow: phase === 'seek' && (got.lara || hint >= 2) ? side : 0,
    start, stop, again: begin, skip: open, onHide, look, follow,
  }), [phase, count, storeKey, book, note, got, hint, side, start, stop, begin, open, onHide, look, follow])
}
export type Hide = ReturnType<typeof useHide>
