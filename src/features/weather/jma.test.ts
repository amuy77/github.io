import { describe, expect, it } from 'vitest'
import forecast from './fixtures/forecast-450000.json'
import point from './fixtures/point-87376.json'
import day18 from './fixtures/day-87376-20261218.json'
import { SHOP_PLACE, buildWeather, dayFileUrls, nextDate, parseDay, parseNow, pointUrl, skyOfCode, skyOfObserved, summarizeDay, tidyText } from './jma'

// 2026-12-19 の夕方に、気象庁ホームページから取った本物のデータ（宮崎。くもり、夜から雨の予報）
const LATEST = '2026-12-19T16:50:00+09:00'
type Point = Record<string, Record<string, unknown>>
/** 観測の値を書き換えたコピー（雨の日・雪の日を作る） */
const withObs = (patch: Record<string, unknown>, hourly: Record<string, unknown> = {}): Point => {
  const p = JSON.parse(JSON.stringify(point)) as Point
  Object.assign(p['20261219165000'], patch)
  Object.assign(p['20261219160000'], hourly)
  return p
}

describe('weather: reading the observation file name', () => {
  it('uses the Japan-time digits of latest_time as they are, in 3-hour files', () => {
    expect(pointUrl(SHOP_PLACE, LATEST)).toBe('https://www.jma.go.jp/bosai/amedas/data/point/87376/20261219_15.json')
    expect(pointUrl(SHOP_PLACE, '2026-12-20T00:10:00+09:00\n')).toBe('https://www.jma.go.jp/bosai/amedas/data/point/87376/20261220_00.json')
    expect(pointUrl(SHOP_PLACE, '2026-12-20T23:50:00+09:00')).toBe('https://www.jma.go.jp/bosai/amedas/data/point/87376/20261220_21.json')
    expect(pointUrl(SHOP_PLACE, 'not a time')).toBeNull()
  })
})

describe('weather: now (from the real observation)', () => {
  it('reads the real evening: cloudy, 14.5 degrees, no rain', () => {
    expect(parseNow(point, LATEST, 'cloudy')).toEqual({ sky: 'cloudy', fall: 0, temp: 14.5, wind: 1.4, at: LATEST })
  })
  it('says rain as soon as the rain gauge moves, and heavier rain falls harder', () => {
    const light = parseNow(withObs({ precipitation10m: [0.5, 0], precipitation1h: [0.5, 0] }), LATEST, 'rain')!
    const heavy = parseNow(withObs({ precipitation10m: [3, 0], precipitation1h: [12, 0] }), LATEST, 'rain')!
    expect(light.sky).toBe('rain'); expect(heavy.sky).toBe('rain')
    expect(light.fall).toBeGreaterThan(0.3); expect(light.fall).toBeLessThan(0.6)
    expect(heavy.fall).toBe(1)
  })
  it('follows the hourly observed weather when it is dry: clear even though the forecast said cloudy', () => {
    expect(parseNow(withObs({}, { weather: [0, 0] }), LATEST, 'cloudy')!.sky).toBe('clear')
  })
  it('treats rain seen on the hour with an empty gauge as cloudy (just spitting)', () => {
    expect(parseNow(withObs({}, { weather: [7, 0] }), LATEST, 'rain')).toMatchObject({ sky: 'cloudy', fall: 0 })
  })
  it('turns precipitation into snow when snow is observed or it is freezing', () => {
    expect(parseNow(withObs({ precipitation10m: [0.5, 0] }, { weather: [10, 0] }), LATEST, 'snow')!.sky).toBe('snow')
    expect(parseNow(withObs({ precipitation10m: [0.5, 0], temp: [-0.2, 0] }), LATEST, 'rain')!.sky).toBe('snow')
  })
  it('falls back to sunshine by day and the forecast by night when the station reports no weather', () => {
    const noon = { '20261219120000': { ...(point as Point)['20261219165000'], sun1h: [0.9, 0] } }
    expect(parseNow(noon, '2026-12-19T12:00:00+09:00', 'cloudy')!.sky).toBe('clear')
    const dull = { '20261219120000': { ...(point as Point)['20261219165000'], sun1h: [0.1, 0] } }
    expect(parseNow(dull, '2026-12-19T12:00:00+09:00', 'clear')!.sky).toBe('cloudy')
    const night = { '20261219220000': { ...(point as Point)['20261219165000'] } }
    expect(parseNow(night, '2026-12-19T22:00:00+09:00', 'clear')!.sky).toBe('clear')
  })
  it('uses the newest row when the one for latest_time is not in the file yet', () => {
    expect(parseNow(point, '2026-12-19T17:00:00+09:00', null)!.temp).toBe(14.5)
  })
  it('gives up quietly on anything that is not the expected shape', () => {
    for (const bad of [null, [], 'x', {}, { '20261219165000': 'x' }]) expect(parseNow(bad, LATEST, null)).toBeNull()
    expect(parseNow({ '20261219165000': {} }, LATEST, null)).toMatchObject({ sky: 'cloudy', fall: 0, temp: null, wind: null })
  })
})

