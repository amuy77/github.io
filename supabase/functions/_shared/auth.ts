import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.117.2'
import { isStaffRole } from './clubAuth.ts'

function publishableKey(): string {
  const keys = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')
  if (keys) {
    try { const parsed = JSON.parse(keys) as Record<string, string>; const first = parsed.default ?? Object.values(parsed)[0]; if (first) return first } catch { /* fallthrough */ }
  }
  return Deno.env.get('SUPABASE_ANON_KEY') ?? ''
}

export interface Caller { supabase: SupabaseClient; userId: string; role: string }

/**
 * 呼び出し元のユーザー JWT を検証し、RLS が効いたクライアントを返す。
 * お店のメンバーも、お客さん（LaRa Club）も通る。お店側の受け口では、これではなく requireStaff を使うこと
 */
export async function requireUser(req: Request): Promise<Caller | null> {
  const auth = req.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return null
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, publishableKey(), { global: { headers: { Authorization: auth } } })
  const { data, error } = await supabase.auth.getUser(auth.slice(7))
  if (error || !data.user) return null
  // 役割は、認証サーバーが持っている値（本人が書き換えられるメタデータではない）
  return { supabase, userId: data.user.id, role: data.user.role ?? '' }
}

/** お店のメンバーとしてログインした人だけを通す。お客さん（役割 club_member）は通さない */
export async function requireStaff(req: Request): Promise<Caller | null> {
  const user = await requireUser(req)
  return user && isStaffRole(user.role) ? user : null
}
