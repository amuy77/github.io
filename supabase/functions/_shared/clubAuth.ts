// LaRa Club の入口の中身（LINE に確かめる → 会員を用意する → ログイン用の合言葉を出す）。
// 通信とデータベースは引数でもらう（テストしやすいように。Edge Function club-auth が本物を渡す）

/** お客さんのデータベース上の役割。お店の表には、この役割への許可が 1 つも無い */
export const CLUB_ROLE = 'club_member'
/** お店のメンバーのデータベース上の役割（メールとパスワードでログインした人） */
export const STAFF_ROLE = 'authenticated'
/**
 * お店側の受け口（LaRa に聞く・リンクの読み取り・お知らせ）を使ってよい人か。
 * お客さんも「ログインした人」なので、ログインしているだけでは通さない。役割がお店のメンバーのときだけ通す（分からないときも通さない）
 */
export const isStaffRole = (role: unknown): boolean => role === STAFF_ROLE
/** LINE の利用者をアカウントにするときの、形だけのメールアドレス（メールは送らない・届かない） */
export const lineEmail = (sub: string, domain: string): string => `line-${sub.toLowerCase()}@${domain}`
/** LINE の表示名を、会員の呼び名に（20 文字まで・制御文字なし） */
export function cleanName(name: unknown): string {
  // eslint-disable-next-line no-control-regex
  const s = typeof name === 'string' ? name.replace(/[\u0000-\u001f\u007f]/g, '').trim() : ''
  return Array.from(s).slice(0, 20).join('')
}
export function newSecret(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')
}

export interface LineConfig { channelId: string; channelSecret: string }
export interface LineInput { code: string; redirectUri: string; codeVerifier: string; nonce: string }
export type LineUser = { sub: string; name: string }

const form = (o: Record<string, string>) => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString(), signal: AbortSignal.timeout(10_000) })

/**
 * LINE ログインの帰りの code を、本人の id に替える。
 * 1) code をトークンに替える（お店のチャネルの秘密が要る = このサーバーだけができる）
 * 2) ID トークンを LINE に確かめてもらう（署名・宛先・期限・nonce）。合っていれば、その人の id（sub）と表示名が返る
 */
export async function verifyLine(cfg: LineConfig, input: LineInput, fetchFn: typeof fetch = fetch): Promise<LineUser | null> {
  try {
    const tokenRes = await fetchFn('https://api.line.me/oauth2/v2.1/token', form({ grant_type: 'authorization_code', code: input.code, redirect_uri: input.redirectUri, client_id: cfg.channelId, client_secret: cfg.channelSecret, code_verifier: input.codeVerifier }))
    if (!tokenRes.ok) return null
    const idToken = ((await tokenRes.json()) as { id_token?: unknown }).id_token
    if (typeof idToken !== 'string' || !idToken) return null
    const verifyRes = await fetchFn('https://api.line.me/oauth2/v2.1/verify', form({ id_token: idToken, client_id: cfg.channelId, nonce: input.nonce }))
    if (!verifyRes.ok) return null
    const v = (await verifyRes.json()) as { sub?: unknown; aud?: unknown; nonce?: unknown; name?: unknown }
    if (typeof v.sub !== 'string' || !/^[A-Za-z0-9_-]{10,64}$/.test(v.sub)) return null
    // LINE が確かめたあとでも、宛先と nonce はこちらでももう一度見る
    if (v.aud !== cfg.channelId || v.nonce !== input.nonce) return null
    return { sub: v.sub, name: cleanName(v.name) }
  } catch { return null }
}

/** データベースとアカウントの操作（Edge Function が、サーバーの鍵を持ったクライアントで実装する） */
export interface ClubStore {
  findUserIdByLineSub(sub: string): Promise<string | null>
  firstShopId(): Promise<string | null>
  addTicket(email: string): Promise<boolean>
  removeTicket(email: string): Promise<void>
  /** 役割 club_member でアカウントを作る。もう在れば 'exists' */
  createUser(email: string, name: string): Promise<'created' | 'exists' | 'failed'>
  /** その人の役割を club_member にして、いまの役割を返す */
  setRole(userId: string): Promise<string | null>
  /** 1 回きりのログイン用の合言葉を作る。その人の id と、いまの役割も返す */
  loginLink(email: string): Promise<{ userId: string; role: string; tokenHash: string } | null>
  ensureMember(m: { userId: string; shopId: string; name: string; sub: string; secret: string }): Promise<boolean>
}
export type ClubLoginResult = { ok: true; tokenHash: string; isNew: boolean } | { ok: false; reason: 'no-shop' | 'signup' | 'link' | 'role' | 'member' }

/**
 * LINE で確かめた人を、LaRa Club の会員としてログインさせる準備。
 * はじめての人: 入場券を切る → アカウント（役割 club_member）→ 会員とひみつの行。2 回目から: 合言葉を出すだけ。
 * 合言葉を返すのは、相手の役割が club_member だと確かめられたときだけ（お店のアカウントには、この道からは絶対に入れない）
 */
export async function clubLogin(store: ClubStore, line: LineUser, domain: string): Promise<ClubLoginResult> {
  const email = lineEmail(line.sub, domain)
  const known = await store.findUserIdByLineSub(line.sub)
  let shopId: string | null = null
  if (!known) {
    shopId = await store.firstShopId()
    if (!shopId) return { ok: false, reason: 'no-shop' }
    if (!(await store.addTicket(email))) return { ok: false, reason: 'signup' }
    if ((await store.createUser(email, line.name)) === 'failed') { await store.removeTicket(email); return { ok: false, reason: 'signup' } }
  }
  const link = await store.loginLink(email)
  if (!known) await store.removeTicket(email)
  if (!link) return { ok: false, reason: 'link' }
  if (known && link.userId !== known) return { ok: false, reason: 'link' }
  if (link.role !== CLUB_ROLE && (await store.setRole(link.userId)) !== CLUB_ROLE) return { ok: false, reason: 'role' }
  if (!known && !(await store.ensureMember({ userId: link.userId, shopId: shopId!, name: line.name, sub: line.sub, secret: newSecret() }))) return { ok: false, reason: 'member' }
  return { ok: true, tokenHash: link.tokenHash, isNew: !known }
}

