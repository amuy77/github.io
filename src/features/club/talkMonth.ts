import { useQuery } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import { NOT_FOUND } from '@/lib/supabase/rpc'
import { CLUB_MONTH_WARN, CLUB_MONTH_YEN, YEN_PER_USD } from '../../../supabase/functions/_shared/laraRules'

/**
 * お客さんが LaRa と話した分の、今月の合計（お店全体）。見えるのは、お金・返事の数・話した人の数だけ（だれが・何を話したかは、どこにも出ない）。
 * state: ok = ふつう / near = 上限の 8 割をこえた / over = 上限をこえた（ふだんの会話は、ためた返事だけになる。気になる話の返事と電話の窓口は止まらない）
 */
export interface ClubTalkMonth { yen: number; replies: number; people: number; state: 'ok' | 'near' | 'over' }

/** データベースの返事（club_talk_month）を、画面に出す形に。形がちがえば null */
export function talkMonthOf(v: unknown): ClubTalkMonth | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  const usd = Number(r.usd), replies = Number(r.replies), people = Number(r.people)
  if (![usd, replies, people].every((n) => Number.isFinite(n) && n >= 0)) return null
  // 上限は、サーバーと同じ数え方（ドルのまま比べる。円に丸めてから比べると、ぎりぎりのところで、ずれる）
  const part = (usd * YEN_PER_USD) / CLUB_MONTH_YEN
  return { yen: usd > 0 ? Math.max(1, Math.round(usd * YEN_PER_USD)) : 0, replies: Math.floor(replies), people: Math.floor(people), state: part >= 1 ? 'over' : part >= CLUB_MONTH_WARN ? 'near' : 'ok' }
}

/** 設定の行に出す言葉 */
export function talkMonthSay(m: ClubTalkMonth): { value: string; sub: string } {
  const value = `約 ${m.yen.toLocaleString()} 円`
  const cap = `${CLUB_MONTH_YEN.toLocaleString()} 円`
  if (m.state === 'over') return { value, sub: `今月の上限（${cap}）をこえたよ。ふだんの会話は、ためた返事だけ。こまった話への返事は、止めていないよ` }
  if (m.state === 'near') return { value, sub: `もうすぐ今月の上限（${cap}）だよ。こえると、ふだんの会話は、ためた返事だけになるよ` }
  return { value, sub: m.replies > 0 ? `今月は ${m.people.toLocaleString()} 人と、${m.replies.toLocaleString()} 回。上限は ${cap}` : `今月は、まだだれも話していないよ。上限は ${cap}` }
}

/** 今月の合計。お客さんの会話の準備（データベースの関数）がまだなら null（行を出さない） */
export function useClubTalkMonth(on = true) {
  return useQuery({
    queryKey: qk.clubTalkMonth, enabled: isSupabaseConfigured && on, staleTime: 5 * 60_000,
    queryFn: async (): Promise<ClubTalkMonth | null> => {
      const { data, error } = await getSupabase().rpc('club_talk_month')
      if (error) { if (error.code === NOT_FOUND) return null; throw error }
      return talkMonthOf(data)
    },
  })
}
