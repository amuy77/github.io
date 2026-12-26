import { describe, expect, it } from 'vitest'
import forecast from '@/features/weather/fixtures/forecast-450000.json'
import { SHOP_PLACE, parseDay, type WeatherDay } from '@/features/weather/jma'
import { readFileSync } from 'node:fs'
import { talkMonthOf, talkMonthSay } from '@/features/club/talkMonth'
import { CAP_USD, DEFAULT_MORNING_TIME, MORNING_TIMES, capHours, capMessage, jstParts, morningDue, morningMessage } from '../../../supabase/functions/_shared/pushText.ts'

const day = (o: Partial<WeatherDay>): WeatherDay => ({ date: '2026-12-19', text: '晴れ', sky: 'clear', pop: 0, tmax: 18, tmin: 6, ...o })

describe('push: when to send', () => {
  it('reads the clock in Japan time', () => {
    // 2026-12-20 22:30 UTC = 12/21（月）7:30 JST
    expect(jstParts(Date.UTC(2026, 11, 20, 22, 30))).toEqual({ date: '2026-12-21', minutes: 450, weekday: 1, iso: '2026-12-21T07:30:00+09:00' })
    expect(jstParts(Date.UTC(2026, 11, 20, 14, 59)).date).toBe('2026-12-20')
  })
  it('sends the morning note once the chosen time has come, for 3 hours', () => {
    const p = { morning: true, weekly: true, morning_time: '07:30' }
    expect(morningDue(p, { minutes: 449, weekday: 2 })).toBeNull()
    expect(morningDue(p, { minutes: 450, weekday: 2 })).toEqual({ weather: true, letter: false })
    expect(morningDue(p, { minutes: 629, weekday: 2 })).toEqual({ weather: true, letter: false })
    expect(morningDue(p, { minutes: 630, weekday: 2 })).toBeNull()
    // 月曜は手紙も
    expect(morningDue(p, { minutes: 450, weekday: 1 })).toEqual({ weather: true, letter: true })
  })
  it('with the morning note off, only Monday\'s letter is sent; with both off, nothing', () => {
    const p = { morning: false, weekly: true, morning_time: '06:00' }
    expect(morningDue(p, { minutes: 400, weekday: 3 })).toBeNull()
    expect(morningDue(p, { minutes: 400, weekday: 1 })).toEqual({ weather: false, letter: true })
    expect(morningDue({ ...p, weekly: false }, { minutes: 400, weekday: 1 })).toBeNull()
  })
  it('offers half-hour times from 5:00 to 11:30, 7:30 by default', () => {
    expect(MORNING_TIMES[0]).toBe('05:00')
    expect(MORNING_TIMES[MORNING_TIMES.length - 1]).toBe('11:30')
    expect(MORNING_TIMES).toContain(DEFAULT_MORNING_TIME)
  })
})

describe('push: what LaRa says', () => {
  it('tells today\'s forecast from the real data, with an umbrella when rain is likely', () => {
    const d = parseDay(forecast, SHOP_PLACE, '2026-12-19', '2026-12-19T07:30:00+09:00')
    const m = morningMessage({ place: '宮崎', day: d, weather: true, letter: false })!
    expect(m.title).toBe('おはよう、LaRa だよ')
    expect(m.body.split('\n')[0]).toMatch(/^今日の宮崎は「くもり 夜 雨」/)
    expect(m.body).toContain('傘、あるといいよ。')
    expect(m).toMatchObject({ url: '#/', tag: 'lara-morning' })
  })
  it('adds how rainy days sell, only on a wet day and only when it is known', () => {
    const rain = { ratio: 0.86, wetDays: 3, dryDays: 5 }
    expect(morningMessage({ place: '宮崎', day: day({ sky: 'rain', text: '雨', pop: 80, tmax: 12 }), rain, weather: true, letter: false })!.body)
      .toBe('今日の宮崎は「雨」、最高 12℃。\n雨は 80% くらい。傘、あるといいよ。\n雨の日は、降らない日の 9 割くらい売れてるよ。少なめでもよさそう。')
    expect(morningMessage({ place: '宮崎', day: day({}), rain, weather: true, letter: false })!.body).toBe('今日の宮崎は「晴れ」、最高 18℃。')
    expect(morningMessage({ place: '宮崎', day: day({ sky: 'rain', text: '雨', pop: 30 }), rain: null, weather: true, letter: false })!.body).toBe('今日の宮崎は「雨」、最高 18℃。\n雨は 30% くらい。')
    // ほとんど同じなら、言わない
    expect(morningMessage({ place: '宮崎', day: day({ sky: 'rain', text: '雨', pop: 0 }), rain: { ratio: 1.02, wetDays: 4, dryDays: 9 }, weather: true, letter: false })!.body).toBe('今日の宮崎は「雨」、最高 18℃。')
  })
  it('says a word on hot and cold days', () => {
    expect(morningMessage({ place: '宮崎', day: day({ tmax: 33 }), weather: true, letter: false })!.body).toContain('冷たいのが出そう')
    expect(morningMessage({ place: '宮崎', day: day({ tmax: 8, tmin: 1 }), weather: true, letter: false })!.body).toContain('あったかいのが恋しい日')
    expect(morningMessage({ place: '宮崎', day: day({ tmax: null }), weather: true, letter: false })!.body).toBe('今日の宮崎は「晴れ」。')
  })
  it('on Monday mentions the letter; without weather it is a letter-only note; with nothing to say, sends nothing', () => {
    expect(morningMessage({ place: '宮崎', day: day({}), weather: true, letter: true })!.body).toBe('今日の宮崎は「晴れ」、最高 18℃。\n今週の手紙も届いてるよ。')
    expect(morningMessage({ place: '宮崎', day: day({}), weather: false, letter: true })).toEqual({ title: 'LaRa から手紙が届いたよ', body: '先週のふりかえりを書いたよ。ひらいて読んでね。', url: '#/', tag: 'lara-morning' })
    // 天気が読めなかった日
    expect(morningMessage({ place: '宮崎', day: null, weather: true, letter: true })!.title).toBe('LaRa から手紙が届いたよ')
    expect(morningMessage({ place: '宮崎', day: null, weather: true, letter: false })).toBeNull()
  })
})

