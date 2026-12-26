import { describe, expect, it } from 'vitest'
import { LIFE, LURU_LIFE, cleanNotes, lifeNow, todayLine } from '../../../supabase/functions/_shared/laraLife'

const now = new Date('2026-12-23T00:33:00Z') // 日本時間 9:33（水）
const none = { now, weather: [], lines: [], notes: [] }

describe('最近の LaRa（会話に渡す材料）', () => {
  it('友だちは、アプリの島にいる子だけ（いない子の名前を、LaRa に教えない）', () => {
    for (const t of [LIFE, LURU_LIFE]) expect(t).not.toMatch(/ナギ|コウくん|ミサキ/)
    expect(LIFE).toContain('幼なじみの「LuRu」'); expect(LURU_LIFE).toContain('幼なじみの「ララ」')
  })
  it('曜日と時間帯を言う。時刻そのものは書かない（会話の途中でキャッシュが切れるので）', () => {
    expect(todayLine(now)).toBe('今日は 2026-12-23（水）、いまは朝（日本時間）。')
    // 日本時間で日付が変わる
    expect(todayLine(new Date('2026-12-23T15:10:00Z'))).toBe('今日は 2026-12-24（木）、いまは夜中（日本時間）。')
    expect(todayLine(new Date('2026-12-23T00:40:00Z'))).toBe(todayLine(now))
  })
  it('昨日と今日の本物の空・島であったこと・ひとりごとを並べる', () => {
    const s = lifeNow({
      now, notes: ['浜辺で「まき貝」を拾った'],
      weather: [{ day: '2026-12-22', sky: 'rain', tmax: 16.3, tmin: 3.5, rain_mm: 2.6 }, { day: '2026-12-23', sky: 'clear', tmax: 17, tmin: 4.9, rain_mm: 0 }],
      lines: [{ say: ['タルトのゆめ、みた', '…さくさくだった'], created_at: '2026-12-22T23:17:00Z' }],
    })
    expect(s).toContain('昨日の空: 雨、いちばん高くて 16 度、いちばん低くて 4 度、雨 3mm')
    expect(s).toContain('今日の空: 晴れ')
    expect(s).toContain('- 浜辺で「まき貝」を拾った')
    expect(s).toContain('12/23「タルトのゆめ、みた …さくさくだった」')
  })
  it('何も無ければ空。知らない空の名前や、足りない数があっても落ちない', () => {
    expect(lifeNow(none)).toBe('')
    expect(lifeNow({ ...none, weather: [{ day: '2026-12-22', sky: 'fog', tmax: null, tmin: null, rain_mm: null }] })).toBe('')
    expect(lifeNow({ ...none, weather: [{ day: '2026-12-22', sky: 'cloudy', tmax: null, tmin: null, rain_mm: null }] })).toContain('昨日の空: くもり\n'.trim())
  })
  it('アプリから届いた文は、短い 1 行だけを、決まった数まで', () => {
    expect(cleanNotes(null)).toEqual([])
    expect(cleanNotes(['  ア\n<b>ジ ', 3, '', 'x'.repeat(300)])).toEqual(['ア b ジ', 'x'.repeat(100)])
    expect(cleanNotes(Array(50).fill('a'))).toHaveLength(12)
  })
})
