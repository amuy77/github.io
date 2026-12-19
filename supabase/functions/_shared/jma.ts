/**
 * 気象庁ホームページの天気データを読む（出典: 気象庁ホームページ）。
 *  - いま: アメダス（観測所の 10 分ごとの値）の雨・気温・風と、毎正時の「天気」
 *  - 今日・あした: 府県の天気予報
 * どれも気象庁のページが裏で読んでいる JSON で、形が予告なく変わることがある。
 * だから、読めなかったら null を返すだけにして、アプリは「いつもの晴れ」で動き続ける
 */

/** 空の様子（お店の世界に映すのはこの 4 つ） */
export type Sky = 'clear' | 'cloudy' | 'rain' | 'snow'

/** お店の場所。予報は府県（office）の中の地域（area）、観測はいちばん近い観測所（station） */
export interface WeatherPlace { name: string; office: string; area: string; station: string }
/** LaRa のお店: 宮崎市（宮崎県 南部平野部、観測は宮崎地方気象台） */
export const SHOP_PLACE: WeatherPlace = { name: '宮崎', office: '450000', area: '450010', station: '87376' }

export interface WeatherNow {
  sky: Sky
  /** 雨・雪の強さ 0〜1（0 = 降っていない。1 = ざあざあ降り） */
  fall: number
  /** 気温（℃） */
  temp: number | null
  /** 風（m/s） */
  wind: number | null
  /** 観測の時刻（例: 2026-12-19T16:50:00+09:00） */
  at: string
}
export interface WeatherDay {
  /** 日付（YYYY-MM-DD、日本時間） */
  date: string
  /** 予報のことば（例: くもり 夜 雨） */
  text: string
  /** その日の主な空（予報の番号の頭: 1 晴れ / 2 くもり / 3 雨 / 4 雪） */
  sky: Sky
  /** 降水確率（%）の最大。今日は「これから」の分だけ。分からなければ null */
  pop: number | null
  tmax: number | null
  tmin: number | null
  /** その日に降った雨（mm）。観測から分かる今日だけ（予報の日は null） */
  rainMm?: number | null
}
export interface Weather { place: string; now: WeatherNow; today: WeatherDay | null; tomorrow: WeatherDay | null }

const BASE = 'https://www.jma.go.jp/bosai'
export const latestTimeUrl = `${BASE}/amedas/data/latest_time.txt`
export const forecastUrl = (p: WeatherPlace) => `${BASE}/forecast/data/forecast/${p.office}.json`
/** 観測所の 3 時間ぶんのファイル。latest = latest_time.txt の中身（日本時間）。時刻の文字をそのまま使うので、端末の時計や時差に左右されない */
export function pointUrl(p: WeatherPlace, latest: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(latest.trim())
  if (!m) return null
  const h3 = String(Math.floor(Number(m[4]) / 3) * 3).padStart(2, '0')
  return `${BASE}/amedas/data/point/${p.station}/${m[1]}${m[2]}${m[3]}_${h3}.json`
}

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
/** アメダスの値は [値, 品質の印]。値が数でなければ null */
const val = (v: unknown): number | null => (Array.isArray(v) && typeof v[0] === 'number' && Number.isFinite(v[0]) ? v[0] : null)
const num = (v: unknown): number | null => { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN; return Number.isFinite(n) ? n : null }

/** 予報の番号 → 空（頭の数字で決まる: 100 番台 晴れ、200 くもり、300 雨、400 雪） */
export function skyOfCode(code: string | undefined): Sky | null {
  return code ? ({ '1': 'clear', '2': 'cloudy', '3': 'rain', '4': 'snow' } as const)[code[0] as '1' | '2' | '3' | '4'] ?? null : null
}
/** アメダスの毎正時の「天気」の番号 → 空。0 晴れ / 1 くもり / 2 煙霧 / 3 霧 / 9 みぞれ・10 雪・11 凍雨・12 霧雪・14 しゅう雪・15 ひょう / ほかは雨のなかま（16 は雷） */
export function skyOfObserved(code: number | null): Sky | null {
  if (code === null) return null
  if (code === 0) return 'clear'
  if (code >= 1 && code <= 3) return 'cloudy'
  if ([9, 10, 11, 12, 14, 15].includes(code)) return 'snow'
  return code >= 4 && code <= 16 ? 'rain' : null
}
/** 予報のことばを読みやすく（全角の空白で区切られている: 「雨・夕方・から・くもり」→「雨 夕方から くもり」） */
export function tidyText(s: string): string { return s.replace(/[\s\u3000]+/g, ' ').replace(/ (から|まで)/g, '$1').trim() }

