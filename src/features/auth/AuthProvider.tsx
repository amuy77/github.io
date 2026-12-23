import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { useIsRestoring, useQueryClient } from '@tanstack/react-query'
import { authKey, forgetSession, getSupabase, isSupabaseConfigured, renewSession, storedSession } from '@/lib/supabase/client'
import { forgetPush } from '@/features/push/client'
import { SHOP_CACHE_KEY } from '@/lib/queryCache'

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

/** お客さん用アプリ（LaRa Club）か。残した中身は、あちらは ClubApp が消す（メニューは、ログインしていなくても見られるので残す） */
const CLUB = import.meta.env.VITE_APP_ROLE === 'club'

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

  /** いまログインしている人・さいごに届いた知らせ */
  const who = useRef(session?.user.id ?? null), last = useRef('')

  /** ログインの様子が変わった。人が変わったら、残した中身を消す（次にここでログインする人に、前の人の「ないしょ」を見せない） */
  const change = useCallback((next: Session | null) => {
    const id = next?.user.id ?? null
    if (!CLUB && who.current && who.current !== id) {
      qc.clear()
      // 端末のほうは 2 秒おきにまとめて書くので、待たずに消す（すぐ閉じても残らないように）
      try { localStorage.removeItem(SHOP_CACHE_KEY) } catch { /* 使えない端末 */ }
    }
    who.current = id
    setSession(next)
    setLoading(false)
  }, [qc])

  useEffect(() => {
    if (!configured) return
    const { data: sub } = getSupabase().auth.onAuthStateChange((event, s) => {
      last.current = event
      // 「ログインしていない」と言われても、端末に残っていれば、つながらなくて確かめられなかっただけ
      change(s ?? storedSession())
      // 鍵が新しくなった: 待っている間に読めなかったものを、読みなおす
      if (event === 'TOKEN_REFRESHED') void qc.invalidateQueries({ predicate: (q) => q.state.status === 'error' })
    })
    // ほかのタブでログアウトした（圏外でのログアウトは、ライブラリからは知らされない）
    const other = (e: StorageEvent) => { if ((e.key === null || e.key === authKey()) && !storedSession()) change(null) }
    window.addEventListener('storage', other)
    window.addEventListener('online', renewSession)
    return () => { sub.subscription.unsubscribe(); window.removeEventListener('storage', other); window.removeEventListener('online', renewSession) }
  }, [configured, qc, change])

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
      let late = false
      const leave = async () => {
        // この端末のお知らせも止める（次にここでログインする人に、前の人のお知らせが届かないように）。止められなくてもログアウトはする
        // （お客さん用アプリにはお知らせが無いので、何もしない）
        if (!CLUB) { try { await forgetPush() } catch { /* そのまま進む */ } }
        if (!late) await getSupabase().auth.signOut()
      }
      // 圏外で鍵が切れていると、ライブラリは 30 秒ちかくためしたうえに、ログアウトしないで返してくる。待つのは少しだけにして、この端末からはかならず消す
      await Promise.race([leave().catch(() => {}), new Promise((ok) => window.setTimeout(ok, SIGN_OUT_WAIT_MS))])
      late = true
      if (last.current === 'SIGNED_OUT') return
      forgetSession()
      change(null)
      // 画面ごと開きなおして、途中の通信を止める。残しておくと、あとから終わったログアウトが、次にログインした人のほうを消してしまう
      window.location.reload()
    },
  }), [configured, loading, restoring, session, change])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthState {
  const v = useContext(Ctx)
  if (!v) throw new Error('AuthProvider の外で useAuth が呼ばれました')
  return v
}
