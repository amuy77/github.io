import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.117.2'

// データベースの定期実行から呼ばれる受け口（lara-push・wake-worker）で使うもの

/** RLS を越えて読み書きするクライアント。合言葉を確かめたあとにだけ使うこと */
export function admin(): SupabaseClient | null {
  let key = ''
  try { const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>; key = keys.default ?? Object.values(keys)[0] ?? '' } catch { /* 下の古い名前へ */ }
  key ||= Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  return key ? createClient(Deno.env.get('SUPABASE_URL')!, key, { auth: { persistSession: false } }) : null
}

/** 長さをそろえてから比べる（合言葉の長さや中身を、かかる時間から読まれないように） */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
  const [x, y] = await Promise.all([h(a), h(b)])
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}
