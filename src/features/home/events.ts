/**
 * 季節と行事: 夜空（本物の月の満ち欠け・流れ星・花火・天の川）と、日にちの行事（お正月・七夕・お月見・ハロウィン・クリスマス）、
 * あらしのあとの浜辺（流れついたもの）。どれも日付・時刻・宮崎の本物の天気だけで決まる（だれが見ても同じ）。
 * 見のがしても何も減らない・義務にしない（docs/design-rules.md の 14）。お店側のホームと LaRa Club で同じ決まり。
 */
import { addDays, dayPart, isoDate } from '@/lib/dates'
import type { Sky } from '@/features/weather/jma'

// ---------- 月 ----------
/** 朔望月（新月から次の新月まで）の平均の日数 */
export const SYNODIC = 29.530588853
/** 基準の新月（2000-01-06 18:14 UTC） */
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14)
export interface Moon {
  /** 月齢（新月 0 → 満月 およそ 14.8 → 次の新月 29.5） */
  age: number
  /** 光っている割合（0 = 新月、1 = 満月） */
  lit: number
  /** 満ちていく途中（右が光る）か */
  waxing: boolean
}
/** その時刻の月（平均の動きで計算する。満ち欠けの形は、本物と 1 日もずれない） */
export function moonAt(at: Date): Moon {
  const d = (at.getTime() - NEW_MOON_MS) / 86_400_000
  const age = ((d % SYNODIC) + SYNODIC) % SYNODIC
  return { age, lit: (1 - Math.cos((2 * Math.PI * age) / SYNODIC)) / 2, waxing: age < SYNODIC / 2 }
}
/** まんまる（満月の前後 1 日ほど） */
export const isFull = (m: Moon) => m.lit >= 0.975
/** 月の呼び名（満ち欠けの形で） */
export function moonName(m: Moon): string {
  if (isFull(m)) return '満月'
  if (m.waxing) return m.lit < 0.35 ? '三日月' : m.lit < 0.65 ? '上弦の月' : '十三夜の月'
  return m.lit > 0.65 ? '十六夜の月' : m.lit > 0.35 ? '下弦の月' : '有明の月'
}

/** 中秋の名月（旧暦 8 月 15 日）の日 */
export const TSUKIMI: Record<number, string> = {
  2026: '2026-09-25', 2027: '2027-09-15', 2028: '2028-10-03', 2029: '2029-09-22', 2030: '2030-09-12',
  2031: '2031-10-01', 2032: '2032-09-19', 2033: '2033-09-08', 2034: '2034-09-27', 2035: '2035-09-16',
}

// ---------- 夜空 ----------
/** 流星群（ピークの夜。日付は夜が始まる日） */
export const SHOWERS = [
  { from: '01-03', to: '01-04', name: 'しぶんぎ座流星群' },
  { from: '08-12', to: '08-13', name: 'ペルセウス座流星群' },
  { from: '10-21', to: '10-22', name: 'オリオン座流星群' },
  { from: '11-17', to: '11-18', name: 'しし座流星群' },
  { from: '12-13', to: '12-15', name: 'ふたご座流星群' },
] as const

/** 夜のはじまり（19 時。冬は、空が暗くなったらもう夜）と、おわり（5 時。夏は、空が明るくなるまで） */
export const NIGHT_FROM = 19, NIGHT_TO = 5
/** その時刻が、どの日の夜か（夜でなければ null）。0〜4 時は前の日の夜 */
export function nightOf(at: Date): string | null {
  const h = at.getHours()
  const dark = dayPart(at) === 'night'
  if (h >= NIGHT_FROM || (h >= 12 && dark)) return isoDate(at)
  if (h < NIGHT_TO && dark) return addDays(isoDate(at), -1)
  return null
}

