import { addDays, monthEnd, monthStart, parseIso } from '@/lib/dates'
import type { OpenHours, ShopDayKind, ShopDayRow, ShopHoursRow } from '@/lib/supabase/database.types'

/**
 * お店のカレンダーの決まり（いつもの時間・お休み・時間がちがう日・イベント）。お店側と、お客さん側（LaRa Club）で同じものを使う。
 * 「きょう」「いま」は、いつも日本の日付と時計で決める（旅先のスマホで見ても、お店の時間で答える）
 */
export type PublicShopHours = Pick<ShopHoursRow, 'shop_id' | 'week' | 'since' | 'note' | 'updated_at'>
export type PublicShopDay = Pick<ShopDayRow, 'id' | 'shop_id' | 'kind' | 'day' | 'last_day' | 'opens' | 'closes' | 'title' | 'note' | 'updated_at'>
export interface ShopCalendar { hours: PublicShopHours; days: PublicShopDay[] }

export const TITLE_MAX = 30, NOTE_MAX = 100, HOURS_NOTE_MAX = 60
/** 1 つのお休み・イベントは、何日先まで続けられるか */
export const RANGE_MAX = 92
/** お客さんは、今月から何か月先まで見られるか */
export const MONTHS_AHEAD = 3

/** 日本の、きょうの日付と、0 時からの分 */
export function shopNow(ms = Date.now()): { day: string; min: number } {
  const t = new Date(ms + 9 * 3_600_000)
  return { day: t.toISOString().slice(0, 10), min: t.getUTCHours() * 60 + t.getUTCMinutes() }
}

const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))
const span = (d: Pick<PublicShopDay, 'day' | 'last_day'>) => parseIso(d.last_day).getTime() - parseIso(d.day).getTime()
const covers = (d: PublicShopDay, iso: string) => d.day <= iso && iso <= d.last_day

/** その日のようす。before: まだオープンしていない（オープンの日が決まっていない間も）。hours は、あいている日だけ */
export interface DayPlan { day: string; state: 'open' | 'closed' | 'before'; hours: OpenHours | null; special: PublicShopDay | null; events: PublicShopDay[] }

/**
 * その日は、あいているか。いつもの曜日より「その日だけのこと」が先。いくつか重なったら、短いほうが先（お盆休みの中の、1 日だけあける日）。
 * オープンの前でも、時間を入れた日だけはあける（プレオープン）
 */
export function dayPlan(cal: ShopCalendar, iso: string): DayPlan {
  const on = cal.days.filter((d) => covers(d, iso))
  const events = on.filter((d) => d.kind === 'event').sort((a, b) => (a.opens ?? '').localeCompare(b.opens ?? '') || a.title.localeCompare(b.title))
  const special = on.filter((d) => d.kind !== 'event').sort((a, b) => span(a) - span(b) || a.kind.localeCompare(b.kind) || b.updated_at.localeCompare(a.updated_at))[0] ?? null
  if (special?.kind === 'hours' && special.opens && special.closes) return { day: iso, state: 'open', hours: { o: special.opens, c: special.closes }, special, events }
  if (cal.hours.since === null || iso < cal.hours.since) return { day: iso, state: 'before', hours: null, special: null, events }
  const usual = special ? null : cal.hours.week[parseIso(iso).getDay()] ?? null
  return { day: iso, state: usual ? 'open' : 'closed', hours: usual, special, events }
}

/** つぎにあく日（その日は入れない）。近いうちに無ければ null */
export function nextOpen(cal: ShopCalendar, from: string, within = 60): DayPlan | null {
  for (let i = 1; i <= within; i++) { const p = dayPlan(cal, addDays(from, i)); if (p.state === 'open') return p }
  return null
}

