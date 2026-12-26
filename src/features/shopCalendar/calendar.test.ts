import { describe, expect, it } from 'vitest'
import type { OpenHours } from '@/lib/supabase/database.types'
import { boardSay, cleanDay, dayPlan, dayProblem, eventTime, monthCells, monthsLater, nextOpen, rangeText, shopNow, todaySay, todayShort, upcoming, visitProblem, weekGroups, weekProblem, type PublicShopDay, type ShopCalendar } from './calendar'

const h = (o: string, c: string): OpenHours => ({ o, c })
let n = 0
const row = (v: Partial<PublicShopDay> & Pick<PublicShopDay, 'kind' | 'day'>): PublicShopDay => ({ id: `d${++n}`, shop_id: 's', last_day: v.day, opens: null, closes: null, title: '', note: '', updated_at: '2027-04-01T00:00:00Z', ...v })
/** 火曜が定休日。平日 10〜18 時、土日 9〜19 時半 */
const WEEK = [h('09:00', '19:30'), h('10:00', '18:00'), null, h('10:00', '18:00'), h('10:00', '18:00'), h('10:00', '18:00'), h('09:00', '19:30')]
const cal = (days: PublicShopDay[] = [], since: string | null = '2027-04-10'): ShopCalendar => ({ hours: { shop_id: 's', week: WEEK, since, note: '', updated_at: '' }, days })
/** 日本の時計で、その日のその時刻 */
const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+09:00`)

describe('その日は、あいているか', () => {
  it('いつもの曜日どおり。定休日はお休み', () => {
    expect(dayPlan(cal(), '2027-04-12')).toMatchObject({ state: 'open', hours: { o: '10:00', c: '18:00' } })   // 月
    expect(dayPlan(cal(), '2027-04-13')).toMatchObject({ state: 'closed', hours: null })                         // 火
    expect(dayPlan(cal(), '2027-04-17')).toMatchObject({ state: 'open', hours: { o: '09:00', c: '19:30' } })   // 土
  })
  it('オープンの日より前は「オープン前」。日が決まっていない間は、ずっと', () => {
    expect(dayPlan(cal(), '2027-04-09').state).toBe('before')
    expect(dayPlan(cal(), '2027-04-10').state).toBe('open')
    expect(dayPlan(cal([], null), '2027-06-01').state).toBe('before')
  })
  it('その日だけのお休み・時間が、曜日より先。定休日にあけることもできる', () => {
    const c = cal([row({ kind: 'closed', day: '2027-05-06', last_day: '2027-05-07' }), row({ kind: 'hours', day: '2027-05-04', opens: '11:00', closes: '15:00' })])
    expect(['2027-05-05', '2027-05-06', '2027-05-07', '2027-05-08'].map((d) => dayPlan(c, d).state)).toEqual(['open', 'closed', 'closed', 'open'])
    expect(dayPlan(c, '2027-05-04')).toMatchObject({ state: 'open', hours: { o: '11:00', c: '15:00' } })   // 火
  })
  it('重なったら、短いほうが先。同じ長さなら、お休みが先', () => {
    const long = row({ kind: 'closed', day: '2027-08-13', last_day: '2027-08-16' }), one = row({ kind: 'hours', day: '2027-08-14', opens: '10:00', closes: '14:00' })
    expect(dayPlan(cal([long, one]), '2027-08-14').state).toBe('open')
    expect(dayPlan(cal([one, long]), '2027-08-15').state).toBe('closed')
    expect(dayPlan(cal([one, row({ kind: 'closed', day: '2027-08-14' })]), '2027-08-14').state).toBe('closed')
  })
  it('イベントは、あいているかを変えない。オープン前でも、時間を入れた日だけはあく（プレオープン）', () => {
    const c = cal([row({ kind: 'event', day: '2027-04-13', title: 'お知らせ' }), row({ kind: 'hours', day: '2027-04-03', opens: '10:00', closes: '15:00', title: 'プレオープン' })])
    expect(dayPlan(c, '2027-04-13')).toMatchObject({ state: 'closed', events: [{ title: 'お知らせ' }] })
    expect(dayPlan(c, '2027-04-03')).toMatchObject({ state: 'open', special: { title: 'プレオープン' } })
    expect(dayPlan(c, '2027-04-04').state).toBe('before')
  })
})

describe('きょうのお店', () => {
  it('「きょう」「いま」は、日本の時計', () => {
    expect(shopNow(Date.parse('2027-04-11T15:30:00Z'))).toEqual({ day: '2027-04-12', min: 30 })
  })
  it('あく前・あいている・しまったあと', () => {
    expect(todaySay(cal(), at('2027-04-12', '08:00'))).toBe('きょうは、10:00 から 18:00 まであいてるよ。')
    expect(todaySay(cal(), at('2027-04-12', '10:00'))).toBe('いま、あいてるよ。きょうは 18:00 まで。')
    expect(todaySay(cal(), at('2027-04-12', '18:00'))).toBe('きょうは、もうおしまい。つぎは、4月14日（水）の 10:00 からだよ。')
    expect(todaySay(cal(), at('2027-04-14', '20:00'))).toBe('きょうは、もうおしまい。つぎは、あしたの 10:00 からだよ。')
    expect([['2027-04-12', '08:00'], ['2027-04-12', '18:00'], ['2027-04-13', '12:00']].map(([d, t]) => todayShort(cal(), at(d, t)))).toEqual(['きょうは、|10:00〜18:00', 'きょうは、|もうおしまい', 'きょうは、|お休み'])
  })
  it('お休みの日は、つぎにあく日も言う。ずっとお休みなら、言わない', () => {
    expect(todaySay(cal(), at('2027-04-13', '12:00'))).toBe('きょうは、お休みだよ。つぎは、あしたの 10:00 からだよ。')
    expect(nextOpen({ ...cal(), hours: { ...cal().hours, week: Array(7).fill(null) } }, '2027-04-13')).toBeNull()
    expect(todaySay({ ...cal(), hours: { ...cal().hours, week: Array(7).fill(null) } }, at('2027-04-13', '12:00'))).toBe('きょうは、お休みだよ。')
  })
  it('オープン前', () => {
    expect(todaySay(cal(), at('2027-03-01', '12:00'))).toBe('オープンは、4月10日（土）だよ。楽しみにしててね。')
    expect(todayShort(cal(), at('2027-03-01', '12:00'))).toBe('オープンは、|4月10日（土）')
    expect(todaySay(cal([], null), at('2027-03-01', '12:00'))).toBe('オープンの日は、いま決めているところだよ。楽しみにしててね。')
  })
})

describe('見せ方', () => {
  it('いつもの時間は、同じ時間の曜日でまとめる', () => {
    expect(weekGroups(WEEK)).toEqual([{ days: '月・水・木・金', hours: h('10:00', '18:00') }, { days: '土・日', hours: h('09:00', '19:30') }, { days: '火', hours: null }])
    expect(weekGroups(Array(7).fill(h('10:00', '18:00')))).toEqual([{ days: '毎日', hours: h('10:00', '18:00') }])
  })
  it('日と時間', () => {
    expect(rangeText({ day: '2027-05-05', last_day: '2027-05-05' })).toBe('5月5日（水）')
    expect(rangeText({ day: '2027-05-05', last_day: '2027-05-07' })).toBe('5月5日（水）〜7日（金）')
    expect(rangeText({ day: '2027-04-29', last_day: '2027-05-07' })).toBe('4月29日（木）〜5月7日（金）')
    expect([['14:00', '16:00'], ['14:00', null], [null, '16:00'], [null, null]].map(([opens, closes]) => eventTime({ opens, closes }))).toEqual(['14:00〜16:00', '14:00 から', '16:00 まで', null])
  })
  it('これからのこと: 終わったものは出ない・いま続いているものは出る・近い順', () => {
    const c = cal([row({ kind: 'event', day: '2027-05-05', title: 'b' }), row({ kind: 'closed', day: '2027-04-20', last_day: '2027-04-22', title: 'a' }), row({ kind: 'closed', day: '2027-04-19', title: 'x' }), row({ kind: 'closed', day: '2027-12-29', title: 'z' })])
    expect(upcoming(c, '2027-04-21').map((d) => d.title)).toEqual(['a', 'b'])
  })
  it('ひと月のマスは、月曜はじまり', () => {
    const c = monthCells('2027-05-01')
    expect([c.length % 7, c.indexOf('2027-05-01'), c.filter(Boolean).length]).toEqual([0, 5, 31])
  })
})

describe('保存の前に', () => {
  const d = { kind: 'event' as const, day: '2027-05-05', last_day: '2027-05-05', opens: null, closes: null, title: 'こどもの日', note: '' }
  it('足りないところ・おかしいところは、保存させない', () => {
    expect(dayProblem(d)).toBeNull()
    expect(dayProblem({ ...d, title: ' ' })).toContain('名前')
    expect(dayProblem({ ...d, last_day: '2027-05-04' })).toContain('何日まで')
    expect(dayProblem({ ...d, last_day: '2027-09-05' })).toContain('92 日')
    expect(dayProblem({ ...d, opens: '15:00', closes: '14:00' })).toContain('おわる時間は')
    expect(dayProblem({ ...d, kind: 'hours', opens: '15:00', closes: '14:00' })).toContain('しめる時間は')
    expect(dayProblem({ ...d, kind: 'hours', opens: '15:00' })).toContain('あける時間')
    expect(weekProblem(WEEK)).toBeNull()
    expect(weekProblem([h('10:00', '09:00'), null, h('', ''), null, null, null, null])).toBe('火・日曜の時間を、たしかめてね')
  })
  it('使わない欄は、空にする', () => {
    expect(cleanDay({ ...d, kind: 'closed', opens: '10:00', closes: '12:00', note: 'x', title: ' 連休 ' })).toMatchObject({ opens: null, closes: null, note: '', title: '連休' })
    expect(cleanDay({ ...d, opens: '', closes: '' })).toMatchObject({ opens: null, closes: null })
  })
})

describe('3D のお店の黒板', () => {
  const c = cal([row({ kind: 'event', day: '2027-04-12', title: 'クッキーづくり' })])
  const times: [string, string][] = [['2027-04-12', '08:00'], ['2027-04-12', '12:00'], ['2027-04-12', '20:00'], ['2027-04-13', '12:00'], ['2027-04-01', '12:00'], ['2027-04-14', '09:00']]
  it('LaRa も LuRu も、いまのことを言う。1 つの吹き出しは 22 文字まで', () => {
    expect(boardSay(c, 'lara', at('2027-04-12', '12:00'))).toEqual(['いま、あいてるよ〜', 'きょうは、18:00までだよ', 'きょうは、イベントもあるよ〜'])
    expect(boardSay(c, 'lara', at('2027-04-12', '20:00'))).toEqual(['きょうは、もうおしまい', 'つぎは、4月14日だよ'])
    expect(boardSay(c, 'luru', at('2027-04-13', '12:00'))).toEqual(['きょうは、お休みやじ', 'つぎは、4月14日やじ'])
    for (const who of ['lara', 'luru'] as const) for (const [d, t] of times) for (const say of boardSay(c, who, at(d, t))!) expect(say.length, say).toBeLessThanOrEqual(22)
  })
  it('LuRu は、標準語の終わりかたをしない・「しね」を使わない', () => {
    for (const [d, t] of times) for (const say of boardSay(c, 'luru', at(d, t))!) expect(say).not.toMatch(/(だよ|だね|なの|てるよ|てるね)〜?$|しね/)
  })
  it('オープンの日が決まっていない間は、いつものひとことに任せる', () => { expect(boardSay(cal([], null), 'lara', at('2027-04-12', '12:00'))).toBeNull() })
})

describe('友だちに「行くよ」を出す日', () => {
  it('お休みと、オープンの前は、わけを言う。まだ決まっていない日は、止めない', () => {
    expect(visitProblem(cal(), '2027-04-13')).toBe('その日は、お店がお休みだよ')
    expect(visitProblem(cal(), '2027-04-01')).toBe('その日は、まだオープンの前だよ')
    expect(visitProblem(cal(), '2027-04-12')).toBeNull()
    expect(visitProblem(cal([], null), '2027-04-13')).toBeNull()
  })
  it('何か月か先の、1 日', () => { expect([monthsLater('2026-11-20', 0), monthsLater('2026-11-20', 3)]).toEqual(['2026-11-01', '2027-02-01']) })
})
