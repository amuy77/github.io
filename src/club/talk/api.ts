import { getSupabase } from '@/lib/supabase/client'
import { FunctionError } from '@/features/clips/api'
import { cleanActs, type LaraAct } from '../../../supabase/functions/_shared/laraActs'
import type { Via } from '../../../supabase/functions/_shared/laraTalk'

export type { Via }
export interface ClubTurn { role: 'user' | 'assistant'; content: string }
/** left・limit: 今日、あと何回話せるか・何回まで話せるか。act: さそいにのって、LaRa がこれから始めること */
export interface ClubReply { text: string; via?: Via; level?: number; left?: number; limit?: number; act?: LaraAct }

/** いまは話せない（サーバーの準備がまだ・鍵や残高が無い・会員ではない）。言い直しても直らないので、「もう一回言って」とは言わない */
export const isClubTalkOff = (e: unknown) => e instanceof FunctionError && ['NOT_READY', 'NO_API_KEY', 'NO_CREDIT', 'FORBIDDEN', 'UNAUTHORIZED'].includes(e.code)

/**
 * お客さんの LaRa に話しかける（Edge Function club-chat）。who: 「だれ？」で選んだ子の id（選んでいなければ無し）。can: いま LaRa といっしょにできること。
 * preview（見本の会員証）: お店の人のログインなので、お店の LaRa（lara-chat）が答える。回数は、お店の分として数える
 * as: だれが答えるか。'luru' は、いちばんの友だちに LuRu を選んだ人（見本の会員証では、LuRu とは話せない: お店の LaRa に、LuRu の声は無い）
 */
export async function askClubLara(messages: ClubTurn[], opts: { who?: string | null; can?: readonly string[]; preview?: boolean; as?: 'lara' | 'luru' } = {}): Promise<ClubReply> {
  type Body = ClubReply & { refs?: Record<string, { title?: string }>; error?: { code: string; message: string } }
  const { data, error } = opts.preview
    ? await getSupabase().functions.invoke<Body>('lara-chat', { body: { messages, light: true, can: opts.can && cleanActs(opts.can) } })
    : await getSupabase().functions.invoke<Body>('club-chat', { body: { messages, who: opts.who ?? undefined, can: opts.can && cleanActs(opts.can), as: opts.as === 'luru' ? 'luru' : undefined } })
  if (error) {
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      try { const body = await ctx.json(); if (body?.error) throw new FunctionError(body.error.code, body.error.message) } catch (e) { if (e instanceof FunctionError) throw e }
    }
    throw new FunctionError('FETCH_FAILED', error.message)
  }
  if (data?.error) throw new FunctionError(data.error.code, data.error.message)
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined)
  // お店の LaRa の返事には、ノートの記号（[[R3]]）が入ることがある。お客さんの画面では開けないので、名前だけにする
  const text = (data?.text ?? '').replace(/ ?\[\[([RC]\d+)\]\] ?/g, (_, k: string) => { const t = data?.refs?.[k]?.title; return typeof t === 'string' ? `「${t}」` : '' })
  return { text, via: data?.via, level: n(data?.level), left: n(data?.left), limit: n(data?.limit), act: cleanActs([data?.act])[0] }
}