export interface SkyShow {
  /** 見えている月（昼・雨・雪・くもり・新月のころは null） */
  moon: Moon | null
  /** 流れ星: shower = 流星群の夜（たくさん）、some = 晴れた夜（ときどき） */
  meteors: 'shower' | 'some' | null
  /** 流星群の名前 */
  shower: string | null
  /** 花火: summer = 夏の土曜の夜、newyear = 年越し */
  fireworks: 'summer' | 'newyear' | null
  /** 天の川（七夕の、晴れた夜） */
  milkyWay: boolean
  /** 星（晴れた夜） */
  stars: boolean
}
const md = (d: string) => d.slice(5)
/** 夏の花火の日: 7 月 18 日〜8 月 31 日の土曜 */
export function summerFireworksDay(date: string): boolean {
  const m = md(date)
  if (m < '07-18' || m > '08-31') return false
  const [y, mo, d] = date.split('-').map(Number)
  return new Date(y, mo - 1, d).getDay() === 6
}
/** その時刻の夜空（本物の天気 sky で、見えるものが変わる） */
export function skyShowOf(at: Date, sky: Sky): SkyShow {
  const night = nightOf(at), h = at.getHours(), mi = at.getMinutes(), date = isoDate(at)
  const none: SkyShow = { moon: null, meteors: null, shower: null, fireworks: null, milkyWay: false, stars: false }
  // 年越しの花火（12/31 23:30 〜 1/1 0:30）。雨と雪の夜は上がらない
  const newyear = (md(date) === '12-31' && h === 23 && mi >= 30) || (md(date) === '01-01' && h === 0 && mi < 30)
  if (!night) return none
  const wet = sky === 'rain' || sky === 'snow'
  const clear = sky === 'clear'
  const moon = moonAt(at)
  const shower = SHOWERS.find((s) => md(night) >= s.from && md(night) <= s.to) ?? null
  const late = h >= 20 || h < NIGHT_TO
  // 夏の花火は 19:30〜21:00（くもりでも上がる）
  const summer = summerFireworksDay(night) && ((h === 19 && mi >= 30) || h === 20)
  return {
    moon: clear && moon.lit >= 0.06 ? moon : null,
    meteors: clear && late ? (shower ? 'shower' : 'some') : null,
    shower: clear && late && shower ? shower.name : null,
    fireworks: wet ? null : newyear ? 'newyear' : summer ? 'summer' : null,
    milkyWay: clear && md(night) === '07-07' && (h >= 20 || h < 3),
    stars: clear,
  }
}

// ---------- 日にちの行事 ----------
export type DayEventId = 'newyear' | 'tanabata' | 'tsukimi' | 'halloween' | 'christmas'
/** その日の行事（飾りが出て、LaRa がひとこと） */
export function dayEventOf(date: string): DayEventId | null {
  const m = md(date)
  if (m >= '01-01' && m <= '01-03') return 'newyear'
  if (m >= '07-01' && m <= '07-07') return 'tanabata'
  if (TSUKIMI[Number(date.slice(0, 4))] === date) return 'tsukimi'
  if (m === '10-31') return 'halloween'
  if (m === '12-24' || m === '12-25') return 'christmas'
  return null
}
/** 行事のおくりもの（その年に 1 回）: お年玉・クリスマスのプレゼント */
export const EVENT_GIFT: Partial<Record<DayEventId, { shells: number; what: string }>> = {
  newyear: { shells: 20, what: 'お年玉' },
  christmas: { shells: 20, what: 'クリスマスのプレゼント' },
}