describe('push: the monthly cap of customer talk', () => {
  it('uses the same lines as the settings row: near at 80%, over at the cap', () => {
    const state = (usd: number) => talkMonthOf({ usd, replies: 1, people: 1 })!.state
    expect(state(CAP_USD.near)).toBe('near')
    expect(state(CAP_USD.near - 0.01)).toBe('ok')
    expect(state(CAP_USD.over)).toBe('over')
    expect(state(CAP_USD.over - 0.01)).toBe('near')
    expect(CAP_USD.near).toBeLessThan(CAP_USD.over)
  })
  it('says what the settings row says, and opens settings', () => {
    const near = capMessage('near'), over = capMessage('over')
    expect(near).toEqual({ title: 'LaRa だよ', body: 'お客さんとの会話が、もうすぐ今月の上限（5,000 円）だよ。\nこえると、ふだんの会話は、ためた返事だけになるよ。', url: '#/settings', tag: 'lara-club-cap' })
    expect(over.body).toBe('お客さんとの会話が、今月の上限（5,000 円）をこえたよ。\nふだんの会話は、ためた返事だけ。こまった話への返事は、止めていないよ。')
    // 設定の行の言葉と、同じことを言っている
    expect(talkMonthSay(talkMonthOf({ usd: CAP_USD.over, replies: 1, people: 1 })!).sub).toContain('こまった話への返事は、止めていないよ')
    expect(talkMonthSay(talkMonthOf({ usd: CAP_USD.near, replies: 1, people: 1 })!).sub).toContain('こえると、ふだんの会話は、ためた返事だけになるよ')
    // 表の画面のきまり: 「AI」と言わない。金額そのもの（いくら使ったか）も、ロック画面には出さない
    for (const m of [near, over]) expect(`${m.title}${m.body}`.replace('5,000 円', '')).not.toMatch(/AI|\d/)
  })
  it('is sent only between 7:00 and 21:00 in Japan', () => {
    expect(capHours({ minutes: 6 * 60 + 59 })).toBe(false)
    expect(capHours({ minutes: 7 * 60 })).toBe(true)
    expect(capHours({ minutes: 20 * 60 + 59 })).toBe(true)
    expect(capHours({ minutes: 21 * 60 })).toBe(false)
  })
  it('the sender never lets this stop the morning note, and stays quiet while the database is not ready', () => {
    const src = readFileSync(new URL('../../../supabase/functions/lara-push/index.ts', import.meta.url), 'utf8')
    // 関数が無い（準備がまだ）ときは、だまって何もしない
    expect(src).toContain("if (due.error.code !== 'PGRST202') console.error('lara-push cap', due.error.message)")
    // 上限の知らせは、朝のお知らせの前に、別の try で試す
    const cap = src.indexOf('try { cap = await runClubCap(db, v) } catch'), morning = src.indexOf('await runMorning(db, v)')
    expect(cap).toBeGreaterThan(0)
    expect(morning).toBeGreaterThan(cap)
    // しるしを付けるのは、データベースの関数（金額は、決まりの 1 か所から）
    expect(src).toContain("db.rpc('club_talk_alert_claim', { p_near_usd: CAP_USD.near, p_over_usd: CAP_USD.over })")
    const sql = readFileSync(new URL('../../../supabase/migrations/20270106000000_club_talk_alert.sql', import.meta.url), 'utf8')
    expect(sql).toContain('revoke execute on function public.club_talk_alert_claim(numeric, numeric) from public, anon, authenticated, club_member;')
    expect(sql).not.toMatch(/\b5000\b|\b33\.3|\b26\.6/)
  })
})