describe('weather: today and tomorrow (from the real forecast)', () => {
  it('reads today: cloudy, rain at night, 70% from here on', () => {
    expect(parseDay(forecast, SHOP_PLACE, '2026-12-19', LATEST)).toEqual({ date: '2026-12-19', text: 'くもり 夜 雨', sky: 'cloudy', pop: 70, tmax: null, tmin: null })
  })
  it('reads tomorrow: rain, 80%, 8 to 11 degrees', () => {
    expect(parseDay(forecast, SHOP_PLACE, '2026-12-20')).toEqual({ date: '2026-12-20', text: '雨 夕方から くもり', sky: 'rain', pop: 80, tmax: 11, tmin: 8 })
  })
  it('does not count time slots that are already over today', () => {
    // 12/20 の 19 時には、18 時までの枠（80%）は終わっていて、残りは 18〜24 時（20%）だけ
    expect(parseDay(forecast, SHOP_PLACE, '2026-12-20', '2026-12-20T19:00:00+09:00')!.pop).toBe(20)
  })
  it('returns null for a day the forecast does not cover, or a place it does not know', () => {
    expect(parseDay(forecast, SHOP_PLACE, '2026-12-25')).toBeNull()
    expect(parseDay(forecast, { ...SHOP_PLACE, area: '999999' }, '2026-12-19')).toBeNull()
    for (const bad of [null, {}, [], [{}], [{ timeSeries: 'x' }]]) expect(parseDay(bad, SHOP_PLACE, '2026-12-19')).toBeNull()
  })
  it('drops the morning quirk where today\'s low slot repeats the high', () => {
    const f = JSON.parse(JSON.stringify(forecast)) as { timeSeries: { timeDefines: string[]; areas: { temps?: string[] }[] }[] }[]
    f[0].timeSeries[2].timeDefines = ['2026-12-19T00:00:00+09:00', '2026-12-19T09:00:00+09:00']
    f[0].timeSeries[2].areas[0].temps = ['16', '16']
    expect(parseDay(f, SHOP_PLACE, '2026-12-19')).toMatchObject({ tmax: 16, tmin: null })
  })
})

describe('weather: putting it together', () => {
  it('builds the shop weather for Miyazaki from the three real files', () => {
    const w = buildWeather(SHOP_PLACE, LATEST, point, forecast)!
    expect(w.place).toBe('宮崎')
    expect(w.now).toMatchObject({ sky: 'cloudy', temp: 14.5 })
    // 今日の最高・最低は観測（15.0 / 10.3）から
    expect(w.today).toMatchObject({ text: 'くもり 夜 雨', pop: 70, tmax: 15, tmin: 10.3, rainMm: 0 })
    expect(w.tomorrow).toMatchObject({ date: '2026-12-20', sky: 'rain' })
  })
  it('still tells the weather now when the forecast cannot be read', () => {
    expect(buildWeather(SHOP_PLACE, LATEST, point, null)).toMatchObject({ now: { sky: 'cloudy' }, today: null, tomorrow: null })
  })
  it('is null when the observation cannot be read', () => {
    expect(buildWeather(SHOP_PLACE, LATEST, null, forecast)).toBeNull()
    expect(buildWeather(SHOP_PLACE, 'oops', point, forecast)).toBeNull()
  })
})

