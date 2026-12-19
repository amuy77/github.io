import { useEffect, useSyncExternalStore } from 'react'
import { useSettings } from '@/features/settings/useSettings'
import { SHOP_PLACE, buildWeather, forecastUrl, latestTimeUrl, pointUrl, type Weather } from './jma'

/**
 * お店の天気を取ってくる（気象庁ホームページから、ブラウザが直接読む）。
 * 観測は 10 分ごとに更新されるので、15 分より古くなったら取り直す。取れなかったら、2 時間以内の前回の天気をそのまま使う
 */
const KEY = 'lara.weather'
const FRESH_MS = 15 * 60_000
const KEEP_MS = 2 * 3600_000

type Saved = { at: number; weather: Weather }
let state: Saved | null = load()
let loading: Promise<void> | null = null
let failedAt = 0
const listeners = new Set<() => void>()

function load(): Saved | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
    return v && typeof v.at === 'number' && v.weather?.now?.sky ? v : null
  } catch { return null }
}
function save(v: Saved) {
  state = v
  try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* 覚えられなくても、今回は映せる */ }
  listeners.forEach((l) => l())
}
async function get(url: string): Promise<Response> {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error(`weather ${r.status}`)
  return r
}
/** 取り直す。古くなっていなければ何もしない。失敗しても投げない（次は 5 分あけてから） */
export function refreshWeather(force = false): Promise<void> {
  const now = Date.now()
  if (loading) return loading
  if (!force && ((state && now - state.at < FRESH_MS) || now - failedAt < 5 * 60_000)) return Promise.resolve()
  loading = (async () => {
    try {
      const latest = (await (await get(latestTimeUrl)).text()).trim()
      const url = pointUrl(SHOP_PLACE, latest)
      if (!url) throw new Error('weather time')
      // 予報は読めなくても、いまの空は映す
      const [point, forecast] = await Promise.all([get(url).then((r) => r.json() as Promise<unknown>), get(forecastUrl(SHOP_PLACE)).then((r) => r.json() as Promise<unknown>).catch(() => null)])
      const weather = buildWeather(SHOP_PLACE, latest, point, forecast)
      if (!weather) throw new Error('weather shape')
      save({ at: Date.now(), weather })
    } catch {
      failedAt = Date.now()
      // 古すぎる前回の天気は、もう映さない
      if (state && Date.now() - state.at > KEEP_MS) { state = null; listeners.forEach((l) => l()) }
    } finally { loading = null }
  })()
  return loading
}
function subscribe(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb) } }
const snapshot = () => (state && Date.now() - state.at <= KEEP_MS ? state.weather : null)

/**
 * お店の天気（設定の「天気」がオフ、またはまだ取れていないときは null = いつもの晴れ）。
 * 画面に出ている間は 10 分ごとに、戻ってきたときにも取り直す
 */
export function useWeather(): Weather | null {
  const { weather: on } = useSettings()
  const w = useSyncExternalStore(subscribe, snapshot, () => null)
  useEffect(() => {
    if (!on) return
    const tick = () => { if (!document.hidden) void refreshWeather() }
    tick()
    const id = window.setInterval(tick, 10 * 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [on])
  return on ? w : null
}
