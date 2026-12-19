import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import type { DayWeatherRow } from '@/lib/supabase/database.types'
import { useSession } from '@/features/auth/useSession'
import { useWeather } from './api'
import { SHOP_PLACE, dayFileUrls, summarizeDay, type Sky, type Weather } from './jma'
import { SKY_WORD } from './sky'

/**
 * 日ごとの天気を、記録に付けるために残す（表 day_weather）。
 * - 今日のぶん: アプリを開いている間、いまの天気（最高・最低・雨量・予報のことば）を 30 分に 1 回まで書く
 * - 過ぎた日: 気象庁の観測（過去 10 日ぶん読める）から、その日の昼間の空・最高・最低・雨量を決めて「確かな値」にする
 * 表がまだ無い（データベースの準備前）ときは、何もしない
 */
const MEMO_KEY = 'lara.weather.saved'
const TODAY_EVERY_MS = 30 * 60_000
const PAST_EVERY_MS = 6 * 3600_000
/** 過ぎた日を 1 回に何日ぶんまで確かめるか（気象庁へのお願いを増やしすぎない） */
const PAST_PER_RUN = 4
const KEEP_DAYS = 9

type Memo = { user?: string; todayAt?: number; today?: string; pastAt?: number }
const readMemo = (): Memo => { try { return JSON.parse(localStorage.getItem(MEMO_KEY) ?? '{}') as Memo } catch { return {} } }
const writeMemo = (m: Memo) => { try { localStorage.setItem(MEMO_KEY, JSON.stringify(m)) } catch { /* 覚えられなくても、次にまた書くだけ */ } }

/** 表がまだ無いときのエラー（マイグレーション前） */
const tableMissing = (e: unknown) => { const c = (e as { code?: string } | null)?.code; return c === 'PGRST205' || c === '42P01' }
const shiftDay = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }

export async function listDayWeather(from: string, to: string): Promise<DayWeatherRow[]> {
  const { data, error } = await getSupabase().from('day_weather').select('*').gte('day', from).lte('day', to).order('day')
  if (error) { if (tableMissing(error)) return []; throw error }
  return (data ?? []) as DayWeatherRow[]
}

/** 今日の空: いま降っていれば雨・雪。そうでなければ今日の予報の主な空（無ければ、いまの空） */
export const skyOfToday = (w: Weather): Sky => (w.now.fall > 0 ? w.now.sky : w.today?.sky ?? w.now.sky)

/** 今日の行（その日の途中の値）。予報のことばが読めなかったときは、前に書いたことばを消さない */
export function todayRow(w: Weather): Pick<DayWeatherRow, 'day' | 'place' | 'sky' | 'tmax' | 'tmin' | 'rain_mm' | 'final'> & { summary?: string } {
  const t = w.today
  return {
    day: w.now.at.slice(0, 10), place: w.place,
    sky: skyOfToday(w),
    ...(t?.text ? { summary: t.text.slice(0, 80) } : {}),
    tmax: t?.tmax ?? null, tmin: t?.tmin ?? null, rain_mm: t?.rainMm ?? null, final: false,
  }
}

async function saveToday(w: Weather) {
  const row = todayRow(w)
  // もう「確かな値」になっている日（日付が変わったあとに古い天気が残っていたとき）は、上書きしない
  const { data, error } = await getSupabase().from('day_weather').select('final').eq('day', row.day).maybeSingle()
  if (error) throw error
  if ((data as { final?: boolean } | null)?.final) return
  const { error: e2 } = await getSupabase().from('day_weather').upsert(row, { onConflict: 'user_id,day' })
  if (e2) throw e2
}

