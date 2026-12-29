import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { noteTopic, topicSoon } from './talkPace'
import type { Say } from './shop3d/laraVoice'
import { dayEventLine, driftHintLine, itemLine, skyHintLine, voiceSpeaker } from './shop3d/laraVoice'
import type { Weather } from '@/features/weather/jma'
import { earn, readShells, writeShells } from './shells'
import { sound } from './sound'
import {
  DRIFT, EVENT_GIFT, STAMPS, SKY_BUTTON, dayEventOf, driftLeft, driftOf, emptyEvents, eventGift, moonName, nightOf, noteStorm, pickDrift, readEvents,
  skyKind, skyOpen, skyShowOf, skyWords, skyWorthWatching, stamp, stampsOfSky, stormBefore, wish as wishOn, writeEvents,
  type DriftId, type EventBook, type SkyShow, type StampId, type StormLog,
} from './events'

/** 天気の覚え書き（大雨・強い風の日）。この端末で 1 つ（お店側と LaRa Club で同じ空なので、どちらで見た天気も使う） */
export const STORM_KEY = 'lara.stormlog'
/** 開いてから、行事のひとことや「今夜は花火だよ」を言うまで待つ時間（あいさつが先） */
const HINT_AFTER_MS = 9_000
/** ねがいごとの結果を出しておく時間 */
const NOTE_MS = 7_000

export interface SeasonsOptions {
  /** 見た行事・ねがいごと・拾ったものを覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null */
  storeKey: string | null
  /** 貝がら（行事のおくりもの・はじめて見た行事・ねがいごと・流れついたもの） */
  shellKey: string | null
  day: string
  /** 宮崎のいまの天気（null = 取れていない・設定でオフ → 晴れとして見る） */
  weather: Weather | null
  /** 夜空に出ている、いちばんあたらしい、自分で作った星座の名前（まだ無ければ null） */
  mine: string | null
  /** 3D の世界を作り直すきっかけ（作り直したら、夜空・飾り・流れついたものを置き直す） */
  remake: unknown
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・話しかけている・釣りや模様替えの間 など。寝ているかは canSay で見る） */
  busy: () => boolean
  /** LaRa が起きていて、ひとこと言えるか */
  canSay: () => boolean
  say: (scene: ShopScene, lines: Say) => void
  toast: (text: string) => void
}

const stampName = (id: StampId) => STAMPS.find((s) => s.id === id)?.name ?? ''
const driftName = (id: DriftId) => DRIFT.find((d) => d.id === id)?.name ?? ''
function readStorm(): StormLog {
  try {
    const v = JSON.parse(localStorage.getItem(STORM_KEY) ?? '{}') as unknown
    if (!v || typeof v !== 'object') return {}
    const out: StormLog = {}
    for (const [k, d] of Object.entries(v as Record<string, unknown>)) {
      const r = d as { rain?: unknown; wind?: unknown } | null
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && r && typeof r.rain === 'number' && typeof r.wind === 'number') out[k] = { rain: r.rain, wind: r.wind }
    }
    return out
  } catch { return {} }
}

/**
 * 季節と行事（お店側のホームと LaRa Club の「LaRa のお店」で同じ。決まりは events.ts、画面は SeasonUI.tsx、夜空の絵は shop3d/skyFx.ts）。
 * - 夜空: 晴れた夜は「夜空を見る」。花火・流星群・天の川・お月見・満月の夜は、名前を変えて、LaRa が 1 晩に 1 回教える
 * - 行事の日: 飾りが出て、LaRa がひとこと（1 日 1 回）。お正月とクリスマスは、おくりもの（年に 1 回）
 * - あらしのあと: 波打ちぎわに流れついたものが 3 つ。押すと拾える
 * どれも、見のがしても何も減らない。この hook は、3D の世界を作る useEffect より**あと**に呼ぶこと
 */