const WD = ['日', '月', '火', '水', '木', '金', '土']
/** 画面に並べる曜日の順（月曜はじまり） */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const
export const weekdayName = (i: number) => WD[i]
/** '5月5日（水）' */
export function longDay(iso: string): string {
  const d = parseIso(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日（${WD[d.getDay()]}）`
}
/** '5月5日（水）'、続くときは '5月5日（水）〜7日（金）' */
export function rangeText(d: Pick<PublicShopDay, 'day' | 'last_day'>): string {
  if (d.last_day === d.day) return longDay(d.day)
  const e = parseIso(d.last_day)
  return `${longDay(d.day)}〜${d.day.slice(0, 7) === d.last_day.slice(0, 7) ? `${e.getDate()}日（${WD[e.getDay()]}）` : longDay(d.last_day)}`
}
export const hoursText = (h: OpenHours) => `${h.o}〜${h.c}`
/** イベントの時間。'14:00〜16:00'・'14:00 から'・'16:00 まで'・無ければ null */
export function eventTime(d: Pick<PublicShopDay, 'opens' | 'closes'>): string | null {
  return d.opens && d.closes ? `${d.opens}〜${d.closes}` : d.opens ? `${d.opens} から` : d.closes ? `${d.closes} まで` : null
}

const nextText = (cal: ShopCalendar, today: string) => {
  const n = nextOpen(cal, today)
  return n ? `つぎは、${n.day === addDays(today, 1) ? 'あした' : longDay(n.day)}の ${n.hours!.o} からだよ。` : ''
}

/** LaRa が言う「きょうのお店」 */
export function todaySay(cal: ShopCalendar, ms = Date.now()): string {
  const { day, min } = shopNow(ms), p = dayPlan(cal, day)
  if (p.state === 'before') return cal.hours.since ? `オープンは、${longDay(cal.hours.since)}だよ。楽しみにしててね。` : 'オープンの日は、いま決めているところだよ。楽しみにしててね。'
  if (!p.hours) return `きょうは、お休みだよ。${nextText(cal, day)}`
  if (min < minutes(p.hours.o)) return `きょうは、${p.hours.o} から ${p.hours.c} まであいてるよ。`
  return min < minutes(p.hours.c) ? `いま、あいてるよ。きょうは ${p.hours.c} まで。` : `きょうは、もうおしまい。${nextText(cal, day)}`
}

/**
 * 3D のお店の黒板をタップしたとき、そこにいる子が言うこと（吹き出しなので、1 つは 22 文字まで）。言えることが無ければ null（オープンの日が、まだ決まっていない）。
 * LuRu は宮崎弁（docs/miyazaki-ben.md）
 */
export function boardSay(cal: ShopCalendar, who: 'lara' | 'luru', ms = Date.now()): string[] | null {
  const { day, min } = shopNow(ms), p = dayPlan(cal, day), lara = who === 'lara'
  const date = (iso: string) => longDay(iso).replace(/（.*/, '')
  if (p.state === 'before') return cal.hours.since ? [`オープンは、${date(cal.hours.since)}${lara ? 'だよ' : 'やじ'}`, lara ? '楽しみだね〜' : '楽しみやね'] : null
  const more = p.events.length ? [lara ? 'きょうは、イベントもあるよ〜' : 'きょうは、イベントもあるじ'] : []
  if (p.hours && min < minutes(p.hours.o)) return [`きょうは、${p.hours.o}から${p.hours.c}まで`, ...(more.length ? more : [lara ? '待ってるね〜' : '待っちょるじ'])]
  if (p.hours && min < minutes(p.hours.c)) return [lara ? 'いま、あいてるよ〜' : 'いま、あいちょるじ', `きょうは、${p.hours.c}まで${lara ? 'だよ' : 'やじ'}`, ...more]
  const next = nextOpen(cal, day)
  const shut = p.hours ? (lara ? 'きょうは、もうおしまい' : 'きょうは、もうおしまいや') : lara ? 'きょうは、お休みだよ〜' : 'きょうは、お休みやじ'
  return [shut, ...(next ? [`つぎは、${date(next.day)}${lara ? 'だよ' : 'やじ'}`] : [])]
}

/** 友だちに「行くよ」を出すとき: その日は来てもお店があいていないなら、そのわけ。あいている日・まだ分からない日（オープンの日が決まっていない）は null */
export function visitProblem(cal: ShopCalendar, day: string): string | null {
  const p = dayPlan(cal, day)
  return p.state === 'closed' ? 'その日は、お店がお休みだよ' : p.state === 'before' && cal.hours.since ? 'その日は、まだオープンの前だよ' : null
}

/** 入口のカードに出す、短いひとこと。| は、折り返してよいところ */
export function todayShort(cal: ShopCalendar, ms = Date.now()): string {
  const { day, min } = shopNow(ms), p = dayPlan(cal, day)
  if (p.state === 'before') return cal.hours.since ? `オープンは、|${longDay(cal.hours.since)}` : 'いつもの時間と、|お休みの日'
  return !p.hours ? 'きょうは、|お休み' : min < minutes(p.hours.c) ? `きょうは、|${hoursText(p.hours)}` : 'きょうは、|もうおしまい'
}

/** いつもの時間を、同じ時間の曜日でまとめる（月曜から。定休日はさいご） */
export function weekGroups(week: (OpenHours | null)[]): { days: string; hours: OpenHours | null }[] {
  const out: { names: string[]; hours: OpenHours | null }[] = []
  for (const i of WEEK_ORDER) {
    const h = week[i] ?? null, same = out.find((g) => (g.hours ? hoursText(g.hours) : '') === (h ? hoursText(h) : ''))
    if (same) same.names.push(WD[i]); else out.push({ names: [WD[i]], hours: h })
  }
  return [...out.filter((g) => g.hours), ...out.filter((g) => !g.hours)].map((g) => ({ days: g.names.length === 7 ? '毎日' : g.names.join('・'), hours: g.hours }))
}

/** これからのこと（お休み・時間がちがう日・イベント）。いま続いているものも。近い順 */
export function upcoming(cal: Pick<ShopCalendar, 'days'>, today: string, within = 62): PublicShopDay[] {
  const until = addDays(today, within)
  return cal.days.filter((d) => d.last_day >= today && d.day <= until).sort((a, b) => a.day.localeCompare(b.day) || a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title))
}

export const kindName = (k: ShopDayKind) => (k === 'closed' ? 'お休み' : k === 'hours' ? '時間を変えた日' : 'イベント')

/** その月から n か月先の、1 日 */
export const monthsLater = (month: string, n: number): string => (n <= 0 ? monthStart(month) : monthsLater(addDays(monthEnd(month), 1), n - 1))

/** ひと月のマス（月曜はじまり。前後の空きは null） */
export function monthCells(month: string): (string | null)[] {
  const from = monthStart(month), to = monthEnd(month)
  const cells: (string | null)[] = Array.from({ length: (parseIso(from).getDay() + 6) % 7 }, () => null)
  for (let d = from; d <= to; d = addDays(d, 1)) cells.push(d)
  while (cells.length % 7) cells.push(null)
  return cells
}

export type ShopDayDraft = Pick<PublicShopDay, 'kind' | 'day' | 'last_day' | 'opens' | 'closes' | 'title' | 'note'>
/** 保存できないわけ。できるなら null */
export function dayProblem(d: ShopDayDraft): string | null {
  if (!d.last_day || d.last_day < d.day) return '「何日まで」は、はじまりの日かそのあとにしてね'
  if (d.last_day > addDays(d.day, RANGE_MAX)) return `続けられるのは、${RANGE_MAX} 日までだよ`
  if (d.kind === 'hours' && (!d.opens || !d.closes)) return 'あける時間と、しめる時間を入れてね'
  if (d.kind === 'event' && !d.title.trim()) return '名前を入れてね'
  if (d.opens && d.closes && d.opens >= d.closes) return d.kind === 'event' ? 'おわる時間は、はじまる時間よりあとにしてね' : 'しめる時間は、あける時間よりあとにしてね'
  return null
}
/** 使わない欄は、空にして保存する */
export function cleanDay(d: ShopDayDraft): ShopDayDraft {
  return { ...d, title: d.title.trim(), note: d.kind === 'event' ? d.note.trim() : '', opens: d.kind === 'closed' ? null : d.opens || null, closes: d.kind === 'closed' ? null : d.closes || null }
}
export function weekProblem(week: (OpenHours | null)[]): string | null {
  const bad = WEEK_ORDER.filter((i) => { const h = week[i]; return h && (!h.o || !h.c || h.o >= h.c) })
  return bad.length ? `${bad.map(weekdayName).join('・')}曜の時間を、たしかめてね` : null
}
