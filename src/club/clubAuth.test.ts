import { describe, expect, it } from 'vitest'
import { CLUB_ROLE, STAFF_ROLE, cleanName, clubLogin, familyCall, friendCall, isStaffRole, lineEmail, verifyLine, type ClubStore } from '../../supabase/functions/_shared/clubAuth.ts'

const SUB = 'U0123456789abcdef0123456789abcdef'
const CFG = { channelId: '2001234567', channelSecret: 'shh' }
const INPUT = { code: 'the-code', redirectUri: 'https://amuy77.github.io/github.io/club/', codeVerifier: 'v'.repeat(43), nonce: 'n-1' }

/** にせものの LINE: 呼ばれた中身を残し、決めた答えを返す */
function fakeLine(over: { token?: unknown; tokenStatus?: number; verify?: unknown; verifyStatus?: number } = {}) {
  const calls: { url: string; body: Record<string, string> }[] = []
  const fetchFn = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), body: Object.fromEntries(new URLSearchParams(String(init?.body))) })
    if (String(url).endsWith('/token')) return new Response(JSON.stringify(over.token ?? { id_token: 'the-id-token', access_token: 'a' }), { status: over.tokenStatus ?? 200 })
    return new Response(JSON.stringify(over.verify ?? { iss: 'https://access.line.me', sub: SUB, aud: CFG.channelId, nonce: INPUT.nonce, name: 'みか' }), { status: over.verifyStatus ?? 200 })
  }) as typeof fetch
  return { calls, fetchFn }
}

describe('verifyLine', () => {
  it('trades the code for an ID token with the channel secret, has LINE verify it, and returns who it is', async () => {
    const { calls, fetchFn } = fakeLine()
    expect(await verifyLine(CFG, INPUT, fetchFn)).toEqual({ sub: SUB, name: 'みか' })
    expect(calls[0]).toEqual({ url: 'https://api.line.me/oauth2/v2.1/token', body: { grant_type: 'authorization_code', code: 'the-code', redirect_uri: INPUT.redirectUri, client_id: CFG.channelId, client_secret: 'shh', code_verifier: INPUT.codeVerifier } })
    expect(calls[1]).toEqual({ url: 'https://api.line.me/oauth2/v2.1/verify', body: { id_token: 'the-id-token', client_id: CFG.channelId, nonce: 'n-1' } })
  })
  it('refuses when LINE says no, or the answer is for someone else', async () => {
    expect(await verifyLine(CFG, INPUT, fakeLine({ tokenStatus: 400 }).fetchFn)).toBeNull()
    expect(await verifyLine(CFG, INPUT, fakeLine({ token: { access_token: 'a' } }).fetchFn)).toBeNull()
    expect(await verifyLine(CFG, INPUT, fakeLine({ verifyStatus: 400 }).fetchFn)).toBeNull()
    expect(await verifyLine(CFG, INPUT, fakeLine({ verify: { sub: SUB, aud: 'another-channel', nonce: INPUT.nonce } }).fetchFn)).toBeNull()
    expect(await verifyLine(CFG, INPUT, fakeLine({ verify: { sub: SUB, aud: CFG.channelId, nonce: 'someone-elses' } }).fetchFn)).toBeNull()
    expect(await verifyLine(CFG, INPUT, fakeLine({ verify: { sub: 'x y', aud: CFG.channelId, nonce: INPUT.nonce } }).fetchFn)).toBeNull()
    expect(await verifyLine(CFG, INPUT, (async () => { throw new Error('offline') }) as typeof fetch)).toBeNull()
  })
  it('keeps the name short and clean', () => {
    expect(cleanName('  みか\u0000\n ')).toBe('みか')
    expect(cleanName('あ'.repeat(30))).toBe('あ'.repeat(20))
    expect(cleanName('👩‍🍳'.repeat(30)).length).toBeGreaterThan(0)
    expect(cleanName(undefined)).toBe('')
    expect(lineEmail(SUB, 'example.test')).toBe(`line-${SUB.toLowerCase()}@example.test`)
  })
})

/** にせもののデータベース。やったことを順に残す */
function fakeStore(over: Partial<ClubStore> & { known?: string | null; role?: string; linkUserId?: string } = {}) {
  const log: string[] = []
  let role = over.role ?? CLUB_ROLE
  const store: ClubStore = {
    async findUserIdByLineSub() { return over.known ?? null },
    async firstShopId() { return 'shop-1' },
    async addTicket(email) { log.push(`ticket+ ${email}`); return true },
    async removeTicket(email) { log.push(`ticket- ${email}`) },
    async createUser(email) { log.push(`create ${email}`); return 'created' },
    async setRole() { log.push('setRole'); role = CLUB_ROLE; return role },
    async loginLink() { log.push('link'); return { userId: over.linkUserId ?? 'user-1', role, tokenHash: 'hash-1' } },
    async ensureMember(m) { log.push(`member ${m.userId} ${m.shopId} ${m.name} ${m.sub} ${m.secret.length}`); return true },
    ...over,
  }
  return { store, log }
}
const EMAIL = lineEmail(SUB, 'example.test')