// ---------- 見た行事（アルバムのスタンプ） ----------
export const STAMPS = [
  { id: 'fullmoon', name: '満月', hint: '晴れた夜、月がまんまるのころ' },
  { id: 'meteor', name: '流れ星', hint: '晴れた夜の 8 時から' },
  { id: 'shower', name: '流星群', hint: '1・8・10・11・12 月の、流星群の夜' },
  { id: 'fireworks', name: '夏の花火', hint: '7 月 18 日から 8 月の、土曜の夜 7 時半から' },
  { id: 'newyear-fw', name: '年越しの花火', hint: '大みそかの夜 11 時半から' },
  { id: 'milkyway', name: '天の川', hint: '七夕の夜、晴れていたら' },
  { id: 'newyear', name: 'お正月', hint: '1 月 1 日から 3 日' },
  { id: 'tanabata', name: '七夕', hint: '7 月 1 日から 7 日' },
  { id: 'tsukimi', name: 'お月見', hint: '中秋の名月の日（9 月か 10 月）' },
  { id: 'halloween', name: 'ハロウィン', hint: '10 月 31 日' },
  { id: 'christmas', name: 'クリスマス', hint: '12 月 24 日・25 日' },
  { id: 'storm', name: 'あらしのあとの浜辺', hint: '大雨や強い風の日のあと' },
] as const
export type StampId = (typeof STAMPS)[number]['id']
/** はじめて見た行事でもらえる貝がら */
export const STAMP_SHELLS = 10
/** 流れ星へのねがいごと（その夜のはじめの 1 回）でもらえる貝がら */
export const WISH_SHELLS = 3
/** 夜空を見たときに、スタンプになるもの */
export function stampsOfSky(s: SkyShow): StampId[] {
  const out: StampId[] = []
  if (s.moon && isFull(s.moon)) out.push('fullmoon')
  if (s.fireworks === 'summer') out.push('fireworks')
  if (s.fireworks === 'newyear') out.push('newyear-fw')
  if (s.milkyWay) out.push('milkyway')
  if (s.meteors === 'shower') out.push('shower')
  return out
}
/** 夜空に何か見えるか（「夜空を見る」が押せる夜）: 晴れた夜、または花火の夜 */
export const skyOpen = (s: SkyShow | null) => !!s && (s.stars || !!s.fireworks)
/** 今夜の空でいちばんの見もの（ボタンの名前と LaRa のことばに使う） */
export type SkyKind = 'fireworks' | 'newyear-fw' | 'shower' | 'milkyway' | 'tsukimi' | 'fullmoon' | 'stars'
export function skyKind(s: SkyShow, date: string): SkyKind {
  if (s.fireworks === 'newyear') return 'newyear-fw'
  if (s.fireworks) return 'fireworks'
  if (s.meteors === 'shower') return 'shower'
  if (s.milkyWay) return 'milkyway'
  if (s.moon && dayEventOf(date) === 'tsukimi') return 'tsukimi'
  if (s.moon && isFull(s.moon)) return 'fullmoon'
  return 'stars'
}
/** 「夜空を見る」ボタンの名前 */
export const SKY_BUTTON: Record<SkyKind, string> = {
  fireworks: '花火を見る', 'newyear-fw': '花火を見る', shower: '流れ星を見る', milkyway: '天の川を見る', tsukimi: 'お月見をする', fullmoon: '満月を見る', stars: '夜空を見る',
}
/** 夜空を見ている間の LaRa のことば（大きい字と、その下の小さい字） */
export function skyWords(s: SkyShow, date: string): [string, string | null] {
  const k = skyKind(s, date)
  const moon = s.moon ? `今夜の月は、${moonName(s.moon)}` : null
  switch (k) {
    case 'newyear-fw': return ['年越しの花火！', '今年もありがとう。来年も、いっしょにいてね']
    case 'fireworks': return ['わあ、花火！', '夏の土曜の夜は、9 時まで上がるよ']
    case 'shower': return [`今夜は${s.shower ?? '流星群'}`, '流れ星が通ったら、ねがいごとをしてね']
    case 'milkyway': return ['天の川が見えるよ', '七夕の夜に晴れるなんて、うれしいね']
    case 'tsukimi': return ['中秋の名月。お月見しよう', 'テラスに、おだんごを置いたよ']
    case 'fullmoon': return ['まんまるの月！', '満月は、ひと月に 1 回だけ']
    default: return ['星がきれいだね', s.meteors ? (moon ? `ときどき流れ星が通るよ。${moon}` : 'ときどき、流れ星が通るよ') : moon]
  }
}

