import { test, expect, type Page } from '@playwright/test'
import { createHmac } from 'node:crypto'
import jsQR from 'jsqr'

// LaRa Club（お客さん用アプリ・/github.io/club/）のスモーク。
// 前提: `npm run build && npm run build:club` を、VITE_SUPABASE_URL=https://lara-smoke.supabase.co と VITE_LINE_CHANNEL_ID=1234567890 を付けて済ませてある。
// Supabase も LINE も、テストの中で作りものに差し替える（外には出ない）
const REF = 'lara-smoke'
const CLUB = 'club/'
const USER_ID = '22222222-2222-4222-8222-222222222222'
const SECRET = 'a1b2c3d4'.repeat(8)

function fakeJwt(payload: object) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.c2lnbmF0dXJl`
}
/** お客さんのログイン（データベースでは club_member という別の役割） */
function session() {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30
  const user = { id: USER_ID, aud: 'authenticated', role: 'club_member', email: 'line-u0123@amuy77.github.io', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: new Date().toISOString() }
  return { access_token: fakeJwt({ sub: USER_ID, email: user.email, role: 'club_member', aud: 'authenticated', exp }), refresh_token: 'refresh', expires_at: exp, expires_in: 60 * 60 * 24 * 30, token_type: 'bearer', user }
}
const jstDay = (offsetDays = 0) => new Date(Date.now() + 9 * 3600_000 - offsetDays * 86_400_000).toISOString().slice(0, 10)

/** 会員証の 6 けた（RFC 6238・HMAC-SHA-256）を、アプリとは別の書き方で計算する */
function totp(secretHex: string, step: number) {
  const msg = Buffer.alloc(8)
  msg.writeBigUInt64BE(BigInt(step))
  const d = createHmac('sha256', Buffer.from(secretHex, 'hex')).update(msg).digest()
  return String((d.readUInt32BE(d[31] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

/** 画面の QR（SVG）を、お店側のアプリが使う読み取り（jsQR）で読む */
async function readQr(page: Page): Promise<string | null> {
  const svg = page.getByRole('img', { name: '会員証の QR コード' })
  const [viewBox, d] = await Promise.all([svg.getAttribute('viewBox'), svg.locator('path').getAttribute('d')])
  const n = Number(viewBox!.split(' ')[2]), px = 4, side = n * px
  const data = new Uint8ClampedArray(side * side * 4).fill(255)
  for (const m of d!.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    const c = Number(m[1]), r = Number(m[2])
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { const i = ((r * px + y) * side + c * px + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0 }
  }
  return jsQR(data, side, side)?.data ?? null
}

interface ClubDb {
  member: { user_id: string; shop_id: string; member_no: number; display_name: string; created_at: string; updated_at: string } | null
  /** スタンプを押した日（YYYY-MM-DD） */
  days: string[]
  /** 受け口（club-auth）に届いたもの */
  fn: { body: Record<string, unknown>; auth: string }[]
  renames: unknown[]
  logouts: number
  /** 会員の 3 つの表のほかに読もうとした先（あってはいけない） */
  strays: string[]
  /** このログインの証明（アクセストークン） */
  token: string
}

async function stubClub(page: Page, opts: { loggedIn?: boolean; days?: string[]; name?: string } = {}): Promise<ClubDb> {
  const s = session()
  const now = new Date().toISOString()
  const db: ClubDb = {
    member: { user_id: USER_ID, shop_id: '33333333-3333-4333-8333-333333333333', member_no: 1001, display_name: opts.name ?? 'はな', created_at: now, updated_at: now },
    days: opts.days ?? [], fn: [], renames: [], logouts: 0, strays: [], token: s.access_token,
  }
  if (opts.loggedIn !== false) await page.addInitScript(([value]) => { if (!sessionStorage.getItem('club.smoke.out')) localStorage.setItem('lara-club-auth', value) }, [JSON.stringify(s)])
  const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
  await page.route(`https://${REF}.supabase.co/**`, async (route) => {
    const req = route.request()
    const p = new URL(req.url()).pathname
    if (p.startsWith('/auth/v1/logout')) { db.logouts++; return route.fulfill({ status: 204, body: '' }) }
    if (p.startsWith('/auth/v1/verify') || p.startsWith('/auth/v1/token')) return route.fulfill(json(s))
    if (p.startsWith('/auth/v1/user')) return route.fulfill(json(s.user))
    if (p.endsWith('/functions/v1/club-auth')) {
      const body = req.postDataJSON() as Record<string, unknown>
      db.fn.push({ body, auth: req.headers()['authorization'] ?? '' })
      if (body.action === 'leave') { db.member = null; db.days = []; return route.fulfill(json({ ok: true })) }
      return route.fulfill(body.code === 'line-code-1' ? json({ token_hash: 'hash-1', is_new: true }) : json({ error: 'line' }, 401))
    }
    const single = (req.headers()['accept'] ?? '').includes('object')
    if (p.endsWith('/rest/v1/club_members')) {
      if (req.method() === 'PATCH') {
        const patch = req.postDataJSON() as { display_name?: string }
        db.renames.push(patch)
        if (db.member) db.member = { ...db.member, ...patch }
      }
      return route.fulfill(json(single ? db.member : db.member ? [db.member] : []))
    }
    if (p.endsWith('/rest/v1/club_member_secrets')) return route.fulfill(json(db.member ? [{ qr_secret: SECRET }] : []))
    if (p.endsWith('/rest/v1/club_visits')) return route.fulfill(json([...db.days].sort().reverse().map((day, i) => ({ id: `v-${day}-${i}`, day, created_at: `${day}T03:00:00Z` }))))
    // お客さんの役割では、ほかの表は読めない（本番と同じ返事）。そもそも読もうとしないこと
    db.strays.push(`${req.method()} ${p}`)
    return route.fulfill(json({ code: '42501', message: 'permission denied' }, 403))
  })
  return db
}

