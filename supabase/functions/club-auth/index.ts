// LaRa Club（お客さん用アプリ）の入口。
//  - { action: 'line', code, redirect_uri, code_verifier, nonce }: LINE ログインの帰り。LINE に確かめて、会員を用意して、
//    ログイン用の 1 回きりの合言葉（token_hash）を返す。アプリはそれを verifyOtp に渡してログインする。
//  - { action: 'leave' }: 退会。ログインした本人の、お客さんのアカウントだけを消す（会員・スタンプも一緒に消える）。
//  - { action: 'family_code' | 'family_join' | 'family_leave' }: 家族で 1 枚のカード。合言葉を作る・入る（code）・ぬける（who で、家族のその人をはずす）。
//    数えるのも確かめるのもデータベースの関数（20261231000000_club_family.sql）。返すものは、その関数の答えのまま（{ ok, … } / { ok: false, reason }）
//  - { action: 'friend_code' | 'friend_join' | 'friend_remove' }: お店でできた友だち。合言葉を作る・入れる（code）・はずす（id）。
//    { action: 'friend_note', id, words, miyazaki?, stamp? } / { action: 'friend_note_clear', id }: 友だちへの伝言を残す・取り消す（words は言葉の番号 3 個まで、stamp は絵の番号 1 つ。どちらかは要る。文は受け取らない。20270110000000_club_friend_notes.sql）。
//    { action: 'friend_show', id, on } / { action: 'friend_sign', kind: 'here' | 'coming', on, day?, kid? }: 「今いるよ」「行くよ」を見せる相手を選ぶ・出す・取り消す（day は行く日。時間も、文も受け取らない）
//    kid を付けると、スマホのない子の分。確かめるのはデータベースの関数（20270109000000_club_friends.sql）。返すものは、その答えのまま
//    （友だちを読むのは、アプリがデータベースの関数 club_friends() を直接呼ぶ）
// 秘密（Edge Function Secrets）: LARA_LINE_CHANNEL_ID / LARA_LINE_CHANNEL_SECRET。任意で LARA_CLUB_EMAIL_DOMAIN。
// ログイン前の人が呼ぶので verify_jwt = false。入口で自分で確かめる。
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.117.2'
import { cors, json, jsonError } from '../_shared/cors.ts'
import { requireUser } from '../_shared/auth.ts'
import { CLUB_ROLE, clubLogin, familyCall, friendCall, verifyLine, type ClubStore } from '../_shared/clubAuth.ts'

/** LINE から戻ってくる先。LINE のチャネルに登録したものと、1 文字もちがわないこと */
const REDIRECTS = new Set(['https://amuy77.github.io/github.io/club/', 'http://localhost:5173/github.io/club/', 'http://127.0.0.1:5173/github.io/club/', 'http://localhost:4173/github.io/club/', 'http://127.0.0.1:4173/github.io/club/'])
const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null)