/** 夜空を見に行くボタンを出すか（特別な夜だけ。ふつうの晴れた夜は出さない） */
export function skyWorthWatching(s: SkyShow, date: string): boolean {
  return !!s.fireworks || s.meteors === 'shower' || s.milkyWay || (!!s.moon && (isFull(s.moon) || dayEventOf(date) === 'tsukimi'))
}

// ---------- あらしのあとの浜辺 ----------
/** 流れついたもの */
export const DRIFT = [
  { id: 'driftwood', name: '流木', line: 'いいかたちの流木！' },
  { id: 'glassfloat', name: 'ガラスの浮き玉', line: 'どこから流れてきたのかな' },
  { id: 'coconut', name: 'ヤシの実', line: '遠い島から来たのかも' },
  { id: 'seaglass', name: 'シーグラス', line: '波でまるくなったガラスだよ' },
] as const
export type DriftId = (typeof DRIFT)[number]['id']
/** ひとつ拾うと、もらえる貝がら */
export const DRIFT_SHELLS = 3
/** 流れつく場所（波打ちぎわ。桟橋・岩・パラソル・タオルからはなれた所） */
export const DRIFT_SPOTS: [number, number][] = [[-4.3, 11.15], [-2.2, 11.15], [2.7, 11.0], [4.3, 11.1], [7.8, 11.0]]
/** その日の天気の覚え書き（降った雨 mm・いちばん強かった風 m/s）。開いていた日の分だけ */
export type StormLog = Record<string, { rain: number; wind: number }>
/** あらしの日: 雨 30mm 以上か、風 10m/s 以上 */
export const STORM = { rain: 30, wind: 10 }
const stormy = (d?: { rain: number; wind: number }) => !!d && (d.rain >= STORM.rain || d.wind >= STORM.wind)
/** 今日、浜辺に何か流れついているか（きのうか今日があらしで、いまは雨が上がっている）。8〜10 月の強い風は台風 */
export function stormBefore(log: StormLog, date: string, sky: Sky): 'typhoon' | 'storm' | null {
  if (sky === 'rain' || sky === 'snow') return null
  const days = [log[addDays(date, -1)], log[date]].filter(stormy)
  if (!days.length) return null
  const m = Number(date.slice(5, 7))
  return m >= 8 && m <= 10 && days.some((d) => d!.wind >= 15) ? 'typhoon' : 'storm'
}
const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
/** その日に流れついたもの（3 つ。日付で決まる）と、置き場所 */
export function driftOf(date: string): { id: DriftId; at: [number, number] }[] {
  const ids = DRIFT.map((d) => d.id), skip = hash(`${date}/drift`) % ids.length
  const spots = [...DRIFT_SPOTS.keys()].sort((a, b) => hash(`${date}/${a}`) - hash(`${date}/${b}`))
  return ids.filter((_, i) => i !== skip).map((id, i) => ({ id, at: DRIFT_SPOTS[spots[i]] }))
}
/** 天気の覚え書きに、いまの天気を足す（その日の雨と風は大きいほうを残す。3 日より前は消す） */
export function noteStorm(log: StormLog, date: string, rain: number | null | undefined, wind: number | null | undefined): StormLog {
  const was = log[date] ?? { rain: 0, wind: 0 }
  const next = { rain: Math.max(was.rain, rain ?? 0), wind: Math.max(was.wind, wind ?? 0) }
  const keep = new Set([date, addDays(date, -1), addDays(date, -2)])
  const out: StormLog = {}
  for (const [k, v] of Object.entries(log)) if (keep.has(k) && k !== date) out[k] = v
  out[date] = next
  return out
}