describe('weather: small helpers', () => {
  it('maps forecast and observed codes to a sky', () => {
    expect(['100', '214', '313', '400', '', undefined].map((c) => skyOfCode(c))).toEqual(['clear', 'cloudy', 'rain', 'snow', null, null])
    expect([0, 1, 3, 7, 10, 13, 16, 99, null].map((c) => skyOfObserved(c))).toEqual(['clear', 'cloudy', 'cloudy', 'rain', 'snow', 'rain', 'rain', null, null])
  })
  it('tidies the forecast words and steps a date', () => {
    expect(tidyText('雨　夕方　から　くもり')).toBe('雨 夕方から くもり')
    expect(tidyText('くもり　時々　晴れ')).toBe('くもり 時々 晴れ')
    expect(nextDate('2026-12-31')).toBe('2027-01-01')
  })
})

// 2026-12-18 の本物の観測（宮崎。朝は晴れ、11 時からくもり。最高 16.5℃ / 最低 7.7℃、雨なし）
describe('その日の天気のまとめ（記録に付ける）', () => {
  type Files = Record<string, Record<string, unknown>>[]
  const copy = () => JSON.parse(JSON.stringify(day18)) as Files
  it('その日の観測ファイルは 9・12・15・21 時台の 4 つ', () => {
    expect(dayFileUrls(SHOP_PLACE, '2026-12-18')).toEqual(['09', '12', '15', '21'].map((h) => `https://www.jma.go.jp/bosai/amedas/data/point/87376/20261218_${h}.json`))
    expect(dayFileUrls(SHOP_PLACE, 'きのう')).toEqual([])
  })
  it('昼間の日照が少ない日はくもり。最高・最低・雨量は 1 日の終わりの行から', () => {
    expect(summarizeDay(day18, '2026-12-18')).toEqual({ sky: 'cloudy', tmax: 16.5, tmin: 7.7, rainMm: 0, sunHours: 2.2, final: true })
  })
  it('昼間に 1mm 以上降った日は雨、よく日が出た日は晴れ、雪が降った日は雪', () => {
    const rainy = copy(); rainy[1]['20261218130000'].precipitation10m = [1.5, 0]
    expect(summarizeDay(rainy, '2026-12-18')?.sky).toBe('rain')
    const sunny = copy(); for (const f of sunny.slice(0, 3)) for (const r of Object.values(f)) r.sun10m = [8, 0]
    expect(summarizeDay(sunny, '2026-12-18')).toMatchObject({ sky: 'clear', sunHours: 7.2 })
    const snowy = copy(); snowy[0]['20261218100000'].weather = [10, 0]
    expect(summarizeDay(snowy, '2026-12-18')?.sky).toBe('snow')
    // 夜だけ降った日は、昼間の空のまま（雨量には入る）
    const night = copy(); night[3]['20261218235000'].precipitation24h = [12, 0]
    expect(summarizeDay(night, '2026-12-18')).toMatchObject({ sky: 'cloudy', rainMm: 12 })
  })
  it('まだ途中の日・読めなかったファイルがあっても、あるぶんでまとめる', () => {
    // 昼の 12 時台まで: 空は決まるが、まだ確かな値ではない
    expect(summarizeDay([day18[0], null, 'x'], '2026-12-18')).toMatchObject({ sky: 'clear', final: false })
    // 夜のファイルだけ: 最高・最低は分かるが、昼間の空は分からない
    expect(summarizeDay([day18[3]], '2026-12-18')).toEqual({ sky: null, tmax: 16.5, tmin: 7.7, rainMm: 0, sunHours: null, final: true })
    // 別の日のファイルは数えない
    expect(summarizeDay(day18, '2026-12-17')).toBeNull()
    expect(summarizeDay([], '2026-12-18')).toBeNull()
  })
})