export function useSeasons(sceneRef: RefObject<ShopScene | null>, opts: SeasonsOptions) {
  const { storeKey, day, weather, remake } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })

  // 覚えていること（別の画面で変わったときも読み直す）
  const [book, setBook] = useState<EventBook>(() => (storeKey ? readEvents(storeKey) : emptyEvents()))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readEvents(storeKey) : emptyEvents()) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readEvents(storeKey))
    window.addEventListener('lara-events', on)
    return () => window.removeEventListener('lara-events', on)
  }, [storeKey])
  /** 覚えていることを書きかえて、もらえる貝がらを足す */
  const commit = useCallback((next: EventBook, shells: number) => {
    const { storeKey: k, shellKey } = optsRef.current
    if (!k) return
    writeEvents(k, next)
    setBook(next)
    if (shellKey && shells > 0) writeShells(shellKey, earn(readShells(shellKey), shells))
  }, [])

  // いまの時刻（1 分ごと・戻ってきたときに見直す）
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () => setNow(new Date())
    const id = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [])
  const sky = weather?.now.sky ?? 'clear'
  const night = nightOf(now)
  // 夜空は、変わったときだけ 3D へ渡す（月は 1 分ごとに少しずつ動くので、細かいところは丸める）
  const raw = skyShowOf(now, sky)
  const showJson = JSON.stringify({ ...raw, moon: raw.moon && { ...raw.moon, age: +raw.moon.age.toFixed(1), lit: +raw.moon.lit.toFixed(2) } })
  const show = useMemo(() => JSON.parse(showJson) as SkyShow, [showJson])
  const open = skyOpen(show) && !!night
  const kind = skyKind(show, night ?? day)
  const tsukimi = dayEventOf(night ?? day) === 'tsukimi'

  // ---------- 夜空 ----------
  const [watching, setWatching] = useState(false)
  const watchingRef = useRef(false)
  const [note, setNote] = useState<'ok' | 'again' | 'miss' | null>(null)
  /** もらったもの（スタンプ・貝がら）。夜空を見ている間は、知らせ（トースト）の代わりにパネルに出す（LaRa のことばを隠さないように） */
  const [gain, setGain] = useState<string | null>(null)
  const noteTimer = useRef(0)
  const gainTimer = useRef(0)
  const showGain = useCallback((text: string) => {
    window.clearTimeout(gainTimer.current)
    setGain(text)
    gainTimer.current = window.setTimeout(() => setGain(null), NOTE_MS)
  }, [])
  const stampTimer = useRef(0)
  useEffect(() => {
    sceneRef.current?.setSkyShow(night ? show : null, tsukimi)
  }, [sceneRef, show, night, tsukimi, remake])
  const stop = useCallback(() => {
    window.clearTimeout(stampTimer.current); window.clearTimeout(noteTimer.current); window.clearTimeout(gainTimer.current)
    watchingRef.current = false
    sceneRef.current?.setSkyWatch(false)
    setWatching(false); setNote(null); setGain(null)
  }, [sceneRef])
  // 作り直したら、夜空を見るのはおしまい
  const [made, setMade] = useState(remake)
  if (made !== remake) { setMade(remake); setWatching(false); setNote(null); setGain(null) }
  useEffect(() => { watchingRef.current = false }, [remake])
  // 見ている間に夜が明けた・雲が出た（花火が終わった）: おしまい（3D のカメラは下の effect で戻す）
  if (watching && !open) { setWatching(false); setNote(null); setGain(null) }
  useEffect(() => {
    if (watching) return
    watchingRef.current = false
    window.clearTimeout(stampTimer.current)
    sceneRef.current?.setSkyWatch(false)
  }, [sceneRef, watching])
  useEffect(() => () => { window.clearTimeout(stampTimer.current); window.clearTimeout(noteTimer.current); window.clearTimeout(gainTimer.current) }, [])

  /** 夜空を見る（カメラが桟橋のつけ根から空を見上げる。LaRa は来られるなら、桟橋の先へ） */
  const start = useCallback(() => {
    const o = optsRef.current
    if (!o.storeKey || !open || watchingRef.current) return
    watchingRef.current = true
    sceneRef.current?.setSkyWatch(true)
    setWatching(true); setNote(null)
    // 空を見上げたら: はじめて見た行事はスタンプ（貝がら）
    window.clearTimeout(stampTimer.current)
    stampTimer.current = window.setTimeout(() => {
      const k = optsRef.current.storeKey
      if (!k || !watchingRef.current) return
      let b = readEvents(k), got = 0
      const names: string[] = []
      for (const id of stampsOfSky(show)) { const r = stamp(b, id, night ?? day); if (r.shells) { b = r.book; got += r.shells; names.push(stampName(id)) } }
      if (!got) return
      commit(b, got)
      sound.play({ kind: 'emote', ch: '☆' })
      showGain(`アルバムに「${names.join('」「')}」のスタンプ。貝がら +${got}`)
    }, 1800)
  }, [sceneRef, open, show, night, day, commit, showGain])

  /** 流れ星にねがう: 流れ星が見えているうち（消えて 2.5 秒まで）に押せたら、とどく */
  const wish = useCallback(() => {
    const k = optsRef.current.storeKey, scene = sceneRef.current
    if (!k || !scene || !watchingRef.current || !show.meteors || !night) return
    window.clearTimeout(noteTimer.current)
    if (!scene.skyMeteorNow()) { setNote('miss'); noteTimer.current = window.setTimeout(() => setNote(null), NOTE_MS); return }
    let b = readEvents(k)
    const w = wishOn(b, night)
    b = w.book
    const s = stamp(b, 'meteor', night)
    b = s.book
    commit(b, w.shells + s.shells)
    sound.play({ kind: 'emote', ch: '☆' })
    if (w.shells || s.shells) showGain(`${s.shells ? 'アルバムに「流れ星」のスタンプ。' : ''}貝がら +${w.shells + s.shells}`)
    setNote(w.shells ? 'ok' : 'again')
    noteTimer.current = window.setTimeout(() => setNote(null), NOTE_MS)
  }, [sceneRef, show, night, commit, showGain])

  // ---------- 行事の日 ----------
  const dayEvent = dayEventOf(day)
  useEffect(() => { sceneRef.current?.setDayEvent(dayEvent) }, [sceneRef, dayEvent, remake])

  // ---------- あらしのあとの浜辺 ----------
  const rain = weather?.today?.rainMm ?? null, wind = weather?.now.wind ?? null
  const storm = useMemo<StormLog>(() => (rain == null && wind == null ? readStorm() : noteStorm(readStorm(), day, rain, wind)), [day, rain, wind])
  useEffect(() => {
    if (rain == null && wind == null) return
    try { localStorage.setItem(STORM_KEY, JSON.stringify(storm)) } catch { /* 覚えられなくても、今日の分は映す */ }
  }, [storm, rain, wind])
  const stormy = stormBefore(storm, day, sky)
  const left = useMemo(() => (stormy && storeKey ? driftLeft(book, day) : []), [stormy, storeKey, book, day])
  const leftKey = left.join(',')
  useEffect(() => {
    const ids = leftKey ? leftKey.split(',') : []
    sceneRef.current?.setDrift(driftOf(day).filter((d) => ids.includes(d.id)))
  }, [sceneRef, leftKey, day, remake])
  /** 流れついたものを拾う（3D の浜辺で押された） */
  const pick = useCallback((id: string) => {
    const o = optsRef.current
    if (!o.storeKey) return
    let b = readEvents(o.storeKey)
    const r = pickDrift(b, id as DriftId, o.day)
    if (!r) return
    b = r.book
    const s = stamp(b, 'storm', o.day)
    b = s.book
    commit(b, r.shells + s.shells)
    sound.play({ kind: 'emote', ch: '☆' })
    o.toast(`${driftName(id as DriftId)}を拾った！ 貝がら +${r.shells}`)
    if (s.shells) window.setTimeout(() => optsRef.current.toast(`アルバムに「${stampName('storm')}」のスタンプ。貝がら +${s.shells}`), 1200)
    const scene = sceneRef.current, line = DRIFT.find((d) => d.id === id)?.line
    if (scene && line && o.canSay() && !o.busy()) o.say(scene, [itemLine(`drift.${id}`, line)])
  }, [sceneRef, commit])

  // ---------- LaRa のひとこと（行事 → 流れついたもの → 今夜の空 の順に、手があいたら 1 つずつ） ----------
  const live = useRef({ dayEvent, stormy, leftKey, night, show, kind })
  useEffect(() => { live.current = { dayEvent, stormy, leftKey, night, show, kind } })
  useEffect(() => {
    if (!storeKey) return
    const from = Date.now() + HINT_AFTER_MS
    const id = window.setInterval(() => {
      const o = optsRef.current, scene = sceneRef.current
      if (!o.storeKey || !scene || Date.now() < from || document.hidden || o.busy() || topicSoon()) return
      const { dayEvent, stormy, leftKey, night, show, kind } = live.current
      let b = readEvents(o.storeKey)
      // 行事の日: ひとこと（寝ていたら言わない）・おくりもの・スタンプ。言えなくても、おくりものは届く
      if (dayEvent && b.said[dayEvent] !== o.day) {
        const awake = o.canSay()
        if (awake) { noteTopic(); o.say(scene, dayEventLine(dayEvent)) }
        b = { ...b, said: { ...b.said, [dayEvent]: o.day } }
        const g = eventGift(b, dayEvent, o.day)
        if (g) b = g.book
        const s = stamp(b, dayEvent, o.day)
        b = s.book
        commit(b, (g?.shells ?? 0) + s.shells)
        if (g) { sound.play({ kind: 'emote', ch: '☆' }); o.toast(`${EVENT_GIFT[dayEvent]?.what ?? 'おくりもの'}！ 貝がら +${g.shells}`) }
        if (s.shells) window.setTimeout(() => optsRef.current.toast(`アルバムに「${stampName(dayEvent)}」のスタンプ。貝がら +${s.shells}`), g ? 1200 : 0)
        return
      }
      if (!o.canSay()) return
      // あらしのあと: 浜辺に何か流れついているよ（1 日 1 回）
      if (stormy && leftKey && b.said.drift !== o.day) {
        commit({ ...b, said: { ...b.said, drift: o.day } }, 0)
        noteTopic()
        o.say(scene, driftHintLine(stormy))
        return
      }
      // 特別な夜: 今夜は花火・流星群・天の川・お月見・満月だよ（1 晩に 1 回。見ている間は言わない）
      if (night && !watchingRef.current && skyWorthWatching(show, night) && b.said.sky !== night) {
        commit({ ...b, said: { ...b.said, sky: night } }, 0)
        noteTopic()
        o.say(scene, skyHintLine(kind))
      }
    }, 1500)
    return () => window.clearInterval(id)
  }, [storeKey, sceneRef, commit, remake])

  // 夜空のことば。LuRu が主役なら、LuRu の言い方で（流星群の名前と月の名前は、そのまま）
  const [line0, sub0] = skyWords(show, night ?? day), moonText = show.moon ? `今夜の月は、${moonName(show.moon)}` : null
  // ふつうの晴れた夜は、自分で作った星座を、LaRa が見つける
  const line = kind === 'stars' && opts.mine ? itemLine('sky.mine', `あ、「${opts.mine}」だ〜`, opts.mine) : itemLine(`sky.${kind}`, line0, show.shower ?? '流星群')
  const sub = kind !== 'stars' ? sub0 && itemLine(`sky.${kind}.sub`, sub0)
    : show.meteors && voiceSpeaker() === 'luru' ? [itemLine('sky.meteors', 'ときどき、流れ星が通るよ'), ...(moonText ? [moonText] : [])].join('。') : sub0
  return {
    book,
    sky: {
      show,
      /** 「夜空を見る」が押せる（晴れた夜・花火の夜） */
      open: open && !!storeKey,
      kind,
      label: SKY_BUTTON[kind],
      watching,
      /** 夜空を見ている間の LaRa のことば（ねがいごとをしたあとは、その返事） */
      line: note === 'ok' ? itemLine('wish.ok', 'とどいたかな。なにをねがったの？') : note === 'again' ? itemLine('wish.again', 'もう 1 つ、ねがいごと') : note === 'miss' ? itemLine('wish.miss', 'あ、もう消えちゃった') : line,
      sub: note === 'miss' ? itemLine('wish.miss.sub', '流れ星が通ったら、すぐ押してね') : note ? null : sub,
      note,
      /** もらったスタンプと貝がら（少しの間だけ） */
      gain,
      /** ねがいごとができる（流れ星の通る夜） */
      canWish: !!show.meteors,
      start, stop, wish,
    },
    dayEvent,
    drift: { storm: stormy, left, pick },
  }
}
export type Seasons = ReturnType<typeof useSeasons>