describe('clubLogin', () => {
  it('first time: cuts a ticket, makes the account, the member row, and hands over a one-time token', async () => {
    const { store, log } = fakeStore()
    expect(await clubLogin(store, { sub: SUB, name: 'みか' }, 'example.test')).toEqual({ ok: true, tokenHash: 'hash-1', isNew: true })
    expect(log).toEqual([`ticket+ ${EMAIL}`, `create ${EMAIL}`, 'link', `ticket- ${EMAIL}`, `member user-1 shop-1 みか ${SUB} 64`])
  })
  it('next time: only the token, nothing is created', async () => {
    const { store, log } = fakeStore({ known: 'user-1' })
    expect(await clubLogin(store, { sub: SUB, name: 'みか' }, 'example.test')).toEqual({ ok: true, tokenHash: 'hash-1', isNew: false })
    expect(log).toEqual(['link'])
  })
  it('never hands a token to an account that is not a customer', async () => {
    // 役割を直せたら通す
    const fixed = fakeStore({ role: 'authenticated' })
    expect((await clubLogin(fixed.store, { sub: SUB, name: '' }, 'example.test')).ok).toBe(true)
    expect(fixed.log).toContain('setRole')
    // 直せなければ、合言葉は渡さない（会員の行も作らない）
    const stuck = fakeStore({ role: 'authenticated', setRole: async () => 'authenticated' })
    expect(await clubLogin(stuck.store, { sub: SUB, name: '' }, 'example.test')).toEqual({ ok: false, reason: 'role' })
    expect(stuck.log.some((l) => l.startsWith('member'))).toBe(false)
    const existing = fakeStore({ known: 'user-1', role: 'authenticated', setRole: async () => null })
    expect(await clubLogin(existing.store, { sub: SUB, name: '' }, 'example.test')).toEqual({ ok: false, reason: 'role' })
  })
  it('stops when something does not line up', async () => {
    // 知っている人なのに、合言葉が別のアカウントのものだった
    expect(await clubLogin(fakeStore({ known: 'user-1', linkUserId: 'user-2' }).store, { sub: SUB, name: '' }, 'example.test')).toEqual({ ok: false, reason: 'link' })
    // アカウントが作れなかった: 入場券は片づける
    const noUser = fakeStore({ createUser: async () => 'failed' })
    expect(await clubLogin(noUser.store, { sub: SUB, name: '' }, 'example.test')).toEqual({ ok: false, reason: 'signup' })
    expect(noUser.log).toEqual([`ticket+ ${EMAIL}`, `ticket- ${EMAIL}`])
    expect(await clubLogin(fakeStore({ loginLink: async () => null }).store, { sub: SUB, name: '' }, 'example.test')).toEqual({ ok: false, reason: 'link' })
    expect(await clubLogin(fakeStore({ ensureMember: async () => false }).store, { sub: SUB, name: '' }, 'example.test')).toEqual({ ok: false, reason: 'member' })
    expect(await clubLogin(fakeStore({ firstShopId: async () => null }).store, { sub: SUB, name: '' }, 'example.test')).toEqual({ ok: false, reason: 'no-shop' })
  })
  it('repairs a half-made account (the account exists, the member row does not)', async () => {
    const { store, log } = fakeStore({ createUser: async () => 'exists' })
    expect((await clubLogin(store, { sub: SUB, name: 'みか' }, 'example.test')).ok).toBe(true)
    expect(log.at(-1)).toBe(`member user-1 shop-1 みか ${SUB} 64`)
  })
})

describe('who may use the shop\'s own server functions', () => {
  it('lets shop members in and keeps customers (and anyone it cannot tell) out', () => {
    expect(isStaffRole(STAFF_ROLE)).toBe(true)
    expect(isStaffRole('authenticated')).toBe(true)
    expect(isStaffRole(CLUB_ROLE)).toBe(false)
    expect(isStaffRole('')).toBe(false)
    expect(isStaffRole(undefined)).toBe(false)
    expect(isStaffRole('service_role')).toBe(false)
    expect(isStaffRole('AUTHENTICATED')).toBe(false)
  })
})

