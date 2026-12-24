import { isSupabaseConfigured } from '@/lib/supabase/client'

/** LINE ログインのチャネル ID（公開してよい値）。.env の VITE_LINE_CHANNEL_ID */
export const LINE_CHANNEL_ID: string = import.meta.env.VITE_LINE_CHANNEL_ID ?? ''
/**
 * LaRa Club が使えるビルドか。チャネル ID が入っているときだけ、
 * お客さん側には「LINE でログイン」を、お店側には「会員証を読む」を出す（準備中に、押しても動かないものを見せない）
 */
export const clubConfigured = isSupabaseConfigured && /^\d{6,}$/.test(LINE_CHANNEL_ID)
/** 画面テスト用のビルド（作りものの Supabase）だけ: この印が端末にあれば、話せる。本番のビルドでは、印があっても話せない */
export const TALK_TEST_KEY = 'lara.club.talk.test'
const SMOKE_URL = 'https://lara-smoke.supabase.co'
export function talkFlag(env: { VITE_CLUB_TALK?: string; VITE_SUPABASE_URL?: string }, mark: () => string | null): boolean {
  return env.VITE_CLUB_TALK === '1' || (env.VITE_SUPABASE_URL === SMOKE_URL && mark() === '1')
}
/**
 * お客さんが LaRa と話せるビルドか（.env の VITE_CLUB_TALK=1）。
 * サーバーの準備（受け口 club-chat・20270103000000_club_talk.sql）と、公開の前の確かめ（docs/lara-village.md）が済むまでは、入れない
 */
export const CLUB_TALK: boolean = talkFlag(import.meta.env, () => { try { return localStorage.getItem(TALK_TEST_KEY) } catch { return null } })
