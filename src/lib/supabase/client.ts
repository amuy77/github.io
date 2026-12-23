import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** Supabase の接続情報が .env に入っているか（LaRa プロジェクト作成前は false） */
export const isSupabaseConfigured = Boolean(url && key)

export type Db = SupabaseClient<Database>

/**
 * ログインの置き場所。お客さん用アプリ（LaRa Club）は別にする（同じブラウザでお店側と両方使っても、互いのログインを上書きしない）。
 * お店側は、ライブラリがはじめから使う名前と同じ（変えると、みんなログアウトしてしまう）
 */
const authKey = () => (import.meta.env.VITE_APP_ROLE === 'club' ? 'lara-club-auth' : `sb-${new URL(url).hostname.split('.')[0]}-auth-token`)

/**
 * この端末に残っているログイン。鍵（1 時間）が切れていて、圏外で新しくできないとき、ライブラリは「ログインしていない」と答えるが、
 * ログインは端末に残っている。本当に切れたとき（ほかで消した・長く使っていない）は、ライブラリがここからも消す
 */
export function storedSession(): Session | null {
  if (!isSupabaseConfigured) return null
  try {
    const s = JSON.parse(localStorage.getItem(authKey()) ?? 'null') as Partial<Session> | null
    return s && typeof s.access_token === 'string' && typeof s.refresh_token === 'string' && typeof s.expires_at === 'number' && s.user?.id ? (s as Session) : null
  } catch { return null }
}

/** 端末に残っているログインを消す（圏外でもログアウトできるように） */
export function forgetSession() {
  try { localStorage.removeItem(authKey()) } catch { /* 使えない端末 */ }
}

/**
 * 鍵を新しくできなかったとき（電波が弱い）、ライブラリは「ログインしていない人」としてデータを読みにいく。
 * すると、読む権利が無いだけなのに「空っぽ」が返ってきて、端末に残した中身を上書きしてしまう。ログインが残っているあいだは、つながらなかったことにする
 */
const dataFetch: typeof fetch = (input, init) => {
  const to = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (to.includes('/rest/v1/') && new Headers(init?.headers).get('Authorization') === `Bearer ${key}` && storedSession()) return Promise.reject(new TypeError('Failed to fetch'))
  return fetch(input, init)
}

let client: Db | null = null

/** 未設定のときは呼び出し側で isSupabaseConfigured を見て分岐する */
export function getSupabase(): Db {
  if (!client) {
    if (!isSupabaseConfigured) throw new Error('Supabase が未設定です（.env の VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY）')
    client = createClient<Database>(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: authKey() },
      global: { fetch: dataFetch },
    })
  }
  return client
}

/** 公開バケットの固定 URL（署名不要） */
export function publicPhotoUrl(path: string): string {
  return `${url}/storage/v1/object/public/photos/${path}`
}