/** LINE のログイン画面（作りもの）。行き先の URL を見るだけ */
async function stubLine(page: Page) {
  await page.route('https://access.line.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>LINE</title><p>LINE のログイン画面（作りもの）</p>' }))
}

test('club: the welcome screen says what the card is and what LINE login takes, as its own installable app', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { loggedIn: false })
  await page.goto(CLUB)
  await expect(page).toHaveTitle('LaRa Club')
  await expect(page.getByRole('heading', { name: 'LaRa Club' })).toBeVisible()
  await expect(page.getByTestId('club-says')).toHaveText('いらっしゃい。ここは LaRa の会員証だよ。')
  await expect(page.getByText('スタンプは 1 日 1 個')).toBeVisible()
  await expect(page.getByRole('button', { name: 'LINE でログイン' })).toBeVisible()
  await expect(page.getByTestId('club-consent')).toContainText('メールアドレスやトークは見ないよ')
  await expect(page.getByTestId('club-consent')).toContainText('いつでも退会できて')
  // お店側とは別のアプリとして入る（名前・アイコン・サービスワーカーの持ち場）
  expect(await page.locator('link[rel="manifest"]').getAttribute('href')).toBe('/github.io/club/manifest.webmanifest')
  expect(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')).toBe('/github.io/club/icons/club-apple-touch-icon-180.png')
  const manifest = await (await page.request.get('club/manifest.webmanifest')).json() as { name: string; scope: string; start_url: string; icons: { src: string }[] }
  expect(manifest).toMatchObject({ name: 'LaRa Club', scope: '/github.io/club/', start_url: '/github.io/club/' })
  expect(manifest.icons.map((i) => i.src)).toEqual(['icons/club-192.png', 'icons/club-512.png', 'icons/club-maskable-512.png'])
  expect(await page.evaluate(async () => new URL((await navigator.serviceWorker.ready).scope).pathname)).toBe('/github.io/club/')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-welcome.png`, fullPage: true })
  // ログイン前は、データベースに何も聞かない
  expect(db.strays).toEqual([])
  expect(db.fn).toEqual([])
  expect(errors, errors.join('\n')).toEqual([])
})

test('club: logging in with LINE lands on a member card the shop can read', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { loggedIn: false })
  await stubLine(page)
  await page.goto(CLUB)
  await page.getByRole('button', { name: 'LINE でログイン' }).click()
  await page.waitForURL(/access\.line\.me/)
  const line = new URL(page.url())
  const q = Object.fromEntries(line.searchParams)
  expect(line.origin + line.pathname).toBe('https://access.line.me/oauth2/v2.1/authorize')
  expect(q).toMatchObject({ response_type: 'code', client_id: '1234567890', redirect_uri: 'http://127.0.0.1:4173/github.io/club/', scope: 'profile openid', code_challenge_method: 'S256' })
  expect(q.state.length).toBeGreaterThanOrEqual(43)
  expect(q.nonce.length).toBeGreaterThanOrEqual(43)
  expect(q.code_challenge).toMatch(/^[A-Za-z0-9_-]{43}$/)

  // LINE から戻ってくる
  await page.goto(`${CLUB}?code=line-code-1&state=${q.state}`)
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  await expect(page.getByTestId('club-no')).toHaveText('No. 1001')
  // 受け口には、LINE が出した code と、始めたときの控え（PKCE・nonce）を渡す。チャネルの秘密は端末に無い
  expect(db.fn).toHaveLength(1)
  expect(db.fn[0].body).toEqual({ action: 'line', code: 'line-code-1', redirect_uri: 'http://127.0.0.1:4173/github.io/club/', code_verifier: expect.stringMatching(/^[A-Za-z0-9_-]{64}$/), nonce: q.nonce })
  // PKCE: LINE に見せた challenge は、受け口に渡す verifier の SHA-256
  const { createHash } = await import('node:crypto')
  expect(createHash('sha256').update(db.fn[0].body.code_verifier as string).digest('base64url')).toBe(q.code_challenge)
  // 1 回きりの code は URL に残さない
  await expect(page).toHaveURL(/\/github\.io\/club\/#\/$/)
  expect(await page.evaluate(() => localStorage.getItem('lara-club.line-login'))).toBeNull()
  // お店側のログインの置き場所には触らない
  expect(await page.evaluate((k) => [localStorage.getItem('lara-club-auth') !== null, localStorage.getItem(k)], `sb-${REF}-auth-token`)).toEqual([true, null])

  // 会員証: 画面の数字は、合言葉のもとから作った「いまの 6 けた」。QR にも同じものが入っている
  const shown = (await page.getByTestId('club-code').innerText()).replace(/\s/g, '')
  expect(shown).toMatch(/^1001-\d{6}$/)
  const step = Math.floor(Date.now() / 30_000)
  expect([step - 1, step, step + 1].map((s) => `1001-${totp(SECRET, s)}`)).toContain(shown)
  const qr = await readQr(page)
  expect(qr).toMatch(/^LARACLUB:1001:\d{6}$/)
  expect([step - 1, step, step + 1].map((s) => `LARACLUB:1001:${totp(SECRET, s)}`)).toContain(qr)
  await expect(page.getByTestId('club-total')).toHaveText('0 個')
  await expect(page.getByTestId('club-line')).toHaveText('お店でこの会員証を見せてね。スタンプを押すよ。')
  await expect(page.getByTestId('club-stamps').locator('li[data-on="true"]')).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-card-new.png`, fullPage: true })
  expect(db.strays).toEqual([])
  expect(errors, errors.join('\n')).toEqual([])
})

