import { describe, expect, it } from 'vitest'
import forecast from '@/features/weather/fixtures/forecast-450000.json'
import { SHOP_PLACE, parseDay, type WeatherDay } from '@/features/weather/jma'
import { DEFAULT_MORNING_TIME, MORNING_TIMES, jstParts, morningDue, morningMessage } from '../../../supabase/functions/_shared/pushText.ts'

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
