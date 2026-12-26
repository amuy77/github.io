import { useQuery } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import { NOT_FOUND } from '@/lib/supabase/rpc'
import { MENU_SECTIONS } from '@/features/publicMenu/menu'

/**
 * 「お客さんのようす」: 来店と「食べたよ」を、名前なしの数にまとめたもの（お店全体）。
 * データベースの関数 club_stats が、数だけを返す。だれが来たか・だれが食べたかは、ここには来ない。
 * 「食べたよ」から数えるもの（分け方）は、5 家族より少ないと来ない
 */
export interface ClubStats {
  /** 「食べたよ」の数を、何家族から出すか */
  min: number
  /** 何日の分か: くらべる日数・曜日と時間の日数・また来てくれた割合の日数・「食べたよ」の日数 */
  days: { recent: number; week: number; again: number; ate: number }
  /** 会員の家族の数と、さいきん入った家族の数 */
  families: number
  joined: number
  /** さいきんの来店と、その前の同じ日数の来店（回数と、来た家族の数） */
  recent: { visits: number; families: number }
  before: { visits: number; families: number }
  /** 曜日ごとの来店（月〜日の 7 つ）と、時間ごとの来店（0〜23 時の 24 こ） */
  weekday: number[]
  hours: number[]
  /** 来た家族の数と、そのうち 2 日以上来た家族の数 */
  again: { families: number; twice: number }
  /** 「食べたよ」を押した家族の数（少なすぎるときは 0）と、分け方ごとの家族の数 */
  ateFamilies: number
  sections: { section: string; label: string; families: number }[]
}

const count = (v: unknown) => { const n = Number(v); return v != null && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null }
const counts = (v: unknown, len: number): number[] | null => {
  if (!Array.isArray(v) || v.length !== len) return null
  const out = v.map(count)
  return out.every((n) => n != null) ? (out as number[]) : null
}
const pair = <A extends string, B extends string>(v: unknown, a: A, b: B): Record<A | B, number> | null => {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>, x = count(r[a]), y = count(r[b])
  return x == null || y == null ? null : ({ [a]: x, [b]: y } as Record<A | B, number>)
}

/** データベースの返事を、画面に出す形に。形がちがえば null。少なすぎる分け方は、ここでも落とす（サーバーが落としているが、二重に） */
export function statsOf(v: unknown): ClubStats | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>, d = (r.days ?? {}) as Record<string, unknown>
  const min = count(r.min), families = count(r.families), joined = count(r.joined), ateFamilies = count(r.ate_families)
  const days = { recent: count(d.recent), week: count(d.week), again: count(d.again), ate: count(d.ate) }
  const recent = pair(r.recent, 'visits', 'families'), before = pair(r.before, 'visits', 'families'), again = pair(r.again, 'families', 'twice')
  const weekday = counts(r.weekday, 7), hours = counts(r.hours, 24)
  if (!min || families == null || joined == null || ateFamilies == null || !days.recent || !days.week || !days.again || !days.ate || !recent || !before || !again || !weekday || !hours || !Array.isArray(r.sections)) return null
  const sections = (r.sections as Record<string, unknown>[]).flatMap((x) => {
    const known = MENU_SECTIONS.find((s) => s.key === x?.section), n = count(x?.families)
    return known && n != null && n >= min ? [{ section: known.key as string, label: known.label, families: n }] : []
  })
  return { min, days: days as ClubStats['days'], families, joined, recent, before, weekday, hours, again, ateFamilies: ateFamilies >= min ? ateFamilies : 0, sections }
}

export const WEEKDAYS = ['月', '火', '水', '木', '金', '土', '日'] as const
/** 時間のまとまり（スタンプを押した時刻・日本時間）。from 時から to 時の前まで */
export const HOUR_BANDS: readonly { label: string; sub: string; from: number; to: number }[] = [
  { label: '朝', sub: '11 時まで', from: 0, to: 11 },
  { label: '昼', sub: '11〜14 時', from: 11, to: 14 },
  { label: '午後', sub: '14〜17 時', from: 14, to: 17 },
  { label: '夕方', sub: '17 時から', from: 17, to: 24 },
]
/** 時間ごとの数を、まとまりごとの数に */
export const bandCounts = (hours: readonly number[]) => HOUR_BANDS.map((b) => hours.slice(b.from, b.to).reduce((a, n) => a + n, 0))