test('club: stopping at LINE, or a reply that is not ours, never logs in', async ({ page }) => {
  const db = await stubClub(page, { loggedIn: false })
  // LINE の画面で「キャンセル」
  await page.goto(`${CLUB}?error=access_denied&error_description=cancel&state=x`)
  await expect(page.getByTestId('club-says')).toHaveText('ログインをやめたんだね。また、いつでもどうぞ。')
  await expect(page.getByRole('button', { name: 'LINE でログイン' })).toBeVisible()
  await expect(page).toHaveURL(/\/github\.io\/club\/#\/$/)
  // 自分が始めていないログインの帰り（state が合わない）: 受け口にも渡さない
  await page.goto(`${CLUB}?code=line-code-1&state=someone-elses`)
  await expect(page.getByTestId('club-says')).toHaveText('うまくログインできなかったみたい。もう一度ためしてね。')
  expect(db.fn).toEqual([])
  expect(await page.evaluate(() => localStorage.getItem('lara-club-auth'))).toBeNull()
})

test('club: when LINE does not vouch for the code, nobody is logged in', async ({ page }) => {
  const db = await stubClub(page, { loggedIn: false })
  await stubLine(page)
  await page.goto(CLUB)
  await page.getByRole('button', { name: 'LINE でログイン' }).click()
  await page.waitForURL(/access\.line\.me/)
  const state = new URL(page.url()).searchParams.get('state')
  await page.goto(`${CLUB}?code=made-up-code&state=${state}`)
  await expect(page.getByTestId('club-says')).toHaveText('うまくログインできなかったみたい。もう一度ためしてね。')
  expect(db.fn).toHaveLength(1)
  expect(await page.evaluate(() => localStorage.getItem('lara-club-auth'))).toBeNull()
  await expect(page.getByTestId('club-name')).toHaveCount(0)
})

test('club: a stamp pressed at the shop appears on the open card', async ({ page }, info) => {
  const db = await stubClub(page, { days: [jstDay(9), jstDay(2)] })
  await page.goto(CLUB)
  await expect(page.getByTestId('club-total')).toHaveText('2 個')
  await expect(page.getByTestId('club-stamps').locator('li[data-on="true"]')).toHaveCount(2)
  await expect(page.getByTestId('club-line')).toHaveText('あと 8 個で、このカードがいっぱいだよ。')
  // お店で押してもらう（会員証は開いたまま）
  db.days.push(jstDay(0))
  await expect(page.getByTestId('club-fresh')).toHaveText('スタンプを押してもらったよ', { timeout: 12_000 })
  // スタンプカードが画面の中に入るまで動かす（会員証の QR を見せていた位置からは、下に隠れているので）
  await expect(page.getByTestId('club-stamps')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('club-total')).toHaveText('3 個')
  await expect(page.getByTestId('club-stamps').locator('li[data-on="true"]')).toHaveCount(3)
  await expect(page.getByTestId('club-line')).toHaveText('今日も来てくれて、ありがとう。')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-card.png`, fullPage: true })
  expect(db.strays).toEqual([])
})

test('club: ten stamps fill a card, and the eleventh starts the next one', async ({ page }) => {
  const db = await stubClub(page, { days: Array.from({ length: 10 }, (_, i) => jstDay(i + 1)) })
  await page.goto(CLUB)
  await expect(page.getByTestId('club-total')).toHaveText('10 個')
  await expect(page.getByTestId('club-stamps').locator('li[data-on="true"]')).toHaveCount(10)
  await expect(page.getByTestId('club-line')).toHaveText('次に来たら、新しいカードになるよ。')
  db.days.push(jstDay(0))
  await expect(page.getByTestId('club-total')).toHaveText('11 個（2 枚目）', { timeout: 12_000 })
  await expect(page.getByTestId('club-stamps').locator('li[data-on="true"]')).toHaveCount(1)
})

test('club: the name can be changed, and logging out takes the card off this phone', async ({ page }, info) => {
  const db = await stubClub(page, { days: [jstDay(1)] })
  await page.goto(CLUB)
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  await page.getByRole('link', { name: '設定' }).click()
  await expect(page.getByRole('heading', { name: '設定' })).toBeVisible()
  await expect(page.getByText('会員番号は No. 1001。')).toBeVisible()
  // 変えていない間は、押すものを出さない
  await expect(page.getByRole('button', { name: 'この呼び名にする' })).toHaveCount(0)
  await page.getByRole('textbox', { name: '呼び名' }).fill('  はなこ ')
  await page.getByRole('button', { name: 'この呼び名にする' }).click()
  await expect(page.getByText('呼び名を変えたよ')).toBeVisible()
  expect(db.renames).toEqual([{ display_name: 'はなこ' }])
  await page.screenshot({ path: `screenshots/${info.project.name}-club-settings.png`, fullPage: true })
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page.getByTestId('club-name')).toHaveText('はなこ さん')

  // ログアウト: たずねてから。会員証（合言葉のもと）は端末に残さない
  await page.getByRole('link', { name: '設定' }).click()
  await page.evaluate(() => sessionStorage.setItem('club.smoke.out', '1'))
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await page.getByRole('alertdialog', { name: 'ログアウトしますか？' }).getByRole('button', { name: 'ログアウト' }).click()
  await expect(page.getByRole('button', { name: 'LINE でログイン' })).toBeVisible()
  expect(db.logouts).toBe(1)
  expect(await page.evaluate(() => localStorage.getItem('lara-club-auth'))).toBeNull()
  await expect.poll(() => page.evaluate((secret) => (localStorage.getItem('lara-club.query-cache') ?? '').includes(secret), SECRET), { timeout: 6000 }).toBe(false)
  expect(db.member, 'logging out does not delete the membership').not.toBeNull()
  expect(db.strays).toEqual([])
})

test('club: leaving asks first, deletes the account on the server, and goes back to the welcome screen', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay(1)] })
  await page.goto(`${CLUB}#/settings`)
  await page.evaluate(() => sessionStorage.setItem('club.smoke.out', '1'))
  await page.getByRole('button', { name: '退会する' }).click()
  const ask = page.getByRole('alertdialog', { name: '退会しますか？' })
  await expect(ask).toContainText('元に戻せません')
  // やめる: 何も起きない
  await ask.getByRole('button', { name: /やめる|キャンセル/ }).click()
  await expect(ask).toBeHidden()
  expect(db.fn).toEqual([])
  await page.getByRole('button', { name: '退会する' }).click()
  await page.getByRole('alertdialog', { name: '退会しますか？' }).getByRole('button', { name: '退会する' }).click()
  await expect(page.getByRole('button', { name: 'LINE でログイン' })).toBeVisible()
  // だれを消すかは、ログインの証明（トークン）で決まる。画面からは「退会」としか送らない
  expect(db.fn).toEqual([{ body: { action: 'leave' }, auth: `Bearer ${db.token}` }])
  expect(db.member).toBeNull()
  expect(await page.evaluate(() => localStorage.getItem('lara-club-auth'))).toBeNull()
  expect(db.strays).toEqual([])
})

test('club: the shop app and the customer app keep to their own pages', async ({ page }) => {
  await stubClub(page, { loggedIn: false })
  // お客さん用アプリを開いても、お店側の画面は出ない
  await page.goto(`${CLUB}#/recipes`)
  await expect(page.getByRole('heading', { name: 'LaRa Club' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'メイン' })).toHaveCount(0)
  // お店側のサービスワーカーは、/club/ をオフライン用にしまわない・横取りしない
  const sw = await (await page.request.get('sw.js')).text()
  expect(sw).not.toMatch(/url:"club\//)
  expect(sw).toContain('/\\/club\\//')
})
