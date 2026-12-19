import { isSupabaseConfigured } from '@/lib/supabase/client'

/** LINE ログインのチャネル ID（公開してよい値）。.env の VITE_LINE_CHANNEL_ID */
export const LINE_CHANNEL_ID: string = import.meta.env.VITE_LINE_CHANNEL_ID ?? ''
/**
 * LaRa Club が使えるビルドか。チャネル ID が入っているときだけ、
 * お客さん側には「LINE でログイン」を、お店側には「会員証を読む」を出す（準備中に、押しても動かないものを見せない）
 */
export const clubConfigured = isSupabaseConfigured && /^\d{6,}$/.test(LINE_CHANNEL_ID)