/** 観測（アメダス）から、いまの空を決める。forecastSky = 今日の予報の空（観測で決めきれないときに使う） */
export function parseNow(point: unknown, latest: string, forecastSky: Sky | null): WeatherNow | null {
  if (!isRec(point)) return null
  const keys = Object.keys(point).filter((k) => /^\d{14}$/.test(k) && isRec(point[k])).sort()
  const want = latest.replace(/\D/g, '').slice(0, 14)
  // latest_time の時刻の行。まだ無ければ、それより前でいちばん新しい行
  const key = keys.filter((k) => k <= want).pop() ?? keys[keys.length - 1]
  if (!key) return null
  const o = point[key] as Rec
  const temp = val(o.temp), wind = val(o.wind)
  const r10 = val(o.precipitation10m), r1h = val(o.precipitation1h), snow1h = val(o.snow1h)
  // 毎正時の「天気」（いちばん新しい正時の行にだけ付く。1 時間より古い行のは使わない）
  const hourKey = keys.filter((k) => k <= key && k.endsWith('0000') && k.slice(0, 10) === key.slice(0, 10) && isRec(point[k]) && val((point[k] as Rec).weather) !== null).pop()
  const seen = skyOfObserved(hourKey ? val((point[hourKey] as Rec).weather) : null)
  // 1 時間あたりの雨の強さ（mm）: 直近 10 分の勢いと、1 時間の合計の大きい方
  const rate = Math.max((r10 ?? 0) * 6, r1h ?? 0)
  const falling = (r10 ?? 0) > 0 || (r1h ?? 0) >= 0.5
  let sky: Sky
  if (falling) sky = seen === 'snow' || (snow1h ?? 0) > 0 || (temp !== null && temp <= 0.5) ? 'snow' : 'rain'
  else if (seen === 'clear' || seen === 'cloudy') sky = seen
  // 正時に雨・雪と観測されたのに雨量計が 0 → ぱらつく程度。空はくもり
  else if (seen) sky = 'cloudy'
  else {
    // 「天気」が無い観測所: 昼は日照（直近 1 時間のうち照った時間）で、夜は予報で
    const sun = val(o.sun1h), hour = Number(key.slice(8, 10))
    sky = hour >= 7 && hour < 17 && sun !== null ? (sun >= 0.4 ? 'clear' : 'cloudy') : forecastSky === 'clear' ? 'clear' : 'cloudy'
  }
  const fall = falling ? Math.min(1, 0.3 + 0.7 * Math.min(1, rate / 10)) : 0
  return { sky, fall: Math.round(fall * 100) / 100, temp, wind, at: latest.trim() }
}
/** 今日の観測の最高・最低・雨量（アメダスの「今日これまで」の値） */
export function parseObservedDay(point: unknown, latest: string): { tmax: number | null; tmin: number | null; rainMm: number | null } {
  if (!isRec(point)) return { tmax: null, tmin: null, rainMm: null }
  const keys = Object.keys(point).filter((k) => /^\d{14}$/.test(k) && isRec(point[k])).sort()
  const want = latest.replace(/\D/g, '').slice(0, 14)
  const key = keys.filter((k) => k <= want).pop() ?? keys[keys.length - 1]
  const o = key ? (point[key] as Rec) : {}
  // 雨量は「この 24 時間」しか無いので、目安として使う（その日に降ったかどうかを見るには十分）
  return { tmax: val(o.maxTemp), tmin: val(o.minTemp), rainMm: val(o.precipitation24h) }
}

/** 府県の予報から、date（YYYY-MM-DD）の日の予報を取り出す。now = いまの時刻（その日が今日なら、過ぎた時間帯の降水確率は数えない） */
export function parseDay(forecast: unknown, p: WeatherPlace, date: string, now?: string): WeatherDay | null {
  const short = Array.isArray(forecast) && isRec(forecast[0]) ? forecast[0] : null
  const series = short && Array.isArray(short.timeSeries) ? (short.timeSeries as unknown[]).filter(isRec) : []
  const areaOf = (ts: Rec, code: string): Rec | null => (Array.isArray(ts.areas) ? (ts.areas as unknown[]).filter(isRec).find((a) => isRec(a.area) && a.area.code === code) ?? null : null)
  const times = (ts: Rec): string[] => (Array.isArray(ts.timeDefines) ? (ts.timeDefines as unknown[]).map(String) : [])
  let text = '', sky: Sky | null = null, pop: number | null = null, tmax: number | null = null, tmin: number | null = null
  for (const ts of series) {
    const t = times(ts)
    const a = areaOf(ts, p.area), st = areaOf(ts, p.station)
    if (a && Array.isArray(a.weatherCodes)) {
      const i = t.findIndex((x) => x.slice(0, 10) === date)
      if (i >= 0) { sky = skyOfCode(String(a.weatherCodes[i] ?? '')); text = Array.isArray(a.weathers) ? tidyText(String(a.weathers[i] ?? '')) : '' }
    }
    if (a && Array.isArray(a.pops)) {
      t.forEach((x, i) => {
        if (x.slice(0, 10) !== date) return
        // 6 時間ごとの枠。今日は、もう終わった枠を数えない
        if (now && Date.parse(x) + 6 * 3600_000 <= Date.parse(now)) return
        const v = num((a.pops as unknown[])[i]); if (v !== null) pop = Math.max(pop ?? 0, v)
      })
    }
    if (st && Array.isArray(st.temps)) {
      // その日の 0 時の枠 = 朝の最低、9 時の枠 = 日中の最高
      t.forEach((x, i) => {
        if (x.slice(0, 10) !== date) return
        const v = num((st.temps as unknown[])[i]); if (v === null) return
        if (x.slice(11, 13) === '00') tmin = v; else tmax = v
      })
    }
  }
  // 朝に出た予報では、今日の「最低」の枠に最高と同じ数が入る（もう過ぎたので）。そのときは最低は分からない扱いに
  if (tmin !== null && tmax !== null && tmin >= tmax) tmin = null
  if (!sky) return null
  return { date, text, sky, pop, tmax, tmin }
}