/** 過ぎた日（きのうから 9 日前まで）で、まだ確かな値になっていない日を、気象庁の観測から決める。書いた日数を返す */
async function finalizePast(today: string, place = SHOP_PLACE): Promise<number> {
  const from = shiftDay(today, -KEEP_DAYS), to = shiftDay(today, -1)
  const have = new Map((await listDayWeather(from, to)).map((r) => [r.day, r]))
  const todo: string[] = []
  for (let d = to; d >= from && todo.length < PAST_PER_RUN; d = shiftDay(d, -1)) if (!have.get(d)?.final) todo.push(d)
  let done = 0
  for (const day of todo) {
    const files = await Promise.all(dayFileUrls(place, day).map((u) => fetch(u).then((r) => (r.ok ? (r.json() as Promise<unknown>) : null)).catch(() => null)))
    const s = summarizeDay(files, day)
    // 1 日の終わりまで読めて、昼間の空も決まった日だけ（読めなかった日は、次にまた試す）
    const sky = s?.sky ?? have.get(day)?.sky
    if (!s?.final || !sky) continue
    const { error } = await getSupabase().from('day_weather').upsert({ day, place: place.name, sky, tmax: s.tmax, tmin: s.tmin, rain_mm: s.rainMm, sun_hours: s.sunHours, final: true }, { onConflict: 'user_id,day' })
    if (error) throw error
    done++
  }
  return done
}

/**
 * 天気を記録に残す（AppShell に 1 つ置く）。サインインしていて、設定の「天気」がオンの間だけ動く。
 * うまくいかなくても画面には何も出さない（天気は「あればうれしい」もの。次に開いたときにまた試す）
 */
export function useDayWeatherSync() {
  const w = useWeather()
  const { userId } = useSession()
  const qc = useQueryClient()
  const at = w?.now.at
  useEffect(() => {
    if (!w || !userId || !isSupabaseConfigured) return
    let memo = readMemo()
    if (memo.user !== userId) memo = { user: userId }
    const now = Date.now(), day = w.now.at.slice(0, 10)
    const run = async () => {
      let changed = false
      if (memo.today !== day || now - (memo.todayAt ?? 0) > TODAY_EVERY_MS) {
        await saveToday(w)
        memo = { ...memo, today: day, todayAt: now }; writeMemo(memo); changed = true
      }
      if (now - (memo.pastAt ?? 0) > PAST_EVERY_MS) {
        const n = await finalizePast(day)
        memo = { ...memo, pastAt: now }; writeMemo(memo); changed ||= n > 0
      }
      if (changed) void qc.invalidateQueries({ queryKey: ['day-weather'] })
    }
    // 表がまだ無いときは、しばらく試さない（6 時間）
    run().catch((e) => { if (tableMissing(e)) writeMemo({ ...memo, today: day, todayAt: now + PAST_EVERY_MS, pastAt: now }) })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 観測の時刻が変わったときだけ（w は同じ時刻なら中身も同じ）
  }, [at, userId, qc])
}

/** from〜to の日ごとの天気（日付 → 行）。表が無い・まだ何も無いときは空 */
export function useDayWeather(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: qk.dayWeather(from, to), queryFn: () => listDayWeather(from, to), enabled: isSupabaseConfigured && enabled && !!from && !!to,
    select: (rows) => new Map(rows.map((r) => [r.day, r])), staleTime: 10 * 60_000,
  })
}

/** 1 日ぶんの天気（その日のページ・分析で使う形） */
export interface DayWeatherView { sky: Sky; text: string; tmax: number | null; tmin: number | null; rainMm: number | null }

const viewOfRow = (r: DayWeatherRow): DayWeatherView => ({ sky: r.sky, text: r.final || !r.summary ? SKY_WORD[r.sky] : r.summary, tmax: r.tmax, tmin: r.tmin, rainMm: r.rain_mm })

/**
 * その日の天気。今日は、いまの宮崎の空（予報のことばと、これまでの最高・最低）。
 * 過ぎた日は、残しておいた天気（記録に付けたもの）。どちらも無ければ null
 */
export function useDayWeatherView(date: string): DayWeatherView | null {
  const live = useWeather()
  const isLive = !!live && live.now.at.slice(0, 10) === date
  const saved = useDayWeather(date, date, !isLive)
  if (isLive) {
    const t = live.today
    return { sky: skyOfToday(live), text: t?.text || SKY_WORD[live.now.sky], tmax: t?.tmax ?? null, tmin: t?.tmin ?? null, rainMm: t?.rainMm ?? null }
  }
  const row = saved.data?.get(date)
  return row ? viewOfRow(row) : null
}