describe('familyCall', () => {
  const ME = 'c0000000-0000-4000-8000-000000000001', OTHER = 'c0000000-0000-4000-8000-000000000002'
  it('always acts as the person whose login was checked, never as an id sent by the app', () => {
    expect(familyCall({ action: 'family_code', p_user: OTHER, user_id: OTHER }, ME)).toEqual({ fn: 'club_family_code', args: { p_user: ME } })
    expect(familyCall({ action: 'family_join', code: '012345', p_user: OTHER }, ME)).toEqual({ fn: 'club_family_join', args: { p_user: ME, p_code: '012345' } })
    expect(familyCall({ action: 'family_leave' }, ME)).toEqual({ fn: 'club_family_leave', args: { p_user: ME } })
    expect(familyCall({ action: 'family_leave', who: OTHER }, ME)).toEqual({ fn: 'club_family_leave', args: { p_user: ME, p_who: OTHER } })
  })
  it('turns away anything of another shape', () => {
    for (const code of [undefined, 123456, '12345', '1234567', '12 456', "1' or"]) expect(familyCall({ action: 'family_join', code }, ME)).toBeNull()
    for (const who of [null, '', 'someone', 5]) expect(familyCall({ action: 'family_leave', who }, ME)).toBeNull()
    expect(familyCall({ action: 'family_other' }, ME)).toBeNull()
  })
})