function admin(): SupabaseClient | null {
  let key = ''
  try { const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>; key = keys.default ?? Object.values(keys)[0] ?? '' } catch { /* 下の古い名前へ */ }
  key ||= Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  return key ? createClient(Deno.env.get('SUPABASE_URL')!, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null
}

function store(db: SupabaseClient): ClubStore {
  return {
    async findUserIdByLineSub(sub) {
      const { data } = await db.from('club_member_secrets').select('user_id').eq('line_sub', sub).maybeSingle()
      return (data as { user_id: string } | null)?.user_id ?? null
    },
    async firstShopId() {
      const { data } = await db.from('shops').select('id').order('created_at').limit(1).maybeSingle()
      return (data as { id: string } | null)?.id ?? null
    },
    async addTicket(email) { return !(await db.from('club_signup_tickets').upsert({ email }, { onConflict: 'email' })).error },
    async removeTicket(email) { await db.from('club_signup_tickets').delete().eq('email', email) },
    async createUser(email, name) {
      const { error } = await db.auth.admin.createUser({ email, email_confirm: true, role: CLUB_ROLE, user_metadata: { name } })
      if (!error) return 'created'
      return error.code === 'email_exists' || error.status === 422 ? 'exists' : 'failed'
    },
    async setRole(userId) {
      const { data, error } = await db.auth.admin.updateUserById(userId, { role: CLUB_ROLE })
      return error ? null : data.user?.role ?? null
    },
    async loginLink(email) {
      const { data, error } = await db.auth.admin.generateLink({ type: 'magiclink', email })
      const tokenHash = data?.properties?.hashed_token, user = data?.user
      return error || !tokenHash || !user ? null : { userId: user.id, role: user.role ?? '', tokenHash }
    },
    async ensureMember(m) {
      const a = await db.from('club_members').upsert({ user_id: m.userId, shop_id: m.shopId, display_name: m.name }, { onConflict: 'user_id', ignoreDuplicates: true })
      if (a.error) return false
      const b = await db.from('club_member_secrets').upsert({ user_id: m.userId, line_sub: m.sub, qr_secret: m.secret }, { onConflict: 'user_id', ignoreDuplicates: true })
      return !b.error
    },
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) })
  if (req.method !== 'POST') return jsonError(req, 405, 'METHOD_NOT_ALLOWED', 'POST only')
  let body: Record<string, unknown>
  try { body = await req.json() } catch { return jsonError(req, 400, 'BAD_REQUEST', 'JSON が読めません') }
  const db = admin()
  if (!db) return jsonError(req, 503, 'NOT_READY', 'no server key')

  if (body.action === 'line') {
    const channelId = Deno.env.get('LARA_LINE_CHANNEL_ID'), channelSecret = Deno.env.get('LARA_LINE_CHANNEL_SECRET')
    if (!channelId || !channelSecret) return jsonError(req, 503, 'NOT_READY', 'LINE ログインの準備がまだです')
    const code = str(body.code, 600), redirectUri = str(body.redirect_uri, 200), codeVerifier = str(body.code_verifier, 200), nonce = str(body.nonce, 200)
    if (!code || !redirectUri || !codeVerifier || !nonce || !REDIRECTS.has(redirectUri)) return jsonError(req, 400, 'BAD_REQUEST', 'たりないものがあります')
    const line = await verifyLine({ channelId, channelSecret }, { code, redirectUri, codeVerifier, nonce })
    if (!line) return jsonError(req, 401, 'LINE_FAILED', 'LINE で確かめられませんでした')
    const r = await clubLogin(store(db), line, Deno.env.get('LARA_CLUB_EMAIL_DOMAIN') || 'amuy77.github.io')
    if (!r.ok) { console.error('club-auth', r.reason); return jsonError(req, 500, 'FAILED', 'ログインの準備に失敗しました') }
    return json(req, 200, { token_hash: r.tokenHash, is_new: r.isNew })
  }

  if (body.action === 'leave') {
    const user = await requireUser(req)
    if (!user) return jsonError(req, 401, 'UNAUTHORIZED', 'ログインが必要です')
    const { data, error } = await db.auth.admin.getUserById(user.userId)
    // お客さんのアカウントだけ。お店のアカウントは、ここからは消せない
    if (error || data.user?.role !== CLUB_ROLE) return jsonError(req, 403, 'FORBIDDEN', 'このアカウントは退会できません')
    const del = await db.auth.admin.deleteUser(user.userId)
    if (del.error) { console.error('club-auth leave', del.error.message); return jsonError(req, 500, 'FAILED', '退会できませんでした') }
    return json(req, 200, { left: true })
  }

  if (typeof body.action === 'string' && (body.action.startsWith('family_') || body.action.startsWith('friend_'))) {
    const friends = body.action.startsWith('friend_')
    const user = await requireUser(req)
    if (!user) return jsonError(req, 401, 'UNAUTHORIZED', 'ログインが必要です')
    // お客さんだけ（役割は、認証サーバーが持っている値）
    if (user.role !== CLUB_ROLE) return jsonError(req, 403, 'FORBIDDEN', 'お客さんのアカウントで使ってください')
    const call = friends ? friendCall(body, user.userId) : familyCall(body, user.userId)
    if (!call) return jsonError(req, 400, 'BAD_REQUEST', 'たりないものがあります')
    const { data, error } = await db.rpc(call.fn, call.args)
    // 関数がまだ無い = データベースの更新の前
    if (error?.code === 'PGRST202') return jsonError(req, 503, 'NOT_READY', friends ? '友だちの準備がまだです' : '家族のカードの準備がまだです')
    if (error) { console.error('club-auth', body.action, error.code); return jsonError(req, 500, 'FAILED', 'うまくいきませんでした') }
    return json(req, 200, data)
  }

  return jsonError(req, 400, 'BAD_REQUEST', 'unknown action')
})