/**
 * 家族で 1 枚のカード: アプリから届いた頼みごとを、データベースの関数に渡す形にする。形がちがうものは null。
 * だれが頼んだか（userId）は、受け口がログインの証明で確かめたもの。アプリから届いた id は使わない（はずす相手 who だけは、データベースが「同じ家族か」を確かめる）
 */
export function familyCall(body: Record<string, unknown>, userId: string): { fn: string; args: Record<string, string> } | null {
  const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)
  switch (body.action) {
    case 'family_code': return { fn: 'club_family_code', args: { p_user: userId } }
    case 'family_join': return typeof body.code === 'string' && /^[0-9]{6}$/.test(body.code) ? { fn: 'club_family_join', args: { p_user: userId, p_code: body.code } } : null
    case 'family_leave': return body.who === undefined ? { fn: 'club_family_leave', args: { p_user: userId } } : uuid(body.who) ? { fn: 'club_family_leave', args: { p_user: userId, p_who: body.who } } : null
    default: return null
  }
}

/** 本当にある日にち（年-月-日）か。2 月 30 日のような日は、通さない */
function realDay(v: unknown): v is string {
  if (typeof v !== 'string') return false
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]
}

/** 伝言の言葉 1 つ: 言葉の番号。〇〇 に入るもの（メニューや魚の番号）があれば、: のあとに */
const FRIEND_WORD = /^[a-z0-9_]{1,24}(:[a-z0-9_-]{1,40})?$/
/** 絵のスタンプの番号 */
const FRIEND_STAMP = /^[a-z0-9_]{1,24}$/

/**
 * お店でできた友だち: アプリから届いた頼みごとを、データベースの関数に渡す形にする。形がちがうものは null。
 * だれが頼んだか（userId）は、受け口がログインの証明で確かめたもの。アプリから届いた id は使わない
 * （スマホのない子 kid と、やめるつながり id だけは、データベースが「自分の家族の分か」を確かめる）
 * 伝言（friend_note）は、言葉の番号（3 個まで）と、絵の番号（1 つまで）だけ。どちらも無いものと、文は受け取らない。形は、データベースももう一度確かめる
 * 「今いるよ」「行くよ」（friend_sign）は、種類と、行く日（年-月-日）だけ。時間も、文も受け取らない。見せる相手（friend_show）は、1 人ずつ
 */
export function friendCall(body: Record<string, unknown>, userId: string): { fn: string; args: Record<string, unknown> } | null {
  const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)
  // 子どもの分なら kid。無ければ本人の分。形がちがえば、頼みごとごと断る
  if (body.kid !== undefined && !uuid(body.kid)) return null
  const kid: Record<string, string> = uuid(body.kid) ? { p_kid: body.kid } : {}
  switch (body.action) {
    case 'friend_code': return { fn: 'club_friend_code', args: { p_user: userId, ...kid } }
    case 'friend_join': return typeof body.code === 'string' && /^[0-9]{6}$/.test(body.code) ? { fn: 'club_friend_join', args: { p_user: userId, p_code: body.code, ...kid } } : null
    case 'friend_remove': return body.kid === undefined && uuid(body.id) ? { fn: 'club_friend_remove', args: { p_user: userId, p_id: body.id } } : null
    case 'friend_note': {
      const w = body.words
      if (body.kid !== undefined || !uuid(body.id) || !Array.isArray(w) || w.length > 3) return null
      if (!w.every((x): x is string => typeof x === 'string' && FRIEND_WORD.test(x))) return null
      if (body.miyazaki !== undefined && typeof body.miyazaki !== 'boolean') return null
      const stamp = body.stamp
      if (stamp !== undefined && !(typeof stamp === 'string' && FRIEND_STAMP.test(stamp))) return null
      if (w.length === 0 && stamp === undefined) return null
      return { fn: 'club_friend_note', args: { p_user: userId, p_id: body.id, p_note: { w: [...w], ...(body.miyazaki ? { m: true } : {}), ...(stamp === undefined ? {} : { s: stamp }) } } }
    }
    // 残した伝言を、取り消す
    case 'friend_note_clear': return body.kid === undefined && uuid(body.id) ? { fn: 'club_friend_note', args: { p_user: userId, p_id: body.id } } : null
    case 'friend_show': return body.kid === undefined && uuid(body.id) && typeof body.on === 'boolean' ? { fn: 'club_friend_show', args: { p_user: userId, p_id: body.id, p_on: body.on } } : null
    case 'friend_sign': {
      if ((body.kind !== 'here' && body.kind !== 'coming') || typeof body.on !== 'boolean') return null
      const args = { p_user: userId, p_kind: body.kind, p_on: body.on, ...kid }
      // 行く日がいるのは、「行くよ」を出すときだけ。ほかのときに日にちが付いていたら、断る
      if (!(body.on && body.kind === 'coming')) return body.day === undefined ? { fn: 'club_friend_sign', args } : null
      return realDay(body.day) ? { fn: 'club_friend_sign', args: { ...args, p_day: body.day } } : null
    }
    default: return null
  }
}