describe('friendCall', () => {
  const ME = 'c0000000-0000-4000-8000-000000000001', OTHER = 'c0000000-0000-4000-8000-000000000002', KID = 'd0000000-0000-4000-8000-000000000001', ROW = 'e0000000-0000-4000-8000-000000000001'
  it('always acts as the person whose login was checked, never as an id sent by the app', () => {
    expect(friendCall({ action: 'friend_code', p_user: OTHER, user_id: OTHER }, ME)).toEqual({ fn: 'club_friend_code', args: { p_user: ME } })
    expect(friendCall({ action: 'friend_code', kid: KID }, ME)).toEqual({ fn: 'club_friend_code', args: { p_user: ME, p_kid: KID } })
    expect(friendCall({ action: 'friend_join', code: '012345', p_user: OTHER }, ME)).toEqual({ fn: 'club_friend_join', args: { p_user: ME, p_code: '012345' } })
    expect(friendCall({ action: 'friend_join', code: '012345', kid: KID }, ME)).toEqual({ fn: 'club_friend_join', args: { p_user: ME, p_code: '012345', p_kid: KID } })
    expect(friendCall({ action: 'friend_remove', id: ROW, p_user: OTHER }, ME)).toEqual({ fn: 'club_friend_remove', args: { p_user: ME, p_id: ROW } })
    expect(friendCall({ action: 'friend_note', id: ROW, words: ['hi', 'ate:0a1b2c3d-0000-4000-8000-00000000000a'], miyazaki: true, p_user: OTHER }, ME)).toEqual({ fn: 'club_friend_note', args: { p_user: ME, p_id: ROW, p_note: { w: ['hi', 'ate:0a1b2c3d-0000-4000-8000-00000000000a'], m: true } } })
    expect(friendCall({ action: 'friend_note', id: ROW, words: ['hi'], miyazaki: false }, ME)).toEqual({ fn: 'club_friend_note', args: { p_user: ME, p_id: ROW, p_note: { w: ['hi'] } } })
    expect(friendCall({ action: 'friend_note_clear', id: ROW, p_note: { w: ['hi'] } }, ME)).toEqual({ fn: 'club_friend_note', args: { p_user: ME, p_id: ROW } })
  })
  it('takes one picture number with a note, or on its own — never a text, never two', () => {
    expect(friendCall({ action: 'friend_note', id: ROW, words: ['hi'], stamp: 'smile' }, ME)!.args.p_note).toEqual({ w: ['hi'], s: 'smile' })
    expect(friendCall({ action: 'friend_note', id: ROW, words: [], stamp: 'banzai', miyazaki: true }, ME)!.args.p_note).toEqual({ w: [], m: true, s: 'banzai' })
    for (const stamp of [null, '', 'にこにこ', 'Smile', 'smile now', 'ate:1', ['smile'], ['smile', 'bow'], 5, 'x'.repeat(25)]) expect(friendCall({ action: 'friend_note', id: ROW, words: ['hi'], stamp }, ME)).toBeNull()
    // 言葉も絵も無い伝言は、受け取らない
    expect(friendCall({ action: 'friend_note', id: ROW, words: [] }, ME)).toBeNull()
    expect(friendCall({ action: 'friend_note', id: ROW, stamp: 'smile' }, ME)).toBeNull()
    expect(friendCall({ action: 'friend_note', id: ROW, words: [], stamp: 'smile', kid: KID }, ME)).toBeNull()
  })
  it('takes word numbers only for a note — never text', () => {
    for (const words of [undefined, null, 'hi', [], ['a', 'b', 'c', 'd'], ['こんにちは'], ['hi there'], ['Hi'], [5], ['hi', null], ['でんわ:090'], ['hi:'], ['x'.repeat(25)]]) expect(friendCall({ action: 'friend_note', id: ROW, words }, ME)).toBeNull()
    expect(friendCall({ action: 'friend_note', id: ROW, words: ['hi'], miyazaki: 'yes' }, ME)).toBeNull()
    expect(friendCall({ action: 'friend_note', id: 'someone', words: ['hi'] }, ME)).toBeNull()
    expect(friendCall({ action: 'friend_note', id: ROW, words: ['hi'], kid: KID }, ME)).toBeNull()
    // 文や、ほかの入れものは、データベースへ渡さない
    expect(friendCall({ action: 'friend_note', id: ROW, words: ['hi'], text: 'でんわして', note: { w: ['hi'], text: 'x' } }, ME)!.args.p_note).toEqual({ w: ['hi'] })
    for (const id of [undefined, null, '', 'someone']) expect(friendCall({ action: 'friend_note_clear', id }, ME)).toBeNull()
  })
  it('turns away anything of another shape', () => {
    for (const code of [undefined, 123456, '12345', '1234567', '12 456', "1' or"]) expect(friendCall({ action: 'friend_join', code }, ME)).toBeNull()
    for (const kid of [null, '', 'someone', 5]) { expect(friendCall({ action: 'friend_code', kid }, ME)).toBeNull(); expect(friendCall({ action: 'friend_join', code: '012345', kid }, ME)).toBeNull() }
    for (const id of [undefined, null, '', 'someone', 5]) expect(friendCall({ action: 'friend_remove', id }, ME)).toBeNull()
    expect(friendCall({ action: 'friend_other' }, ME)).toBeNull()
  })
  it('takes a kind and a day for a sign — never a time or a text — and one friend at a time to show it to', () => {
    expect(friendCall({ action: 'friend_show', id: ROW, on: true, p_user: OTHER }, ME)).toEqual({ fn: 'club_friend_show', args: { p_user: ME, p_id: ROW, p_on: true } })
    expect(friendCall({ action: 'friend_show', id: ROW, on: false }, ME)).toEqual({ fn: 'club_friend_show', args: { p_user: ME, p_id: ROW, p_on: false } })
    for (const b of [{ id: ROW }, { id: ROW, on: 'yes' }, { id: 'all', on: true }, { on: true }, { id: ROW, on: true, kid: KID }]) expect(friendCall({ action: 'friend_show', ...b }, ME)).toBeNull()
    expect(friendCall({ action: 'friend_sign', kind: 'here', on: true, p_user: OTHER, until: '2099-01-01' }, ME)).toEqual({ fn: 'club_friend_sign', args: { p_user: ME, p_kind: 'here', p_on: true } })
    expect(friendCall({ action: 'friend_sign', kind: 'here', on: true, kid: KID }, ME)).toEqual({ fn: 'club_friend_sign', args: { p_user: ME, p_kind: 'here', p_on: true, p_kid: KID } })
    expect(friendCall({ action: 'friend_sign', kind: 'here', on: false }, ME)).toEqual({ fn: 'club_friend_sign', args: { p_user: ME, p_kind: 'here', p_on: false } })
    expect(friendCall({ action: 'friend_sign', kind: 'coming', on: true, day: '2027-04-10', time: '15:00', text: 'まってるね' }, ME)).toEqual({ fn: 'club_friend_sign', args: { p_user: ME, p_kind: 'coming', p_on: true, p_day: '2027-04-10' } })
    expect(friendCall({ action: 'friend_sign', kind: 'coming', on: false, kid: KID }, ME)).toEqual({ fn: 'club_friend_sign', args: { p_user: ME, p_kind: 'coming', p_on: false, p_kid: KID } })
    for (const day of [undefined, null, '', '2027-4-10', '2027-04-10T15:00', '2027-02-30', '2027-13-01', '4/10', 20270410, "2027-04-10' or"]) expect(friendCall({ action: 'friend_sign', kind: 'coming', on: true, day }, ME)).toBeNull()
    for (const b of [{ kind: 'here', on: true, day: '2027-04-10' }, { kind: 'coming', on: false, day: '2027-04-10' }, { kind: 'leaving', on: true }, { kind: 'here' }, { kind: 'here', on: 1 }, { on: true }, { kind: 'here', on: true, kid: 'someone' }]) expect(friendCall({ action: 'friend_sign', ...b }, ME)).toBeNull()
    expect(friendCall({ action: 'friend_list' }, ME)).toBeNull()
    expect(friendCall({ action: 'family_code' }, ME)).toBeNull()
  })
})
