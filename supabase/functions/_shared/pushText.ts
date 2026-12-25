// お知らせ（プッシュ通知）の文と、「いま送るか」の決め方。DB も通信も使わない（テストしやすいように）
import type { Sky, WeatherDay } from './jma.ts'
import { rainTenths, type RainEffect } from './weatherSales.ts'
import { CLUB_MONTH_WARN, CLUB_MONTH_YEN, YEN_PER_USD } from './laraRules.ts'

/** 端末に届く中身。url はアプリの中の場所（#/…）、tag が同じお知らせは新しいものに置きかわる */
export interface PushMessage { title: string; body: string; url: string; tag: string }
/** 端末ごとの設定（push_subscriptions の列） */
export interface PushPrefs { morning: boolean; weekly: boolean; morning_time: string }

const SKY_WORD: Record<Sky, string> = { clear: '晴れ', cloudy: 'くもり', rain: '雨', snow: '雪' }

/** 日本時間の「いま」: 日付・0 時からの分・曜日（0 = 日曜）・時刻の文字（気象庁の予報を読むときに使う） */
export function jstParts(nowMs: number): { date: string; minutes: number; weekday: number; iso: string } {
  const d = new Date(nowMs + 9 * 3600_000)
  return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), weekday: d.getUTCDay(), iso: `${d.toISOString().slice(0, 19)}+09:00` }
}

/** 朝のお知らせは、決めた時刻から 3 時間のあいだに 1 回（定期の実行が遅れても届くように） */
export const MORNING_WINDOW_MIN = 180
/** えらべる時刻: 5:00〜11:30 の 30 分きざみ */
export const MORNING_TIMES = Array.from({ length: 14 }, (_, i) => `${String(5 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
export const DEFAULT_MORNING_TIME = '07:30'

/**
 * この端末に、いま朝のお知らせを送るか。送るなら、天気を入れるか・手紙のことを入れるか。
 * 手紙は週のはじめ（月曜）だけ。朝のお知らせがオフでも、手紙がオンなら月曜には届く
 */
export function morningDue(p: PushPrefs, now: { minutes: number; weekday: number }): { weather: boolean; letter: boolean } | null {
  const m = /^(\d{2}):(\d{2})$/.exec(p.morning_time)
  const at = m ? Number(m[1]) * 60 + Number(m[2]) : 450
  if (now.minutes < at || now.minutes >= at + MORNING_WINDOW_MIN) return null
  const letter = p.weekly && now.weekday === 1
  return p.morning || letter ? { weather: p.morning, letter } : null
}

/**
 * 朝のお知らせの文。天気（今日の予報）と、ひとこと（雨の日の売れ方・暑い日・寒い日）。月曜は手紙のことも。
 * 天気が読めなかった日は、天気のことは言わない（手紙も無ければ、何も送らない = null）
 */
export function morningMessage(o: { place: string; day: WeatherDay | null; rain?: RainEffect | null; weather: boolean; letter: boolean }): PushMessage | null {
  const d = o.weather ? o.day : null
  const lines: string[] = []
  if (d) {
    lines.push(`今日の${o.place}は「${d.text || SKY_WORD[d.sky]}」${d.tmax !== null ? `、最高 ${Math.round(d.tmax)}℃` : ''}。`)
    if (d.pop !== null && d.pop >= 50) lines.push(`雨は ${d.pop}% くらい。傘、あるといいよ。`)
    else if (d.pop !== null && d.pop >= 20) lines.push(`雨は ${d.pop}% くらい。`)
    const tenths = rainTenths(o.rain)
    if ((d.sky === 'rain' || d.sky === 'snow') && o.rain && tenths !== null) lines.push(`雨の日は、降らない日の ${tenths} 割くらい売れてるよ。${o.rain.ratio < 1 ? '少なめでもよさそう。' : '多めでもよさそう。'}`)
    else if (d.tmax !== null && d.tmax >= 30) lines.push('暑くなるね。冷たいのが出そう。')
    else if (d.tmax !== null && d.tmax <= 10) lines.push('冷えるね。あったかいのが恋しい日。')
  }
  if (o.letter) lines.push(d ? '今週の手紙も届いてるよ。' : '先週のふりかえりを書いたよ。ひらいて読んでね。')
  if (!lines.length) return null
  return { title: d ? 'おはよう、LaRa だよ' : 'LaRa から手紙が届いたよ', body: lines.join('\n'), url: '#/', tag: 'lara-morning' }
}

/** お客さんとの会話の、今月の上限の知らせ: near = もうすぐ（8 割）、over = こえた */
export type CapLevel = 'near' | 'over'
/** データベースに渡す金額（ドル）。設定の行（talkMonth.ts）と同じ数え方: ドルのまま比べる */
export const CAP_USD = { near: (CLUB_MONTH_YEN * CLUB_MONTH_WARN) / YEN_PER_USD, over: CLUB_MONTH_YEN / YEN_PER_USD } as const
/** 上限の知らせを送ってよい時間（日本時間 7:00〜21:00）。夜中にこえたら、朝に知らせる */
export const capHours = (now: { minutes: number }) => now.minutes >= 7 * 60 && now.minutes < 21 * 60
/** 上限の知らせの文。言うことは、設定の「お客さんの会話」の行と同じ。押すと、設定が開く */
export function capMessage(level: CapLevel): PushMessage {
  const cap = `${CLUB_MONTH_YEN.toLocaleString('ja-JP')} 円`
  return level === 'over'
    ? { title: 'LaRa だよ', body: `お客さんとの会話が、今月の上限（${cap}）をこえたよ。\nふだんの会話は、ためた返事だけ。こまった話への返事は、止めていないよ。`, url: '#/settings', tag: 'lara-club-cap' }
    : { title: 'LaRa だよ', body: `お客さんとの会話が、もうすぐ今月の上限（${cap}）だよ。\nこえると、ふだんの会話は、ためた返事だけになるよ。`, url: '#/settings', tag: 'lara-club-cap' }
}

/** 設定の「ためしに送ってみる」 */
export const TEST_MESSAGE: PushMessage = { title: 'LaRa だよ', body: 'お知らせ、ここに届くよ。これからよろしくね。', url: '#/settings/notify', tag: 'lara-test' }
