import { getSupabase } from '@/lib/supabase/client'
import { LINE_CHANNEL_ID } from './config'

/**
 * LINE でログイン（LaRa Club）。
 * 1) LINE のログイン画面へ行く（startLineLogin）
 * 2) 戻ってきたら、URL に付いてきた code を受け口（Edge Function club-auth）に渡す。受け口が LINE に確かめて、1 回きりの合言葉を返す
 * 3) その合言葉でログインする（finishLineLogin）
 * チャネルの秘密はサーバーにだけある。ここにあるのは、公開してよいチャネル ID だけ
 */
/** LINE から戻ってくる先（アプリのいちばん上）。LINE のチャネルに登録した「コールバック URL」と同じであること */
export const clubRedirectUri = (): string => new URL(import.meta.env.BASE_URL, window.location.origin).href

const KEY = 'lara-club.line-login'
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const rand = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)))
interface Pending { state: string; nonce: string; verifier: string; at: number }

function readPending(): Pending | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Pending | null
    // 10 分より前に始めたログインは、もう使わない
    return p && typeof p.state === 'string' && Date.now() - p.at < 10 * 60_000 ? p : null
  } catch { return null }
}

/** LINE のログイン画面の URL を作る（state・nonce・PKCE は、戻ってきたときに突き合わせる） */
export async function lineLoginUrl(): Promise<string> {
  const p: Pending = { state: rand(), nonce: rand(), verifier: rand(48), at: Date.now() }
  localStorage.setItem(KEY, JSON.stringify(p))
  const challenge = b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(p.verifier))))
  const u = new URL('https://access.line.me/oauth2/v2.1/authorize')
  u.search = new URLSearchParams({
    response_type: 'code', client_id: LINE_CHANNEL_ID, redirect_uri: clubRedirectUri(), state: p.state, scope: 'profile openid', nonce: p.nonce,
    code_challenge: challenge, code_challenge_method: 'S256',
  }).toString()
  return u.href
}
export async function startLineLogin(): Promise<void> { window.location.assign(await lineLoginUrl()) }

export type LineReturn = 'none' | 'ok' | 'cancelled' | 'failed'

/**
 * LINE から戻ってきたところなら、ログインを仕上げる。
 * none = 戻ってきたところではない / ok = ログインできた / cancelled = LINE の画面でやめた / failed = うまくいかなかった
 */
let finishing: Promise<LineReturn> | null = null
export function finishLineLogin(search: string): Promise<LineReturn> {
  finishing ??= finish(search)
  return finishing
}
async function finish(search: string): Promise<LineReturn> {
  const q = new URLSearchParams(search)
  const code = q.get('code'), state = q.get('state'), error = q.get('error')
  if (!code && !error) return 'none'
  const pending = readPending()
  try { localStorage.removeItem(KEY) } catch { /* 消せなくても進む */ }
  if (error) return 'cancelled'
  // 自分が始めたログインの帰りでなければ、受け取らない
  if (!code || !pending || !state || state !== pending.state) return 'failed'
  const sb = getSupabase()
  const { data, error: fnError } = await sb.functions.invoke<{ token_hash?: string }>('club-auth', { body: { action: 'line', code, redirect_uri: clubRedirectUri(), code_verifier: pending.verifier, nonce: pending.nonce } })
  if (fnError || !data?.token_hash) return 'failed'
  const { error: otpError } = await sb.auth.verifyOtp({ token_hash: data.token_hash, type: 'magiclink' })
  return otpError ? 'failed' : 'ok'
}

/** 退会: サーバーでアカウントごと消してもらい、この端末からもログアウトする。forget: この端末に覚えているものを消す */
export async function leaveClub(forget: () => void): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb.functions.invoke('club-auth', { body: { action: 'leave' } })
  if (error) throw error
  // ログアウトすると、画面ごと開きなおす（AuthProvider）。先に消して、そのあとで書き足されていても残らないように、閉じるときにもう一度消す
  forget()
  window.addEventListener('pagehide', forget, { once: true })
  await sb.auth.signOut({ scope: 'local' })
}