// ---------- 覚えておくもの ----------
export interface EventBook {
  /** 見た行事（スタンプ id → はじめて見た日） */
  seen: Partial<Record<StampId, string>>
  /** 流れ星にねがった回数と、さいごにねがった夜 */
  wishes: number
  wishNight: string | null
  /** 行事のおくりものをもらった年（'newyear-2027' → 日） */
  gifts: Record<string, string>
  /** 拾った流れついたもの（id → 数）と、今日拾ったもの */
  drift: Partial<Record<DriftId, number>>
  driftDay: string | null
  driftTaken: DriftId[]
  /** 行事のひとことを言った日（'christmas' → 日） */
  said: Record<string, string>
}
export const emptyEvents = (): EventBook => ({ seen: {}, wishes: 0, wishNight: null, gifts: {}, drift: {}, driftDay: null, driftTaken: [], said: {} })
const isStamp = (v: string): v is StampId => STAMPS.some((s) => s.id === v)
const isDrift = (v: unknown): v is DriftId => typeof v === 'string' && DRIFT.some((d) => d.id === v)
export function readEvents(key: string): EventBook {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<EventBook> | null
    if (!v || typeof v !== 'object') return emptyEvents()
    const strMap = (o: unknown) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, x]) => typeof x === 'string')) as Record<string, string>
    const seen = Object.fromEntries(Object.entries(strMap(v.seen)).filter(([k]) => isStamp(k))) as EventBook['seen']
    const drift = Object.fromEntries(Object.entries(v.drift && typeof v.drift === 'object' ? v.drift : {}).filter(([k, n]) => isDrift(k) && typeof n === 'number' && n > 0).map(([k, n]) => [k, Math.floor(n as number)])) as EventBook['drift']
    return {
      seen, drift,
      wishes: typeof v.wishes === 'number' && v.wishes > 0 ? Math.floor(v.wishes) : 0,
      wishNight: typeof v.wishNight === 'string' ? v.wishNight : null,
      gifts: strMap(v.gifts), said: strMap(v.said),
      driftDay: typeof v.driftDay === 'string' ? v.driftDay : null,
      driftTaken: Array.isArray(v.driftTaken) ? v.driftTaken.filter(isDrift) : [],
    }
  } catch { return emptyEvents() }
}
export function writeEvents(key: string, b: EventBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new Event('lara-events'))
}
/** 行事を見た: はじめてなら覚えて、もらえる貝がらの数を返す（2 回目からは 0） */
export function stamp(b: EventBook, id: StampId, date: string): { book: EventBook; shells: number } {
  if (b.seen[id]) return { book: b, shells: 0 }
  return { book: { ...b, seen: { ...b.seen, [id]: date } }, shells: STAMP_SHELLS }
}
/** 流れ星にねがう: その夜のはじめの 1 回だけ貝がら */
export function wish(b: EventBook, night: string): { book: EventBook; shells: number } {
  const first = b.wishNight !== night
  return { book: { ...b, wishes: b.wishes + 1, wishNight: night }, shells: first ? WISH_SHELLS : 0 }
}
/** 行事のおくりもの（その年に 1 回）。もうもらっていれば null */
export function eventGift(b: EventBook, id: DayEventId, date: string): { book: EventBook; shells: number; what: string } | null {
  const g = EVENT_GIFT[id], k = `${id}-${date.slice(0, 4)}`
  if (!g || b.gifts[k]) return null
  return { book: { ...b, gifts: { ...b.gifts, [k]: date } }, shells: g.shells, what: g.what }
}
/** 今日まだ拾っていない、流れついたもの */
export function driftLeft(b: EventBook, date: string): DriftId[] {
  const taken = b.driftDay === date ? b.driftTaken : []
  return driftOf(date).map((d) => d.id).filter((id) => !taken.includes(id))
}
/** 流れついたものを拾う（今日のもので、まだ拾っていなければ） */
export function pickDrift(b: EventBook, id: DriftId, date: string): { book: EventBook; shells: number } | null {
  if (!driftLeft(b, date).includes(id)) return null
  const taken = b.driftDay === date ? b.driftTaken : []
  return { book: { ...b, drift: { ...b.drift, [id]: (b.drift[id] ?? 0) + 1 }, driftDay: date, driftTaken: [...taken, id] }, shells: DRIFT_SHELLS }
}
