// @vitest-environment happy-dom
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, useMutation, useQuery, type UseQueryResult } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// 本物の supabase-js を、にせの通信と早送りの時計で動かす。電波が弱いときのログアウトは、ライブラリが何十秒もあとで動くので、頭の中だけでは確かめられない
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const KEY = 'sb-abcref-auth-token', CACHE = 'lara.query-cache'

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
/** who のログイン。鍵は inSec 秒あとに切れる */
/** サーバーの時計と、端末の時計のずれ（秒）。端末が 2 時間進んでいるなら -7200 */
let skew = 0
const login = (who: string, inSec = 3600, n = 1) => {
  const exp = Math.floor(Date.now() / 1000) + skew + inSec
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: who, exp, n })}.c2ln`, refresh_token: `rt-${who}-${n}`, expires_in: inSec, expires_at: exp, token_type: 'bearer', user: { id: who, email: who, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' } }
}
const keep = (who: string, inSec?: number) => localStorage.setItem(KEY, JSON.stringify(login(who, inSec)))
const kept = () => (JSON.parse(localStorage.getItem(KEY) ?? 'null') as { user: { id: string } } | null)?.user.id ?? null
const asWho = (auth: string | null) => { const t = (auth ?? '').replace('Bearer ', ''); return t.startsWith('sb_') || !t ? 'guest' : (JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { sub: string }).sub }

/** にせの通信。page: 開きなおすと変わる（前のページの通信は、返ってこない） */
const net = { online: true, logoutMs: 0, saveMs: 0, broken: false, page: 0, log: [] as string[] }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const answer = (b: unknown) => new Response(JSON.stringify(b), { headers: { 'content-type': 'application/json' } })
const server = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const u = input instanceof Request ? input.url : String(input), who = asWho(new Headers(init?.headers).get('authorization')), page = net.page
  const body = () => JSON.parse(String(init?.body)) as Record<string, string>
  if (!net.online) throw new TypeError('Failed to fetch')
  if (u.includes('grant_type=refresh_token')) net.log.push('refresh')
  if (u.includes('grant_type=refresh_token')) return answer(login(body().refresh_token.split('-')[1], 3600, 2))
  if (u.includes('grant_type=password')) return answer(login(body().email))
  if (u.includes('/logout')) { net.log.push(`logout ${who}`); if (net.logoutMs) await wait(net.logoutMs); if (page !== net.page) await new Promise(() => {}); return new Response(null, { status: 204 }) }
  if (u.includes('/rest/v1/') && init?.method === 'POST') { net.log.push(`save ${who}`); await wait(net.saveMs); return answer({}) }
  if (u.includes('/rest/v1/') && net.broken) { net.log.push(`read ${who}`); return new Response('{"message":"x"}', { status: 500 }) }
  if (u.includes('/rest/v1/')) { net.log.push(`read ${who}`); return answer(who === 'guest' ? [] : [`${who}のレシピ`]) }
  return answer({})
}
const go = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

/** お店のアプリを開く（src/main.tsx と同じ組み立て） */
async function open() {
  vi.resetModules()
  const { AuthProvider, useAuth } = await import('./AuthProvider'), { getSupabase, storedSession } = await import('@/lib/supabase/client'), { ownedPersister } = await import('@/lib/queryCache')
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, gcTime: 7 * 86_400_000 } } })
  let storage: Storage | null = null
  try { storage = window.localStorage } catch { /* 使えない端末 */ }
  const persister = ownedPersister(createSyncStoragePersister({ storage, key: CACHE, throttleTime: 2000 }), () => storedSession()?.user.id ?? '')
  const seen: { auth: ReturnType<typeof useAuth>; list: UseQueryResult<unknown[]> | null; save: (() => Promise<unknown>) | null } = { auth: undefined as never, list: null, save: null }
  const List = () => {
    seen.list = useQuery({ queryKey: ['recipes'], queryFn: async () => { const { data, error } = await getSupabase().from('recipes').select('*'); if (error) throw error; return data as unknown[] } })
    seen.save = useMutation({ mutationFn: async () => { await getSupabase().from('recipes').insert({ title: 'x' }) } }).mutateAsync
    return null
  }
  const App = () => { seen.auth = useAuth(); if (!seen.auth.session) seen.list = null; return seen.auth.session && !seen.auth.loading ? h(List) : null }
  const root = createRoot(document.createElement('div'))
  await act(async () => { root.render(h(PersistQueryClientProvider, { client: qc, persistOptions: { persister, maxAge: 7 * 86_400_000, buster: 'v1' }, children: h(AuthProvider, null, h(App)) })) })
  /** 画面を閉じる・開きなおす: 動いていたものは、そこで終わる */
  const close = async () => { await act(async () => root.unmount()); vi.clearAllTimers(); net.page++ }
  return { qc, seen, close, user: () => seen.auth.user?.id ?? null, list: () => seen.list?.data, signIn: (who: string) => act(async () => { expect(await seen.auth.signIn(who, 'x')).toBeNull() }) }
}

const reload = vi.fn()
describe('電波が弱いときの、ログインとログアウト', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'] })
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abcref.supabase.co'); vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_x')
    vi.stubGlobal('fetch', server)
    vi.spyOn(window.location, 'reload').mockImplementation(reload)
    localStorage.clear(); sessionStorage.clear(); reload.mockClear(); skew = 0
    Object.assign(net, { online: true, logoutMs: 0, saveMs: 0, broken: false, log: [] })
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('ふつうのログアウト: 残した中身も LaRa との会話も消して、1 回だけ開きなおす', async () => {
    keep('A'); sessionStorage.setItem('lara.talk.recent', 'Aとの会話')
    const t = await open(); await go(3000)
    expect(t.list()).toEqual(['Aのレシピ'])
    expect(localStorage.getItem(CACHE)).toContain('Aのレシピ')
    await act(async () => { await t.seen.auth.signOut() })
    expect([t.user(), kept(), sessionStorage.length]).toEqual([null, null, 0])
    // 端末への書き出しは 2 秒おき。待たずに消えている（すぐ閉じて、ちがう人が開いても見えない）
    expect(localStorage.getItem(CACHE) ?? '').not.toContain('Aのレシピ')
    // 開きなおすと、前の人のやりかけ（写真を送ってから保存、など）もそこで終わる。次の人のものにならない
    await go(10_000)
    expect(reload.mock.calls.length).toBe(1)
    await t.close()
  })
  it('保存の途中でログアウトしたら、保存が終わるのを少し待つ。終わらなければ、待ちつづけない', async () => {
    keep('A'); net.saveMs = 1500
    const t = await open(); await go(500)
    void t.seen.save!(); void t.seen.auth.signOut(); await go(1000)
    expect(net.log).not.toContain('logout A')
    await go(1000)
    expect([net.log.at(-1), reload.mock.calls.length]).toEqual(['logout A', 1])
    await t.close()
    keep('A'); net.saveMs = 60_000; reload.mockClear()
    const slow = await open(); await go(500)
    void slow.seen.save!(); void slow.seen.auth.signOut(); await go(4000)
    expect([slow.user(), reload.mock.calls.length]).toEqual([null, 1])
    await slow.close()
  })
  it('ログアウトの返事が遅いとき: 6 秒で開きなおす。すぐあとにログインした人は、ログアウトされない', async () => {
    keep('A'); net.logoutMs = 12_000
    const a = await open(); await go(500)
    void a.seen.auth.signOut(); await go(6100)
    expect([a.user(), kept(), reload.mock.calls.length]).toEqual([null, null, 1])
    await a.close()
    const b = await open(); await b.signIn('B'); await go(60_000)
    expect([b.user(), kept(), b.list()]).toEqual(['B', 'B', ['Bのレシピ']])
    expect(net.log.filter((l) => l.startsWith('logout'))).toEqual(['logout A'])
    await b.close()
  })
  it('鍵が切れていて圏外でも、ログアウトできる。電波が戻って、つぎの人がログインできる', async () => {
    keep('A', -3600); net.online = false
    const a = await open(); await go(2000)
    expect(a.user()).toBe('A')
    void a.seen.auth.signOut(); await go(6100)
    expect([a.user(), kept(), reload.mock.calls.length]).toEqual([null, null, 1])
    await a.close(); net.online = true
    const b = await open(); await b.signIn('B'); await go(60_000)
    expect([b.user(), kept()]).toEqual(['B', 'B'])
    expect(net.log.filter((l) => l.startsWith('logout'))).toEqual([])
    await b.close()
  })
  it('端末に何も残せないときも、圏外でログアウトできる（開きなおすと、ログインは残っていない）', async () => {
    const deny = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new DOMException('denied', 'SecurityError') })
    const t = await open(); await go(100); await t.signIn('A'); await go(100)
    expect(t.user()).toBe('A')
    net.online = false; await go(2 * 3600_000)
    void t.seen.auth.signOut(); await go(6100)
    expect([t.user(), reload.mock.calls.length]).toEqual([null, 1])
    await t.close(); deny.mockRestore()
  })
  it('圏外で開いて、電波が戻ったら: すぐ鍵を新しくして、読めなかったものを読みなおす', async () => {
    keep('A', -3600); net.online = false
    const t = await open(); await go(45_000)   // ライブラリが、ためすのをあきらめたあと
    expect(t.user()).toBe('A')
    expect(t.seen.list?.isError).toBe(true)
    net.online = true; await act(async () => { window.dispatchEvent(new Event('online')) }); await go(3000)
    expect(t.list()).toEqual(['Aのレシピ'])
    expect(net.log).not.toContain('read guest')
    await t.close()
  })
  it('電波が戻ったと知らされないときも、鍵が新しくなったら、読めなかったものを読みなおす', async () => {
    keep('A', -3600); net.online = false
    const t = await open(); await go(45_000)
    net.online = true; await go(95_000)
    expect(t.list()).toEqual(['Aのレシピ'])
    await t.close()
  })
  it('ほかのタブでログアウトしたら、こちらもログアウトして、中身を消す', async () => {
    keep('A')
    const t = await open(); await go(3000)
    localStorage.removeItem(KEY)
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: null })) })
    expect(t.user()).toBeNull()
    expect(localStorage.getItem(CACHE) ?? '').not.toContain('Aのレシピ')
    await t.close()
  })
  it('ログアウトを待っているあいだに、ほかのタブが先にログアウトしたら、すぐ開きなおす（遅い返事を残さない）', async () => {
    keep('A'); net.logoutMs = 12_000
    const t = await open(); await go(500)
    void t.seen.auth.signOut(); await go(2000)
    localStorage.removeItem(KEY)
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: null })) })
    expect([t.user(), reload.mock.calls.length]).toEqual([null, 1])
    await go(20_000)
    expect(reload.mock.calls.length).toBe(1)
    await t.close()
  })
  it('時計が進みすぎた端末で読めないものがあっても、読みなおしがぐるぐる回らない', async () => {
    // 端末の時計が 2 時間先: 届いた鍵が、いつも「もう切れている」に見えて、読むたびに新しくなる
    skew = -7200; keep('A')
    const t = await open(); await go(5000)
    expect(t.list()).toEqual(['Aのレシピ'])
    net.broken = true; void t.qc.invalidateQueries(); await go(5000)   // 前に読んだものがあって、読みなおしだけ失敗している
    net.log = []; await go(60_000)
    expect(net.log.filter((l) => l.startsWith('read')).length).toBeGreaterThan(0)
    expect(net.log.length).toBeLessThan(20)
    await t.close()
  })
  it('前の人の中身が端末に残っていても、ちがう人には出さない', async () => {
    keep('A')
    const a = await open(); await go(3000); await a.close()
    const disk = localStorage.getItem(CACHE)!
    expect(disk).toContain('Aのレシピ')
    // 同じ人なら、圏外でも前に読んだものが出る
    net.online = false
    const again = await open(); expect(again.list()).toEqual(['Aのレシピ']); await again.close()
    localStorage.setItem(CACHE, disk); keep('B')
    const b = await open(); await go(100)
    expect(b.user()).toBe('B')
    expect(b.list()).toBeUndefined()
    expect(localStorage.getItem(CACHE) ?? '').not.toContain('Aのレシピ')
    await b.close()
  })
})
