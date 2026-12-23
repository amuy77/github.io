// ためておいた返事（表 lara_replies）。「おはよう」「何さい？」のような、よくある話しかけに使う。
//  - はじめの分は Sonnet が書いて、ひとつずつ読んで確かめたもの。毎日、定期処理が少しずつ足す（マンネリにしない）
//  - まだ聞いたことのない返事から出す。ひと回りしたら、30 日たつまでは同じ返事を出さず、Sonnet がその場で考える
//  - 使うのは、見張り番が「ふつうの話で、それだけを言っている」と見たときだけ（laraRoute.ts）
// 通信もデータベースも使わない（src/features/ask/laraStock.test.ts で確かめている）
import type { LaraAct } from './laraActs.ts'
import { isPrivateTalk, isSecretLike } from './laraMemory.ts'

export type Part = 'any' | 'morning' | 'day' | 'evening' | 'night'
export type Season = 'any' | 'spring' | 'summer' | 'autumn' | 'winter'
export interface StockReply { id: string; topic: string; say: string; part: Part; season: Season; act: LaraAct | null; heard_at: string | null }

/** 今日の分を話しおわったときの返事。話しかけの一覧には入れない */
export const CLOSED_TOPIC = 'また明日'
export const CLOSED_SAY = '今日はいっぱい話したね。むずかしいのは、また明日にしよう。'
/** 同じ返事を、もう一度使ってよくなるまで */
export const AGAIN_DAYS = 30
export const SAY_CHARS = 80

/** 朝・昼・夕方・夜（日本時間）。境目はアプリの dayPartOfHour と同じ */
export const partOf = (now: Date): Exclude<Part, 'any'> => { const h = new Date(now.getTime() + 9 * 3600_000).getUTCHours(); return h >= 6 && h < 10 ? 'morning' : h >= 10 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'evening' : 'night' }
export const seasonOf = (now: Date): Exclude<Season, 'any'> => (['winter', 'spring', 'summer', 'autumn'] as const)[Math.floor((new Date(now.getTime() + 9 * 3600_000).getUTCMonth() + 1) % 12 / 3)]

/**
 * いま言ってよい返事を 1 つ選ぶ。force は、前に聞いたものでもよい（話せる回数を使いきったとき）。
 * act 付きの返事は、アプリの LaRa がいま本当にできるときだけ（できないのに「釣りいこう」と言わない）
 */
export function pickReply(rows: StockReply[], { now, can, force = false, random = Math.random }: { now: Date; can: LaraAct[]; force?: boolean; random?: () => number }): StockReply | null {
  const part = partOf(now), season = seasonOf(now)
  const fit = rows.filter((r) => (r.part === 'any' || r.part === part) && (r.season === 'any' || r.season === season) && (!r.act || can.includes(r.act)))
  const fresh = fit.filter((r) => !r.heard_at)
  if (fresh.length) return fresh[Math.floor(random() * fresh.length)]
  const oldest = fit.reduce<StockReply | null>((a, r) => (!a || Date.parse(r.heard_at!) < Date.parse(a.heard_at!) ? r : a), null)
  return oldest && (force || now.getTime() - Date.parse(oldest.heard_at!) >= AGAIN_DAYS * 86_400_000) ? oldest : null
}

/** ためてよい返事か（定期処理が書いたものを足すときの決まり。データベースの長さの決まりも同じ） */
export const goodReply = (s: string) => !!s.trim() && [...s].length <= SAY_CHARS && !/[ \u3000<>{}[\]]/.test(s) && !isSecretLike(s) && !isPrivateTalk(s)