/** これより少ない数からは、「いちばん多い」を言わない（たまたまを、決まりのように言わないため） */
export const SAY_FROM = 5
/** いちばん多いもの（同じ数が並んだら 2 つまで。3 つより多く並んだら、言わない） */
function tops(ns: readonly number[]): number[] {
  const max = Math.max(...ns)
  if (max <= 0 || ns.reduce((a, n) => a + n, 0) < SAY_FROM) return []
  const at = ns.flatMap((n, i) => (n === max ? [i] : []))
  return at.length <= 2 ? at : []
}

/** LaRa が気づいたこと（数から言えることだけ。少ないときは、言わない）。何も無ければ空 */
export function statsFindings(s: ClubStats): string[] {
  const out: string[] = []
  const { recent, before } = s
  if (recent.visits > 0 || before.visits > 0) {
    const diff = recent.visits - before.visits
    out.push(before.visits === 0 ? `さいきん ${s.days.recent} 日の来店は、${recent.visits} 回だよ。`
      : diff === 0 ? `さいきん ${s.days.recent} 日の来店は、${recent.visits} 回。その前の ${s.days.recent} 日と、同じだよ。`
      : `さいきん ${s.days.recent} 日の来店は、${recent.visits} 回。その前の ${s.days.recent} 日より、${Math.abs(diff)} 回${diff > 0 ? '多い' : '少ない'}よ。`)
  }
  const days = tops(s.weekday)
  if (days.length) out.push(`いちばん多いのは、${days.map((i) => `${WEEKDAYS[i]}曜日`).join('と')}だよ。`)
  const bands = tops(bandCounts(s.hours))
  if (bands.length) out.push(`時間は、${bands.map((i) => `${HOUR_BANDS[i].label}（${HOUR_BANDS[i].sub}）`).join('と')}が多いよ。`)
  if (s.again.families >= SAY_FROM) out.push(`さいきん ${s.days.again} 日に来た ${s.again.families} 家族のうち、${s.again.twice} 家族が、また来てくれたよ。`)
  if (s.sections.length) {
    const max = s.sections[0].families, top = s.sections.filter((x) => x.families === max)
    if (top.length <= 2) out.push(`「食べたよ」は、${top.map((x) => x.label).join('と')}を押した家族が多いよ。`)
  }
  return out
}

/** 画面のいちばん上に出す、LaRa のひとこと */
export function statsSay(s: ClubStats): string {
  if (s.families === 0) return 'まだ、会員さんがいないよ。来てくれたら、ここに数がたまっていくよ。'
  if (s.recent.visits === 0 && s.before.visits === 0 && s.again.families === 0) return 'まだ、数えるものがないよ。会員証を読むと、ここにたまっていくよ。'
  return 'ここに出るのは、数だけだよ。だれが来たか・だれが食べたかは、出ないよ。'
}

/**
 * お客さんのようす。データベースの関数がまだ無ければ null（設定に行を出さない）。
 * fresh = 開くたびに数え直す（数を見る画面）。設定の行は、あるかどうかを見るだけなので、5 分は読み直さない。
 * 端末には残さない（main.tsx）: 古い数を、いまの数のように出さないため
 */
export function useClubStats(on = true, fresh = false) {
  return useQuery({
    queryKey: qk.clubStats, enabled: isSupabaseConfigured && on, staleTime: 5 * 60_000, refetchOnMount: fresh ? 'always' : true,
    queryFn: async (): Promise<ClubStats | null> => {
      const { data, error } = await getSupabase().rpc('club_stats')
      if (error) { if (error.code === NOT_FOUND) return null; throw error }
      return statsOf(data)
    },
  })
}
