import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { useIsRestoring, useQueryClient } from '@tanstack/react-query'
import { forgetSession, getSupabase, isSupabaseConfigured, storedSession } from '@/lib/supabase/client'
import { disablePush } from '@/features/push/client'

interface AuthState {
  configured: boolean
  loading: boolean
  session: Session | null
  user: User | null
  signIn: (email: string, password: string) => Promise<string | null>
  signUp: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

/** ログアウトを、サーバーに伝わるまで待つ長さ */
const SIGN_OUT_WAIT_MS = 6000

const Ctx = createContext<AuthState | null>(null)

/** Supabase の認証エラーを日本語に */
function jaError(msg: string): string {
  const m = msg.toLowerCase()
  if (m.includes('invalid login credentials')) return 'メールアドレスかパスワードが違うみたい。'
  if (m.includes('email not confirmed')) return 'メールの確認がまだだよ。受信箱を見てね。'
  if (m.includes('not allowed') || m.includes('allowed_emails') || m.includes('database error saving new user') || m.includes('許可')) return 'このメールアドレスは登録できません（お店のアカウント用に限定しています）。'
  if (m.includes('password should be at least')) return 'パスワードは 6 文字以上にしてね。'
  if (m.includes('user already registered') || m.includes('already been registered')) return 'そのメールアドレスはもう登録済み。ログインしてね。'
  if (m.includes('rate limit')) return '少し待ってからもう一度試してね。'
  if (m.includes('failed to fetch') || m.includes('network')) return 'ネットワークにつながらないみたい。'
  return msg
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isSupabaseConfigured
  const qc = useQueryClient()
  // 端末に残した中身を戻し終わるまでは「読みこみ中」（戻す前の一瞬に、「空っぽ」「見つからない」と出さない）
  const restoring = useIsRestoring()
  // 端末にログインが残っていれば、確かめ終わるのを待たずに開く（鍵が切れていて圏外だと、確かめるのに 30 秒近くかかる）
  const [session, setSession] = useState<Session | null>(storedSession)
  const [loading, setLoading] = useState(configured && !session)

  useEffect(() => {
    if (!configured) return
    const { data: sub } = getSupabase().auth.onAuthStateChange((event, s) => {
      // 「ログインしていない」と言われても、端末に残っていれば、つながらなくて確かめられなかっただけ
      setSession(s ?? storedSession())
      setLoading(false)
      // ログアウトしたら、端末に残した中身も消す（次にここでログインする人に、前の人の「ないしょ」を見せない）。LaRa Club は ClubApp が消す
      if (event === 'SIGNED_OUT' && import.meta.env.VITE_APP_ROLE !== 'club') qc.clear()
    })
    return () => sub.subscription.unsubscribe()
  }, [configured, qc])

  const value = useMemo<AuthState>(() => ({
    configured,
    loading: loading || (configured && restoring),
    session,
    user: session?.user ?? null,
    async signIn(email, password) {
      const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password })
      return error ? jaError(error.message) : null
    },
    async signUp(email, password) {
      const { error, data } = await getSupabase().auth.signUp({ email: email.trim(), password })
      if (error) return jaError(error.message)
      if (data.session) return null
      return 'CONFIRM_EMAIL'
    },
    async signOut() {
      const leave = async () => {
        // この端末のお知らせも止める（次にここでログインする人に、前の人のお知らせが届かないように）。止められなくてもログアウトはする
        // （お客さん用アプリにはお知らせが無いので、何もしない）
        if (import.meta.env.VITE_APP_ROLE !== 'club') { try { await disablePush() } catch { /* そのまま進む */ } }
        await getSupabase().auth.signOut()
      }
      // 圏外で鍵が切れていると、ライブラリは 30 秒ちかくためしたうえに、ログアウトしないで返してくる。待つのは少しだけにして、この端末からはかならず消す
      await Promise.race([leave().catch(() => {}), new Promise((ok) => window.setTimeout(ok, SIGN_OUT_WAIT_MS))])
      if (!storedSession()) return
      forgetSession()
      setSession(null)
      if (import.meta.env.VITE_APP_ROLE !== 'club') qc.clear()
    },
  }), [configured, loading, restoring, session, qc])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthState {
  const v = useContext(Ctx)
  if (!v) throw new Error('AuthProvider の外で useAuth が呼ばれました')
  return v
}