/** 1 日の観測のまとめ（記録に付ける天気）。sky は昼間（9〜18 時）の主な空。昼間の観測が無ければ null */
export interface DaySummary { sky: Sky | null; tmax: number | null; tmin: number | null; rainMm: number | null; sunHours: number | null; final: boolean }
/** その日の観測ファイルの URL（3 時間ぶんずつ）。昼間の空を見る 9・12・15 時台と、1 日の最高・最低・雨量が入る 21 時台 */
export function dayFileUrls(p: WeatherPlace, day: string): string[] {
  const d = day.replaceAll('-', '')
  return /^\d{8}$/.test(d) ? ['09', '12', '15', '21'].map((h) => `${BASE}/amedas/data/point/${p.station}/${d}_${h}.json`) : []
}
/**
 * 1 日の観測をまとめる。files = その日の観測ファイル（そろっていなくてもよい。読めなかったものは飛ばす）。
 * 空は昼間（9〜18 時）で決める: 雪が降った → 雪、1mm 以上降った → 雨、日が出ていた時間が 45% 以上 → 晴れ、それより少ない → くもり。
 * 最高・最低・雨量は、いちばん遅い時刻の行から（23 時台の行まであれば、その日の確かな値: final）
 */
export function summarizeDay(files: unknown[], day: string): DaySummary | null {
  const d = day.replaceAll('-', ''), rows = new Map<string, Rec>()
  for (const f of files) if (isRec(f)) for (const [k, v] of Object.entries(f)) if (/^\d{14}$/.test(k) && k.startsWith(d) && isRec(v)) rows.set(k, v)
  const keys = [...rows.keys()].sort()
  if (!keys.length) return null
  const last = rows.get(keys[keys.length - 1])!
  let rain = 0, sunMin = 0, n = 0, snow = false
  for (const k of keys) {
    const hh = Number(k.slice(8, 10)), o = rows.get(k)!
    if (hh < 9 || hh >= 18) continue
    n++
    rain += val(o.precipitation10m) ?? 0; sunMin += val(o.sun10m) ?? 0
    if ((val(o.snow1h) ?? 0) > 0 || skyOfObserved(val(o.weather)) === 'snow') snow = true
  }
  // 昼間の観測が 1 時間ぶんも無いときは、空は決めない
  const sky: Sky | null = n < 6 ? null : snow ? 'snow' : rain >= 1 ? 'rain' : sunMin / (n * 10) >= 0.45 ? 'clear' : 'cloudy'
  const round = (v: number) => Math.round(v * 10) / 10
  return {
    sky, tmax: val(last.maxTemp), tmin: val(last.minTemp), rainMm: val(last.precipitation24h),
    sunHours: n >= 6 ? round(sunMin / 60) : null, final: keys[keys.length - 1].slice(8, 10) === '23',
  }
}

/** YYYY-MM-DD の次の日 */
export function nextDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** 3 つのファイル（観測の時刻・観測・予報）から、お店の天気を組み立てる。観測が読めなければ null */
export function buildWeather(p: WeatherPlace, latest: string, point: unknown, forecast: unknown): Weather | null {
  const date = latest.trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const today = parseDay(forecast, p, date, latest.trim())
  const now = parseNow(point, latest, today?.sky ?? null)
  if (!now) return null
  const seen = parseObservedDay(point, latest)
  // 今日の最高・最低は、観測（これまで）と予報（これから）を合わせる
  const day: WeatherDay | null = today && {
    ...today,
    tmax: seen.tmax !== null && today.tmax !== null ? Math.max(seen.tmax, today.tmax) : seen.tmax ?? today.tmax,
    tmin: seen.tmin !== null && today.tmin !== null ? Math.min(seen.tmin, today.tmin) : seen.tmin ?? today.tmin,
    rainMm: seen.rainMm,
  }
  return { place: p.name, now, today: day, tomorrow: parseDay(forecast, p, nextDate(date)) }
}
