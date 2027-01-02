import { test, expect, type Page } from '@playwright/test'
import { createHmac } from 'node:crypto'
import jsQR from 'jsqr'
import { LURU_LINES } from '../src/characters/luru/lines'
import { LURU_VOICE_LINES } from '../src/characters/luru/voiceLines'
import { LARA_VISIT_LINES } from '../src/characters/laraVisit'
import { VOICE_LINES } from '../src/features/home/shop3d/voiceLines'
import { clubGarden } from '../src/features/home/garden'
import { seasonOf } from '../src/features/home/fourSeasons'
import { CLUB_TERRACE_AT } from '../src/features/home/terrace'
import { TERRACE_LOOK } from '../src/features/home/shop3d/outside'
import { TREE_AT } from '../src/features/home/tree'
import { NEW_BONUS, dailyCatalog } from '../src/features/home/shells'
import { cropById, cropShells, isOdd } from '../src/features/home/farm'
import { foundShells } from '../src/features/home/scope'
import { EMPTY_ISLE, buriedOn, digCells, digAt, cellSpot, relicById, relicShells } from '../src/features/home/isle'
import { ROUND_SHELLS, SPOTS } from '../src/features/home/hide'
import { BAKE_SHELLS } from '../src/features/home/sweets'
import { CASTLE_SHELLS } from '../src/features/home/castle'
import { STAR_SHELLS } from '../src/features/home/stars'
import { TUNE_SHELLS, secretById as songById } from '../src/features/home/tunes'
import { LATTE_SHELLS, SECRETS as LATTES, encode as latteCode, whatOf } from '../src/features/home/latte'
import { CLOTHES_SHELLS, clothesName, encode as clothesCode, secretById as clothesById } from '../src/features/home/clothes'
import { ROLL_SHELLS, encode as courseCode, secretById as courseById } from '../src/features/home/rolls'
import { KITE_SHELLS, MEET_SHELLS, STOPS as KITE_STOPS, encode as kiteCode, secretById as kiteById } from '../src/features/home/kites'
import { LURU_ITEM_LINES } from '../src/characters/luru/voiceItems'
import { HIDE_PALMS } from '../src/features/home/shop3d/hideSpots'
import { loose, plain } from './loose'
import { tapOutside } from './tapOutside'

// LaRa Club（お客さん用アプリ・/github.io/club/）のスモーク。
// 前提: `npm run build && npm run build:club` を、VITE_SUPABASE_URL=https://lara-smoke.supabase.co と VITE_LINE_CHANNEL_ID=1234567890 を付けて済ませてある
// （「お約束」の画面のために、VITE_CLUB_ADDRESS など 4 つも。README の「画面のスモークテスト」に並べてある）。
// Supabase も LINE も、テストの中で作りものに差し替える（外には出ない）
const REF = 'lara-smoke'
const CLUB = 'club/'
const USER_ID = '22222222-2222-4222-8222-222222222222'
/** 家族の id（作りもの） */
const FAMILY_ID = '66666666-6666-4666-8666-666666666666'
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
// お店は宮崎。「きょう」は、アプリもサーバーも日本の日にちで決まるので、ブラウザの時計も日本にする。
// （GitHub の機械は UTC。そのままだと、日本の 0 時〜9 時に走ったとき、画面の「きょう」だけが 1 日おくれる）
test.use({ timezoneId: 'Asia/Tokyo' })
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
  /** LaRa の木: みんなの来店の合計（club_trees の grown）。null: まだだれも来ていない（行が無い）/ 'missing': データベースの更新の前（表が無い） */
  tree: number | null | 'missing'
  /** 受け取ったごほうび（club_rewards の、カードの番号と時刻）。'missing': データベースの更新の前（表が無い） */
  rewards: { card_no: number; created_at: string }[] | 'missing'
  /** ごほうびを読んだときの select */
  rewardReads: string[]
  /** 家族（自分のほかに、同じカードを使う人）。'missing': データベースの更新の前（family_id の列が無い） */
  family: { user_id: string; display_name: string; member_no: number }[] | 'missing'
  /** 家族の合言葉。入ってくる人の分の来店は joins に入れておく */
  code: string | null
  joins: { who: { user_id: string; display_name: string; member_no: number }; days: string[]; shop?: Record<string, unknown> } | null
  /** このスマホの人が、合言葉を入れて入った（= 家族のお店の持ち主ではない） */
  joined: boolean
  /** 家族でいっしょのお店（club_family_play。家族で 1 行）。null: まだ無い（家族になると、合言葉を作った人のお店から作られる）/ 'missing': データベースの更新の前（表が無い） */
  familyPlay: { data: Record<string, unknown>; rev: number } | null | 'missing'
  familyWrites: number
  /** スマホのない子（club_kids。家族に見える行）。'missing': データベースの更新の前（表が無い） */
  kids: { id: string; user_id: string; name: string; data: Record<string, unknown>; rev: number }[] | 'missing'
  /** お店でできた友だち（club_friends() の答え）。'missing': データベースの更新の前（関数が無い） */
  friends: { id: string; mine: string | null; name: string; sent?: { w: string[]; m?: boolean; s?: string }; got?: { w: string[]; m?: boolean; s?: string }; show?: true; here?: true; coming?: string }[] | 'missing'
  /** 自分と、家族の子が、いま出している「今いるよ」「行くよ」（club_friends() の signs） */
  signs: { mine: string | null; here?: string; coming?: string }[]
  /** 友だちの合言葉 314159 を入れたら、友だちになる相手（kid: 子どもの合言葉）。null: だれの合言葉でもない */
  friendJoins: { name: string; kid: boolean } | null
  /** 今日はまだ、お店でスタンプをもらっていない（合言葉を作れない） */
  friendNotToday: boolean
  /** 受け口（club-auth）に届いた、友だちの頼みごと */
  friendFn: { body: Record<string, unknown>; auth: string }[]
  /** 「お店の人に教える」の印（club_taste_share）。'missing': データベースの更新の前（表が無い） */
  tasteShare: { user_id: string; kid_id: string | null }[] | 'missing'
  /** club_taste_share に届いた書きこみ */
  tasteWrites: string[]
  /** club_kids に届いた書きこみ（入れる・直す・消す・「食べたよ」） */
  kidWrites: { method: string; id: string | null; body: Record<string, unknown> | null }[]
  /** 木を読んだときの select（きざんだ数だけのはず） */
  treeReads: string[]
  /** 受け口（club-auth）に届いたもの */
  fn: { body: Record<string, unknown>; auth: string }[]
  renames: unknown[]
  logouts: number
  /** 遊んだ記録（club_play。会員ごとに 1 行）。null: まだ無い / 'missing': データベースの更新の前（表が無い） */
  play: { data: Record<string, unknown>; rev: number } | null | 'missing'
  /** 遊んだ記録を書いた回数 */
  playWrites: number
  /** 会員の 4 つの表とメニューのほかに読もうとした先（あってはいけない） */
  strays: string[]
  /** このログインの証明（アクセストークン） */
  token: string
  /** お店のメニュー（見せている品の、見せる列だけ）。'missing' は、データベースの更新の前（表が無い） */
  menu: object[] | 'missing'
  /** メニューを読んだときの select（見せる列だけのはず） */
  menuReads: string[]
  /** お店のカレンダー（shop_hours / shop_days）。hours が null: いつもの時間が、まだ決まっていない / 'missing': データベースの更新の前（表が無い） */
  calendar: { hours: object | null; days: { last_day: string }[] } | 'missing'
  /** カレンダーを読んだときの select（見せる列だけのはず） */
  calendarReads: string[]
}

/** お店のカレンダー: 火曜が定休日。平日 10〜18 時、土日 9〜19 時半 */
const OPEN = { o: '10:00', c: '18:00' }, WEEKEND = { o: '09:00', c: '19:30' }
const calendarOf = (days: object[] = [], since: string | null = '2026-01-05', week: (object | null)[] = [WEEKEND, OPEN, null, OPEN, OPEN, OPEN, WEEKEND]) => ({
  hours: { shop_id: '33333333-3333-4333-8333-333333333333', week, since, note: 'ラストオーダーは 30 分前', updated_at: '2026-01-01T00:00:00Z' }, days: days as { last_day: string }[],
})
let dayNo = 0
const shopDay = (v: { kind: 'closed' | 'hours' | 'event'; day: string } & Record<string, unknown>) => ({ id: `dddddddd-dddd-4ddd-8ddd-${String(++dayNo).padStart(12, '0')}`, shop_id: '33333333-3333-4333-8333-333333333333', last_day: v.day, opens: null, closes: null, title: '', note: '', updated_at: '2026-01-01T00:00:00Z', ...v })

/** お店のメニュー（データベースが返す形: 見せている品の、見せる列だけ） */
const MENU = [
  { id: 'm1', shop_id: '33333333-3333-4333-8333-333333333333', name: 'BLT サンド', blurb: 'カリカリのベーコンと、たっぷりのレタス', price: 980, section: 'sandwich', allergens: ['wheat', 'egg'], photo: null, sort: 0, updated_at: '2026-12-20T03:00:00Z' },
  { id: 'm2', shop_id: '33333333-3333-4333-8333-333333333333', name: '日向夏レモネード', blurb: '宮崎の日向夏をしぼった、さっぱりレモネード', price: 550, section: 'drink', allergens: [], photo: null, sort: 0, updated_at: '2026-12-20T03:00:00Z' },
  { id: 'm3', shop_id: '33333333-3333-4333-8333-333333333333', name: 'LaRa ブレンド', blurb: '', price: 500, section: 'drink', allergens: [], photo: null, sort: 1, updated_at: '2026-12-20T03:00:00Z' },
  { id: 'm4', shop_id: '33333333-3333-4333-8333-333333333333', name: 'くるみのバナナブレッド', blurb: '', price: 420, section: 'sweets', allergens: null, photo: null, sort: 0, updated_at: '2026-12-20T03:00:00Z' },
]

/**
 * 読み上げの名前（aria-label）に、見えている文字が入っていないボタンやリンクを返す。
 * 声で操作する人は見えている文字で呼ぶので、名前が別の言葉だと押せない（「つり」と書いてあるのに、名前は「釣りをする」など）。
 * 絵文字や記号は数えない。読み上げだけの文字（sr-only）と、読み上げから隠した文字（aria-hidden）も数えない
 */
const mismatchedLabels = (page: Page) => page.evaluate(() => {
  const norm = (x: string) => (x.match(/[\p{L}\p{N}]+/gu) ?? []).join('').toLowerCase()
  const seen = (el: Element) => {
    let t = ''
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const p = n.parentElement
      if (!p || p.closest('.sr-only')) continue
      const hid = p.closest('[aria-hidden="true"]')
      if (hid && el.contains(hid)) continue
      t += n.textContent ?? ''
    }
    return t
  }
  return [...document.querySelectorAll<HTMLElement>('button[aria-label], a[aria-label]')]
    .filter((el) => el.getClientRects().length > 0)
    .map((el) => ({ label: el.getAttribute('aria-label') ?? '', text: seen(el) }))
    .filter(({ label, text }) => norm(text) !== '' && !norm(label).includes(norm(text)))
    .map(({ label, text }) => `${label} ≠ ${text.trim()}`)
})

/**
 * ログアウト・退会をすると、アプリは画面ごと開きなおす（features/auth/AuthProvider）。開きなおす前の画面にも
 * ログインのボタンが一瞬出るので、それだけを待って次を調べると、開きなおしとぶつかって落ちることがある
 * （Execution context was destroyed）。act のあと、開きなおしが終わるまで待つ
 */
async function untilReopened(page: Page, act: () => Promise<unknown>) {
  await page.evaluate(() => { (window as unknown as { smokeOld?: boolean }).smokeOld = true })
  await act()
  await expect.poll(() => page.evaluate(() => !(window as unknown as { smokeOld?: boolean }).smokeOld).catch(() => false), { timeout: 30_000 }).toBe(true)
}

async function stubClub(page: Page, opts: { loggedIn?: boolean; days?: string[]; name?: string; menu?: object[] | 'missing'; calendar?: ClubDb['calendar']; play?: ClubDb['play']; freshGarden?: boolean; freshFinds?: boolean; freshTerrace?: boolean; freshBouquets?: boolean; freshLook?: boolean; freshTaps?: boolean; freshFish?: boolean; freshGacha?: boolean; freshShells?: boolean; freshFarm?: boolean; freshScope?: boolean; freshIsle?: boolean; freshHide?: boolean; freshSweets?: boolean; freshCastle?: boolean; freshStars?: boolean; freshTunes?: boolean; freshKites?: boolean; freshRolls?: boolean; freshLatte?: boolean; freshClothes?: boolean; freshSeasons?: boolean; freshFriend?: boolean; freshBuddy?: boolean } = {}): Promise<ClubDb> {
  const s = session()
  const now = new Date().toISOString()
  const db: ClubDb = {
    member: { user_id: USER_ID, shop_id: '33333333-3333-4333-8333-333333333333', member_no: 1001, display_name: opts.name ?? 'はな', created_at: now, updated_at: now },
    days: opts.days ?? [], family: [], code: null, joins: null, joined: false, familyPlay: null, familyWrites: 0, kids: [], kidWrites: [], friends: 'missing', signs: [], friendJoins: null, friendNotToday: false, friendFn: [], tasteShare: 'missing', tasteWrites: [], rewards: [], rewardReads: [], tree: null, treeReads: [], fn: [], renames: [], logouts: 0, strays: [], token: s.access_token, menu: opts.menu ?? MENU, menuReads: [], calendar: opts.calendar ?? { hours: null, days: [] }, calendarReads: [], play: opts.play ?? null, playWrites: 0,
  }
  if (opts.loggedIn !== false) await page.addInitScript(([value]) => { if (!sessionStorage.getItem('club.smoke.out')) localStorage.setItem('lara-club-auth', value) }, [JSON.stringify(s)])
  // 花壇は、いまのスタンプの数の姿をもう見たことにしておく（見たことが無いと、LaRa が花壇の話を先にする）。花壇のテスト（freshGarden）では、覚えていないところから
  if (!opts.freshGarden) await page.addInitScript((seen: string) => { if (!localStorage.getItem('lara.club.gardenSeen')) localStorage.setItem('lara.club.gardenSeen', seen) }, JSON.stringify(clubGarden(db.days.length)))
  // テラスの家具も、もう見たことにしておく（届いた家具があると、LaRa が教えに立ち止まったり、外で案内したりする）。そのテスト（freshTerrace）では、覚えていないところから
  if (!opts.freshTerrace) await page.addInitScript(() => localStorage.setItem('lara.club.terraceSeen', '5'))
  // 花束（花壇がいっぱいになったあと）も、もう見たことにしておく。そのテスト（freshBouquets）では、覚えていないところから
  if (!opts.freshBouquets) await page.addInitScript(() => localStorage.setItem('lara.club.bouquetSeen', '999'))
  // 指で見まわせることも、もう知っていることにしておく（知らないと、LaRa が手のあいたときに 1 回教えてくれる）。そのテスト（freshLook）では、まだ知らないところから
  if (!opts.freshLook) await page.addInitScript(() => localStorage.setItem('lara.club.lookHint', '1'))
  // 外をタップするとおでかけすることも（同じ理由）。そのテスト（freshTaps）では、まだ知らないところから
  if (!opts.freshTaps) await page.addInitScript(() => localStorage.setItem('lara.club.outHint', '1'))
  // 桟橋で釣りができることも、もう知っていることにしておく（同じ理由）。そのテスト（freshFish）では、まだ知らないところから
  if (!opts.freshFish) await page.addInitScript(() => localStorage.setItem('lara.club.fishHint', '1'))
  // お店の前のガチャのことも（スタンプがあると、まわせるよと 1 回教えてくれる）。そのテスト（freshGacha）では、まだ知らないところから
  if (!opts.freshGacha) await page.addInitScript(() => localStorage.setItem('lara.club.gachaHint', '1'))
  // 貝がらのカタログのことも、もう知っていることにしておく（貝がらがたまると、LaRa が 1 回教えてくれる）。そのテスト（freshShells）では、まだ知らないところから
  if (!opts.freshShells) await page.addInitScript(() => localStorage.setItem('lara.club.shellHint', '1'))
  // はたけでやさいを育てられることも（同じ理由）
  if (!opts.freshFarm) await page.addInitScript(() => localStorage.setItem('lara.club.farmHint', '1'))
  // 見はらし台のことも（同じ理由）
  if (!opts.freshScope) await page.addInitScript(() => localStorage.setItem('lara.club.scopeHint', '1'))
  // もうひとつの小島のことも（同じ理由）
  if (!opts.freshIsle) await page.addInitScript(() => localStorage.setItem('lara.club.isleHint', '1'))
  if (!opts.freshHide) await page.addInitScript(() => localStorage.setItem('lara.club.hideHint', '1'))
  if (!opts.freshSweets) await page.addInitScript(() => localStorage.setItem('lara.club.sweetsHint', '1'))
  if (!opts.freshCastle) await page.addInitScript(() => localStorage.setItem('lara.club.castleHint', '1'))
  if (!opts.freshStars) await page.addInitScript(() => localStorage.setItem('lara.club.starsHint', '1'))
  if (!opts.freshTunes) await page.addInitScript(() => localStorage.setItem('lara.club.tunesHint', '1'))
  if (!opts.freshKites) await page.addInitScript(() => localStorage.setItem('lara.club.kitesHint', '1'))
  if (!opts.freshRolls) await page.addInitScript(() => localStorage.setItem('lara.club.rollsHint', '1'))
  if (!opts.freshLatte) await page.addInitScript(() => localStorage.setItem('lara.club.latteHint', '1'))
  if (!opts.freshClothes) await page.addInitScript(() => localStorage.setItem('lara.club.clothesHint', '1'))
  // 季節と行事は、今日（今夜）の分はもう教わったことにしておく（行事の日・特別な夜だと、LaRa が 1 回教えてくれて、おくりものの知らせも出る）。
  // そのテスト（freshSeasons）では、覚えていないところから
  if (!opts.freshSeasons) await page.addInitScript(() => {
    if (sessionStorage.getItem('club.smoke.out')) return
    if (localStorage.getItem('lara.club.events:1001')) return
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const d = new Date(), day = iso(d), night = iso(new Date(d.getTime() - (d.getHours() < 5 ? 86_400_000 : 0)))
    localStorage.setItem('lara.club.events:1001', JSON.stringify({ said: { newyear: day, tanabata: day, tsukimi: day, halloween: day, christmas: day, drift: day, sky: night } }))
  })
  // 「どっちと、なかよくなる？」は、もう聞いたことにしておく（お店に入ってすぐのシートが、タップの邪魔をしないように）。そのテスト（freshBuddy）では、まだ聞いていない。
  // 会員（1001）と、テストの子（KID_ID）の分。ログアウト・退会のあとは、置き直さない
  if (!opts.freshBuddy) await page.addInitScript(() => {
    if (sessionStorage.getItem('club.smoke.out')) return
    for (const who of ['1001', 'k77777777-7777-4777-8777-0000000000aa']) localStorage.setItem(`lara.club.buddyAsked:${who}`, '1')
  })
  // 友達（LuRu）は、今日はもう来たことにしておく（昼間は遊びに来て、LaRa を外へさそったり、先に話しはじめたりする）。そのテスト（freshFriend）では、まだ来ていないところから
  if (!opts.freshFriend) await page.addInitScript(() => {
    if (localStorage.getItem('lara.club.visits')) return
    const d = new Date(), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem('lara.club.visits', JSON.stringify({ date, rolled: {}, done: { luru: true } }))
  })
  // 浜辺に落ちているものは、今日はもう拾ったことにしておく（地面や家具のタップの邪魔をしないように）。そのテスト（freshFinds）では、まだ拾っていないところから
  if (!opts.freshFinds) await page.addInitScript(() => {
    if (sessionStorage.getItem('club.smoke.out')) return
    if (localStorage.getItem('lara.club.finds:1001')) return
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem('lara.club.finds:1001', JSON.stringify({ treasures: {}, pickedOn: day }))
  })
  const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
  await page.route(`https://${REF}.supabase.co/**`, async (route) => {
    const req = route.request()
    const p = new URL(req.url()).pathname
    if (p.startsWith('/auth/v1/logout')) { db.logouts++; return route.fulfill({ status: 204, body: '' }) }
    if (p.startsWith('/auth/v1/verify') || p.startsWith('/auth/v1/token')) return route.fulfill(json(s))
    if (p.startsWith('/auth/v1/user')) return route.fulfill(json(s.user))
    if (p.endsWith('/functions/v1/club-auth')) {
      const body = req.postDataJSON() as Record<string, unknown>
      // お店でできた友だち（本物のデータベースの返事と同じ形）
      if (typeof body.action === 'string' && body.action.startsWith('friend_')) {
        db.friendFn.push({ body, auth: req.headers()['authorization'] ?? '' })
        if (db.friends === 'missing') return route.fulfill(json({ error: { code: 'NOT_READY' } }, 503))
        const kid = typeof body.kid === 'string' ? body.kid : null
        if (kid && !(db.kids !== 'missing' && db.kids.some((k) => k.id === kid))) return route.fulfill(json({ ok: false, reason: 'no_kid' }))
        if (body.action === 'friend_code') return route.fulfill(json(db.friendNotToday ? { ok: false, reason: 'not_today' } : { ok: true, code: '593716', expires_at: new Date(Date.now() + 600_000).toISOString() }))
        if (body.action === 'friend_join') {
          if (db.friendNotToday) return route.fulfill(json({ ok: false, reason: 'not_today' }))
          if (body.code !== '314159' || !db.friendJoins) return route.fulfill(json({ ok: false, reason: 'bad_code' }))
          if (db.friendJoins.kid !== (kid !== null)) return route.fulfill(json({ ok: false, reason: 'mismatch' }))
          const already = db.friends.some((f) => f.mine === kid && f.name === db.friendJoins!.name)
          if (!already) db.friends.push({ id: `99999999-9999-4999-8999-00000000000${db.friends.length + 1}`, mine: kid, name: db.friendJoins.name })
          return route.fulfill(json({ ok: true, name: db.friendJoins.name, already }))
        }
        if (body.action === 'friend_remove') { db.friends = db.friends.filter((f) => f.id !== body.id); return route.fulfill(json({ ok: true })) }
        // 伝言: 言葉の番号だけを覚える。残せるのは、お店に来た日だけ（取り消すのは、いつでも）
        const friend = db.friends.find((f) => f.id === body.id)
        if (body.action === 'friend_note') {
          if (!friend) return route.fulfill(json({ ok: false, reason: 'no_friend' }))
          if (db.friendNotToday) return route.fulfill(json({ ok: false, reason: 'not_today' }))
          friend.sent = { w: body.words as string[], ...(body.miyazaki ? { m: true } : {}), ...(body.stamp ? { s: body.stamp as string } : {}) }
          return route.fulfill(json({ ok: true }))
        }
        if (body.action === 'friend_note_clear') { if (friend) delete friend.sent; return route.fulfill(json({ ok: true })) }
        // 「今いるよ」「行くよ」: 見せる相手を選ぶ・出す・取り消す
        if (body.action === 'friend_show') {
          if (!friend) return route.fulfill(json({ ok: false, reason: 'no_friend' }))
          if (body.on) friend.show = true; else delete friend.show
          return route.fulfill(json({ ok: true }))
        }
        if (body.action === 'friend_sign') {
          if (body.on && body.kind === 'here' && db.friendNotToday) return route.fulfill(json({ ok: false, reason: 'not_today' }))
          const mine = db.signs.find((x) => x.mine === kid) ?? { mine: kid }
          if (body.kind === 'here') { if (body.on) mine.here = new Date(Date.now() + 2 * 3600_000).toISOString(); else delete mine.here }
          else if (body.on) mine.coming = String(body.day); else delete mine.coming
          db.signs = [...db.signs.filter((x) => x.mine !== kid), mine].filter((x) => x.here || x.coming)
          return route.fulfill(json({ ok: true }))
        }
        return route.fulfill(json({ error: { code: 'BAD_REQUEST' } }, 400))
      }
      db.fn.push({ body, auth: req.headers()['authorization'] ?? '' })
      if (body.action === 'leave') { db.member = null; db.days = []; if (db.play !== 'missing') db.play = null; return route.fulfill(json({ ok: true })) }
      // 家族で 1 枚のカード（本物のデータベースの返事と同じ形）
      if (body.action === 'family_code') { db.code = '482913'; return route.fulfill(json({ ok: true, code: db.code, expires_at: new Date(Date.now() + 600_000).toISOString() })) }
      if (body.action === 'family_join') {
        if (body.code !== '271828' || !db.joins || db.family === 'missing') return route.fulfill(json({ ok: false, reason: 'bad_code' }))
        db.family.push(db.joins.who); db.days.push(...db.joins.days)
        // お店は、合言葉を作った人のところに集まる
        db.joined = true
        if (db.familyPlay !== 'missing') db.familyPlay = { data: db.joins.shop ?? { v: 1 }, rev: 1 }
        return route.fulfill(json({ ok: true }))
      }
      if (body.action === 'family_leave') {
        if (db.family !== 'missing' && db.joins) { const gone = [...db.joins.days]; db.family = []; db.days = db.days.filter((d) => { const i = gone.indexOf(d); if (i < 0) return true; gone.splice(i, 1); return false }) }
        // 持ち主（合言葉を作った人）は、家族で遊んだ続きを、自分のお店として持って出る（「食べたよ」は自分の分のまま）。入ってきた人は、前の自分のお店に戻る
        if (!db.joined && db.familyPlay && db.familyPlay !== 'missing' && db.play !== 'missing') {
          const mine = db.play?.data ?? {}, ours = db.familyPlay.data
          db.play = { data: { ...ours, ...(mine.menu ? { menu: mine.menu } : {}), by: { ...(ours.by as object), ...(mine.by as object) } }, rev: (db.play?.rev ?? 0) + 1 }
        }
        if (db.familyPlay !== 'missing') db.familyPlay = null
        db.joined = false
        return route.fulfill(json({ ok: true }))
      }
      return route.fulfill(body.code === 'line-code-1' ? json({ token_hash: 'hash-1', is_new: true }) : json({ error: 'line' }, 401))
    }
    const single = (req.headers()['accept'] ?? '').includes('object')
    if (p.endsWith('/rest/v1/club_members')) {
      if (req.method() === 'PATCH') {
        const patch = req.postDataJSON() as { display_name?: string }
        db.renames.push(patch)
        if (db.member) db.member = { ...db.member, ...patch }
      }
      const q = new URL(req.url()).searchParams
      // 家族とつながっていると、家族の行も返る。自分の行だけがほしいときは、user_id で選んでいるはず
      if (q.get('select')?.includes('family_id') && db.family === 'missing') return route.fulfill(json({ code: '42703', message: 'column club_members.family_id does not exist' }, 400))
      const fam = db.family !== 'missing' && db.family.length > 0 ? FAMILY_ID : null
      const rows = [...(db.member ? [db.family === 'missing' ? db.member : { ...db.member, family_id: fam }] : []), ...(db.family === 'missing' ? [] : db.family.map((m) => ({ ...m, family_id: fam })))].filter((m) => !q.has('user_id') || q.get('user_id') === `eq.${m.user_id}`)
      return route.fulfill(json(single ? rows[0] ?? null : rows))
    }
    if (p.endsWith('/rest/v1/club_member_secrets')) return route.fulfill(json(db.member ? [{ qr_secret: SECRET }] : []))
    if (p.endsWith('/rest/v1/club_visits')) return route.fulfill(json([...db.days].sort().reverse().map((day, i) => ({ id: `v-${day}-${i}`, day, created_at: `${day}T03:00:00Z` }))))
    // 遊んだ記録: 本人の 1 行だけ。書きかえは「読んだときの版（rev）のまま」のときだけ通る（ちがえば 0 行）
    if (p.endsWith('/rest/v1/club_play')) {
      if (db.play === 'missing') return route.fulfill(json({ code: 'PGRST205', message: "Could not find the table 'public.club_play' in the schema cache" }, 404))
      if (req.method() === 'GET') return route.fulfill(json(db.play ? [db.play] : []))
      const { data } = req.postDataJSON() as { data: Record<string, unknown> }
      if (req.method() === 'POST') {
        if (db.play) return route.fulfill(json({ code: '23505', message: 'duplicate key value violates unique constraint' }, 409))
        db.play = { data, rev: 1 }; db.playWrites++
        return route.fulfill({ status: 201, body: '' })
      }
      if (!db.play || new URL(req.url()).searchParams.get('rev') !== `eq.${db.play.rev}`) return route.fulfill(json([]))
      db.play = { data, rev: db.play.rev + 1 }; db.playWrites++
      return route.fulfill(json([{ rev: db.play.rev }]))
    }
    // 家族でいっしょのお店: 家族の 1 行だけ。行は、家族になったときに、合言葉を作った人のお店から作られる（「食べたよ」はのぞく）
    if (p.endsWith('/rest/v1/club_family_play')) {
      if (db.familyPlay === 'missing') return route.fulfill(json({ code: 'PGRST205', message: "Could not find the table 'public.club_family_play' in the schema cache" }, 404))
      const together = db.family !== 'missing' && db.family.length > 0
      if (together && !db.familyPlay) { const { menu: _menu, ...rest } = db.play && db.play !== 'missing' ? db.play.data : { v: 1 }; db.familyPlay = { data: rest, rev: 1 } }
      if (req.method() === 'GET') return route.fulfill(json(together && db.familyPlay ? [db.familyPlay] : []))
      if (req.method() !== 'PATCH') { db.strays.push(`${req.method()} ${p}`); return route.fulfill(json({ code: '42501', message: 'permission denied' }, 403)) }
      const { data } = req.postDataJSON() as { data: Record<string, unknown> }
      if ('menu' in data || 'buddy' in data) return route.fulfill(json({ code: '23514', message: 'violates check constraint' }, 400))
      if (!together || !db.familyPlay || new URL(req.url()).searchParams.get('rev') !== `eq.${db.familyPlay.rev}`) return route.fulfill(json([]))
      db.familyPlay = { data, rev: db.familyPlay.rev + 1 }; db.familyWrites++
      return route.fulfill(json([{ rev: db.familyPlay.rev }]))
    }
    // スマホのない子: 家族に見える行。入れるのは呼び名だけ・書けるのは呼び名と「食べたよ」だけ（本番のデータベースと同じ決まり）
    if (p.endsWith('/rest/v1/club_kids')) {
      if (db.kids === 'missing') return route.fulfill(json({ code: 'PGRST205', message: "Could not find the table 'public.club_kids' in the schema cache" }, 404))
      const q = new URL(req.url()).searchParams, id = q.get('id')?.replace(/^eq\./, '') ?? null
      const cols = (q.get('select') ?? 'id,user_id,name,data,rev').split(',').map((c) => c.trim())
      const shown = (rows: typeof db.kids) => rows.map((r) => Object.fromEntries(cols.map((c) => [c, (r as Record<string, unknown>)[c]])))
      const hit = db.kids.filter((k) => id === null || k.id === id)
      if (req.method() === 'GET') return route.fulfill(json(shown(hit)))
      const body = req.method() === 'DELETE' ? null : req.postDataJSON() as Record<string, unknown>
      db.kidWrites.push({ method: req.method(), id, body })
      const badName = (n: unknown) => typeof n !== 'string' || n !== n.trim() || [...n].length < 1 || [...n].length > 12
      if (req.method() === 'POST') {
        if (Object.keys(body!).sort().join() !== 'name,user_id' || body!.user_id !== db.member?.user_id) return route.fulfill(json({ code: '42501', message: 'permission denied' }, 403))
        if (badName(body!.name)) return route.fulfill(json({ code: '23514', message: 'violates check constraint' }, 400))
        if (db.kids.filter((k) => k.user_id === body!.user_id).length >= 6) return route.fulfill(json({ code: 'P0001', message: 'kids_full' }, 400))
        db.kids.push({ id: `77777777-7777-4777-8777-${String(db.kidWrites.length).padStart(12, '0')}`, user_id: USER_ID, name: body!.name as string, data: { v: 1 }, rev: 1 })
        return route.fulfill({ status: 201, body: '' })
      }
      if (id === null) { db.strays.push(`${req.method()} ${p} (every row)`); return route.fulfill(json({ code: '21000', message: 'needs a where clause' }, 400)) }
      if (req.method() === 'DELETE') { db.kids = db.kids.filter((k) => k.id !== id); return route.fulfill({ status: 204, body: '' }) }
      if (req.method() !== 'PATCH' || Object.keys(body!).some((k) => k !== 'name' && k !== 'data')) return route.fulfill(json({ code: '42501', message: 'permission denied' }, 403))
      if ('name' in body! && badName(body!.name)) return route.fulfill(json({ code: '23514', message: 'violates check constraint' }, 400))
      if ('data' in body! && Object.keys(body!.data as object).some((k) => !['v', 'by', 'menu', 'buddy'].includes(k))) return route.fulfill(json({ code: '23514', message: 'violates check constraint' }, 400))
      const row = hit[0]
      if (!row || (q.has('rev') && q.get('rev') !== `eq.${row.rev}`)) return route.fulfill(json([]))
      Object.assign(row, body, { rev: row.rev + 1 })
      return route.fulfill(json(shown([row])))
    }
    // 「お店の人に教える」の印: 読む・付ける（自分の名前で・自分か家族の子の分だけ）・消す。直すことは無い（本番のデータベースと同じ決まり）
    if (p.endsWith('/rest/v1/club_taste_share')) {
      if (db.tasteShare === 'missing') return route.fulfill(json({ code: 'PGRST205', message: "Could not find the table 'public.club_taste_share' in the schema cache" }, 404))
      const q = new URL(req.url()).searchParams
      if (req.method() === 'GET') return route.fulfill(json(db.tasteShare))
      if (req.method() === 'POST') {
        const body = req.postDataJSON() as { user_id?: string; kid_id?: string | null }
        const kid = body.kid_id ?? null
        db.tasteWrites.push(`on ${kid ?? 'me'}`)
        if (Object.keys(body).some((k) => k !== 'user_id' && k !== 'kid_id') || body.user_id !== USER_ID || (kid !== null && !(db.kids !== 'missing' && db.kids.some((k) => k.id === kid)))) return route.fulfill(json({ code: '42501', message: 'permission denied' }, 403))
        if (db.tasteShare.some((r) => r.kid_id === kid && (kid !== null || r.user_id === USER_ID))) return route.fulfill(json({ code: '23505', message: 'duplicate key value' }, 409))
        db.tasteShare.push({ user_id: USER_ID, kid_id: kid })
        return route.fulfill({ status: 201, body: '' })
      }
      if (req.method() === 'DELETE') {
        const kid = q.get('kid_id')
        if (kid?.startsWith('eq.')) { db.tasteWrites.push(`off ${kid.slice(3)}`); db.tasteShare = db.tasteShare.filter((r) => r.kid_id !== kid.slice(3)); return route.fulfill({ status: 204, body: '' }) }
        if (kid === 'is.null' && q.get('user_id') === `eq.${USER_ID}`) { db.tasteWrites.push('off me'); db.tasteShare = db.tasteShare.filter((r) => !(r.kid_id === null && r.user_id === USER_ID)); return route.fulfill({ status: 204, body: '' }) }
      }
      db.strays.push(`${req.method()} ${p}${new URL(req.url()).search}`)
      return route.fulfill(json({ code: '42501', message: 'permission denied' }, 403))
    }
    // お店でできた友だち: 自分と、家族の子の分を読むだけ（受け取るものは無い）
    if (p.endsWith('/rest/v1/rpc/club_friends') && req.method() === 'POST') {
      if (db.friends === 'missing') return route.fulfill(json({ code: 'PGRST202', message: 'Could not find the function public.club_friends without parameters in the schema cache' }, 404))
      if (Object.keys((req.postDataJSON() as object | null) ?? {}).length > 0) { db.strays.push(`POST ${p} with arguments`); return route.fulfill(json({ code: 'PGRST202', message: 'no such function' }, 404)) }
      return route.fulfill(json({ ok: true, friends: db.friends, ...(db.signs.length > 0 ? { signs: db.signs } : {}) }))
    }
    // 受け取ったごほうび: 自分の分を読むだけ（だれが渡したかの列は、会員には読めない）
    if (p.endsWith('/rest/v1/club_rewards') && req.method() === 'GET') {
      db.rewardReads.push(new URL(req.url()).searchParams.get('select') ?? '')
      if (db.rewards === 'missing') return route.fulfill(json({ code: 'PGRST205', message: "Could not find the table 'public.club_rewards' in the schema cache" }, 404))
      return route.fulfill(json(db.rewards))
    }
    // LaRa の木: きざんだ数だけ読める（ぴったりの数の列は、会員には読めない）
    if (p.endsWith('/rest/v1/club_trees') && req.method() === 'GET') {
      db.treeReads.push(new URL(req.url()).searchParams.get('select') ?? '')
      if (db.tree === 'missing') return route.fulfill(json({ code: 'PGRST205', message: "Could not find the table 'public.club_trees' in the schema cache" }, 404))
      return route.fulfill(json(db.tree === null ? [] : [{ grown: db.tree }]))
    }
    // お店のメニュー: だれでも読める（見せる列だけ）。何を読もうとしたかを覚えておく（見せない列を読もうとしないこと）
    if (p.endsWith('/rest/v1/menu_items') && req.method() === 'GET') {
      db.menuReads.push(new URL(req.url()).searchParams.get('select') ?? '')
      if (db.menu === 'missing') return route.fulfill(json({ code: 'PGRST205', message: "Could not find the table 'public.menu_items' in the schema cache" }, 404))
      return route.fulfill(json(db.menu))
    }
    // お店のカレンダー: だれでも読める（見せる列だけ）
    const calTable = p.match(/\/rest\/v1\/shop_(hours|days)$/)?.[1]
    if (calTable && req.method() === 'GET') {
      const q = new URL(req.url()).searchParams
      db.calendarReads.push(`${calTable}: ${q.get('select')}`)
      if (db.calendar === 'missing') return route.fulfill(json({ code: 'PGRST205', message: `Could not find the table 'public.shop_${calTable}' in the schema cache` }, 404))
      if (calTable === 'hours') return route.fulfill(json(db.calendar.hours ? [db.calendar.hours] : []))
      return route.fulfill(json(db.calendar.days.filter((d) => `gte.${d.last_day}` >= (q.get('last_day') ?? ''))))
    }
    // お客さんの役割では、ほかの表は読めない（本番と同じ返事）。そもそも読もうとしないこと
    db.strays.push(`${req.method()} ${p}`)
    return route.fulfill(json({ code: '42501', message: 'permission denied' }, 403))
  })
  return db
}

/** 天気（気象庁）は外に取りに行かず、決まった空を返す（晴れ・15.2℃。予報は無し） */
async function stubWeather(page: Page) {
  const day = jstDay(0)
  await page.route('https://www.jma.go.jp/bosai/**', (route) => {
    const p = new URL(route.request().url()).pathname
    const headers = { 'access-control-allow-origin': '*' }
    if (p.endsWith('/latest_time.txt')) return route.fulfill({ status: 200, contentType: 'text/plain', headers, body: `${day}T12:00:00+09:00` })
    if (p.includes('/amedas/data/point/')) return route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify({ [`${day.replace(/-/g, '')}120000`]: { maxTemp: [16.8, 0], minTemp: [5.2, 0], precipitation24h: [0, 0], temp: [15.2, 0], wind: [2.1, 0], precipitation10m: [0, 0], precipitation1h: [0, 0], sun10m: [10, 0], sun1h: [1, 0], weather: [0, 0] } }) })
    return route.fulfill({ status: 404, headers, body: '' })
  })
}

/** 「LaRa のお店」（3D の世界）の、確認用の窓口 */
type World = { __lara?: {
  debugState(): { figure: boolean; counts: { books: number; cards: number; leaves: number; decor: number; chalk: number; inbox: number }; decor: number; area: string; shell: number; look: { turned: boolean; yaw: number; home: number; zoom: number; zoomMax: number; pan: [number, number]; to: boolean } }
  debugSetHour(h: number | null): void
  debugHotspotScreenPos(h: string): { x: number; y: number } | null
  debugLoseContext(): void
} }
/** 3D のお店が出るまで待つ。夜に走ると LaRa は寝ているので、昼の 12 時にしておく（あいさつの前に） */
async function worldReady(page: Page) {
  await page.waitForFunction(() => !!(window as unknown as World).__lara, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as World).__lara!.debugSetHour(12))
  await page.waitForFunction(() => (window as unknown as World).__lara?.debugState().figure, null, { timeout: 20_000 })
}
const oneOf = (key: string) => new RegExp(`^(${VOICE_LINES[key].map((l) => l.join('')).join('|')})$`)
/** LaRa のひとことと、知らせ（トースト）と、夜空のパネルの「ねがいごと」の結果を、出た順に覚えておく（ページの中で動く。お店側のテストと同じ）。
 *  3D が重い機械では、すぐ消えるもの（4 秒のトースト・つづけて言うひとこと・7 秒の札）を見のがすので */
function sayRecorder() {
  const w = window as unknown as { __said?: string[] }
  if (w.__said) return
  const said: string[] = (w.__said = [])
  const add = (t: string | null | undefined) => { const s = t?.trim(); if (s && !said.includes(s)) said.push(s) }
  const look = () => {
    for (const el of document.querySelectorAll('[role="status"],[role="alert"]')) add((el.textContent ?? '').replace(/\u200b/g, '').replace(/\u00a0/g, ' '))
    const note = document.querySelector('[data-testid="sky-panel"]')?.getAttribute('data-note')
    if (note) add(`note:${note}`)
  }
  new MutationObserver(look).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-note'] })
  look()
}
async function recordSays(page: Page) {
  await page.evaluate(sayRecorder)
}
/** ページを開く前から覚える（開いて読み直すたびに、はじめから） */
async function watchSays(page: Page) {
  await page.addInitScript(sayRecorder)
}
const saidSoFar = (page: Page) => page.evaluate(() => (window as unknown as { __said?: string[] }).__said ?? [])
async function expectSaid(page: Page, what: string | RegExp, timeout = 20_000) {
  await expect.poll(() => saidSoFar(page), { timeout }).toEqual(expect.arrayContaining([typeof what === 'string' ? expect.stringContaining(what) : expect.stringMatching(what)]))
}
/** 流れ星を 1 つ流して、その瞬間にねがう（重い機械では、押すのが間に合う前に流れ星が消えてしまうので、同じ一瞬の中で） */
async function wishOnMeteor(page: Page) {
  await expect(page.getByTestId('sky-wish')).toBeVisible()
  await page.evaluate(() => {
    (window as unknown as { __lara: { debugMeteor(): void } }).__lara.debugMeteor()
    document.querySelector('[data-testid="sky-wish"]')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, isPrimary: true, pointerType: 'touch' }))
  })
}
/** 夜空を見上げてもらえるスタンプ（覚えたところを見る）。来なければ、そのときの様子を添えて落ちる（原因を追えるように） */
async function expectSkyStamp(page: Page, key: string, id: string, date: string) {
  const seen = () => page.evaluate(([k, i]) => (JSON.parse(localStorage.getItem(k) ?? '{}') as { seen?: Record<string, string> }).seen?.[i], [key, id])
  try {
    await expect.poll(seen, { timeout: 20_000 }).toBe(date)
  } catch (e) {
    const now = await page.evaluate(() => ({ ms: Math.round(performance.now()), nav: (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type, sky: (window as unknown as { __lara?: { debugState(): { sky: unknown } } }).__lara?.debugState().sky, panel: !!document.querySelector('[data-testid="sky-panel"]'), button: document.querySelector('[data-testid="sky-start"]')?.textContent ?? null }))
    throw new Error(`${(e as Error).message}\nsaid: ${JSON.stringify(await saidSoFar(page))}\npage: ${JSON.stringify(now)}`, { cause: e })
  }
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
  await expect(page.getByRole('main')).toHaveCount(1)   // 読み上げで、本文までとべる目印
  await expect(page.getByText('スタンプは 1 日 1 個')).toBeVisible()
  await expect(page.getByRole('button', { name: 'LINE でログイン' })).toBeVisible()
  await expect(page.getByTestId('club-consent')).toContainText('メールアドレスやトークは見ないよ')
  await expect(page.getByTestId('club-consent')).toContainText('いつでも退会できて')
  await expect(page.getByTestId('club-consent')).toContainText('ログインすると、下のお約束に「いいよ」と言ったことになるよ。')
  await expect(page.getByRole('link', { name: 'お約束を読む' })).toBeVisible()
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

// 新しい版の案内（お店のアプリと同じ部品。src/app/updateCheck.ts）
test('club: a newer published version is noticed, and 更新 takes the app away while it is swapped', async ({ page }) => {
  test.setTimeout(120_000)
  await stubClub(page, { loggedIn: false })
  await page.route(/index\.html\?fresh=/, async (route) => {
    const res = await route.fetch()
    await route.fulfill({ response: res, body: (await res.text()) + '<!-- next -->' })
  })
  await page.goto(CLUB)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await expect(page.getByText(loose(/新しいバージョンがあります/))).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: '更新', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '新しい版に、入れかえてるよ' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'LaRa Club' })).toHaveCount(0)
})

test('club: a shared link shows the shop with a picture, and only the staff app stays out of search results', async ({ page }) => {
  // LINE や検索は、画面を動かさずに HTML だけを読む
  const html = await (await page.request.get(CLUB)).text()
  const tag = (k: string) => new RegExp(`<meta property="${k}" content="([^"]*)"`).exec(html)?.[1] ?? ''
  expect(tag('og:title')).toBe('LaRa Cafe &amp; Sweets Lab')
  expect(tag('og:description')).toContain('子連れでもいける')
  const image = new URL(tag('og:image')) // https:// から書いてあること
  expect(image.protocol).toBe('https:')
  const got = await page.request.get(image.pathname)
  expect(got.status()).toBe(200)
  expect(got.headers()['content-type']).toBe('image/jpeg')
  const size = await page.evaluate(async (b64) => { const i = new Image(); i.src = `data:image/jpeg;base64,${b64}`; await i.decode(); return [i.naturalWidth, i.naturalHeight] }, (await got.body()).toString('base64'))
  expect(size).toEqual([Number(tag('og:image:width')), Number(tag('og:image:height'))])
  expect(html).not.toContain('noindex')
  // お店のアプリ: 検索に出さない。お客さん用の絵や説明も付けない
  const staff = await (await page.request.get('./')).text()
  expect(staff).toContain('<meta name="robots" content="noindex" />')
  expect(staff).not.toContain('og:')
})

test('club: a customer phone never shows the sample card, even with the mark the shop app leaves', async ({ page }) => {
  await stubClub(page, { loggedIn: false })
  // 印だけあっても、この端末でお店のアプリにログインしていなければ、いつもの「ようこそ」
  await page.addInitScript(() => sessionStorage.setItem('lara.club.preview', JSON.stringify({ name: 'だれか' })))
  await page.goto(CLUB)
  await expect(page.getByTestId('club-says')).toHaveText('いらっしゃい。ここは LaRa の会員証だよ。')
  await expect(page.getByTestId('club-staff-bar')).toHaveCount(0)
  await expect(page.getByTestId('club-name')).toHaveCount(0)
})

test('club menu: anyone can see the menu before joining — the shown items by section, with prices and the 8 allergens, and nothing else is read', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { loggedIn: false })
  await page.goto(CLUB)
  await expect(page.getByTestId('club-says')).toHaveText('いらっしゃい。ここは LaRa の会員証だよ。')
  // はじめの画面の入口（ログインの前に見られる）
  const link = page.getByTestId('club-menu-link')
  await expect(link).toContainText('LaRa のメニューを見る')
  await expect(link).toContainText('会員でなくても見られるよ')
  expect(db.menuReads).toEqual([])
  await link.click()
  await expect(page).toHaveURL(/\/github\.io\/club\/#\/menu$/)
  await expect(page.getByRole('heading', { name: 'LaRa のメニュー' })).toBeVisible()
  await expect(page.getByTestId('club-menu-says')).toHaveText('気になるものは、あったかな？')
  // スイーツ → ドリンク → サンドイッチ の順（Sweets Lab なので、スイーツから）。その中は、お店が並べた順
  expect(await page.getByTestId('club-menu').locator('section').evaluateAll((s) => s.map((e) => e.getAttribute('aria-label')))).toEqual(['スイーツ', 'ドリンク', 'サンドイッチ'])
  await expect(page.getByTestId('menu-item-name')).toHaveText(['くるみのバナナブレッド', '日向夏レモネード', 'LaRa ブレンド', 'BLT サンド'])
  await expect(page.getByTestId('menu-item-price')).toHaveText(['¥420', '¥550', '¥500', '¥980'])
  // 「食べたよ」は会員だけ。会員でない人には、押せないボタンを見せない
  await expect(page.getByTestId('menu-ate')).toHaveCount(0)
  await expect(page.getByRole('tab')).toHaveCount(0)
  // アレルギー: まだ確かめていない品は「お店の人に聞いてね」 / 9 品目は使っていない / 使っているもの
  await expect(page.getByTestId('menu-item-allergy')).toHaveText(['アレルギーは、お店の人に聞いてね', '特定原材料（9 品目）は使っていないよ', '特定原材料（9 品目）は使っていないよ', '小麦・卵 を使っているよ'])
  await expect(page.getByTestId('club-menu-note')).toContainText('値段は税込だよ')
  await expect(page.getByTestId('club-menu-note')).toContainText('心配なときは、お店の人に聞いてね')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-menu.png`, fullPage: true })
  // 読むのは、見せる列だけ（レシピとのつながり・見せるかどうか・作った人は読まない。* も使わない）
  expect(db.menuReads.length).toBeGreaterThan(0)
  for (const sel of db.menuReads) expect(sel.split(',').sort()).toEqual(['allergens', 'blurb', 'id', 'name', 'photo', 'price', 'section', 'shop_id', 'sort', 'updated_at'])
  // ← で、はじめの画面へ。会員の表には何も聞かない
  await page.getByRole('link', { name: 'もどる' }).click()
  await expect(page.getByTestId('club-says')).toHaveText('いらっしゃい。ここは LaRa の会員証だよ。')
  expect(db.strays).toEqual([])
  expect(db.fn).toEqual([])
  expect(errors, errors.join('\n')).toEqual([])
})

test('club menu: a member finds it under the card, and before the shop has a menu, LaRa says it is coming', async ({ page }) => {
  const db = await stubClub(page, { menu: 'missing' })
  await page.goto(CLUB)
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  const link = page.getByTestId('club-menu-link')
  await expect(link).toContainText('値段とアレルギーも見られるよ')
  await link.click()
  // データベースの更新の前（表が無い）でも、こわれずに「準備しているよ」
  await expect(page.getByTestId('club-menu-soon')).toHaveText('メニューは、いま準備しているよ。オープンを楽しみにしててね。')
  await expect(page.getByTestId('menu-item')).toHaveCount(0)
  await page.getByRole('link', { name: 'もどる' }).click()
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  expect(db.strays).toEqual([])
})

test('club menu book: a member marks what they ate once a day, it stays with dishes that left the menu, LaRa notices what they like, and it is kept on the server for them alone', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { days: [jstDay()] })
  // 前に押したもの: レモンの品を 2 日分（1 つは、もうメニューに無い季節の品）
  const [far, near] = [jstDay(40), jstDay(30)]
  await page.addInitScript(([a, b]) => {
    if (localStorage.getItem('lara.club.menu:1001')) return
    localStorage.setItem('lara.club.menu:1001', JSON.stringify({ ate: {
      m4: { name: 'くるみのバナナブレッド', section: 'sweets', days: [b] },
      old: { name: '季節のレモンタルト', section: 'sweets', days: [a, b] },
    } }))
  }, [far, near])
  await page.goto(CLUB)
  // 来てくれた日は、入口のことばが「何を食べた？」になる
  const link = page.getByTestId('club-menu-link')
  await expect(link).toContainText('今日は、何を食べた？')
  await link.click()
  await expect(page.getByTestId('menu-ate')).toHaveText(['食べたよ', '飲んだよ', '飲んだよ', '食べたよ'])

  // 押すと今日の分がつく。まちがえたら、もう一度押すと消える
  const blend = page.getByRole('button', { name: 'LaRa ブレンド、飲んだよ' }), lemon = page.getByRole('button', { name: '日向夏レモネード、飲んだよ' })
  expect((await blend.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await blend.click()
  await expect(blend).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('status').filter({ hasText: 'はじめてだね。おいしかった？' })).toBeVisible()
  await blend.click()
  await expect(blend).toHaveAttribute('aria-pressed', 'false')
  // 3 回目のレモン: LaRa が好みに気づく
  await lemon.click()
  await expect(page.getByRole('status').filter({ hasText: '3回ともレモンだよ。レモンの人だね。' })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-club-menu-ate.png`, fullPage: true })

  // 食べたもの: 新しい順。メニューから下げた品も残っている。のこりの数は出さない
  await page.getByRole('tab', { name: '食べたもの' }).click()
  const list = page.getByTestId('club-ate').getByRole('button')
  await expect(list).toHaveText([/日向夏レモネード1 回$/, /くるみのバナナブレッド1 回$/, /季節のレモンタルト2 回$/])
  await expect(page.getByTestId('club-ate-says')).toHaveText('3回ともレモンだよ。レモンの人だね。')
  await expect(page.getByTestId('club-ate-note')).toContainText('お店にとどくのは、「何家族が食べたか」の数だけ。だれが食べたかは、とどかないよ。')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-ate.png`, fullPage: true })
  await list.nth(2).click()
  await expect(page.getByTestId('club-ate-item')).toContainText(`${Number(far.slice(0, 4))} 年 ${Number(far.slice(5, 7))} 月 ${Number(far.slice(8))} 日`)
  // 消せて、元に戻せる
  await page.getByTestId('club-ate-item').getByRole('button', { name: '削除する' }).click()
  await expect(list).toHaveCount(2)
  await page.getByRole('button', { name: '元に戻す' }).click()
  await expect(list).toHaveCount(3)

  // サーバー（本人だけの 1 行）にも残る。読み直しても、そのまま
  type Kept = { data: { menu?: { ate: Record<string, { days: string[] }> } } } | null
  await expect.poll(() => Object.keys((db.play as Kept)?.data.menu?.ate ?? {}).sort(), { timeout: 15_000 }).toEqual(['m2', 'm4', 'old'])
  await page.reload()
  await expect(list).toHaveCount(3)
  await page.getByRole('tab', { name: 'メニュー', exact: true }).click()
  await expect(lemon).toHaveAttribute('aria-pressed', 'true')
  expect(db.strays).toEqual([])
  expect(errors, errors.join('\n')).toEqual([])
})

test('club menu: with no signal and nothing read yet, LaRa says so instead of an endless grey page, and it appears once back online', async ({ page }) => {
  await stubClub(page, { loggedIn: false })
  await page.goto(CLUB)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const signal = (on: boolean) => page.evaluate((v) => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v })
    window.dispatchEvent(new Event(v ? 'online' : 'offline'))
  }, on)
  await signal(false)
  await page.evaluate(() => { location.hash = '#/menu' })
  await expect(page.getByTestId('club-menu-offline')).toHaveText('いま、電波がとどいていないみたい。つながったら、メニューを見せるね。')
  await signal(true)
  await expect(page.getByTestId('club-menu-offline')).toHaveCount(0)
  await expect(page.getByTestId('club-menu-says').or(page.getByTestId('club-menu-soon'))).toBeVisible()
})

test('club calendar: anyone can see when the shop is open — today in LaRa\'s words, days off and events on the month, and only the shown columns are read', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 2027-05-03（月）の昼。オープンのあと
  await page.clock.setFixedTime(new Date('2027-05-03T12:00:00+09:00'))
  const db = await stubClub(page, { loggedIn: false, calendar: calendarOf([
    shopDay({ kind: 'closed', day: '2027-05-06', last_day: '2027-05-07', title: '連休のお休み' }),
    shopDay({ kind: 'hours', day: '2027-05-04', opens: '11:00', closes: '15:00' }),
    shopDay({ kind: 'event', day: '2027-05-05', opens: '14:00', title: 'クッキーづくり', note: '材料がなくなったら、おしまい' }),
  ], '2027-04-10') })
  await page.goto(CLUB)
  const link = page.getByTestId('club-calendar-link')
  await expect(link).toHaveText('お店のカレンダーきょうは、10:00〜18:00')
  await link.click()
  await expect(page).toHaveURL(/\/github\.io\/club\/#\/calendar$/)
  await expect(page.getByTestId('club-calendar-says')).toHaveText('いま、あいてるよ。きょうは 18:00 まで。')
  const cell = (d: string) => page.locator(`[data-day="${d}"]`)
  // はじめは、きょう。終わった日は押せない
  await expect(cell('2027-05-03')).toHaveAttribute('aria-pressed', 'true')
  await expect(cell('2027-05-02')).toBeDisabled()
  await expect(cell('2027-05-06')).toHaveAttribute('data-state', 'closed')
  await expect(cell('2027-05-11')).toHaveAttribute('data-state', 'closed')
  // 日をタップすると、その日の時間と、その日のこと
  const day = page.getByTestId('club-calendar-day')
  await cell('2027-05-05').click()
  await expect(day).toHaveText(loose(/5月5日（水）.*10:00〜18:00.*14:00 から.*材料がなくなったら、おしまい/))
  await cell('2027-05-04').click()
  await expect(day).toHaveText(loose(/5月4日（火）.*11:00〜15:00/))
  await cell('2027-05-07').click()
  await expect(day).toHaveText(loose(/5月7日（金）.*お休み.*連休のお休み/))
  await expect(page.getByTestId('shop-usual')).toHaveText(loose(/月・水・木・金.*10:00〜18:00.*土・日.*09:00〜19:30.*火.*お休み/))
  await page.screenshot({ path: `screenshots/${info.project.name}-club-calendar.png`, fullPage: true })
  // 3 か月先まで
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '次の月' }).click()
  await expect(page.getByRole('heading', { name: '2027年8月' })).toBeVisible()
  await expect(page.getByRole('button', { name: '次の月' })).toBeDisabled()
  for (const r of db.calendarReads) expect(r).toMatch(/^(hours: shop_id, ?week, ?since, ?note, ?updated_at|days: id, ?shop_id, ?kind, ?day, ?last_day, ?opens, ?closes, ?title, ?note, ?updated_at)$/)
  // メニューの下にも、入口がある。会員の表には何も聞かない
  await page.getByTestId('club-menu-link').click()
  await expect(page.getByTestId('club-calendar-link')).toBeVisible()
  expect(db.strays).toEqual([])
  expect(errors, errors.join('\n')).toEqual([])
})

test('club calendar: nothing is offered until the shop has set its hours, and before the opening day LaRa says when it opens', async ({ page }) => {
  const db = await stubClub(page, { loggedIn: false, calendar: 'missing' })
  await page.goto(CLUB)
  await expect(page.getByTestId('club-menu-link')).toBeVisible()
  await expect.poll(() => db.calendarReads.length).toBeGreaterThan(1)
  await expect(page.getByTestId('club-calendar-link')).toHaveCount(0)
  // アドレスを知っていて開いても、こわれない
  await page.goto(`${CLUB}#/calendar`)
  await expect(page.getByTestId('club-calendar-soon')).toBeVisible()
  await expect(page.getByTestId('shop-month')).toHaveCount(0)
  // オープンの日が決まったら、その日を言う
  const opens = jstDay(-40), md = `${Number(opens.slice(5, 7))}月${Number(opens.slice(8))}日`
  db.calendar = calendarOf([], opens)
  await page.reload()
  await expect(page.getByTestId('club-calendar-says')).toHaveText(loose(new RegExp(`^オープンは、${md}（.）だよ。楽しみにしててね。$`)))
  await expect(page.locator(`[data-day="${jstDay(0)}"]`)).toHaveAttribute('data-state', 'before')
  // 前に見たカレンダーは、電波がなくても見られる
  await page.waitForTimeout(1500)
  await page.route(`https://${REF}.supabase.co/**`, (route) => route.abort())
  await page.reload()
  await expect(page.getByTestId('club-calendar-old')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('shop-month')).toBeVisible()
})

test('club calendar: a member finds it under the card, 「行くよ」 is not sent for a day the shop is closed, and tapping the blackboard tells today\'s hours', async ({ page }) => {
  test.setTimeout(120_000)
  // いつでも「きょうはお休み」になるように、いまの日を休みにしておく（あしたは、あいている）
  const every = [OPEN, OPEN, OPEN, OPEN, OPEN, OPEN, OPEN]
  const db = await stubClub(page, { days: [jstDay(3)], calendar: calendarOf([shopDay({ kind: 'closed', day: jstDay(0) })], '2026-01-05', every) })
  await stubWeather(page)
  db.friends = [{ id: '99999999-9999-4999-8999-000000000001', mine: null, name: 'けん' }]
  await page.goto(CLUB)
  await expect(page.getByTestId('club-calendar-link')).toContainText('お休み')
  await page.goto(`${CLUB}#/friends`)
  const signs = page.getByTestId('friend-signs')
  await signs.getByLabel(loose(/^行く日（/)).fill(jstDay(0))
  await expect(page.getByTestId('sign-shut')).toHaveText('その日は、お店がお休みだよ')
  await expect(signs.getByRole('button', { name: '「行くよ」を出す' })).toBeDisabled()
  await signs.getByLabel(loose(/^行く日（/)).fill(jstDay(-1))
  await expect(page.getByTestId('sign-shut')).toHaveCount(0)
  await expect(signs).toContainText('その日のお店は、10:00〜18:00だよ')
  await expect(signs.getByRole('button', { name: '「行くよ」を出す' })).toBeEnabled()
  // 3D のお店の黒板: お店の時間を言う
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  const line = page.getByRole('status', { name: 'LaRa のひとこと' })
  await expect(line).toBeVisible({ timeout: 15_000 })
  await expect(line).toHaveCount(0, { timeout: 30_000 })
  await expect.poll(() => page.evaluate(() => {
    const at = (window as unknown as { __lara: { debugHotspotScreenPos(h: string): { x: number; y: number } | null } }).__lara.debugHotspotScreenPos('menu')
    const el = at && document.elementFromPoint(at.x, at.y)
    if (!at || el?.tagName !== 'CANVAS') return false
    for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { clientX: at.x, clientY: at.y, pointerId: 1, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true }))
    return true
  }), { timeout: 30_000, message: 'the blackboard is in view' }).toBe(true)
  await expect(line).toContainText(/お休みだよ|つぎは/, { timeout: 10_000 })
})

test('club: opened without a signal after the login key ran out, the member card and the last menu are still there', async ({ page }, info) => {
  test.setTimeout(120_000)
  const db = await stubClub(page, { days: [jstDay(3)] })
  await page.goto(`${CLUB}#/menu`)
  await expect(page.getByTestId('menu-item')).toHaveCount(MENU.length)
  await page.goto(`${CLUB}#/`)
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  await expect(page.getByTestId('club-no')).toHaveText('No. 1001')
  await page.waitForTimeout(1500)   // 端末への書き出しは 1 秒おき
  // 前に見たものが端末に残っていても、電波があれば開いたときに必ず読みなおす（スタンプを押してもらって、すぐ開いたとき）
  const on = page.getByTestId('club-stamps').locator('li[data-on="true"]')
  const n = await on.count()
  db.days.push(jstDay(0))
  await page.reload()
  await expect(on).toHaveCount(n + 1)
  await page.waitForTimeout(1500)
  // 1 時間で切れるログインの鍵が切れていて、電波も無い（メニューも、読んでから時間がたっている）
  await page.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem('lara-club-auth') ?? 'null')
    if (s) localStorage.setItem('lara-club-auth', JSON.stringify({ ...s, expires_at: Math.floor(Date.now() / 1000) - 3600 }))
    const c = JSON.parse(localStorage.getItem('lara-club.query-cache') ?? 'null')
    for (const q of c?.clientState.queries ?? []) q.state.dataUpdatedAt = Date.now() - 3600_000
    if (c) localStorage.setItem('lara-club.query-cache', JSON.stringify(c))
  })
  await page.route(`https://${REF}.supabase.co/**`, (route) => route.abort('internetdisconnected'))
  await page.reload()
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  await expect(page.getByTestId('club-code')).toContainText('1001')
  await expect(on).toHaveCount(n + 1)
  // メニューは前に見たもの。アレルギーは変わっているかもしれないので、お店の人に聞いてもらう
  await page.getByTestId('club-menu-link').click()
  await expect(page.getByTestId('menu-item')).toHaveCount(MENU.length)
  await expect(page.getByTestId('club-menu-old')).toHaveText('いま、電波がとどいていないみたい。前に見たメニューを出しているよ。アレルギーは、お店の人に聞いてね。', { timeout: 60_000 })
  await page.screenshot({ path: `screenshots/${info.project.name}-club-menu-old.png` })
  await page.getByRole('link', { name: 'もどる' }).click()
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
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

test('club reward: half a card is celebrated, a full card brings a reward, and it goes away once the shop hands it over', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { days: Array.from({ length: 4 }, (_, i) => jstDay(i + 1)) })
  await page.goto(CLUB)
  const reward = page.getByTestId('club-reward')
  await expect(page.getByTestId('club-reward-rule')).toHaveText('10 個たまると、ごほうびが 1 つ')
  await expect(reward).toHaveCount(0)
  // 5 個目: お店からは何も渡さない。LaRa がお祝いする
  db.days.push(jstDay(0))
  await expect(page.getByTestId('club-line')).toHaveText('5 個になったよ。もう、はんぶん。ばんざーい。', { timeout: 12_000 })
  await expect(reward).toHaveCount(0)
  // 10 個目を押してもらったら、ごほうびが 1 つ（会員証のすぐ下）
  db.days.push(...Array.from({ length: 5 }, (_, i) => jstDay(i + 5)))
  await expect(reward).toContainText('ごほうびが、1 つ待ってるよ', { timeout: 12_000 })
  await expect(reward).toContainText('ほしい日に、お店で教えてね')
  // お客さんが押すところは無い（印をつけるのは、お店の人だけ）
  await expect(reward.getByRole('button')).toHaveCount(0)
  await expect(reward.getByRole('link')).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-reward.png`, fullPage: true })
  // お店で渡してもらった（会員証は開いたまま）
  db.rewards = [{ card_no: 1, created_at: new Date().toISOString() }]
  await expect(reward).toContainText('ごほうび、受け取ったよ', { timeout: 12_000 })
  await expect(reward).toHaveAttribute('data-waiting', '0')
  // 次の日には、もう出ない
  db.rewards = [{ card_no: 1, created_at: `${jstDay(1)}T03:00:00Z` }]
  await page.reload()
  await expect(page.getByTestId('club-total')).toHaveText('10 個')
  await expect(page.getByTestId('club-reward-rule')).toBeVisible()
  await expect(reward).toHaveCount(0)
  expect([...new Set(db.rewardReads)]).toEqual(['card_no,created_at'])
  expect(db.strays).toEqual([])
  expect(errors, errors.join('\n')).toEqual([])
})

test('club reward: before the database knows about rewards, the card does not promise one', async ({ page }) => {
  const db = await stubClub(page, { days: Array.from({ length: 12 }, (_, i) => jstDay(i + 1)) })
  db.rewards = 'missing'
  await page.goto(CLUB)
  await expect(page.getByTestId('club-total')).toHaveText('12 個（2 枚目）')
  await expect.poll(() => db.rewardReads.length).toBeGreaterThan(0)
  await expect(page.getByTestId('club-reward-rule')).toHaveCount(0)
  await expect(page.getByTestId('club-reward')).toHaveCount(0)
})

const KEN = { user_id: '55555555-5555-4555-8555-555555555555', display_name: 'けん', member_no: 1002 }
/** 家族でいっしょのお店の記録（この端末に覚えている分） */
const keptShop = (page: Page, part: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null') as Record<string, unknown> | null, `lara.club.${part}:f${FAMILY_ID}`)
const finds = (page: Page) => page.getByTestId('club-finds').getByRole('listitem')

test('club terms: the promise can be read before logging in and from settings — what is taken, who sees it, how to erase it, and who the shop is', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { loggedIn: false })
  await page.goto(CLUB)
  const link = page.getByRole('link', { name: 'お約束を読む' })
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await link.click()
  await expect(page.getByRole('heading', { level: 1, name: 'LaRa Club のお約束' })).toBeVisible()
  await expect(page.getByTestId('terms-says')).toHaveText('だいじなお約束だよ。おうちの人といっしょに読んでね。')
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['受け取るもの', '使いみち', '見る・直す・消す', 'お子さんへ', 'LaRa Cafe & Sweets Lab'])
  await expect(page.getByRole('region', { name: '受け取るもの' })).toContainText('メールアドレス・電話番号・LINE のトーク・LINE の友だちの一覧は、受け取りません')
  await expect(page.getByRole('region', { name: '使いみち' })).toContainText('遊んだ記録は、お店の画面には出ません')
  // 「食べたよ」: お店に出るのは家族の数だけ（5 家族から）。だれが・いつ、は出ない
  await expect(page.getByRole('region', { name: '使いみち' })).toContainText('「食べたよ」は、「何家族が食べたか」の数だけが、お店の画面に出ます（さいきん 90 日の分。5 家族より少ない品は出しません）。だれが・いつ食べたかは、出ません')
  await expect(page.getByRole('region', { name: '見る・直す・消す' })).toContainText('「退会する」を押すと、会員証・スタンプ・遊んだ記録が全部消えます')
  await expect(page.getByRole('region', { name: 'お子さんへ' })).toContainText('おうちの人といっしょに登録してね')
  // お店のこと（住所・代表・問い合わせ先・いつから）。問い合わせ先は、押せる
  const shop = page.getByTestId('terms-shop')
  await expect(shop).toContainText('宮崎県宮崎市ためし町 1-2-3')
  await expect(shop).toContainText('ためし 花子')
  const mail = shop.getByRole('link', { name: 'hello@lara-smoke.example' })
  await expect(mail).toHaveAttribute('href', 'mailto:hello@lara-smoke.example')
  expect((await mail.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await expect(page.getByTestId('terms-since')).toHaveText('2027 年 4 月 1 日から')
  // 横にはみ出さない
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-terms.png`, fullPage: true })
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page.getByRole('button', { name: 'LINE でログイン' })).toBeVisible()
  // 読むだけなら、データベースに何も聞かない
  expect(db.strays).toEqual([])
  expect(db.fn).toEqual([])
  expect(errors, errors.join('\n')).toEqual([])
})

test('club terms: a member finds the promise in settings and comes back to settings', async ({ page }) => {
  const db = await stubClub(page)
  await page.goto(`${CLUB}#/settings`)
  await page.getByRole('link', { name: /お約束を読む/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'LaRa Club のお約束' })).toBeVisible()
  await expect(page.getByTestId('terms-shop')).toContainText('ためし 花子')
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '設定' })).toBeVisible()
  expect(db.strays).toEqual([])
})

test('club terms: once customers can talk with LaRa, the promise also says an AI answers, where the words go, and that nobody is told', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('lara.club.talk.test', '1'))
  const db = await stubClub(page, { loggedIn: false })
  await page.goto(`${CLUB}#/terms`)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['受け取るもの', '使いみち', 'LaRa とのお話', '見る・直す・消す', 'お子さんへ', 'LaRa Cafe & Sweets Lab'])
  const talk = page.getByRole('region', { name: 'LaRa とのお話' })
  await expect(talk).toContainText('LaRa は AI です')
  await expect(talk).toContainText('AI の会社（アメリカの Anthropic）に送ります。向こうで 30 日間、保管されます')
  await expect(talk).toContainText('お店の人も読めません')
  await expect(talk).toContainText('おうちの人やお店に知らせることはありません')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-terms-talk.png`, fullPage: true })
  expect(db.strays).toEqual([])
})

test('club family: a code on one phone brings the family onto one card — a shared day counts once, and leaving gives everyone their own back', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 自分のお店で、どんぐりを 2 つ拾っていて、「食べたよ」も 1 つ押してある
  const mine = { v: 1, finds: { treasures: { acorn: 2 }, pickedOn: jstDay(0) }, shells: { n: 30 }, menu: { ate: { m2: { name: '日向夏レモネード', section: 'drink', days: [jstDay(2)] } } } }
  const db = await stubClub(page, { days: [jstDay(9), jstDay(2)], play: { data: mine, rev: 3 }, freshFinds: true })
  await page.goto(CLUB)
  await expect(page.getByTestId('club-total')).toHaveText('2 個')
  await expect(finds(page)).toHaveCount(1)
  await expect(page.getByTestId('club-world-link')).toContainText('スタンプで、にぎやかになるよ')
  const link = page.getByTestId('club-family-link')
  await expect(link).toHaveText('家族で 1 枚にまとめる')
  await link.click()
  await expect(page.getByTestId('family-says')).toHaveText('家族のスタンプを、1 枚にまとめられるよ。家族で来たら、1 回に 1 個。')
  await expect(page.getByTestId('family-rules')).toContainText('おたがいの呼び名と会員番号、家族のだれかが来た日が見えるよ')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-family-start.png`, fullPage: true })
  await page.getByRole('button', { name: '合言葉を作る' }).click()
  await expect(page.getByTestId('family-code')).toHaveText('482 913')
  await expect(page.getByTestId('family-code-panel')).toContainText('あと 10 分・1 回だけ使えるよ')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-family-code.png`, fullPage: true })
  // 家族が、自分のスマホで入れた（同じ日に来ていた 1 日は、1 個に数える）
  db.joins = { who: KEN, days: [jstDay(2), jstDay(5), jstDay(1)] }
  db.family = [KEN]
  db.days.push(...db.joins.days)
  await expect(page.getByText('けん さんが、入ったよ')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('family-code')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'はな さんと、けん さんの 1 枚' })).toBeVisible()
  await expect(page.getByTestId('family-says')).toHaveText('みんなで 1 枚だよ。だれの会員証でも、同じカードにたまるからね。お店も、みんなで 1 つ。')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-family.png`, fullPage: true })
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page.getByTestId('club-total')).toHaveText('4 個')
  await expect(page.getByTestId('club-stamps').locator('li[data-on="true"]')).toHaveCount(4)
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  await expect(link).toHaveText('はな さんと、けん さんの 1 枚')
  // ふえたのは前の日の分。いま押してもらったのではない
  await expect(page.getByTestId('club-fresh')).toHaveCount(0)
  // LaRa のお店も、みんなで 1 つ。合言葉を作った人のお店が、そのまま家族のお店になる（「食べたよ」は入らない）
  await expect(page.getByTestId('club-world-link')).toContainText('家族みんなで、1 つのお店だよ')
  await expect(finds(page)).toHaveCount(1)
  await expect.poll(async () => (await keptShop(page, 'shells'))?.n).toBe(30)
  expect(db.familyPlay).toMatchObject({ data: { finds: { treasures: { acorn: 2 } } } })
  expect((db.familyPlay as { data: object }).data).not.toHaveProperty('menu')
  // 家族が、自分のスマホで四つ葉を拾った → このスマホにも出る。このスマホで貝がらがふえた → 家族のお店に入る（自分のお店の分は、そのまま）
  const ours = db.familyPlay as { data: Record<string, { treasures: object }>; rev: number }
  db.familyPlay = { data: { ...ours.data, finds: { ...ours.data.finds, treasures: { acorn: 2, clover: 1 } } }, rev: ours.rev + 1 }
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(finds(page)).toHaveCount(2)
  await page.evaluate((k) => {
    const v = JSON.parse(localStorage.getItem(k)!) as { n: number }
    localStorage.setItem(k, JSON.stringify({ ...v, n: v.n + 12 })); window.dispatchEvent(new Event('lara-shells'))
  }, `lara.club.shells:f${FAMILY_ID}`)
  await expect.poll(() => (db.familyPlay as unknown as { data: { shells: { n: number } } }).data.shells.n, { timeout: 15_000 }).toBe(42)
  expect((db.play as unknown as { data: { shells: { n: number } } }).data.shells.n).toBe(30)
  expect((await kept(page, 'shells'))?.n).toBe(30)
  // 家族のだれかが押してもらうと、このカードにも出る
  db.days.push(jstDay(0))
  await expect(page.getByTestId('club-fresh')).toHaveText('スタンプを押してもらったよ', { timeout: 12_000 })
  await expect(page.getByTestId('club-total')).toHaveText('5 個')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-family-card.png`, fullPage: true })
  // ぬける: 聞いてから。自分が押してもらった分に戻る
  await link.click()
  await page.getByRole('button', { name: '家族のカードからぬける' }).click()
  const ask = page.getByRole('alertdialog', { name: '家族のカードからぬけますか？' })
  await expect(ask).toContainText('スタンプも LaRa のお店も、自分の分に戻ります')
  await ask.getByRole('button', { name: 'ぬける' }).click()
  await expect(page.getByTestId('family-says')).toContainText('1 枚にまとめられるよ')
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page.getByTestId('club-total')).toHaveText('3 個')
  await expect(link).toHaveText('家族で 1 枚にまとめる')
  // お店の持ち主は、家族で遊んだ続きを、自分のお店として持って出る（2 回足されない・「食べたよ」は自分の分のまま）
  await expect(page.getByTestId('club-world-link')).toContainText('スタンプで、にぎやかになるよ')
  await expect(finds(page)).toHaveCount(2)
  await expect.poll(async () => (await kept(page, 'shells'))?.n).toBe(42)
  expect(await keptShop(page, 'shells')).toBeNull()
  await page.waitForTimeout(5000)   // 遊んでから送るまでの時間（4 秒）を待っても、ふえも減りもしない
  expect((db.play as unknown as { data: object }).data).toMatchObject({ shells: { n: 42 }, menu: mine.menu })
  expect(db.fn.map((f) => f.body)).toEqual([{ action: 'family_code' }, { action: 'family_leave' }])
  expect(db.fn.every((f) => f.auth === `Bearer ${db.token}`)).toBe(true)
  expect(db.strays).toEqual([])
  expect(errors, errors.join('\n')).toEqual([])
})

test('club family: typing the code from the other phone joins, a wrong one is said kindly, and anyone can be taken off the card', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay(9)] })
  await page.goto(`${CLUB}#/settings`)
  await page.getByRole('link', { name: /家族で 1 枚にまとめる/ }).click()
  const code = page.getByLabel('合言葉（6 けたの数字）'), join = page.getByRole('button', { name: '家族のカードにする' })
  await code.fill('123')
  await join.click()
  await expect(page.getByRole('alert')).toHaveText('合言葉は、6 けたの数字だよ。')
  expect(db.fn).toEqual([])
  await code.fill('111 111')
  await join.click()
  await expect(page.getByRole('alert')).toHaveText('合言葉がちがうか、古いみたい。もう一度見せてもらってね。')
  db.joins = { who: KEN, days: [jstDay(1), jstDay(4)], shop: { v: 1, finds: { treasures: { clover: 3 }, pickedOn: jstDay(1) }, shells: { n: 77 } } }
  await code.fill('２７１ ８２８')   // 全角の数字でも
  await join.click()
  await expect(page.getByText('家族のカードになったよ')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'はな さんと、けん さんの 1 枚' })).toBeVisible()
  expect(db.fn.map((f) => f.body)).toEqual([{ action: 'family_join', code: '111111' }, { action: 'family_join', code: '271828' }])
  // 入った人は、合言葉を作った人のお店で遊ぶ。自分のお店は、とっておく
  await expect.poll(async () => (await keptShop(page, 'shells'))?.n).toBe(77)
  expect((await kept(page, 'finds'))?.treasures).toEqual({})
  await page.getByRole('button', { name: 'けん さんをはずす' }).click()
  const ask = page.getByRole('alertdialog', { name: 'けん さんをはずしますか？' })
  await ask.getByRole('button', { name: 'はずす' }).click()
  await expect(page.getByText('けん さんを、はずしたよ')).toBeVisible()
  expect(db.fn.at(-1)!.body).toEqual({ action: 'family_leave', who: KEN.user_id })
  await page.goto(CLUB)
  await expect(page.getByTestId('club-total')).toHaveText('1 個')
  // 自分のお店に戻る（家族のお店の四つ葉は、ついてこない）
  await expect(page.getByTestId('club-world-link')).toContainText('スタンプで、にぎやかになるよ')
  await expect(finds(page)).toHaveCount(0)
  expect(JSON.stringify(db.play)).not.toContain('clover')
  expect(db.strays).toEqual([])
})

test('club family: taken off the card while the app is open — the card goes back to its own shop, and nothing of the family\'s shop stays on this phone', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, finds: { treasures: { acorn: 2 }, pickedOn: jstDay(0) }, shells: { n: 5 } }, rev: 1 }, freshFinds: true })
  db.family = [KEN]; db.joined = true; db.days.push(jstDay(3))
  db.familyPlay = { data: { v: 1, finds: { treasures: { clover: 1, star: 1, bean: 1 }, pickedOn: jstDay(0) }, shells: { n: 77 } }, rev: 4 }
  await page.goto(CLUB)
  await expect(page.getByTestId('club-total')).toHaveText('2 個')
  await expect(finds(page)).toHaveCount(3)
  await expect.poll(async () => (await keptShop(page, 'shells'))?.n).toBe(77)
  // 家族のだれかが、この人をはずした
  db.family = []; db.familyPlay = null; db.days.pop()
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByTestId('club-family-link')).toHaveText('家族で 1 枚にまとめる')
  await expect(page.getByTestId('club-world-link')).toContainText('スタンプで、にぎやかになるよ')
  await expect(finds(page)).toHaveCount(1)
  await expect(page.getByTestId('club-total')).toHaveText('1 個')
  expect(await page.evaluate((id) => Object.keys(localStorage).filter((k) => k.endsWith(`:f${id}`)), FAMILY_ID)).toEqual([])
  expect((await kept(page, 'shells'))?.n).toBe(5)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(db.strays).toEqual([])
})

test('club family: a family without the shared-shop table yet keeps playing in their own shops', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, finds: { treasures: { acorn: 2 }, pickedOn: jstDay(0) } }, rev: 1 }, freshFinds: true })
  db.family = [KEN]; db.familyPlay = 'missing'
  await page.goto(CLUB)
  await expect(page.getByTestId('club-family-link')).toHaveText('はな さんと、けん さんの 1 枚')
  await expect(finds(page)).toHaveCount(1)
  await expect(page.getByTestId('club-world-link')).toContainText('スタンプで、にぎやかになるよ')
  await expect(page.getByText('スマホを替えても、ちゃんと残るよ')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(db.strays).toEqual([])
})

test('club world: a family plays in one shop — the shells and the catch of the day are the family\'s, the bait is each phone\'s own', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay(3)], play: { data: { v: 1, shells: { n: 5 } }, rev: 1 } })
  db.family = [KEN]; db.joined = true
  db.familyPlay = { data: { v: 1, shells: { n: 77 }, fish: { caught: {}, day: jstDay(0), used: 6, more: 0, taught: true } }, rev: 4 }
  await stubWeather(page)
  await page.goto(`${CLUB}#/world`)
  await expect(page.getByTestId('shell-chip')).toHaveAttribute('data-shells', '77', { timeout: 20_000 })
  // 家族が今日のえさを使いきっていても、このスマホのえさは減っていない
  expect((await keptShop(page, 'fish'))?.used ?? 0).toBe(0)
  expect((await kept(page, 'shells'))?.n).toBe(5)
  expect(db.strays).toEqual([])
})

test('club family: before the database knows about families, the card says nothing about it', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay(9)] })
  db.family = 'missing'
  await page.goto(CLUB)
  await expect(page.getByTestId('club-total')).toHaveText('1 個')
  await expect(page.getByTestId('club-family-link')).toHaveCount(0)
  await page.goto(`${CLUB}#/family`)
  await expect(page.getByTestId('club-total')).toHaveText('1 個')
  await page.goto(`${CLUB}#/settings`)
  await expect(page.getByRole('textbox', { name: '呼び名' })).toHaveValue('はな')
  await expect(page.getByText('家族のカード')).toHaveCount(0)
})

const KID_ID = '77777777-7777-4777-8777-0000000000aa'

// ===== お店でできた友だち ①（合言葉で、友だちになる） =====
test('club friends: a code on this phone makes a friend at the shop — the friend shows by name only, and can be taken off quietly', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { days: [jstDay()] })
  db.friends = []
  await page.goto(`${CLUB}#/settings`)
  const row = page.getByRole('link', { name: /お店の友だち/ })
  await expect(row).toContainText('お店でなかよくなった人と、合言葉で')
  await row.click()
  await expect(page.getByRole('heading', { name: 'お店の友だち', level: 1 })).toBeVisible()
  await expect(page.getByTestId('friends-says')).toHaveText('お店でなかよくなった人と、友だちになれるよ。となりにいるときに、合言葉を見せっこしてね。')
  await expect(page.getByTestId('friends-empty')).toHaveText('友だちは、まだいないよ')
  // 子どもを入れていない間は、「だれの友だち？」を聞かない
  await expect(page.getByTestId('friends-who')).toHaveCount(0)
  await expect(page.getByTestId('friends-rules')).toContainText('友だちに見えるのは、呼び名だけ。会員番号も、来た日も、食べたものも、見えないよ。')
  await expect(page.getByTestId('friends-rules')).toContainText('メッセージは、送れないよ。')
  expect(db.friendFn).toEqual([])
  await page.getByRole('button', { name: '合言葉を作る' }).click()
  const panel = page.getByTestId('friend-code-panel')
  await expect(page.getByTestId('friend-code')).toHaveText('593 716')
  await expect(panel).toContainText('友だちのスマホの「お店の友だち」に、この数字を入れてね')
  await expect(panel).toContainText('あと 10 分・1 回だけ使えるよ')
  // 合言葉を出している間は、入れる欄をしまう
  await expect(page.getByRole('form', { name: '合言葉を入れる' })).toHaveCount(0)
  expect(db.friendFn).toEqual([{ body: { action: 'friend_code' }, auth: `Bearer ${db.token}` }])
  await page.screenshot({ path: `screenshots/${info.project.name}-club-friends-code.png` })
  // 相手が合言葉を入れた → 名前を呼んで、合言葉をしまう
  db.friends.push({ id: '99999999-9999-4999-8999-000000000001', mine: null, name: 'けん' })
  await expect(page.getByText('けん さんと、友だちになったよ')).toBeVisible({ timeout: 10_000 })
  await expect(panel).toHaveCount(0)
  await expect(page.getByTestId('friends-says')).toHaveText('お店でできた友だちだよ。また会えるといいね。')
  const list = page.getByRole('region', { name: 'はな さんの友だち' })
  await expect(list.getByRole('button', { name: 'けん さんをはずす' })).toBeVisible()
  // 相手のことは、呼び名のほかは出ない
  await expect(list).toHaveText(loose(/^はな さんの友だちけん さんはずす伝言をのこす「今いるよ」「行くよ」を見せる$/))
  await expect(page.locator('#root')).not.toContainText(/No\.|1002/)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-friends.png` })
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page.getByRole('link', { name: /お店の友だち/ })).toContainText('1 人')
  await page.getByRole('link', { name: /お店の友だち/ }).click()
  // はずす: 確かめてから。相手には知らせない
  await page.getByRole('button', { name: 'けん さんをはずす' }).click()
  const ask = page.getByRole('alertdialog', { name: 'けん さんを、友だちからはずしますか？' })
  await expect(ask).toContainText('相手には、知らせません。相手の画面からも、消えます。合言葉があれば、また友だちになれます')
  await ask.getByRole('button', { name: 'やめる' }).click()
  await expect(ask).toHaveCount(0)
  expect(db.friendFn).toHaveLength(1)
  await page.getByRole('button', { name: 'けん さんをはずす' }).click()
  await ask.getByRole('button', { name: 'はずす' }).click()
  await expect(page.getByText('けん さんを、はずしたよ')).toBeVisible()
  await expect(page.getByTestId('friends-empty')).toBeVisible()
  expect(db.friendFn.at(-1)!.body).toEqual({ action: 'friend_remove', id: '99999999-9999-4999-8999-000000000001' })
  expect(db.friends).toEqual([])
  // 会員証や家族の頼みごと（club-auth のほかの入口）には、何も届いていない
  expect(db.fn).toEqual([])
  expect(db.strays).toEqual([])
  expect(errors).toEqual([])
})

test('club friends: typing the other phone\'s code joins — grown-ups with grown-ups and children with children, and what went wrong is said kindly', async ({ page }, info) => {
  const db = await stubClub(page, { days: [jstDay()] })
  db.friends = []
  db.kids = [{ id: KID_ID, user_id: USER_ID, name: 'ぽぽ', data: {}, rev: 1 }]
  await page.goto(`${CLUB}#/friends`)
  const who = page.getByTestId('friends-who')
  await expect(who.getByRole('button')).toHaveText(['はな さん', 'ぽぽ'])
  await expect(who.getByRole('button', { name: 'はな さん' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('friends-empty')).toHaveText('はな さんの友だちは、まだいないよ')
  const code = page.getByLabel('合言葉（6 けたの数字）'), join = page.getByRole('button', { name: '友だちになる' })
  const said = page.locator('p[role="alert"]')
  await code.fill('123')
  await join.click()
  await expect(said).toHaveText('合言葉は、6 けたの数字だよ。')
  expect(db.friendFn).toEqual([])
  await code.fill('111 111')
  await join.click()
  await expect(said).toHaveText('合言葉がちがうか、古いみたい。もう一度見せてもらってね。')
  // 子どもの合言葉を、おとなの分として入れた → 合わせてね、と言う
  db.friendJoins = { name: 'るる', kid: true }
  await code.fill('３１４ １５９')   // 全角の数字でも
  await join.click()
  await expect(said).toHaveText('おとなどうし・子どもどうしだけだよ。「だれの友だち？」を、合わせてね。')
  expect(db.friends).toEqual([])
  // 「だれの友だち？」を子どもに → その子の分として届く
  await who.getByRole('button', { name: 'ぽぽ' }).click()
  await expect(said).toHaveCount(0)
  await expect(page.getByTestId('friends-empty')).toHaveText('ぽぽの友だちは、まだいないよ')
  await join.click()
  await expect(page.getByText('るると、友だちになったよ')).toBeVisible()
  await expect(page.getByRole('region', { name: 'ぽぽの友だち' }).getByRole('button', { name: 'るるをはずす' })).toBeVisible()
  expect(db.friendFn.map((f) => f.body)).toEqual([
    { action: 'friend_join', code: '111111' }, { action: 'friend_join', code: '314159' }, { action: 'friend_join', code: '314159', kid: KID_ID },
  ])
  expect(db.friendFn.every((f) => f.auth === `Bearer ${db.token}`)).toBe(true)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-friends-kid.png` })
  // 自分の分にもどすと、子どもの友だちは出ない（ひとりずつ）
  await who.getByRole('button', { name: 'はな さん' }).click()
  await expect(page.getByTestId('friends-empty')).toHaveText('はな さんの友だちは、まだいないよ')
  // もう友だちの相手の合言葉を、もう一度入れた
  await who.getByRole('button', { name: 'ぽぽ' }).click()
  await code.fill('314159')
  await join.click()
  await expect(page.getByText('るるとは、もう友だちだよ')).toBeVisible()
  expect(db.friends).toHaveLength(1)
  // お店に来ていない日は、合言葉を作れない
  db.friendNotToday = true
  await page.getByRole('button', { name: '合言葉を作る' }).click()
  await expect(said).toHaveText('友だちになれるのは、お店に来た日だけだよ。スタンプをもらってから、もう一度ためしてね。')
  await expect(page.getByTestId('friend-code-panel')).toHaveCount(0)
  expect(db.friendFn.at(-1)!.body).toEqual({ action: 'friend_code', kid: KID_ID })
  expect(db.strays).toEqual([])
})

test('club friend notes: on a shop day a note is left from chosen words — never typed — and the friend\'s note is handed over in LaRa\'s words', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { days: [jstDay()] })
  const F1 = '99999999-9999-4999-8999-000000000001'
  // けん さんから 1 通、あずかっている（宮崎弁・メニューの名前入り・宮崎のことば）。知らない番号は、出さない
  db.friends = [{ id: F1, mine: null, name: 'けん', got: { w: ['yaho', 'ate:m2', 'jaga'], m: true } }, { id: '99999999-9999-4999-8999-000000000002', mine: null, name: 'みお', got: { w: ['no_such_word', 'call_me_0901234'] } }]
  await page.goto(`${CLUB}#/friends`)
  await expect(page.getByTestId('friends-says')).toHaveText('友だちから、伝言をあずかってるよ。')
  const got = page.getByTestId('friend-got')
  await expect(got).toHaveCount(1)
  await expect(got).toHaveText('けん さんから、あずかってるよやっほー日向夏レモネード食べたじじゃがじゃが（そうそう！）')
  await expect(page.locator('#root')).not.toContainText(/call_me|no_such/)
  await expect(page.getByTestId('friends-rules')).toContainText('伝言は、友だちがつぎにお店に来たときに、わたすよ。読んだかどうかは、分からないよ。')
  expect(await mismatchedLabels(page)).toEqual([])

  // 言葉を選ぶ: 文字を打つところは無い
  await page.getByRole('button', { name: 'けん さんに伝言をのこす' }).click()
  const sheet = page.getByRole('dialog', { name: 'けん さんへの伝言' })
  await expect(sheet).toBeVisible()
  await expect(sheet.locator('input, textarea, [contenteditable]')).toHaveCount(0)
  const send = sheet.getByRole('button', { name: 'あずける' })
  await expect(send).toBeDisabled()
  const chosen = sheet.getByRole('region', { name: 'えらんだ言葉' })
  await expect(chosen).toContainText('下から、言葉を 3 つまでと、絵を 1 つえらべるよ。文字は、打てないよ。')
  await expect(sheet.getByRole('list', { name: 'あいさつ' }).getByRole('button')).toHaveCount([12, 1, 7, 10].includes(+jstDay(0).slice(5, 7)) ? 7 : 6)
  await sheet.getByRole('button', { name: 'やっほー', exact: true }).click()
  await expect(chosen).toContainText('えらんだ言葉（1 / 3）')
  await expect(send).toBeEnabled()
  // 〇〇 には、お店のメニューから選んだものが入る
  await sheet.getByRole('button', { name: 'お店と村のこと' }).click()
  await sheet.getByRole('button', { name: '〇〇食べたよ' }).click()
  const pick = sheet.getByRole('group', { name: '〇〇 に入れるもの' })
  await expect(pick).toContainText('どれにする？')
  await expect(pick.getByRole('button')).toHaveCount(4)
  await pick.getByRole('button', { name: '日向夏レモネード' }).click()
  await expect(pick).toHaveCount(0)
  await expect(chosen.getByRole('button', { name: /日向夏レモネード食べたよ/ })).toBeVisible()
  // まだ何もつっていないと、魚は選べない（わけを言う）
  await sheet.getByRole('button', { name: '〇〇つれたよ' }).click()
  await expect(pick).toHaveText('まだ、つれていないみたい。村のさんばしで、つってみてね。')
  await sheet.getByRole('button', { name: '〇〇つれたよ' }).click()
  await expect(pick).toHaveCount(0)
  // 宮崎弁にする: できる言葉だけ、かわる
  await sheet.getByRole('button', { name: '宮崎弁にする' }).click()
  await expect(chosen.getByRole('button', { name: /日向夏レモネード食べたじ/ })).toBeVisible()
  await expect(chosen.getByRole('button', { name: /やっほー/ })).toBeVisible()
  // 3 つまで。大事な気持ちは、宮崎弁にしない
  await sheet.getByRole('button', { name: 'きもち' }).click()
  await sheet.getByRole('button', { name: 'この前のこと、ちょっとかなしかった' }).click()
  await expect(chosen).toContainText('えらんだ言葉（3 / 3）')
  await expect(chosen).toContainText('おうちの人にも、話してみる？')
  await expect(chosen).toContainText('3 つえらんだよ。かえるときは、上の言葉をおしてね。')
  await expect(sheet.getByRole('list', { name: 'きもち' }).getByRole('button', { name: 'てげ楽しかった' })).toBeDisabled()
  expect(await mismatchedLabels(page)).toEqual([])
  // 色がかわりきってから、写真をとる
  await expect(sheet.getByRole('button', { name: 'この前のこと、ちょっとかなしかった' }).last()).toHaveCSS('color', 'rgb(255, 255, 255)')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-friend-note.png` })
  // 上の言葉をおすと、とれる。えらび直せる
  await chosen.getByRole('button', { name: /やっほー/ }).click()
  await expect(chosen).toContainText('えらんだ言葉（2 / 3）')
  await sheet.getByRole('button', { name: '宮崎のことば' }).click()
  await expect(sheet.getByRole('list', { name: '宮崎のことば' }).getByRole('button')).toHaveCount(12)
  await sheet.getByRole('button', { name: /^おおきん/ }).click()
  expect(db.friendFn).toEqual([])
  await send.click()
  await expect(page.getByText('けん さんへの伝言を、あずかったよ。つぎにお店に来たら、わたすね。')).toBeVisible()
  await expect(sheet).toHaveCount(0)
  // サーバーへ行くのは、言葉の番号だけ
  expect(db.friendFn).toEqual([{ body: { action: 'friend_note', id: F1, words: ['ate:m2', 'sad', 'ookin'], miyazaki: true }, auth: `Bearer ${db.token}` }])
  const sent = page.getByTestId('friend-sent')
  await expect(sent).toHaveText('あずけた伝言取り消す日向夏レモネード食べたじこの前のこと、ちょっとかなしかったおおきん（ありがとう）')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-friend-notes.png`, fullPage: true })
  // かえる: 前にあずけたものから始まる
  await page.getByRole('button', { name: 'けん さんに伝言をかえる' }).click()
  await expect(chosen).toContainText('えらんだ言葉（3 / 3）')
  await expect(sheet.getByRole('button', { name: '宮崎弁にする' })).toHaveAttribute('aria-pressed', 'true')
  await sheet.getByRole('button', { name: 'やめる' }).click()
  await expect(sheet).toHaveCount(0)
  expect(db.friendFn).toHaveLength(1)
  // 取り消す: 確かめてから
  await page.getByRole('button', { name: 'けん さんへの伝言を取り消す' }).click()
  const ask = page.getByRole('alertdialog', { name: 'けん さんへの伝言を、取り消しますか？' })
  await expect(ask).toContainText('取り消すと、もどせません。伝言は、お店に来た日にだけ、あずけられます')
  await ask.getByRole('button', { name: '取り消す' }).click()
  await expect(page.getByText('けん さんへの伝言を、取り消したよ')).toBeVisible()
  await expect(sent).toHaveCount(0)
  expect(db.friendFn.at(-1)!.body).toEqual({ action: 'friend_note_clear', id: F1 })
  await expect(page.getByRole('button', { name: 'けん さんに伝言をのこす' })).toBeVisible()
  expect(db.fn).toEqual([])
  expect(db.strays).toEqual([])
  expect(errors).toEqual([])
})

test('club friend stamps: one picture can ride along with a note or stand alone — chosen, never typed, and only its number is sent', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { days: [jstDay()] })
  const F1 = '99999999-9999-4999-8999-000000000001'
  // けん さんからは言葉と絵、みお さんからは絵だけ。知らない番号の絵だけの伝言は、出さない
  db.friends = [
    { id: F1, mine: null, name: 'けん', got: { w: ['yaho'], s: 'banzai' } },
    { id: '99999999-9999-4999-8999-000000000002', mine: null, name: 'みお', got: { w: [], s: 'luru_grin' } },
    { id: '99999999-9999-4999-8999-000000000003', mine: null, name: 'そら', got: { w: [], s: 'call_me_0901234' } },
  ]
  await page.goto(`${CLUB}#/friends`)
  const got = page.getByTestId('friend-got')
  await expect(got).toHaveCount(2)
  await expect(got.nth(0)).toHaveText('けん さんから、あずかってるよやっほー')
  await expect(got.nth(0).getByRole('img', { name: '絵: LaRa のばんざい' })).toBeVisible()
  await expect(got.nth(1)).toHaveText('みお さんから、あずかってるよ')
  await expect(got.nth(1).getByRole('img', { name: '絵: LuRu のにやり' })).toBeVisible()
  await expect(page.locator('#root')).not.toContainText(/call_me/)
  // 絵が、本当に読みこめている
  await expect.poll(() => page.getByTestId('note-stamp-shown').evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).naturalWidth > 0))).toEqual([true, true])
  expect(await mismatchedLabels(page)).toEqual([])

  await page.getByRole('button', { name: 'けん さんに伝言をのこす' }).click()
  const sheet = page.getByRole('dialog', { name: 'けん さんへの伝言' })
  const send = sheet.getByRole('button', { name: 'あずける' })
  const chosen = sheet.getByRole('region', { name: 'えらんだ言葉' })
  await expect(send).toBeDisabled()
  // 絵の引き出し: LaRa の 6 つと、LuRu の 6 つ。文字を打つところは無い
  await sheet.getByRole('button', { name: '絵', exact: true }).click()
  const lara = sheet.getByRole('list', { name: 'LaRa の絵' }), luru = sheet.getByRole('list', { name: 'LuRu の絵' })
  const stamps = sheet.getByTestId('note-stamps').getByRole('button')
  await expect(lara.getByRole('button')).toHaveText(['にこにこ', 'なみだ', 'ぺこり', 'びっくり', 'ばんざい', 'ゆびきり'])
  await expect(luru.getByRole('button')).toHaveText(['にやり', 'なみだ', 'ぺこり', 'びっくり', 'ばんざい', 'ゆびきり'])
  // まだ友だちを選んでいない人には、LaRa から
  await expect(sheet.getByTestId('note-stamps').getByRole('heading')).toHaveText(['LaRa の絵', 'LuRu の絵'])
  await expect(sheet.getByTestId('note-words')).toHaveCount(0)
  await expect(sheet.locator('input, textarea, [contenteditable]')).toHaveCount(0)
  await expect.poll(() => stamps.locator('img').evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true)
  // 絵だけでも、あずけられる。えらべるのは 1 つ（べつの絵を押すと、入れかわる）
  await lara.getByRole('button', { name: 'ばんざい', exact: true }).click()
  await expect(lara.getByRole('button', { name: 'ばんざい', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(sheet.getByTestId('note-stamp')).toHaveText('絵: LaRa のばんざいとる')
  await expect(send).toBeEnabled()
  await luru.getByRole('button', { name: 'ゆびきり', exact: true }).click()
  await expect(sheet.getByTestId('note-stamps').locator('[aria-pressed="true"]')).toHaveText(['ゆびきり'])
  await expect(sheet.getByTestId('note-stamp')).toHaveText('絵: LuRu のゆびきりとる')
  // 言葉もいっしょに
  await sheet.getByRole('button', { name: 'あいさつ' }).click()
  await sheet.getByRole('button', { name: 'やっほー', exact: true }).click()
  await expect(chosen).toContainText('えらんだ言葉（1 / 3）')
  await sheet.getByRole('button', { name: '絵', exact: true }).click()
  expect(await mismatchedLabels(page)).toEqual([])
  // 写真は、色の切りかわりが終わってから
  await expect(sheet.getByRole('button', { name: '絵', exact: true })).toHaveCSS('color', 'rgb(255, 255, 255)')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-friend-stamps.png` })
  expect(db.friendFn).toEqual([])
  await send.click()
  await expect(page.getByText('けん さんへの伝言を、あずかったよ。つぎにお店に来たら、わたすね。')).toBeVisible()
  await expect(sheet).toHaveCount(0)
  // サーバーへ行くのは、番号だけ
  expect(db.friendFn).toEqual([{ body: { action: 'friend_note', id: F1, words: ['yaho'], stamp: 'luru_promise' }, auth: `Bearer ${db.token}` }])
  const sent = page.getByTestId('friend-sent')
  await expect(sent).toHaveText('あずけた伝言取り消すやっほー')
  await expect(sent.getByRole('img', { name: '絵: LuRu のゆびきり' })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-club-friend-stamps-sent.png`, fullPage: true })

  // かえる: 前にあずけた絵から始まる。言葉をとって、絵だけにする
  await page.getByRole('button', { name: 'けん さんに伝言をかえる' }).click()
  await expect(sheet.getByTestId('note-stamp')).toHaveText('絵: LuRu のゆびきりとる')
  await chosen.getByRole('button', { name: /^やっほー/ }).click()
  await expect(send).toBeEnabled()
  await send.click()
  await expect(sheet).toHaveCount(0)
  expect(db.friendFn.at(-1)!.body).toEqual({ action: 'friend_note', id: F1, words: [], stamp: 'luru_promise' })
  await expect(sent).toHaveText('あずけた伝言取り消す')
  await expect(sent.getByRole('img', { name: '絵: LuRu のゆびきり' })).toBeVisible()
  // 絵もとると、あずけられない
  await page.getByRole('button', { name: 'けん さんに伝言をかえる' }).click()
  await sheet.getByTestId('note-stamp').click()
  await expect(sheet.getByTestId('note-stamp')).toHaveCount(0)
  await expect(send).toBeDisabled()
  await sheet.getByRole('button', { name: 'やめる' }).click()
  await expect(sheet).toHaveCount(0)
  expect(db.friendFn).toHaveLength(2)
  expect(db.fn).toEqual([])
  expect(db.strays).toEqual([])
  expect(errors).toEqual([])
})

test('club friend notes: not from home — a note can only be left on a day at the shop, a child\'s note shows under the child, and taking one back works anywhere', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { days: [jstDay(3)] })
  db.kids = [{ id: KID_ID, user_id: USER_ID, name: 'ぽぽ', data: {}, rev: 1 }]
  const F1 = '99999999-9999-4999-8999-000000000001', F2 = '99999999-9999-4999-8999-000000000002'
  db.friends = [{ id: F1, mine: null, name: 'けん', sent: { w: ['again'] } }, { id: F2, mine: KID_ID, name: 'るる', got: { w: ['thanks_play', 'caught:aji'] } }]
  await page.goto(`${CLUB}#/friends`)
  const mine = page.getByRole('region', { name: 'はな さんの友だち' })
  await expect(mine.getByTestId('friend-sent')).toContainText('またあそぼう')
  await expect(page.getByTestId('friend-got')).toHaveCount(0)
  // 今日はお店に来ていない → 選ぶ画面は開かず、わけを言う
  await page.getByRole('button', { name: 'けん さんに伝言をかえる' }).click()
  await expect(page.getByText('伝言は、お店に来た日にのこせるよ。スタンプをもらってから、もう一度ためしてね。')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(db.friendFn).toEqual([])
  // 取り消すのは、家からでもできる
  await page.getByRole('button', { name: 'けん さんへの伝言を取り消す' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '取り消す' }).click()
  await expect(mine.getByTestId('friend-sent')).toHaveCount(0)
  expect(db.friendFn.map((f) => f.body)).toEqual([{ action: 'friend_note_clear', id: F1 }])
  // 子どもの友だちからの伝言は、その子のところに出る（魚の名前は、つり図鑑の名前で）
  await page.getByTestId('friends-who').getByRole('button', { name: 'ぽぽ' }).click()
  await expect(page.getByRole('region', { name: 'ぽぽの友だち' }).getByTestId('friend-got')).toHaveText('るるから、あずかってるよあそんでくれてありがとうアジつれたよ')
  expect(await mismatchedLabels(page)).toEqual([])
  expect(db.strays).toEqual([])
  expect(errors).toEqual([])
})

test('club friend signs: nothing shows until a friend is chosen — 「今いるよ」 and 「行くよ」 go out by hand, to chosen friends only, and can be taken back', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { days: [jstDay()] })
  const F1 = '99999999-9999-4999-8999-000000000001', F2 = '99999999-9999-4999-8999-000000000002'
  // けん さんは、こちらに見せると選んでいて、いま来ている・あしたも来る。みお さんのは、何も見えない
  db.friends = [{ id: F1, mine: null, name: 'けん', here: true, coming: jstDay(-1) }, { id: F2, mine: null, name: 'みお' }]
  await page.goto(`${CLUB}#/friends`)
  await expect(page.getByTestId('friends-says')).toHaveText('友だちが、いまお店にいるよ。')
  const rows = page.getByTestId('friend-row')
  await expect(rows.nth(0).getByTestId('friend-sign')).toHaveText('いま、お店にいるよあした、来るよ')
  await expect(rows.nth(1).getByTestId('friend-sign')).toHaveCount(0)
  // はじめは、だれにも見せていない。時間を入れるところも、文字を書くところも無い
  const signs = page.getByTestId('friend-signs')
  await expect(signs.getByRole('heading', { name: '来ることを、知らせる' })).toBeVisible()
  await expect(page.getByTestId('friend-signs-who')).toHaveText('「見せる」をオンにした友だちにだけ、見えるよ。まだ、だれにも見せていないよ。')
  await expect(page.getByRole('switch')).toHaveCount(2)
  for (const sw of await page.getByRole('switch').all()) await expect(sw).not.toBeChecked()
  await expect(signs.locator('input')).toHaveCount(1)
  await expect(signs.locator('input[type="date"]')).toHaveAttribute('min', jstDay())
  await expect(signs.locator('input[type="date"]')).toHaveAttribute('max', jstDay(-14))
  await expect(page.locator('textarea, input[type="time"], input[type="text"]:not([inputmode="numeric"])')).toHaveCount(0)
  expect(db.friendFn).toEqual([])
  // 出しても、見せる友だちを選ぶまでは、だれにも見えない（選んでね、と言う）
  await signs.getByRole('button', { name: '「今いるよ」を出す' }).click()
  await expect(page.getByText('「今いるよ」を、出したよ。見せる友だちを、えらんでね')).toBeVisible()
  await expect(page.getByTestId('sign-here')).toHaveText('「今いるよ」を出しているよ取り消す')
  expect(db.friendFn.map((f) => f.body)).toEqual([{ action: 'friend_sign', kind: 'here', on: true }])
  // 見せる友だちを、1 人ずつ選ぶ
  await page.getByRole('switch', { name: 'みお さんに「今いるよ」「行くよ」を見せる' }).check({ force: true })
  await expect(page.getByTestId('friend-signs-who')).toHaveText('「見せる」をオンにした友だち（1 人）にだけ、見えるよ。')
  await expect(page.getByRole('switch', { name: 'みお さんに「今いるよ」「行くよ」を見せる' })).toBeChecked()
  await expect(page.getByRole('switch', { name: 'けん さんに「今いるよ」「行くよ」を見せる' })).not.toBeChecked()
  expect(db.friendFn.at(-1)!.body).toEqual({ action: 'friend_show', id: F2, on: true })
  expect(db.friends).toEqual([{ id: F1, mine: null, name: 'けん', here: true, coming: jstDay(-1) }, { id: F2, mine: null, name: 'みお', show: true }])
  // 行く日は、日にちだけ。選ばずに押したら、わけを言う
  await signs.getByRole('button', { name: '「行くよ」を出す' }).click()
  await expect(signs.getByRole('alert')).toHaveText('行く日を、えらんでね。')
  await signs.locator('input[type="date"]').fill(jstDay(-1))
  await signs.getByRole('button', { name: '「行くよ」を出す' }).click()
  await expect(page.getByTestId('sign-coming')).toHaveText('「あした、行くよ」を出しているよ取り消す')
  await expect(signs.getByRole('alert')).toHaveCount(0)
  expect(db.friendFn.at(-1)!.body).toEqual({ action: 'friend_sign', kind: 'coming', on: true, day: jstDay(-1) })
  expect(db.signs).toEqual([{ mine: null, here: expect.any(String), coming: jstDay(-1) }])
  await expect(signs.locator('input')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  for (const b of await signs.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await expect(page.locator('[data-sonner-toast], [role="status"]').filter({ hasText: '出したよ' })).toHaveCount(0, { timeout: 8000 })
  await page.screenshot({ path: `screenshots/${info.project.name}-club-friend-signs.png`, fullPage: true })
  // 取り消すと、すぐ消える。見せるのをやめるのも、スイッチで
  await page.getByRole('button', { name: '「今いるよ」を取り消す' }).click()
  await expect(page.getByTestId('sign-here')).toHaveCount(0)
  await expect(signs.getByRole('button', { name: '「今いるよ」を出す' })).toBeVisible()
  expect(db.friendFn.at(-1)!.body).toEqual({ action: 'friend_sign', kind: 'here', on: false })
  await page.getByRole('button', { name: '「行くよ」を取り消す' }).click()
  await expect(page.getByTestId('sign-coming')).toHaveCount(0)
  expect(db.friendFn.at(-1)!.body).toEqual({ action: 'friend_sign', kind: 'coming', on: false })
  expect(db.signs).toEqual([])
  await page.getByRole('switch', { name: 'みお さんに「今いるよ」「行くよ」を見せる' }).uncheck({ force: true })
  await expect(page.getByTestId('friend-signs-who')).toContainText('まだ、だれにも見せていないよ。')
  expect(db.friendFn.at(-1)!.body).toEqual({ action: 'friend_show', id: F2, on: false })
  expect(db.friendFn.every((f) => f.auth === `Bearer ${db.token}`)).toBe(true)
  await expect(page.getByTestId('friends-rules')).toContainText('「今いるよ」は 2 時間、「行くよ」はその日がおわると、消えるよ。あとには、のこらないよ。')
  expect(await mismatchedLabels(page)).toEqual([])
  expect(db.strays).toEqual([])
  expect(errors).toEqual([])
})

test('club friend signs: a small flag stands in front of the shop only while a friend shows it — under the child who is playing, tapping says whose it is, and LaRa never brings it up herself', async ({ page }, info) => {
  test.setTimeout(200_000)
  type W = { __lara: { debugState(): { flags: string[] }; debugSetHour(h: number | null): void; debugHotspotScreenPos(id: string): { x: number; y: number } | null } }
  const db = await stubClub(page, { days: [jstDay()] })
  db.kids = [{ id: KID_ID, user_id: USER_ID, name: 'そら', data: { v: 1 }, rev: 1 }]
  const id = (n: number) => `99999999-9999-4999-8999-00000000000${n}`
  // そらちゃんの友だち: はな（いまいる）・うみ（今日来る）・りく（あした来る = 旗は立たない）。みさきさんは、おうちの人の友だち
  db.friends = [{ id: id(1), mine: KID_ID, name: 'うみ', coming: jstDay() }, { id: id(2), mine: KID_ID, name: 'はな', here: true }, { id: id(3), mine: KID_ID, name: 'りく', coming: jstDay(-1) }, { id: id(4), mine: null, name: 'みさき', here: true }]
  await page.addInitScript((k) => { if (!sessionStorage.getItem('who')) { sessionStorage.setItem('who', '1'); localStorage.setItem('lara.club.who:1001', k) } }, KID_ID)
  await page.addInitScript(sayRecorder)
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(14))
  const flags = () => page.evaluate(() => (window as unknown as W).__lara.debugState().flags)
  await expect.poll(flags, { timeout: 20_000 }).toEqual(['は:here', 'う:today'])
  const about = async () => (await saidSoFar(page)).filter((t) => /はな|うみ|りく|みさき|旗/.test(t))
  expect(await about()).toEqual([])
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-friend-flags.png` })
  // 旗をさわると、だれの旗か教える
  let at: { x: number; y: number } | null = null
  await expect.poll(async () => {
    at = await page.evaluate(() => (window as unknown as W).__lara.debugHotspotScreenPos('flags'))
    return !!at && await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', [at.x, at.y] as const)
  }, { timeout: 30_000 }).toBe(true)
  await page.mouse.click(at!.x, at!.y)
  await expect.poll(about, { timeout: 20_000 }).toEqual(['はな、いま、ほんもののお店にいるよ', 'うみは、今日、来るって'])

  // おうちの人が遊ぶときは、おうちの人の友だちの旗。キーボードでも聞ける
  await page.evaluate(() => localStorage.removeItem('lara.club.who:1001'))
  await page.reload()
  await worldReady(page)
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(14))
  await expect.poll(flags, { timeout: 20_000 }).toEqual(['み:here'])
  await page.getByRole('button', { name: '友だちの旗' }).press('Enter')
  await expect.poll(async () => (await about()).at(-1), { timeout: 20_000 }).toBe('みさきさん、いま、ほんもののお店にいるよ')
  // 友だちが帰ったら、旗も無くなる
  db.friends = []
  await page.reload()
  await worldReady(page)
  await expect.poll(flags, { timeout: 20_000 }).toEqual([])
  await expect(page.getByRole('button', { name: '友だちの旗' })).toHaveCount(0)
  expect(db.strays).toEqual([])
})

test('club friend signs: not from home — 「今いるよ」 needs today\'s stamp, 「行くよ」 can be said from anywhere, and a child\'s goes out under the child', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { days: [jstDay(3)] })
  db.kids = [{ id: KID_ID, user_id: USER_ID, name: 'ぽぽ', data: {}, rev: 1 }]
  const F1 = '99999999-9999-4999-8999-000000000001', F2 = '99999999-9999-4999-8999-000000000002'
  // 過ぎた日の「行くよ」は、出さない（サーバーが消す前に届いても）
  db.friends = [{ id: F1, mine: null, name: 'けん', coming: jstDay(1) }, { id: F2, mine: KID_ID, name: 'るる', show: true }]
  db.signs = [{ mine: KID_ID, coming: jstDay(-5) }]
  await page.goto(`${CLUB}#/friends`)
  await expect(page.getByTestId('friend-sign')).toHaveCount(0)
  await expect(page.getByTestId('friends-says')).toHaveText('お店でできた友だちだよ。また会えるといいね。')
  const signs = page.getByTestId('friend-signs')
  // 今日はお店に来ていない → 「今いるよ」は出せない（頼みにも行かない）
  await signs.getByRole('button', { name: '「今いるよ」を出す' }).click()
  await expect(signs.getByRole('alert')).toHaveText('「今いるよ」は、お店に来た日に出せるよ。スタンプをもらってから、もう一度ためしてね。')
  expect(db.friendFn).toEqual([])
  // 自分の分には、子どもの「行くよ」は出ない
  await expect(page.getByTestId('sign-coming')).toHaveCount(0)
  // 子どもの分は、その子のところに。おうちの人が決める、と言う
  await page.getByTestId('friends-who').getByRole('button', { name: 'ぽぽ' }).click()
  await expect(signs.getByRole('alert')).toHaveCount(0)
  await expect(signs.getByRole('heading', { name: 'ぽぽが来ることを、知らせる' })).toBeVisible()
  await expect(page.getByTestId('friend-signs-who')).toHaveText('「見せる」をオンにした友だち（1 人）にだけ、見えるよ。おうちの人が、きめてね。')
  await expect(page.getByTestId('sign-coming')).toContainText('、行くよ」を出しているよ')
  await page.getByRole('button', { name: '「行くよ」を取り消す' }).click()
  await expect(page.getByTestId('sign-coming')).toHaveCount(0)
  // 「行くよ」は、家からでも言える。子どもの分は、その子の id といっしょに
  await signs.locator('input[type="date"]').fill(jstDay(-2))
  await signs.getByRole('button', { name: '「行くよ」を出す' }).click()
  await expect(page.getByTestId('sign-coming')).toBeVisible()
  expect(db.friendFn.map((f) => f.body)).toEqual([
    { action: 'friend_sign', kind: 'coming', on: false, kid: KID_ID }, { action: 'friend_sign', kind: 'coming', on: true, day: jstDay(-2), kid: KID_ID },
  ])
  expect(db.signs).toEqual([{ mine: KID_ID, coming: jstDay(-2) }])
  expect(await mismatchedLabels(page)).toEqual([])
  expect(db.strays).toEqual([])
  expect(errors).toEqual([])
})

test('club friend signs: on a stamped day the card asks once whether to show 「今いるよ」 — only to those who chose a friend, and only when pressed', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { days: [jstDay(1)] })
  const F1 = '99999999-9999-4999-8999-000000000001', F2 = '99999999-9999-4999-8999-000000000002'
  db.friends = [{ id: F1, mine: null, name: 'けん', show: true }]
  // 今日はまだ来ていない → 聞かない
  await page.goto(CLUB)
  await expect(page.getByTestId('club-line')).toBeVisible()
  await expect(page.getByTestId('here-ask')).toHaveCount(0)
  // スタンプをもらった日 → 聞く。押すまでは、何も出さない
  db.days.push(jstDay())
  await page.reload()
  const ask = page.getByTestId('here-ask')
  await expect(ask.getByRole('heading', { name: '友だちに「今いるよ」を見せる？' })).toBeVisible()
  await expect(ask).toContainText('「見せる」をオンにした友だちにだけ、2 時間見えるよ。')
  await expect(ask.getByRole('button')).toHaveText(['今日は、見せない', '見せる'])
  for (const b of await ask.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  expect(db.friendFn).toEqual([])
  expect(await mismatchedLabels(page)).toEqual([])
  await page.screenshot({ path: `screenshots/${info.project.name}-club-here-ask.png` })
  await ask.getByRole('button', { name: '見せる', exact: true }).click()
  await expect(page.getByText('「今いるよ」を、出したよ')).toBeVisible()
  await expect(ask).toHaveCount(0)
  expect(db.friendFn).toEqual([{ body: { action: 'friend_sign', kind: 'here', on: true }, auth: `Bearer ${db.token}` }])
  // もう出しているので、開き直しても聞かない
  await page.reload()
  await expect(page.getByTestId('club-line')).toBeVisible()
  await expect(ask).toHaveCount(0)
  // 子どもにも、見せる友だちがいる → ひとりずつ聞く。「今日は、見せない」で、その日はもう聞かない
  db.signs = []
  db.kids = [{ id: KID_ID, user_id: USER_ID, name: 'ぽぽ', data: {}, rev: 1 }]
  db.friends.push({ id: F2, mine: KID_ID, name: 'るる', show: true })
  await page.reload()
  await expect(ask.getByRole('button')).toHaveText(['はな さんの分を見せる', 'ぽぽの分を見せる', '今日は、見せない'])
  await expect(ask).toContainText('子どもの分は、おうちの人がきめてね。')
  await ask.getByRole('button', { name: 'ぽぽの分を見せる' }).click()
  await expect(ask.getByRole('button')).toHaveText(['今日は、見せない', '見せる'])
  expect(db.friendFn.at(-1)!.body).toEqual({ action: 'friend_sign', kind: 'here', on: true, kid: KID_ID })
  await ask.getByRole('button', { name: '今日は、見せない' }).click()
  await expect(ask).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('club-line')).toBeVisible()
  await expect(ask).toHaveCount(0)
  expect(db.friendFn).toHaveLength(2)
  // 見せる友だちを選んでいない人には、聞かない
  await page.evaluate(() => localStorage.removeItem('lara-club-here-asked'))
  db.signs = []
  db.friends = [{ id: F1, mine: null, name: 'けん' }]
  await page.reload()
  await expect(page.getByTestId('club-line')).toBeVisible()
  await expect(ask).toHaveCount(0)
  expect(db.strays).toEqual([])
  expect(errors).toEqual([])
})

test('club friends: before the database knows about friends, the settings say nothing about it and the page sends you back', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay()] })
  await page.goto(`${CLUB}#/settings`)
  await expect(page.getByRole('link', { name: /家族で 1 枚にまとめる/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /お店の友だち/ })).toHaveCount(0)
  await page.goto(`${CLUB}#/friends`)
  await expect(page.getByRole('link', { name: /家族で 1 枚にまとめる/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'お店の友だち' })).toHaveCount(0)
  expect(db.friendFn).toEqual([])
  expect(db.strays).toEqual([])
})

// ===== スマホのない子（「いま遊んでいるのは、だれ？」） =====
const keptKid = (page: Page, id: string, part = 'menu') => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null') as Record<string, unknown> | null, `lara.club.${part}:k${id}`)

test('club kids: a guardian puts in a child\'s name — the card then asks who is playing, and the child\'s 「食べたよ」 is kept as the child\'s own, apart from the member\'s', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { days: [jstDay()] })
  await page.goto(CLUB)
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  // だれも入れていない間は、何も聞かない
  await expect(page.getByTestId('club-who')).toHaveCount(0)

  // 家族のカードのページで、呼び名だけを入れる
  await page.goto(`${CLUB}#/family`)
  const group = page.getByRole('region', { name: 'スマホがない子' })
  await expect(group).toContainText('入れるのは、呼び名だけ。誕生日や年は聞かないよ。')
  const addRow = group.getByRole('button', { name: /子どもの呼び名を入れる/ })
  expect((await addRow.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await addRow.click()
  const form = page.getByTestId('kid-form'), box = form.getByRole('textbox', { name: '呼び名' })
  await expect(form).toContainText('本名でなくていいよ。')
  await form.getByRole('button', { name: '保存する' }).click()
  await expect(form.getByRole('alert')).toHaveText('呼び名を入れてね。')
  expect(db.kidWrites).toEqual([])
  await box.fill('  そらちゃん ')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-kid-new.png` })
  await form.getByRole('button', { name: '保存する' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'そらちゃんを、入れたよ' })).toBeVisible()
  await expect(group.getByRole('button', { name: 'そらちゃん' })).toBeVisible()
  // 送るのは、呼び名だけ（前後の空白はとる）
  expect(db.kidWrites).toEqual([{ method: 'POST', id: null, body: { user_id: USER_ID, name: 'そらちゃん' } }])
  const kid = (db.kids as { id: string }[])[0].id
  await expect(form).toBeHidden()
  await page.screenshot({ path: `screenshots/${info.project.name}-club-family-kids.png`, fullPage: true })

  // 会員証に「だれ？」が出る。はじめは、スマホの持ち主
  await page.goto(CLUB)
  const who = page.getByTestId('club-who')
  await expect(who).toContainText('いま遊んでいるのは、だれ？')
  const me = who.getByRole('button', { name: 'はな さん' }), sora = who.getByRole('button', { name: 'そらちゃん' })
  await expect(me).toHaveAttribute('aria-pressed', 'true')
  expect((await sora.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await sora.click()
  await expect(sora).toHaveAttribute('aria-pressed', 'true')
  await expect(me).toHaveAttribute('aria-pressed', 'false')
  await who.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `screenshots/${info.project.name}-club-who.png` })

  // メニューでも同じ子が選ばれている。押した「食べたよ」は、その子の分
  await page.getByTestId('club-menu-link').click()
  const pick = page.getByTestId('club-who')
  await expect(pick).toContainText('だれの「食べたよ」？')
  await expect(pick.getByRole('button', { name: 'そらちゃん' })).toHaveAttribute('aria-pressed', 'true')
  const lemon = page.getByRole('button', { name: '日向夏レモネード、飲んだよ' })
  await lemon.click()
  await expect(lemon).toHaveAttribute('aria-pressed', 'true')
  expect(Object.keys(((await keptKid(page, kid))?.ate ?? {}) as object)).toEqual(['m2'])
  expect(await kept(page, 'menu')).toBeNull()
  await page.getByRole('tab', { name: '食べたもの' }).click()
  await expect(page.getByTestId('club-ate').getByRole('button')).toHaveText([/日向夏レモネード1 回$/])
  await expect(page.getByTestId('club-ate-note')).toHaveText('ここは、そらちゃんのノートだよ。家族には見えるよ。お店にとどくのは、「何家族が食べたか」の数だけ。だれが食べたかは、とどかないよ。')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-kid-ate.png`, fullPage: true })
  // サーバーには、その子の行に「食べたよ」だけが入る。会員の行には入らない
  type Row = { data: { menu?: { ate: Record<string, unknown> } } }
  await expect.poll(() => Object.keys((db.kids as Row[])[0].data.menu?.ate ?? {}), { timeout: 15_000 }).toEqual(['m2'])
  expect(Object.keys((db.kids as Row[])[0].data).sort()).toEqual(['by', 'menu', 'v'])
  expect((db.play as Row | null)?.data.menu).toBeUndefined()

  // 持ち主に戻すと、持ち主のノート（からっぽ）。子どもの分は、そのまま
  await pick.getByRole('button', { name: 'はな さん' }).click()
  await expect(page.getByTestId('club-ate-empty')).toContainText('まだ、からっぽだよ。')
  await page.getByRole('tab', { name: 'メニュー', exact: true }).click()
  await expect(lemon).toHaveAttribute('aria-pressed', 'false')
  await pick.getByRole('button', { name: 'そらちゃん' }).click()
  await expect(lemon).toHaveAttribute('aria-pressed', 'true')

  // 呼び名を直す
  await page.goto(`${CLUB}#/family`)
  await group.getByRole('button', { name: 'そらちゃん' }).click()
  await expect(box).toHaveValue('そらちゃん')
  await box.fill('そら')
  await form.getByRole('button', { name: '保存する' }).click()
  await expect(group.getByRole('button', { name: 'そら', exact: true })).toBeVisible()
  expect(db.kidWrites.at(-1)).toEqual({ method: 'PATCH', id: kid, body: { name: 'そら' } })

  // 消す: 戻せないので、先に確かめる。消えるものを言う。このスマホに覚えていたその子の分も消える
  await group.getByRole('button', { name: 'そら', exact: true }).click()
  await form.getByRole('button', { name: '削除する' }).click()
  const sure = page.getByRole('alertdialog', { name: 'そらを消しますか？' })
  await expect(sure).toContainText('この子の「食べたよ」も消えます。元に戻せません')
  await sure.getByRole('button', { name: '削除する' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'そらを、消したよ' })).toBeVisible()
  await expect(group.getByRole('button', { name: 'そら', exact: true })).toHaveCount(0)
  expect(db.kids).toEqual([])
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /:k|\.who:/.test(k)))).toEqual([])
  await page.goto(CLUB)
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  await expect(page.getByTestId('club-who')).toHaveCount(0)
  expect(db.strays).toEqual([])
  expect(errors, errors.join('\n')).toEqual([])
})

test('club kids: what the child ate on another phone arrives here, six names are the most, and a child taken off elsewhere leaves nothing behind on this phone', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay(2)] })
  // 家族のスマホで入れた子（食べたものも、そっちで押してある）。このスマホでは、その子を選んであった
  db.kids = [{ id: KID_ID, user_id: KEN.user_id, name: 'りくくん', data: { v: 1, by: { other: 2 }, menu: { ate: { m1: { name: 'BLT サンド', section: 'sandwich', days: [jstDay()] } } } }, rev: 3 }]
  await page.addInitScript((id) => { if (!sessionStorage.getItem('kid.seeded')) { sessionStorage.setItem('kid.seeded', '1'); localStorage.setItem('lara.club.who:1001', id) } }, KID_ID)
  await page.goto(`${CLUB}#/menu`)
  await expect(page.getByTestId('club-who').getByRole('button', { name: 'りくくん' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'BLT サンド、食べたよ' })).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 })
  // 読んだだけでは、書きもどさない
  expect(db.kidWrites).toEqual([])

  // 1 人が入れられるのは 6 人まで（7 人目は、データベースが断る → LaRa がわけを言う）
  await page.goto(`${CLUB}#/family`)
  const group = page.getByRole('region', { name: 'スマホがない子' }), form = page.getByTestId('kid-form')
  for (let i = 1; i <= 6; i++) db.kids.push({ id: `77777777-7777-4777-8777-00000000001${i}`, user_id: USER_ID, name: `こ${i}`, data: { v: 1 }, rev: 1 })
  await group.getByRole('button', { name: /子どもの呼び名を入れる/ }).click()
  await form.getByRole('textbox', { name: '呼び名' }).fill('ななにんめ')
  await form.getByRole('button', { name: '保存する' }).click()
  await expect(form.getByRole('alert')).toHaveText('ひとりが入れられるのは、6 人までだよ。')
  await form.getByRole('button', { name: 'やめる' }).click()

  // 家族のスマホで、その子が消された: 読み直すと「だれ？」から消えて、持ち主に戻る。このスマホに覚えていた分も残らない
  expect(await keptKid(page, KID_ID)).not.toBeNull()
  db.kids = []
  await page.goto(CLUB)
  await page.reload()
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  await expect(page.getByTestId('club-who')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => /:k/.test(k)))).toEqual([])
  await page.getByTestId('club-menu-link').click()
  await expect(page.getByRole('button', { name: 'BLT サンド、食べたよ' })).toHaveAttribute('aria-pressed', 'false')
  expect(db.strays).toEqual([])
})

test('club taste share: nothing is told to the shop until someone turns it on — one switch for the member and one for each child, the note under 「食べたもの」 says what the shop then sees, and it can be turned off again', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const db = await stubClub(page, { days: [jstDay()] })
  const kid = '77777777-7777-4777-8777-000000000001'
  db.kids = [{ id: kid, user_id: USER_ID, name: 'そらちゃん', data: { v: 1 }, rev: 1 }]
  db.tasteShare = []
  await page.goto(`${CLUB}#/settings`)
  const group = page.getByRole('region', { name: 'お店の人に教える' })
  // はじめは、全部オフ。何が見えるようになるかを、先に言う
  await expect(group).toContainText('オンにすると、会員証を読んでもらった日に、よく食べる 3 つが、お店の人に見えるよ。日付や回数は見えないよ。いつでもオフにできるよ。子どもの分は、おうちの人が決めてね。')
  const mine = group.getByRole('switch', { name: 'わたしのよく食べるものを、お店の人に教える' })
  const sora = group.getByRole('switch', { name: 'そらちゃんのよく食べるものを、お店の人に教える' })
  await expect(group.getByRole('switch')).toHaveCount(2)
  await expect(mine).not.toBeChecked()
  await expect(sora).not.toBeChecked()
  expect(db.tasteWrites).toEqual([])
  // 押しやすい大きさ（44px 以上）で、せまい画面でもはみ出さない
  for (const row of await group.getByTestId('taste-share-row').all()) expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  // 子どもの分だけ、オンにする
  await sora.check({ force: true })
  await expect(page.getByText('そらちゃんのよく食べるものを、お店の人に教えるね')).toBeVisible()
  await expect(sora).toBeChecked()
  await expect(mine).not.toBeChecked()
  expect(db.tasteShare).toEqual([{ user_id: USER_ID, kid_id: kid }])
  await page.screenshot({ path: `screenshots/${info.project.name}-club-taste-share.png`, fullPage: true })

  // 「食べたもの」の下の言葉: オンにした子のノートでは、お店に見えるものを言う。オフのままの自分のノートは、今まで通り
  await page.goto(`${CLUB}#/menu`)
  const pick = page.getByTestId('club-who')
  await pick.getByRole('button', { name: 'そらちゃん' }).click()
  await page.getByRole('button', { name: '日向夏レモネード、飲んだよ' }).click()
  await pick.getByRole('button', { name: 'はな さん' }).click()
  await page.getByRole('button', { name: 'BLT サンド、食べたよ' }).click()
  await page.getByRole('tab', { name: '食べたもの' }).click()
  await expect(page.getByTestId('club-ate-note')).toContainText('ここは、あなただけのノートだよ。お店にとどくのは、「何家族が食べたか」の数だけ。だれが食べたかは、とどかないよ。')
  await pick.getByRole('button', { name: 'そらちゃん' }).click()
  await expect(page.getByTestId('club-ate-note')).toHaveText('ここは、そらちゃんのノートだよ。家族には見えるよ。「お店の人に教える」がオンだから、会員証を読んでもらった日に、よく食べる 3 つが、お店の人に見えるよ。')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-taste-note.png`, fullPage: true })

  // 自分の分もオンにして、子どもの分をやめる
  await page.goto(`${CLUB}#/settings`)
  await expect(sora).toBeChecked()
  await mine.check({ force: true })
  await expect(page.getByText('あなたのよく食べるものを、お店の人に教えるね')).toBeVisible()
  await sora.uncheck({ force: true })
  await expect(page.getByText('そらちゃんの分を、教えるのをやめたよ')).toBeVisible()
  await expect(sora).not.toBeChecked()
  expect(db.tasteShare).toEqual([{ user_id: USER_ID, kid_id: null }])
  expect(db.tasteWrites).toEqual([`on ${kid}`, 'on me', `off ${kid}`])
  await page.goto(`${CLUB}#/menu?ate`)
  await expect(page.getByTestId('club-ate-note')).toHaveText('ここは、そらちゃんのノートだよ。家族には見えるよ。お店にとどくのは、「何家族が食べたか」の数だけ。だれが食べたかは、とどかないよ。')
  await page.getByTestId('club-who').getByRole('button', { name: 'はな さん' }).click()
  await expect(page.getByTestId('club-ate-note')).toContainText('ここは、あなたのノートだよ。「お店の人に教える」がオンだから、会員証を読んでもらった日に、よく食べる 3 つが、お店の人に見えるよ。')

  // うまく送れなかったら、スイッチを元に戻して、わけを言う
  await page.goto(`${CLUB}#/settings`)
  await expect(mine).toBeChecked()
  await page.route('**/rest/v1/club_taste_share*', (route) => (route.request().method() === 'DELETE' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"XX000","message":"boom"}' }) : route.fallback()))
  await mine.uncheck({ force: true })
  await expect(page.getByText('うまくいかなかったみたい。もう一度ためしてね。')).toBeVisible()
  await expect(mine).toBeChecked()
  expect(db.strays).toEqual([])
  expect(errors).toEqual([])
})

test('club taste share: before the database knows about it, the settings say nothing about it, and the note under the child\'s name stays as it was', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay()] })
  await page.goto(`${CLUB}#/settings`)
  await expect(page.getByRole('region', { name: 'アカウント' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'お店の人に教える' })).toHaveCount(0)
  await expect(page.getByRole('switch')).toHaveCount(0)
  await page.goto(`${CLUB}#/family`)
  await page.getByRole('region', { name: 'スマホがない子' }).getByRole('button', { name: /子どもの呼び名を入れる/ }).click()
  await expect(page.getByTestId('kid-form')).toContainText('家族のカードの人には見えるよ。お店のアプリには出ないよ。')
  expect(db.tasteWrites).toEqual([])
  expect(db.strays).toEqual([])
})

test('club kids: before the database knows about them, nothing asks about children, and the member\'s own 「食べたよ」 works as before', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay()] })
  db.kids = 'missing'
  await page.addInitScript(() => localStorage.setItem('lara.club.who:1001', 'someone-from-before'))
  await page.goto(`${CLUB}#/family`)
  await expect(page.getByTestId('family-rules')).toBeVisible()
  await expect(page.getByText('スマホがない子', { exact: true })).toHaveCount(0)
  await page.goto(CLUB)
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  await expect(page.getByTestId('club-who')).toHaveCount(0)
  await page.getByTestId('club-menu-link').click()
  await expect(page.getByTestId('club-who')).toHaveCount(0)
  const lemon = page.getByRole('button', { name: '日向夏レモネード、飲んだよ' })
  await lemon.click()
  await expect(lemon).toHaveAttribute('aria-pressed', 'true')
  expect(Object.keys(((await kept(page, 'menu'))?.ate ?? {}) as object)).toEqual(['m2'])
  type Row = { data: { menu?: { ate: Record<string, unknown> } } } | null
  await expect.poll(() => Object.keys((db.play as Row)?.data.menu?.ate ?? {}), { timeout: 15_000 }).toEqual(['m2'])
  expect(db.strays).toEqual([])
})

test('club world: when a child without a phone is playing, LaRa calls the child by the name the family put in', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay(1), jstDay(3)] })
  db.kids = [{ id: KID_ID, user_id: USER_ID, name: 'そら', data: { v: 1 }, rev: 1 }]
  await page.addInitScript((id) => localStorage.setItem('lara.club.who:1001', id), KID_ID)
  await page.goto(CLUB)
  await expect(page.getByTestId('club-who').getByRole('button', { name: 'そら', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('club-world-link').click()
  await worldReady(page)
  // 入れた呼び名のまま（「さん」を足さない）
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' })
  await expect(bubble).toHaveText(loose(new RegExp(`^(${VOICE_LINES['guest.greet'].map((l) => l.join('').replaceAll('{you}', 'そら')).join('|')})$`)), { timeout: 15_000 })
  expect(db.strays).toEqual([])
})

test('club world: each person picks their own friend — the child takes LuRu, the member keeps LaRa, and the child\'s pick is kept on the child\'s row, apart from the family shop', async ({ page }) => {
  test.setTimeout(240_000)
  const db = await stubClub(page, { days: [jstDay(1), jstDay(3)], freshBuddy: true })
  db.kids = [{ id: KID_ID, user_id: USER_ID, name: 'そら', data: { v: 1 }, rev: 1 }]
  await page.addInitScript((id) => { if (!sessionStorage.getItem('kid.seeded')) { sessionStorage.setItem('kid.seeded', '1'); localStorage.setItem('lara.club.who:1001', id) } }, KID_ID)
  const resident = () => page.evaluate(() => (window as unknown as { __lara?: { debugState(): { residentKind: string } } }).__lara!.debugState().residentKind)
  const kidBuddy = () => (Array.isArray(db.kids) ? db.kids[0]?.data.buddy : null)
  const ask = page.getByRole('dialog', { name: 'どっちと、なかよくなる？' })
  // 昼にしておく: 夜は、お店の子が寝ていて、あいさつをしない（テストを流す時刻で、結果が変わらないように）
  await page.addInitScript(() => { Date.prototype.getHours = () => 14 })
  await page.goto(CLUB)
  await expect(page.getByTestId('club-who').getByRole('button', { name: 'そら', exact: true })).toHaveAttribute('aria-pressed', 'true')
  // そら が選ぶ: LuRu。LuRu は、入れた呼び名のまま呼ぶ
  await page.getByTestId('club-world-link').click()
  await worldReady(page)
  await expect(ask).toBeVisible({ timeout: 30_000 })
  await ask.getByTestId('club-buddy-luru').click()
  await expect.poll(resident, { timeout: 30_000 }).toBe('luru')
  // あいさつは、吹き出し 2 つに分かれるものもある（「そらや〜！」→「オレ、るすばんしちょるとよ」）。呼び名が入る 1 つ目を見る
  await expect(page.getByRole('status', { name: 'LuRu のひとこと' }).last()).toHaveText(loose(new RegExp(`^(${LURU_VOICE_LINES['guest.greet'].map((l) => l[0].replaceAll('{you}', 'そら')).join('|')})$`)), { timeout: 70_000 })
  // その子の行に、その子の分として入る。会員の分には入らない
  await expect.poll(kidBuddy, { timeout: 20_000 }).toEqual({ id: 'luru' })
  expect(db.play && db.play !== 'missing' ? db.play.data.buddy : undefined).toBeUndefined()
  // 設定には、その子の名前で出る
  await page.goto(`${CLUB}#/settings`)
  await expect(page.getByRole('heading', { name: 'そらの、なかよしの友だち' })).toBeVisible()
  await expect(page.getByTestId('club-buddy-luru')).toHaveAttribute('aria-pressed', 'true')
  // 会員（はな）に替わると、はな の分: まだ選んでいないので、LaRa がいて、はな にも 1 回聞く
  await page.goto(CLUB)
  await page.getByTestId('club-who').getByRole('button', { name: 'はな さん', exact: true }).click()
  await page.getByTestId('club-world-link').click()
  await worldReady(page)
  expect(await resident()).toBe('lara')
  await expect(ask).toBeVisible({ timeout: 30_000 })
  await ask.getByTestId('club-buddy-lara').click()
  await expect(ask).toBeHidden({ timeout: 30_000 })
  expect(await resident()).toBe('lara')
  await expect.poll(() => (db.play && db.play !== 'missing' ? db.play.data.buddy : null), { timeout: 20_000 }).toEqual({ id: 'lara' })
  expect(kidBuddy()).toEqual({ id: 'luru' })
  expect(db.strays).toEqual([])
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
  await untilReopened(page, () => page.getByRole('alertdialog', { name: 'ログアウトしますか？' }).getByRole('button', { name: 'ログアウト' }).click())
  await expect(page.getByRole('button', { name: 'LINE でログイン' })).toBeVisible()
  expect(db.logouts).toBe(1)
  expect(await page.evaluate(() => localStorage.getItem('lara-club-auth'))).toBeNull()
  await expect.poll(() => page.evaluate((secret) => (localStorage.getItem('lara-club.query-cache') ?? '').includes(secret), SECRET), { timeout: 6000 }).toBe(false)
  expect(db.member, 'logging out does not delete the membership').not.toBeNull()
  expect(db.strays).toEqual([])
})

/** この端末に覚えている、会員 1001 の遊びの記録 */
const kept = (page: Page, part: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null') as Record<string, unknown> | null, `lara.club.${part}:1001`)

test('club: what you met on the island is on the card page too — how many so far, and each book opens right there', async ({ page }, info) => {
  const first = '2027-04-01', got = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { n: 2, first }]))
  const old = {
    v: 1, fish: { caught: { iseebi: { n: 1, best: 24.5, first }, wakame: { n: 3, best: null, first } }, day: null, used: 0, more: 0, taught: true },
    farm: { beds: {}, got: got(['ninjin', 'piman', 'kyuri', 'tomato', 'ichigo', 'corn', 'imo', 'daikon']), odd: {} }, by: { old: 4 },
  }
  const db = await stubClub(page, { play: { data: old, rev: 4 } })
  await page.goto(CLUB)
  // 前のスマホで会えたものも、数に入る。まだのものには、どこでできるか。ぜんぶ会えたら、そう言う
  const section = page.getByRole('region', { name: 'あつめたもの' }), row = (name: string) => section.getByRole('button', { name: new RegExp(`^${name}`) })
  await expect(row('つり図鑑')).toContainText(loose(/2 \/ \d+/))
  await expect(row('やさい図かん')).toContainText('ぜんぶそろったよ')
  await expect(row('ぼうえんきょう')).toContainText('おかの上から、のぞけるよ')
  await expect(row('島のたから')).toContainText('小島の砂に、うまっているよ')
  for (const name of ['つり図鑑', 'やさい図かん', 'ぼうえんきょう', '島のたから', 'かくれんぼ', 'ひみつのおかし', 'ひみつのお城', 'ひみつの星座', 'ひみつの歌', 'たこと、空のもの', 'ころころコース', 'ひみつのラテ', 'ひみつのふく']) expect((await row(name).boundingBox())!.height, name).toBeGreaterThanOrEqual(44)
  await section.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `screenshots/${info.project.name}-club-books.png` })
  // 押すと、その図かん。3D のお店へ行かなくても見られる
  for (const [name, title, id] of [['つり図鑑', 'つり図鑑', 'fish-book'], ['やさい図かん', 'やさい図かん', 'farm-book'], ['ぼうえんきょう', '見つけたもの', 'scope-book'], ['島のたから', '島のたから', 'isle-book'], ['かくれんぼ', 'かくれんぼ図かん', 'hide-book'], ['ひみつのおかし', 'おかし図かん', 'sweets-book'], ['ひみつのお城', 'お城図かん', 'castle-book'], ['ひみつの星座', '星座図かん', 'stars-book'], ['ひみつの歌', '歌図かん', 'tunes-book'], ['たこと、空のもの', 'たこ図かん', 'kites-book'], ['ころころコース', 'ころころ図かん', 'rolls-book'], ['ひみつのラテ', 'ラテ図かん', 'latte-book'], ['ひみつのふく', 'ふくの図かん', 'clothes-book']] as const) {
    await row(name).click()
    const sheet = page.getByRole('dialog', { name: title })
    await expect(sheet.getByTestId(id)).toBeVisible()
    if (id === 'fish-book') await expect(sheet.locator('button[data-fish="iseebi"]')).toContainText('イセエビ')
    await sheet.getByRole('button', { name: '閉じる' }).click()
    await expect(page.getByTestId(id)).toHaveCount(0)
  }
  expect(db.strays).toEqual([])
})

test('club: a new phone picks up the play records where the old one left off, and what is played here goes back to the server', async ({ page }, info) => {
  const old = { v: 1, finds: { treasures: { acorn: 2, clover: 1 }, pickedOn: jstDay(3) }, shells: { n: 48, owned: { ring: '2026-12-01' } }, ball: 7, by: { old: 4 } }
  const db = await stubClub(page, { play: { data: old, rev: 4 }, freshFinds: true, freshShells: true })
  await page.goto(CLUB)
  // 前のスマホでひろったものが、はじめて開いたスマホの会員証のページに並ぶ
  await expect(page.getByTestId('club-finds').getByRole('listitem')).toHaveCount(2)
  await expect(page.getByTestId('club-finds')).toContainText('× 2')
  await expect(page.getByText('スマホを替えても、ちゃんと残るよ')).toBeVisible()
  await page.getByTestId('club-finds').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `screenshots/${info.project.name}-club-finds-kept.png`, fullPage: true })
  expect((await kept(page, 'shells'))?.n).toBe(48)
  expect(await kept(page, 'ball')).toBe(7)

  // その間に、べつのスマホで貝がらが 10 ふえていた。このスマホでは 5 つかった → 両方が入る（どちらの分も消えない）
  await expect.poll(() => (db.play as { rev: number }).rev, { timeout: 15_000 }).toBeGreaterThan(4)
  const was = db.play as { data: { shells: { n: number } }; rev: number }
  db.play = { data: { ...was.data, shells: { ...was.data.shells, n: 58 } }, rev: was.rev + 1 }
  await page.evaluate(() => {
    const k = 'lara.club.shells:1001', v = JSON.parse(localStorage.getItem(k)!) as { n: number }
    localStorage.setItem(k, JSON.stringify({ ...v, n: v.n - 5 })); window.dispatchEvent(new Event('lara-shells'))
  })
  await expect.poll(async () => (await kept(page, 'shells'))?.n, { timeout: 15_000 }).toBe(53)
  await expect.poll(() => (db.play as unknown as { data: { shells: { n: number } } }).data.shells.n).toBe(53)
  // 何も変わっていなければ、開き直しても書かない
  const n = db.playWrites
  await page.reload()
  await expect(page.getByText('スマホを替えても、ちゃんと残るよ')).toBeVisible()
  expect(db.playWrites).toBe(n)
  expect(db.strays).toEqual([])
})

test('club: while the server cannot keep the play records yet, they stay on this phone and the card says so', async ({ page }) => {
  const db = await stubClub(page, { play: 'missing', freshFinds: true })
  await page.addInitScript(() => localStorage.setItem('lara.club.finds:1001', JSON.stringify({ treasures: { acorn: 1 }, pickedOn: null })))
  await page.goto(CLUB)
  await expect(page.getByTestId('club-finds').getByRole('listitem')).toHaveCount(1)
  await expect(page.getByText('このスマホに覚えているよ')).toBeVisible()
  // うまく合わせられなくても、お客さんには困った知らせを出さない（次の機会にまた合わせる）
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect((await kept(page, 'finds'))?.treasures).toEqual({ acorn: 1 })
  expect(db.strays).toEqual([])
})

test('club: leaving asks first, deletes the account on the server, and goes back to the welcome screen', async ({ page }) => {
  const db = await stubClub(page, { days: [jstDay(1)] })
  await page.goto(`${CLUB}#/settings`)
  await page.evaluate(() => sessionStorage.setItem('club.smoke.out', '1'))
  // この端末に覚えていた遊びの記録（つり図鑑・貝がらと持ちもの・模様替えの置き方）
  await page.evaluate(() => { localStorage.setItem('lara.club.fish:1001', '{"caught":{}}'); localStorage.setItem('lara.club.shells:1001', '{"n":40}'); localStorage.setItem('lara.club.room:1001', '{"spots":{}}') })
  await page.getByRole('button', { name: '退会する' }).click()
  const ask = page.getByRole('alertdialog', { name: '退会しますか？' })
  await expect(ask).toContainText('元に戻せません')
  // やめる: 何も起きない
  await ask.getByRole('button', { name: /やめる|キャンセル/ }).click()
  await expect(ask).toBeHidden({ timeout: 30_000 })
  expect(db.fn).toEqual([])
  await page.getByRole('button', { name: '退会する' }).click()
  await untilReopened(page, () => page.getByRole('alertdialog', { name: '退会しますか？' }).getByRole('button', { name: '退会する' }).click())
  await expect(page.getByRole('button', { name: 'LINE でログイン' })).toBeVisible()
  // だれを消すかは、ログインの証明（トークン）で決まる。画面からは「退会」としか送らない
  expect(db.fn).toEqual([{ body: { action: 'leave' }, auth: `Bearer ${db.token}` }])
  expect(db.member).toBeNull()
  expect(await page.evaluate(() => localStorage.getItem('lara-club-auth'))).toBeNull()
  // 遊びの記録も、この端末から消える（次にこの端末で入る人に、前の人の持ちものを見せない）。消したあとで、サーバーに書き直しもしない
  const left = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.endsWith(':1001')))
  expect(await left()).toEqual([])
  await page.waitForTimeout(5000)
  expect(await left()).toEqual([])
  expect(db.play).toBeNull()
  expect(db.strays).toEqual([])
})

test("club world: LaRa's shop is one tap below the card; she greets the customer by name, and furniture never opens the shop's pages", async ({ page }, info) => {
  const db = await stubClub(page, { days: [jstDay(9), jstDay(5), jstDay(2)] })
  await stubWeather(page)
  await page.goto(CLUB)
  // 会員証が先（QR は開いたままの位置で全部見える）。お店への入口は、会員証とスタンプの間
  await expect(page.getByRole('img', { name: '会員証の QR コード' })).toBeInViewport({ ratio: 1 })
  const link = page.getByTestId('club-world-link')
  await expect(link).toContainText('LaRa のお店をのぞく')
  const [card, entry, stamps] = await Promise.all([page.getByRole('region', { name: '会員証' }).boundingBox(), link.boundingBox(), page.getByRole('region', { name: 'スタンプ' }).boundingBox()])
  expect(card!.y + card!.height).toBeLessThanOrEqual(entry!.y)
  expect(entry!.y + entry!.height).toBeLessThanOrEqual(stamps!.y)
  expect(entry!.height).toBeGreaterThanOrEqual(44)
  await link.click()
  await worldReady(page)
  await expect(page).toHaveURL(/#\/world$/)
  // スタンプ 3 個ぶんのにぎやかさ: 葉は 6 枚、飾りは 1 つ。郵便受けのしるし（お店の人向け）は出さない
  const st = await page.evaluate(() => (window as unknown as World).__lara!.debugState())
  expect(st.counts).toMatchObject({ leaves: 6, decor: 1, inbox: 0 })
  expect(st.decor).toBe(1)
  // 開いたときのあいさつは、呼び名で
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' })
  await expect(bubble).toContainText('はなさん', { timeout: 15_000 })
  await expect(bubble).toHaveText(loose(new RegExp(`^(${VOICE_LINES['guest.greet'].map((l) => l.join('').replaceAll('{you}', 'はなさん')).join('|')})$`)))
  await expect(bubble).toHaveCount(0, { timeout: 15_000 })
  // 押すところは 44px 以上。いまの宮崎の空を押すと、LaRa が天気を教えてくれる
  for (const b of [page.getByRole('link', { name: '会員証にもどる' }), page.getByTestId('world-sound'), page.getByRole('button', { name: 'つりをする' }), page.getByTestId('weather-chip')]) {
    const box = await b.boundingBox()
    expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44)
  }
  await page.getByTestId('weather-chip').click()
  await expect(bubble).toHaveText('いまの宮崎は 晴れ、15.2℃だよ')
  await expect(bubble).toHaveCount(0, { timeout: 15_000 })
  // 家具をタップ: ページは開かない。LaRa がその家具のことをひとこと言う
  for (const place of ['recipes', 'inbox'] as const) {
    const pos = await page.evaluate((h) => (window as unknown as World).__lara!.debugHotspotScreenPos(h), place)
    await page.mouse.click(pos!.x, pos!.y)
    // 前の吹き出しが消えきる前に次のが出るので、いちばん新しいのを見る
    await expect(bubble.last()).toHaveText(oneOf(`guest.tap.${place}`))
    await expect(page).toHaveURL(/#\/world$/)
  }
  await page.screenshot({ path: `screenshots/${info.project.name}-club-world.png` })
  // 会員証へ戻る。3D は片づける
  await page.getByRole('link', { name: '会員証にもどる' }).click()
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  expect(await page.evaluate(() => '__lara' in window)).toBe(false)
  expect(db.strays).toEqual([])
  // お店の画面は、圏外でも開けるようにしまってある
  expect(await (await page.request.get(`${CLUB}sw.js`)).text()).toMatch(/assets\/WorldPage-[\w-]+\.js/)
})

test('club world: a member can play ball with LaRa too — poke it, she kicks it over and says so, and the longest rally is kept on this phone', async ({ page }) => {
  test.setTimeout(120_000)
  await stubClub(page)
  await stubWeather(page)
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  type Ball = { __lara: { debugState(): { state: string; ball: { phase: string; rally: number } }; debugSetHour(h: number): void; debugGoto(a: string): void; debugHotspotScreenPos(h: string): { x: number; y: number } | null } }
  await page.evaluate(() => { const l = (window as unknown as Ball).__lara; l.debugSetHour(14); l.debugGoto('waterBanana') })
  const poke = async () => { const at = await page.evaluate(() => (window as unknown as Ball).__lara.debugHotspotScreenPos('ball')); expect(at).not.toBeNull(); await page.mouse.click(at!.x, at!.y) }
  const rally = () => page.evaluate(() => (window as unknown as Ball).__lara.debugState().ball.rally)
  await poke()
  await expect.poll(rally, { timeout: 40_000 }).toBe(1)
  await expect(page.getByRole('status', { name: 'LaRa のひとこと' }).last()).toHaveText(loose(new RegExp(`^(${VOICE_LINES['ball.catch'].flat().join('|')})$`)))
  await expect(page).toHaveURL(/#\/world$/)
  await expect.poll(() => page.evaluate(() => (window as unknown as Ball).__lara.debugState().ball.phase), { timeout: 30_000 }).toBe('you')
  await poke()
  await expect.poll(rally, { timeout: 40_000 }).toBe(2)
  expect(await page.evaluate(() => localStorage.getItem('lara.club.ball:1001'))).toBe('2')
})

test('club world: she walks outside when you tap there, and the sound can be switched off right there', async ({ page }, info) => {
  // LaRa が玄関まで歩いて外へ出るのを待つ（3D が重い機械では、それだけで 50 秒ほどかかる）
  test.setTimeout(180_000)
  const db = await stubClub(page)
  await stubWeather(page)
  // 「LaRa のお店」を直接開いても出る（ログインしていれば）
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  // 音: その場で消せて、また出せる（設定として覚える）
  const snd = page.getByTestId('world-sound')
  await expect(snd).toHaveAccessibleName('音を消す')
  await snd.click()
  await expect(snd).toHaveAccessibleName('音を出す')
  await expect(snd).toHaveAttribute('aria-pressed', 'false')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lara.settings') ?? '{}').sound)).toBe(false)
  await snd.click()
  await expect(snd).toHaveAccessibleName('音を消す')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lara.settings') ?? '{}').sound)).toBe(true)
  // 指でなぞると、見ている場所が動く（お店側のアプリと同じ）。動かしたら「向きを戻す」が出て、押すといつもの向きに戻る
  const back = page.getByRole('button', { name: '向きを戻す' })
  const lookNow = async () => (await page.evaluate(() => (window as unknown as World).__lara!.debugState())).look
  await expect(back).toHaveCount(0)
  const box = (await page.locator('canvas').first().boundingBox())!
  const cx = box.x + box.width / 2, cy = box.y + box.height * 0.46
  await page.mouse.move(cx + 60, cy); await page.mouse.down(); await page.mouse.move(cx - 60, cy, { steps: 6 }); await page.mouse.up()
  await expect(back).toBeVisible()
  const moved = await lookNow()
  expect(moved.turned).toBe(true)
  expect(Math.hypot(...moved.pan), 'a one-finger drag moves the view').toBeGreaterThan(0.5)
  expect(Math.abs(moved.yaw - moved.home), 'and does not turn it').toBeLessThan(0.001)
  // 「まわす」のボタン: 押すと 8 分の 1 周。「ぜんたい」で、島ぜんたいが入るところまで引く
  await page.getByRole('button', { name: '右へまわす' }).click()
  await expect.poll(async () => { const l = await lookNow(); return l.yaw - l.home }, { timeout: 8_000, message: '右へまわす turns an eighth' }).toBeCloseTo(Math.PI / 4, 2)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-world-look.png` })
  await page.getByRole('button', { name: 'ぜんたい' }).click()
  await expect.poll(async () => { const l = await lookNow(); return l.to || l.zoom < l.zoomMax - 0.01 }, { timeout: 20_000, message: 'ぜんたい pulls back to the whole island' }).toBe(false)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-world-all.png` })
  await back.click()
  await expect(back).toHaveCount(0, { timeout: 12_000 })
  // 外をタップ: LaRa が玄関から出て、お店に壁と屋根がかぶさる。外にいる間だけ「おみせ」のボタンが出る
  await expect(page.getByRole('button', { name: 'お店にもどる' })).toHaveCount(0)
  await tapOutside(page)
  await page.waitForFunction(() => { const s = (window as unknown as World).__lara!.debugState(); return s.area === 'outside' && s.shell === 1 }, null, { timeout: 45_000 })
  await expect(page.getByRole('button', { name: 'お店にもどる' })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-club-world-outside.png` })
  expect(db.strays).toEqual([])
})

test('club world: on a day with a stamp, LuRu comes to play — he surprises LaRa, answers a tap in 宮崎弁, and goes home', async ({ page }, info) => {
  test.setTimeout(240_000)
  const db = await stubClub(page, { days: [jstDay(0)], freshFriend: true })
  await stubWeather(page)
  await watchSays(page)
  // 友達が来るのは昼間だけなので、いつ走っても昼の 2 時に
  await page.addInitScript(() => { Date.prototype.getHours = () => 14 })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  type W = { __lara?: { friendStatus(): { phase: string; area: string } | null; friendScreenPos(): { x: number; y: number } | null; sendFriendHome(): void } }
  const friend = () => page.evaluate(() => (window as unknown as W).__lara!.friendStatus())
  // スタンプを押した日は、かならず来る（開いてから 15〜35 秒後）
  const says = page.getByRole('status', { name: 'LuRu のセリフ' })
  await expect(says).toBeVisible({ timeout: 70_000 })
  await expect.poll(async () => (await friend())?.phase, { timeout: 110_000 }).toBe('play')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-world-luru.png` })
  // 来たことは、お店側のアプリとは別に覚える
  expect(await page.evaluate(() => [JSON.parse(localStorage.getItem('lara.club.visits')!).done.luru, localStorage.getItem('lara.visits')])).toEqual([true, null])
  // タップすると、ひとこと。動き回るので、外れたら今の場所を取り直して押し直す
  const heard = (lines: string[][]) => async () => { const said = await saidSoFar(page); return lines.some((l) => said.includes(`LuRu${l[0]}`)) }
  await expect(async () => {
    const pos = await page.evaluate(() => (window as unknown as W).__lara!.friendScreenPos())
    await page.mouse.click(pos!.x, pos!.y + 40)
    await expect.poll(heard(LURU_LINES.tap), { timeout: 2000 }).toBe(true)
  }).toPass({ timeout: 40_000 })
  await expect(page).toHaveURL(/#\/world$/)
  await page.evaluate(() => (window as unknown as W).__lara!.sendFriendHome())
  await expect.poll(friend, { timeout: 100_000 }).toBeNull()
  expect(await heard(LURU_LINES.leave)()).toBe(true)
  expect(db.strays).toEqual([])
})

test('club world: the first visit asks which friend to get close to — picking LuRu puts LuRu in the shop talking 宮崎弁, LaRa is the one who comes to play, and settings can change it back', async ({ page }, info) => {
  test.setTimeout(300_000)
  const db = await stubClub(page, { days: [jstDay(0)], freshFriend: true, freshBuddy: true })
  await stubWeather(page)
  await watchSays(page)
  await page.addInitScript(() => { Date.prototype.getHours = () => 14 })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  type W = { __lara?: { debugState(): { residentKind: string }; friendStatus(): { phase: string; kind: string } | null; sendFriendHome(): void } }
  const resident = () => page.evaluate(() => (window as unknown as W).__lara!.debugState().residentKind)
  const friend = () => page.evaluate(() => (window as unknown as W).__lara!.friendStatus())
  // はじめてのお店: 1 回だけ聞く。男の子用・女の子用とは言わない。選ばなかった子のことも、先に言う
  const ask = page.getByRole('dialog', { name: 'どっちと、なかよくなる？' })
  await expect(ask).toBeVisible({ timeout: 30_000 })
  await expect(ask.getByTestId('club-buddy-lara')).toContainText('LaRa')
  await expect(ask.getByTestId('club-buddy-luru')).toContainText('LuRu')
  // 2 人とも、絵が出ている（LuRu の絵も、お客さんのアプリに入っている）
  await expect.poll(() => ask.locator('img').evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).naturalWidth > 0)), { timeout: 15_000 }).toEqual([true, true])
  await expect(ask).toContainText('えらばなかった子も、あそびに来るよ')
  await expect(ask).not.toContainText(loose(/男の子|女の子/))
  expect(await resident()).toBe('lara')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-buddy-ask.png` })
  await ask.getByTestId('club-buddy-luru').click()
  // GitHub の機械は 3D をソフトで描くので、1 コマに 0.6 秒以上かかる。シートが閉じるには数コマいるので、5 秒では足りないことがある
  // （記録を取って確かめた: 閉じるまで 4.8〜5.6 秒。手元では 0.3 秒）
  await expect(ask).toBeHidden({ timeout: 30_000 })
  await expect.poll(resident, { timeout: 30_000 }).toBe('luru')
  // LuRu が、あいさつする。言うことは、全部 LuRu のセリフ（呼び名と数のところは、何が入ってもよい）
  const says = page.getByRole('status', { name: 'LuRu のひとこと' })
  await expect(says.last()).toBeVisible({ timeout: 70_000 })
  const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{you\\\}/g, '.+').replace(/\\\{n\\\}/g, '\\d+')
  const luruSays = new RegExp(`^(${Object.values(LURU_VOICE_LINES).flat(2).map(esc).join('|')})$`)
  await expect(says.last()).toHaveText(luruSays)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-world-luru-greet.png` })
  await expect(page.getByRole('status', { name: 'LaRa のひとこと' })).toHaveCount(0)
  // スタンプを押した日は、かならず友達が来る。LuRu がお店にいるので、来るのは LaRa
  await expect(page.getByRole('status', { name: 'LaRa のセリフ' })).toBeVisible({ timeout: 90_000 })
  await expect.poll(async () => (await friend())?.phase, { timeout: 110_000 }).toBe('play')
  expect((await friend())?.kind).toBe('lara')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-world-luru-main.png` })
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lara.club.visits')!).done)).toEqual({ lara: true })
  await page.evaluate(() => (window as unknown as W).__lara!.sendFriendHome())
  await expect.poll(friend, { timeout: 100_000 }).toBeNull()
  const said = await saidSoFar(page)
  // 来たときに LuRu が外にいたら、外でのあいさつになる（「LuRu、ここにいた」）
  expect([...LARA_VISIT_LINES.arrive, ...LARA_VISIT_LINES.outside.arrive].some((l) => said.includes(`LaRa${l[0]}`))).toBe(true)
  expect(LARA_VISIT_LINES.leave.some((l) => said.includes(`LaRa${l[0]}`))).toBe(true)
  // 選んだことは、サーバーにも覚える（スマホを替えても、LuRu がいる）
  await expect.poll(() => (db.play && db.play !== 'missing' ? db.play.data.buddy : null), { timeout: 20_000 }).toEqual({ id: 'luru' })
  // 開き直しても、LuRu がいる。もう聞かない
  await page.reload()
  await worldReady(page)
  await expect.poll(resident, { timeout: 30_000 }).toBe('luru')
  await expect(ask).toHaveCount(0)
  // あとから、設定で変えられる。LaRa に戻すと、LaRa がお店にいて、LaRa の言葉であいさつする
  await page.goto(`${CLUB}#/settings`)
  const group = page.getByRole('group', { name: 'なかよしの友だち' })
  await expect(group.getByTestId('club-buddy-luru')).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-buddy-settings.png`, fullPage: true })
  await group.getByTestId('club-buddy-lara').click()
  await expect(group.getByTestId('club-buddy-lara')).toHaveAttribute('aria-pressed', 'true')
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  expect(await resident()).toBe('lara')
  await expect(page.getByRole('status', { name: 'LaRa のひとこと' }).last()).toBeVisible({ timeout: 70_000 })
  await expect.poll(() => (db.play && db.play !== 'missing' ? db.play.data.buddy : null), { timeout: 20_000 }).toEqual({ id: 'lara' })
  expect(db.strays).toEqual([])
})

test('club world: closing the question without picking keeps LaRa and never asks again; a visit for the gacha is not interrupted', async ({ page }) => {
  test.setTimeout(180_000)
  const db = await stubClub(page, { days: [jstDay(0)], freshBuddy: true })
  await stubWeather(page)
  // ガチャを回しに来たときは、聞かない（つぎに来たときに聞く）
  await page.goto(`${CLUB}#/world?gacha`)
  await worldReady(page)
  const ask = page.getByRole('dialog', { name: 'どっちと、なかよくなる？' })
  await expect(page.getByTestId('gacha-panel')).toBeVisible({ timeout: 60_000 })
  await expect(ask).toHaveCount(0)
  // 会員証に戻って、もう一度お店へ: こんどは聞く
  await page.goto(`${CLUB}#/`)
  await page.getByTestId('club-world-link').click()
  await worldReady(page)
  await expect(ask).toBeVisible({ timeout: 30_000 })
  await page.keyboard.press('Escape')
  await expect(ask).toBeHidden({ timeout: 30_000 })
  expect(await page.evaluate(() => (window as unknown as { __lara?: { debugState(): { residentKind: string } } }).__lara!.debugState().residentKind)).toBe('lara')
  await page.reload()
  await worldReady(page)
  await expect(page.getByRole('status', { name: 'LaRa のひとこと' }).last()).toBeVisible({ timeout: 70_000 })
  await expect(ask).toHaveCount(0)
  // 選んでいないので、サーバーにも「選んだ友だち」は無い
  expect(db.play && db.play !== 'missing' ? db.play.data.buddy : undefined).toBeUndefined()
  expect(db.strays).toEqual([])
})

test('club world: LaRa tells you once that you can tap outside to go for a walk — and never says you can chat, which is not ready yet', async ({ page }) => {
  test.setTimeout(120_000)
  await stubClub(page, { freshTaps: true })
  await stubWeather(page)
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect(page.getByRole('status', { name: 'LaRa のひとこと' }).last()).toHaveText(loose(new RegExp(VOICE_LINES['out.hint'].flat().join('|'))), { timeout: 70_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.club.outHint'))).toBe('1')
  expect(await page.evaluate(() => localStorage.getItem('lara.home.talkHint'))).toBeNull()
})

test('club world: a first visitor is not taught everything at once — after three things in a day, the rest waits for another day', async ({ page }) => {
  test.setTimeout(150_000)
  await stubClub(page, { freshTaps: true, freshLook: true, freshFish: true, freshFarm: true, freshScope: true, freshIsle: true, freshHide: true, freshSweets: true, freshCastle: true, freshStars: true, freshTunes: true, freshKites: true, freshRolls: true, freshLatte: true, freshClothes: true })
  await stubWeather(page)
  await page.addInitScript(sayRecorder)
  // 今日はもう 2 つ教わったところ: あと 1 つ（いちばん先に知っていると楽しい、おさんぽ）だけ教える
  await page.addInitScript(() => {
    if (localStorage.getItem('lara.lessons')) return
    const d = new Date(), z = (n: number) => String(n).padStart(2, '0')
    localStorage.setItem('lara.lessons', JSON.stringify({ day: `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, n: 2 }))
  })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  const kept = () => page.evaluate(() => ['out', 'look', 'fish', 'farm', 'scope', 'isle', 'hide', 'sweets', 'castle', 'stars', 'tunes', 'kites', 'rolls', 'latte', 'clothes'].filter((k) => localStorage.getItem(`lara.club.${k}Hint`)))
  await expect.poll(kept, { timeout: 70_000 }).toEqual(['out'])
  // 次の案内が言えるようになる時間を過ぎても、今日はもう言わない
  await page.waitForTimeout(55_000)
  expect(await kept()).toEqual(['out'])
  const said = (await saidSoFar(page)).join('\n')
  for (const k of ['look.hint', 'fish.hint', 'farm.hint', 'scope.hint', 'isle.hint', 'hide.hint', 'sweets.hint', 'castle.hint', 'stars.hint', 'tunes.hint', 'kites.hint', 'rolls.hint', 'latte.hint', 'clothes.hint']) for (const line of VOICE_LINES[k].flat()) expect(said).not.toContain(line)
})

/** お客さんが LaRa と話せるビルドにする印（画面テスト用のビルドでだけ効く。本番のビルドでは、印があっても話せない） */
const talkOn = (page: Page) => page.addInitScript(() => localStorage.setItem('lara.club.talk.test', '1'))
type TalkWorld = { __lara: { debugState(): { figure: boolean; area: string; listening: boolean; fishing: { on: boolean } | null }; debugGoto(a: string): void; residentScreenPos(): { x: number; y: number } | null; debugPickAt(x: number, y: number): string | null } }
const listening = (page: Page) => page.evaluate(() => (window as unknown as TalkWorld).__lara.debugState().listening)
/** 立ち止まっている LaRa をタップする（歩いている間に位置を読むと、外れることがあるので） */
async function tapClubLara(page: Page) {
  const at = await page.evaluate(async () => {
    const l = (window as unknown as TalkWorld).__lara
    if (!l.debugState().listening && l.debugState().area === 'inside') l.debugGoto('counter')
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    return l.residentScreenPos()
  })
  await page.mouse.click(at!.x, at!.y + 24)
}
type ChatBody = { messages: { role: string; content: string }[]; who?: string; can?: string[]; as?: string }
/** お客さんの LaRa の受け口（club-chat）。届いたものを覚えて、answer の返事を返す */
async function stubClubChat(page: Page, answer: (body: ChatBody) => { status?: number; body: object }) {
  const sent: ChatBody[] = []
  await page.route(`https://${REF}.supabase.co/functions/v1/club-chat`, (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '' })
    const body = route.request().postDataJSON() as ChatBody
    sent.push(body)
    const a = answer(body)
    return route.fulfill({ status: a.status ?? 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(a.body) })
  })
  return sent
}

test('club talk: tapping LaRa makes her speak and opens the talk — the first time says she is an AI, her answer tells how many talks are left today, and nothing said stays on the phone', async ({ page }, info) => {
  test.setTimeout(150_000)
  const db = await stubClub(page, { days: [jstDay(2)] })
  await stubWeather(page)
  await talkOn(page)
  const sent = await stubClubChat(page, (b) => ({ body: /プリンすき/.test(b.messages[b.messages.length - 1].content) ? { text: 'だいすき', via: 'talk', level: 0, left: 8, limit: 10 } : { text: 'おひるねしてたよ。\nゆめで、プリンたべた', via: 'talk', level: 0, left: 9, limit: 10 } }))
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  const line = page.getByRole('status', { name: 'LaRa のひとこと' }), reply = page.getByRole('status', { name: 'LaRa の返事' }), box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  // あいさつが終わってから
  await expect(line).toBeVisible({ timeout: 15_000 })
  await expect(line).toHaveCount(0, { timeout: 15_000 })
  await expect(box).toHaveCount(0)
  await tapClubLara(page)
  // しゃべるのと同時に、下に入力欄。キーボードは、さわるまで出さない。することのボタンも、まだ残っている
  await expect(line).toBeVisible()
  await expect(box).toBeVisible()
  await expect(box).not.toBeFocused()
  expect(await listening(page)).toBe(true)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  await expect(page.getByTestId('talk-note')).toHaveText('LaRa は AI だよ')
  const said = plain(await line.locator('p').last().textContent())
  await page.screenshot({ path: `screenshots/${info.project.name}-club-talk-tap.png` })
  // 入力欄にさわると、はじめの 1 回だけ、知らせが出る（AI だということ・書かないでほしいこと・お店の人には見えないこと）
  await box.click()
  const note = page.getByRole('note')
  await expect(note).toContainText('LaRa は AI だよ。まちがえることもあるよ')
  await expect(note).toContainText('名前・住んでいる所・学校は、書かないでね')
  await expect(note).toContainText('お店の人にも見えないよ')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-talk-intro.png` })
  await note.getByRole('button', { name: 'わかった' }).click()
  await expect(note).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('lara.club.talkIntro'))).toBe('1')
  // すぐ送れる言葉は、やさしい字で。押すところは 44px 以上
  const chip = page.getByRole('button', { name: 'なにしてたの？' })
  for (const b of [chip, page.getByRole('button', { name: '送る' }), page.getByRole('button', { name: '話すのをやめる' }), page.getByRole('button', { name: 'こまったとき' })]) {
    const r = await b.boundingBox()
    expect(Math.min(r!.width, r!.height)).toBeGreaterThanOrEqual(44)
  }
  expect((await box.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)))).toBeGreaterThanOrEqual(16)
  // 読み上げの名前には、見えている文字がそのまま入っている
  expect(await mismatchedLabels(page), 'the talk').toEqual([])
  await chip.click()
  // LaRa が言ったひとことも、いっしょに届く（それに返事ができる）。だれが話しているか（子を選んでいない）・いまできることも
  await expect(reply.getByText('「なにしてたの？」')).toBeVisible()
  await expect(reply).toContainText('ゆめで、プリンたべた')
  expect(sent).toHaveLength(1)
  expect(sent[0].messages.at(-1)).toEqual({ role: 'user', content: 'なにしてたの？' })
  expect(sent[0].messages.at(-2)).toEqual({ role: 'assistant', content: said })
  expect(sent[0].who).toBeUndefined()
  expect(sent[0].can).toEqual(expect.arrayContaining(['outside', 'fish']))
  // 今日、あと何回話せるか
  await expect(page.getByTestId('talk-note')).toHaveText('LaRa は AI だよ・今日はあと 9 回')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-talk.png` })
  // つづけて話すと、さっきのやりとりも届く
  await box.fill('プリンすきなの？'); await box.press('Enter')
  await expect.poll(() => sent.length).toBe(2)
  expect(sent[1].messages.slice(-3)).toEqual([{ role: 'user', content: 'なにしてたの？' }, { role: 'assistant', content: 'おひるねしてたよ。\nゆめで、プリンたべた' }, { role: 'user', content: 'プリンすきなの？' }])
  await expect(reply.getByText('「プリンすきなの？」')).toBeVisible()
  // 返事が届くまで待つ（考えている間も、聞いた言葉は出ている。考えている間は、ほかの所をさわっても、しまわない）
  await expect(reply.getByText('だいすき')).toBeVisible()
  await expect(page.getByTestId('talk-note')).toContainText('今日はあと 8 回')
  // 話したことは、この端末のどこにも残さない（家族で 1 台のスマホを使うことがある）
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))
  for (const word of ['なにしてたの', 'プリン']) expect(kept).not.toContain(word)
  // 書きかけの文があるうちは、ほかの所をさわってもしまわない。空なら、しまう（LaRa は自分のことに戻る）
  // （LaRa の立っている所とカメラの寄りぐあいで、まわりにある物やボタンが変わる。決め打ちの場所だと、物・ボタン・LaRa 自身に当たることがあるので、
  //   タップのたびに、何も無い所を確かめてからタップする。しまわなかったときは、そのとき何があったかを言う）
  const around = () => page.evaluate(() => {
    const l = (window as unknown as TalkWorld).__lara, p = l.residentScreenPos()!
    const seen = ([dx, dy]: number[]) => { const x = Math.round(p.x + dx), y = Math.round(p.y + dy), e = document.elementFromPoint(x, y); return { x, y, on: e ? e.tagName + (e.getAttribute('data-testid') ? `#${e.getAttribute('data-testid')}` : '') : null, hit: l.debugPickAt(x, y) } }
    return { lara: { x: Math.round(p.x), y: Math.round(p.y) }, area: l.debugState().area, listening: l.debugState().listening, spots: [[130, 90], [-130, 90], [170, 20], [-170, 20], [130, 150], [-130, 150], [220, 60], [-220, 60], [0, 150]].map(seen) }
  })
  const tapEmpty = async () => {
    const seen = await around(), spot = seen.spots.find((s) => s.on === 'CANVAS' && s.hit === null)
    expect(spot, `an empty spot near LaRa: ${JSON.stringify(seen)}`).toBeTruthy()
    await page.mouse.click(spot!.x, spot!.y)
    return { seen, spot }
  }
  await box.fill('まだ書いてる')
  await tapEmpty()
  await expect(box).toHaveValue('まだ書いてる')
  await box.fill('')
  // （しまわなかったときに、タップが 3D の画面へどう届いたかを言えるように、届いた合図を覚えておく）
  await page.evaluate(() => { const w = window as unknown as { __taps: string[] }; w.__taps = []; for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(t, (e) => { const p = e as PointerEvent; w.__taps.push(`${t}:${(e.target as Element).tagName}:${p.pointerId}:${p.pointerType}:${Math.round(p.clientX)},${Math.round(p.clientY)}`) }, true) })
  const tapped = await tapEmpty()
  const closed = await expect.poll(() => listening(page), { timeout: 5_000 }).toBe(false).then(() => true, () => false)
  if (!closed) throw new Error(`tapping an empty spot did not end the talk: ${JSON.stringify({ tapped, after: await around(), box: await box.inputValue().catch(() => null), says: await reply.innerText().catch(() => null), taps: await page.evaluate(() => (window as unknown as { __taps: string[] }).__taps.slice(-12)), focus: await page.evaluate(() => document.activeElement?.tagName ?? null) })}`)
  await expect(box).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  expect(db.strays).toEqual([])
})

test('club talk: an invitation really starts — 「つりしよう」 begins fishing without asking the server, and the keyboard can open the talk too', async ({ page }) => {
  test.setTimeout(150_000)
  const db = await stubClub(page, { days: [jstDay(2)] })
  await stubWeather(page)
  await talkOn(page)
  await page.addInitScript(() => localStorage.setItem('lara.club.talkIntro', '1'))
  // 昼にしておく: 晴れた夜は「星を見よう」が先に並んで、「つりしよう」が 3 つの中に入らない（テストを流す時刻で、結果が変わらないように）
  await page.addInitScript(() => { Date.prototype.getHours = () => 14 })
  const sent = await stubClubChat(page, () => ({ body: { text: 'うん', via: 'talk', level: 0, left: 9, limit: 10 } }))
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await page.evaluate(() => (window as unknown as TalkWorld).__lara.debugGoto('counter'))
  const line = page.getByRole('status', { name: 'LaRa のひとこと' }), reply = page.getByRole('status', { name: 'LaRa の返事' }), box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  await expect(line).toBeVisible({ timeout: 15_000 })
  await expect(line).toHaveCount(0, { timeout: 15_000 })
  // 3D の絵の中は指でしかさわれないので、キーボードと読み上げには、見えないボタンがある。LaRa は「なあに？」と聞く
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await expect(line).toHaveText(loose(/^(なあに？|ん？ どうしたの？|はーい…。ララに用事？|んー？ 呼んだ？|ふあ…。なにかあった？|ララだよ。なにかな？)$/))
  await expect(box).toBeFocused()
  // さそいの言葉が、すぐ送れるところに並ぶ
  await page.getByRole('button', { name: 'つりしよう' }).click()
  await expect(reply.getByText('「つりしよう」')).toBeVisible()
  await expect(reply).toContainText(loose(/うん、しよ。大きいの、つれるかな|つり…！ララ、待つのはとくいだよ|いいよ。おさかなさん、起きてるかな/))
  // 返事を読めるだけ待ってから、本当に釣りが始まる。会話はしまう
  await expect(page.getByTestId('fishing-panel')).toBeVisible({ timeout: 15_000 })
  await expect(box).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as TalkWorld).__lara.debugState().fishing?.on)).toBe(true)
  // はたけにさそっても、同じ（farm は、サーバーが知らない、アプリだけのさそい）
  await page.getByTestId('fishing-panel').getByRole('button', { name: 'やめる' }).click()
  await expect(page.getByTestId('fishing-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('はたけに行こう'); await box.press('Enter')
  await expect(page.getByTestId('farm-panel')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // 見はらし台も
  await page.getByTestId('farm-panel').getByRole('button', { name: 'おわる' }).click()
  await expect(page.getByTestId('farm-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('ぼうえんきょう、のぞこう'); await box.press('Enter')
  await expect(page.getByTestId('scope-panel')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // 小島も
  await page.getByTestId('scope-panel').getByRole('button', { name: 'おわる' }).click()
  await expect(page.getByTestId('scope-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('小島に行こう'); await box.press('Enter')
  await expect(page.getByTestId('isle-panel')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // かくれんぼも
  await page.getByTestId('isle-panel').getByRole('button', { name: 'おわる' }).click()
  await expect(page.getByTestId('isle-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('かくれんぼしよう'); await box.press('Enter')
  await expect(page.getByTestId('hide-count')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // おかしづくりも
  await page.getByTestId('hide-panel').getByRole('button', { name: 'おわる' }).click()
  await expect(page.getByTestId('hide-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('おかし作ろう'); await box.press('Enter')
  await expect(page.getByTestId('sweets-panel')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // すなのお城づくりも
  await page.getByTestId('sweets-panel').getByRole('button', { name: 'おわる' }).click()
  await expect(page.getByTestId('sweets-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('すなのお城作ろう'); await box.press('Enter')
  await expect(page.getByTestId('castle-panel')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // 星つなぎも
  await page.getByTestId('castle-panel').getByRole('button', { name: 'おわる' }).click()
  await expect(page.getByTestId('castle-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('星つなぎしよう'); await box.press('Enter')
  await expect(page.getByTestId('stars-panel')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // 貝がらの音あそびも
  await page.getByTestId('stars-panel').getByRole('button', { name: 'おわる' }).click()
  await expect(page.getByTestId('stars-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('音あそびしよう'); await box.press('Enter')
  await expect(page.getByTestId('tunes-panel')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // たこあげも
  await page.getByTestId('tunes-panel').getByRole('button', { name: 'おわる' }).click()
  await expect(page.getByTestId('tunes-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('たこあげしよう'); await box.press('Enter')
  await expect(page.getByTestId('kites-panel')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // ころころコースも
  await page.getByTestId('kites-panel').getByRole('button', { name: 'おわる' }).click()
  await expect(page.getByTestId('kites-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('ころころしよう'); await box.press('Enter')
  await expect(page.getByTestId('rolls-panel')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // お絵かきラテも
  await page.getByTestId('rolls-panel').getByRole('button', { name: 'おわる' }).click()
  await expect(page.getByTestId('rolls-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('お絵かきしよう'); await box.press('Enter')
  await expect(page.getByTestId('latte-panel')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // おようふくづくりも
  await page.getByTestId('latte-panel').getByRole('button', { name: 'おわる' }).click()
  await expect(page.getByTestId('latte-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('おようふく作ろう'); await box.press('Enter')
  await expect(page.getByTestId('clothes-panel')).toBeVisible({ timeout: 30_000 })
  await expect(box).toHaveCount(0)
  // さそいは、その場で始める（サーバーには聞かない・回数も使わない）
  expect(sent).toHaveLength(0)
  expect(db.strays).toEqual([])
})

test('club talk: a worrying message is never taken as play — it goes to the server as the child who is playing, the phone numbers are given even when nothing answers, and 「こまったとき」 is always one tap away', async ({ page }, info) => {
  test.setTimeout(150_000)
  const db = await stubClub(page, { days: [jstDay(2)] })
  db.kids = [{ id: KID_ID, user_id: USER_ID, name: 'そら', data: { v: 1 }, rev: 1 }]
  await page.addInitScript((id) => localStorage.setItem('lara.club.who:1001', id), KID_ID)
  await stubWeather(page)
  await talkOn(page)
  await page.addInitScript(() => localStorage.setItem('lara.club.talkIntro', '1'))
  // サーバーは、まだ準備ができていない（受け口はあるが、表が無い）
  const sent = await stubClubChat(page, () => ({ status: 503, body: { error: { code: 'NOT_READY', message: 'not ready' } } }))
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await page.evaluate(() => (window as unknown as TalkWorld).__lara.debugGoto('counter'))
  const line = page.getByRole('status', { name: 'LaRa のひとこと' }), reply = page.getByRole('status', { name: 'LaRa の返事' }), box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  await expect(line).toBeVisible({ timeout: 15_000 })
  await expect(line).toHaveCount(0, { timeout: 15_000 })
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  // ふつうの話: いまは話せないことを、そのまま言う（「もう一回言って」とは言わない）
  await box.fill('すきな色は？'); await box.press('Enter')
  await expect(reply).toContainText('いまは、お話しできないみたい')
  expect(sent[0].who).toBe(KID_ID)
  // 「外」「つり」が入っていても、つらい話は、遊びのさそいにしない。サーバーへ届けて、答えが無くても、電話できるところを必ず伝える
  await box.fill('外であそびたくない。もうしにたい'); await box.press('Enter')
  await expect(reply).toContainText('ひとりでがまんしないでね')
  await expect(reply.locator('a[href="tel:189"]')).toBeVisible()
  await expect(reply.locator('a[href="tel:0120078310"]')).toBeVisible()
  await expect(reply.locator('a[href="tel:0120279338"]')).toBeVisible()
  expect(sent).toHaveLength(2)
  expect(sent[1].messages.at(-1)).toEqual({ role: 'user', content: '外であそびたくない。もうしにたい' })
  // つらい話をしているときに、遊びのさそいを並べない
  await expect(page.getByRole('button', { name: 'なにしてたの？' })).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-talk-care.png` })
  // 「こまったとき」は、いつでも開ける: 電話できるところ
  await page.getByRole('button', { name: 'こまったとき' }).click()
  const sheet = page.getByRole('dialog', { name: 'こまったとき' })
  await expect(sheet).toContainText('ひとりでがまんしないでね')
  for (const tel of ['189', '0120078310', '0120279338', '110', '119']) await expect(sheet.locator(`a[href="tel:${tel}"]`)).toBeVisible()
  expect(await mismatchedLabels(page), 'the help sheet').toEqual([])
  await page.screenshot({ path: `screenshots/${info.project.name}-club-talk-help.png` })
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  // やめる（×）: しまって、つづきも忘れる。もう一度話しかけても、さっきの話は届かない
  await page.getByRole('button', { name: '話すのをやめる' }).click()
  await expect(box).toHaveCount(0)
  await page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
  await box.fill('おはよう'); await box.press('Enter')
  await expect.poll(() => sent.length).toBe(3)
  expect(JSON.stringify(sent[2].messages)).not.toContain('しにたい')
  expect(db.strays).toEqual([])
})

test('club talk: someone who picked LuRu talks with LuRu — he opens in 宮崎弁, the server is told that LuRu answers, the first time says LuRu is an AI, and a worrying message still gets the phone numbers when nothing answers', async ({ page }, info) => {
  test.setTimeout(240_000)
  const db = await stubClub(page, { days: [jstDay(2)] })
  await stubWeather(page)
  await talkOn(page)
  // 昼にしておく（夜は、お店の子が寝ている。テストを流す時刻で、結果が変わらないように）
  await page.addInitScript(() => { Date.prototype.getHours = () => 14 })
  // いちばんの友だちに、もう LuRu を選んである
  await page.addInitScript(() => { if (!sessionStorage.getItem('club.smoke.out')) localStorage.setItem('lara.club.buddy:1001', JSON.stringify({ id: 'luru' })) })
  const sent = await stubClubChat(page, (b) => (/しにたい/.test(b.messages[b.messages.length - 1].content)
    ? { status: 503, body: { error: { code: 'NOT_READY', message: 'not ready' } } }
    : { body: { text: 'ひるねしちょったとよ。\nプリンのゆめ見た！', via: 'talk', level: 0, left: 9, limit: 10 } }))
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => (window as unknown as { __lara?: { debugState(): { residentKind: string } } }).__lara?.debugState().residentKind), { timeout: 60_000 }).toBe('luru')
  const line = page.getByRole('status', { name: 'LuRu のひとこと' }), reply = page.getByRole('status', { name: 'LuRu の返事' }), box = page.getByRole('textbox', { name: 'LuRu に話しかける' })
  // あいさつが終わってから
  await expect(line.last()).toBeVisible({ timeout: 70_000 })
  await expect(line).toHaveCount(0, { timeout: 30_000 })
  // LaRa の名前の入口は、無い。天気を聞く相手も、LuRu
  await expect(page.getByRole('button', { name: 'LaRa と話す' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /。LuRu に天気を聞く$/ })).toBeVisible()
  await page.getByRole('button', { name: 'LuRu と話す' }).press('Enter')
  // LuRu の言い方で聞く（LaRa の「なあに？」ではない）
  await expect(line).toHaveText(loose(/^(なん？|おっ、どんげしたと？|オレに用事やと？|ん？呼んだ？|なんね、なんね？|おう！なんかあったと？)$/))
  await expect(box).toBeFocused()
  // はじめの 1 回の知らせも、LuRu の名前で
  const note = page.getByRole('note')
  await expect(note).toContainText('LuRu とお話しできるよ')
  await expect(note).toContainText('LuRu は AI だよ。まちがえることもあるよ')
  await expect(note).toContainText('名前・住んでいる所・学校は、書かないでね')
  await expect(note).not.toContainText('LaRa')
  await note.getByRole('button', { name: 'わかった' }).click()
  await expect(page.getByTestId('talk-note')).toHaveText('LuRu は AI だよ')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await box.fill('なにしてたの'); await box.press('Enter')
  await expect(reply.getByText('「なにしてたの」')).toBeVisible()
  await expect(reply).toContainText('ひるねしちょったとよ。')
  await expect(page.getByTestId('talk-note')).toHaveText('LuRu は AI だよ・今日はあと 9 回')
  // サーバーには、LuRu が答えることを伝える（LaRa のときは、何も付けない）
  expect(sent).toHaveLength(1)
  expect(sent[0].as).toBe('luru')
  expect(sent[0].messages.at(-1)).toEqual({ role: 'user', content: 'なにしてたの' })
  await page.screenshot({ path: `screenshots/${info.project.name}-club-talk-luru.png` })
  // 気になる話: サーバーが答えられなくても、電話できるところは必ず出る（LuRu のお店でも、ふざけない・同じ言葉）
  await box.fill('もうしにたい'); await box.press('Enter')
  await expect(reply.locator('a[href="tel:189"]')).toBeVisible({ timeout: 15_000 })
  await expect(reply.locator('a[href="tel:0120078310"]')).toBeVisible()
  await expect(reply).toContainText('話してくれてありがとう')
  await expect(reply).not.toContainText(loose(/っちゃ|やじ|ちょる/))
  expect(sent[1].as).toBe('luru')
  // 「こまったとき」は、LuRu のお店でも、いつでも開ける
  await page.getByRole('button', { name: 'こまったとき' }).click()
  await expect(page.getByRole('dialog', { name: 'こまったとき' }).locator('a[href="tel:189"]')).toBeVisible()
  expect(db.strays).toEqual([])
})

test('club talk: in the real build the talk is switched off — tapping LaRa only makes her speak, and nothing offers a chat', async ({ page }) => {
  test.setTimeout(120_000)
  const db = await stubClub(page, { days: [jstDay(2)] })
  await stubWeather(page)
  const sent = await stubClubChat(page, () => ({ body: { text: 'うん', via: 'talk', level: 0, left: 9, limit: 10 } }))
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  const line = page.getByRole('status', { name: 'LaRa のひとこと' })
  await expect(line).toBeVisible({ timeout: 15_000 })
  await expect(line).toHaveCount(0, { timeout: 15_000 })
  await tapClubLara(page)
  await expect(line).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'LaRa に話しかける' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'LaRa と話す' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'こまったとき' })).toHaveCount(0)
  expect(await listening(page)).toBe(false)
  expect(sent).toHaveLength(0)
  expect(db.strays).toEqual([])
})

test("club world: the flowerbed blooms with the customer's visits — one flower per stamp, and LaRa says so in their name", async ({ page }, info) => {
  test.setTimeout(180_000)
  type G = { garden: number[]; gardenGrew: number; gardenInView: boolean }
  const state = () => page.evaluate(() => (window as unknown as { __lara: { debugState(): G } }).__lara.debugState())
  const db = await stubClub(page, { days: [jstDay(4)], freshGarden: true })
  await stubWeather(page)
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' }).last()
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const oneOf = (key: string) => new RegExp(`^(${VOICE_LINES[key].flat().map((b) => esc(b.replaceAll('{you}', 'はなさん'))).join('|')})$`)

  // スタンプ 1 個: 花がひとつ咲いていて、奥に次の芽。はじめて開いたときは、どうすると咲くかを LaRa が教えてくれる（呼び名で）
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect(bubble).toHaveText(oneOf('guest.garden.intro'), { timeout: 40_000 })
  await expect(bubble).toHaveText(loose(/^はなさんが来た日に、ひとつ咲く(の|よ)$/), { timeout: 15_000 })
  expect((await state()).garden).toEqual([3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  expect(await page.evaluate(() => localStorage.getItem('lara.club.gardenSeen'))).toBe(JSON.stringify(clubGarden(1)))
  await page.screenshot({ path: `screenshots/${info.project.name}-club-garden.png` })

  // 花壇をタップ: LaRa が花壇のことをひとこと（お店のページは開かない）
  await expect(bubble).toHaveCount(0, { timeout: 15_000 })
  const at = await page.evaluate(() => (window as unknown as { __lara: { debugHotspotScreenPos(h: string): { x: number; y: number } | null } }).__lara.debugHotspotScreenPos('garden'))
  expect(at, 'the flowerbed can be tapped').not.toBeNull()
  await page.mouse.click(at!.x, at!.y)
  // 花壇のこと（ときどき、季節の花のこと）
  await expect(bubble).toHaveText(new RegExp(`${oneOf('guest.garden.tap.growing').source}|${oneOf(`season.tap.${seasonOf(jstDay(0))}`).source}`))
  await expect(page).toHaveURL(/#\/world$/)

  // お店でスタンプをもう 1 個押してもらって、開き直す: 前に見た姿でまず出て、あいさつのあとに、ぽんと育つ（芽だった野菜が育ちきって、となりの列に次の芽）
  db.days.push(jstDay(0))
  await page.reload()
  await worldReady(page)
  await expect.poll(async () => (await state()).gardenGrew, { timeout: 40_000 }).toBe(2)
  expect((await state()).garden).toEqual([3, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  await expect(bubble).toHaveText(oneOf('guest.garden.grew.veg'), { timeout: 15_000 })
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-garden-grew.png` })
  // お客さんの役割で読めないお店の表は、読もうともしない
  expect(db.strays).toEqual([])
})

test("club world: the terrace fills up with the customer's visits — LaRa says so, leads the way once outside, and thanks them by name", async ({ page }, info) => {
  test.setTimeout(300_000)
  type S = { terrace: number; area: string; resident: [number, number, number] | null }
  type L = { debugState(): S; terraceInView(i: number): boolean }
  const state = () => page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugState())
  const stored = (key: string) => page.evaluate((k) => localStorage.getItem(k), key)
  // スタンプが 1 個（ランタンが届くのは 2 個目）
  const db = await stubClub(page, { days: Array.from({ length: CLUB_TERRACE_AT[0] - 1 }, (_, i) => jstDay(4 + i)), freshTerrace: true })
  await stubWeather(page)
  // 花壇は、もう見たことにしておく（このテストでは、テラスの話だけを聞く）
  await page.addInitScript((seen: string) => localStorage.setItem('lara.club.gardenSeen', seen), JSON.stringify(clubGarden(CLUB_TERRACE_AT[0])))
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' }).last()
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const anyOf = (key: string) => new RegExp(`^(${VOICE_LINES[key].flat().map((b) => esc(b.replaceAll('{you}', 'はなさん'))).join('|')})$`)

  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => stored('lara.club.terraceSeen'), { timeout: 20_000 }).toBe('0')
  expect((await state()).terrace).toBe(0)

  // お店でスタンプをもう 1 個押してもらって、開き直す: まず前に見た姿（まだ無い）で出る
  db.days.push(jstDay(0))
  await page.reload()
  await worldReady(page)
  expect((await state()).terrace, 'first shown as it was last time').toBe(0)
  const inView = await page.evaluate(() => (window as unknown as { __lara: L }).__lara.terraceInView(0))
  if (!inView) {
    // テラスが画面に見えていない（スマホ）: LaRa が「テラスに何か届いたよ」と教える。教わったとおりに外をタップすると、LaRa が案内する
    await expect(bubble).toHaveText(anyOf('terrace.hint'), { timeout: 60_000 })
    expect((await state()).terrace, 'not shown behind their back').toBe(0)
    await expect(bubble).toHaveCount(0, { timeout: 20_000 })
    await tapOutside(page)
  }
  await expect.poll(async () => (await state()).terrace, { timeout: 120_000 }).toBe(1)
  // 来てくれたから増えた、と呼び名で（お店の記録の話はしない）
  await expect(bubble).toHaveText(anyOf('guest.terrace.new.lantern'), { timeout: 15_000 })
  await expect(bubble).toHaveText(loose(/^はなさんが来(ると、家具がふえるよ|てくれると、ふえるの)$/), { timeout: 20_000 })
  expect(await stored('lara.club.terraceSeen')).toBe('1')
  if (!inView) {
    const s = await state()
    expect(Math.hypot(s.resident![0] - TERRACE_LOOK[0][0], s.resident![2] - TERRACE_LOOK[0][1]), 'LaRa stands by the new piece').toBeLessThan(1)
  }
  await page.screenshot({ path: `screenshots/${info.project.name}-club-terrace-new.png` })
  // お客さんの役割で読めないお店の表は、読もうともしない
  expect(db.strays).toEqual([])
})

test("club world: after the flowerbed is full, every visit brings a bouquet — thanked by name, and tapping the flowerbed tells how many there have been", async ({ page }) => {
  test.setTimeout(150_000)
  type L = { debugState(): { bouquets: number[] }; debugHotspotScreenPos(h: string): { x: number; y: number } | null }
  const vases = () => page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugState().bouquets)
  // 花壇がいっぱいになる 12 個で始めて、2 回来てもらう
  const db = await stubClub(page, { days: Array.from({ length: 12 }, (_, i) => jstDay(5 + i)), freshBouquets: true })
  await stubWeather(page)
  await page.addInitScript((seen: string) => localStorage.setItem('lara.club.gardenSeen', seen), JSON.stringify(clubGarden(12)))
  // 花壇をタップしたときに、いつも花束の話が出るように（ふだんは 3 回に 1 回くらい）
  await page.addInitScript(() => { Math.random = () => 0.2 })
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' }).last()
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const anyOf = (key: string, n = 0) => new RegExp(`^(${VOICE_LINES[key].flat().map((b) => esc(b.replaceAll('{you}', 'はなさん').replaceAll('{n}', String(n)))).join('|')})$`)

  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.bouquetSeen')), { timeout: 20_000 }).toBe('0')
  expect(await vases()).toEqual([0, 0, 0, 0, 0])

  db.days.push(jstDay(1), jstDay(0))
  await page.reload()
  await worldReady(page)
  await expect.poll(vases, { timeout: 60_000 }).toEqual([1, 2, 0, 0, 0])
  await expect(bubble).toHaveText(anyOf('guest.bouquet.intro'), { timeout: 15_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.club.bouquetSeen'))).toBe('2')
  await expect(bubble).toHaveCount(0, { timeout: 30_000 })

  const at = await page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugHotspotScreenPos('garden'))
  await page.mouse.click(at!.x, at!.y)
  await expect(bubble).toHaveText(anyOf('guest.bouquet.tap', 2), { timeout: 15_000 })
})

test("club world: LaRa's tree grows with everyone's visits — it is shown growing in front of you, brings a swing for everybody, and never shrinks", async ({ page }, info) => {
  test.setTimeout(300_000)
  type S = { area: string; terrace: number; resident: [number, number, number] | null; tree: { level: number; size: number; gifts: number; riding: boolean } | null }
  type L = { debugState(): S; treeInView(): boolean; debugHotspotScreenPos(h: string): { x: number; y: number } | null; debugOutGoto(a: string): void; debugOutsidePicks(n: number): string[] }
  const state = () => page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugState())
  const stored = (key: string) => page.evaluate((k) => localStorage.getItem(k), key)
  const picks = () => page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugOutsidePicks(600))
  const db = await stubClub(page, { days: [jstDay(4)] })
  await stubWeather(page)
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' }).last()
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const anyOf = (...keys: string[]) => new RegExp(`^(${keys.flatMap((k) => VOICE_LINES[k].flat()).map(esc).join('|')})$`)

  // 表がまだ無い（データベースの更新の前）でも、種を植えたところが出るだけ。お店のことは何も言わない
  db.tree = 'missing'
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => stored('lara.club.treeSeen'), { timeout: 20_000 }).toBe('0')
  expect((await state()).tree).toMatchObject({ level: 0, gifts: 0, riding: false })
  expect(await picks()).not.toContain('swing')

  // みんなが来て、花がさくところまで育った（芽・葉・花の 3 段分）。開き直すと、まず前に見た姿で出る
  db.tree = TREE_AT[2] + 20
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (/query-cache/.test(k)) localStorage.removeItem(k) })
  await page.reload()
  await worldReady(page)
  expect((await state()).tree, 'first shown as it was last time').toMatchObject({ level: 0 })
  if (!(await page.evaluate(() => (window as unknown as { __lara: L }).__lara.treeInView()))) {
    // 木が画面に見えていない: LaRa が「木がなんかちがう」と教える。教わったとおりに外をタップすると、LaRa が案内する
    await expect(bubble).toHaveText(anyOf('tree.hint'), { timeout: 60_000 })
    expect((await state()).tree, 'not shown behind their back').toMatchObject({ level: 0 })
    await expect(bubble).toHaveCount(0, { timeout: 20_000 })
    await tapOutside(page)
  }
  await expect.poll(async () => (await state()).tree?.level, { timeout: 120_000 }).toBe(3)
  await expect(bubble).toHaveText(anyOf('tree.new.many'), { timeout: 15_000 })
  expect(await stored('lara.club.treeSeen')).toBe(String(TREE_AT[2] + 20))
  expect((await state()).tree!.gifts, 'sign, bench and swing').toBe(3)
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-tree-new.png` })

  // 贈りものは、みんなの島で使われる: LaRa がブランコに乗る
  expect(await picks()).toEqual(expect.arrayContaining(['swing', 'treebench']))
  await page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugOutGoto('swing'))
  await expect.poll(async () => (await state()).tree?.riding, { timeout: 90_000 }).toBe(true)
  // 行けるところの一覧は、LaRa がどこにいても同じ（乗っている間も、ブランコが入っている）
  expect(await picks()).toContain('swing')
  await page.waitForTimeout(2500)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-tree-swing.png` })
  // 木をタップすると、いまの姿のことを話す
  await expect(bubble).toHaveCount(0, { timeout: 30_000 })
  const at = await page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugHotspotScreenPos('tree'))
  expect(at).not.toBeNull()
  await page.mouse.click(at!.x, at!.y)
  await expect(bubble).toHaveText(anyOf('tree.tap.flower'), { timeout: 10_000 })

  // お店がスタンプを取り消して数がへっても、木は小さくならない。もう見た姿なので、もう一度は言わない
  db.tree = TREE_AT[1]
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (/query-cache/.test(k)) localStorage.removeItem(k) })
  await page.reload()
  await worldReady(page)
  await page.waitForTimeout(3000)
  expect((await state()).tree).toMatchObject({ level: 3, gifts: 3 })
  // 読むのは、きざんだ数だけ。ほかの表は読もうともしない
  expect(new Set(db.treeReads)).toEqual(new Set(['grown']))
  expect(db.strays).toEqual([])
})

test("club world: something lies on the beach each day — LaRa fetches it, and it is kept on the member's card page (on this phone, not in the shop's album)", async ({ page }, info) => {
  test.setTimeout(240_000)
  type T = { at: [number, number]; going: boolean; gone: boolean } | null
  type L = { debugState(): { treasure: T; area: string }; debugHotspotScreenPos(h: string): { x: number; y: number } | null }
  const state = () => page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugState())
  const db = await stubClub(page, { days: [jstDay(3)], freshFinds: true })
  await stubWeather(page)

  // まだ何も拾っていない: 会員証のページには、どこで見つかるかだけ
  await page.goto(CLUB)
  await expect(page.getByTestId('club-finds-empty')).toHaveText('LaRa のお店の浜辺に、1 日 1 つ、何かが落ちてるよ。見つけたら、ここに並ぶよ。')

  await page.getByTestId('club-world-link').click()
  await worldReady(page)
  await expect.poll(async () => (await state()).treasure?.at ?? null, { timeout: 15_000 }).not.toBeNull()
  const at = await page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugHotspotScreenPos('treasure'))
  expect(at, 'the find can be tapped').not.toBeNull()
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [at!.x, at!.y])).toBe('CANVAS')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-beach-find.png` })
  await page.mouse.click(at!.x, at!.y)
  await expect.poll(async () => (await state()).area, { timeout: 15_000 }).toMatch(/going-out|outside/)
  await expect(page.getByText('を拾った！会員証に入れたよ')).toBeVisible({ timeout: 90_000 })
  await expect(page.getByRole('status', { name: 'LaRa のひとこと' }).last()).toBeVisible({ timeout: 5_000 })
  await expect.poll(async () => (await state()).treasure, { timeout: 5_000 }).toBeNull()
  // この端末に、会員ごとに覚える。お店側のアルバム（同じ場所に置いてある別アプリの記録）にはさわらない
  const kept = await page.evaluate(() => ({ club: JSON.parse(localStorage.getItem('lara.club.finds:1001') ?? '{}') as { pickedOn?: string; treasures?: Record<string, number> }, shop: localStorage.getItem('lara.album') }))
  expect(Object.values(kept.club.treasures ?? {})).toEqual([1])
  expect(kept.shop).toBeNull()

  // 会員証のページに並ぶ
  await page.getByRole('link', { name: '会員証' }).click()
  await expect(page.getByTestId('club-finds').getByRole('listitem')).toHaveCount(1)
  await expect(page.getByTestId('club-finds-count')).toHaveText('1 しゅるい')
  await page.getByTestId('club-finds').scrollIntoViewIfNeeded()
  await expect(page.getByText(loose(/を拾った！/))).toHaveCount(0, { timeout: 10_000 })
  await page.screenshot({ path: `screenshots/${info.project.name}-club-finds.png`, fullPage: true })

  // 1 日 1 つ: もう一度お店を開いても、もう落ちていない
  await page.getByTestId('club-world-link').click()
  await worldReady(page)
  await page.waitForTimeout(2500)
  expect((await state()).treasure).toBeNull()
  expect(db.strays).toEqual([])
})

test("club world: fishing at the pier — LaRa says there is a rod, the catch goes into the member's own book on this phone, and a day with a stamp brings more bait", async ({ page }, info) => {
  test.setTimeout(300_000)
  type F = { on: boolean; phase: string; landed: boolean; watching: boolean; screen: { x: number; y: number } }
  type L = { debugState(): { fishing: F | null; area: string } }
  const state = async () => (await page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugState())).fishing!
  // 今日はまだスタンプを押していない: えさは 6 個
  const db = await stubClub(page, { days: [jstDay(3)], freshFish: true })
  await stubWeather(page)
  await page.goto(CLUB)
  await page.getByTestId('club-world-link').click()
  await worldReady(page)
  // LaRa は起きていて、カウンターにいる（気ままに昼寝を始めると、ひとことが言えるまで待つことになる）
  await page.evaluate(() => (window as unknown as { __lara: { debugGoto(a: string | null): void } }).__lara.debugGoto('counter'))
  const panel = page.getByTestId('fishing-panel'), bait = page.getByTestId('fishing-bait')
  // まだ釣りをしたことがない人には、あいさつのあとで LaRa が 1 回だけ教えてくれる
  await expect(page.getByRole('status', { name: 'LaRa のひとこと' }).last()).toHaveText(loose(new RegExp(`^(${VOICE_LINES['fish.hint'].flat().join('|')})$`)), { timeout: 60_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.club.fishHint'))).toBe('1')

  await page.getByRole('button', { name: 'つりをする' }).click()
  await expect(panel).toHaveAttribute('data-stage', 'ready')
  await expect(bait).toHaveText('えさ あと 6 こ')
  // 釣りの間は、ほかのボタンをしまう。会員証へ戻るボタンと音のボタンは残る
  await expect(page.getByRole('button', { name: /お店の外へ|お店にもどる|つりをする/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  await expect.poll(async () => (await state()).watching, { timeout: 90_000 }).toBe(true)
  await page.getByRole('button', { name: '投げる' }).click()
  await expect.poll(async () => (await state()).landed, { timeout: 10_000 }).toBe(true)
  const at = (await state()).screen
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [at.x, at.y]), `the float is in view: ${JSON.stringify(at)}`).toBe('CANVAS')
  await expect(panel).toHaveAttribute('data-stage', 'bite', { timeout: 25_000 })
  // かかったら、すぐ引く（ここで画面を撮ると、絵を撮るのが遅い機械では、その間に逃げられる）
  await page.getByTestId('fishing-pull').dispatchEvent('pointerdown')
  const card = page.getByTestId('fishing-catch')
  await expect(card).toBeVisible({ timeout: 10_000 })
  await expect(bait).toHaveText('えさ あと 5 こ')
  const id = (await card.getAttribute('data-fish'))!
  await page.waitForTimeout(900)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-fishing-catch.png` })
  // 図鑑は、会員ごとにこの端末に覚える。お店側の図鑑（同じ場所に置いてある別アプリの記録）にはさわらない
  const kept = await page.evaluate(() => ({ club: JSON.parse(localStorage.getItem('lara.club.fish:1001') ?? '{}') as { caught?: Record<string, { n: number }> }, shop: localStorage.getItem('lara.fish') }))
  expect(Object.keys(kept.club.caught ?? {})).toEqual([id])
  expect(kept.shop).toBeNull()
  // 図鑑: 来た日だけの生きものの手がかりは、お客さん向けの言い方
  await page.getByRole('button', { name: '図鑑' }).click()
  const sheet = page.getByRole('dialog', { name: 'つり図鑑' })
  await expect(sheet).toContainText('お店に来た日だけ')
  await expect(sheet).not.toContainText('記録をつけた日')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // お店でスタンプを押してもらった日: えさが 4 つふえる（使った 1 つはそのまま）。ふしぎな生きものもまじる
  db.days.push(jstDay(0))
  await page.reload()
  await worldReady(page)
  await page.getByRole('button', { name: 'つりをする' }).click()
  await expect(bait).toHaveText('えさ あと 9 こ')
  await expect(panel).toContainText('来てくれた日は、ふしぎな生きものも来るよ')
  await page.getByRole('button', { name: 'やめる' }).click()
  // お店の中身は読みに行かない
  expect(db.strays).toEqual([])
})

test('club world: the farm — a vegetable grown on another phone is ready, LaRa says so once a day, and the keyboard alone can pick it, sow again and read the book; what was picked goes to the server', async ({ page }, info) => {
  test.setTimeout(300_000)
  type F = { on: boolean; size: number; beds: (string | null)[]; watching: boolean }
  const farm = () => page.evaluate(() => (window as unknown as { __lara: { debugState(): { farm: F } } }).__lara.debugState().farm)
  // ほかのスマホでまいた、4 日前のトマト（とれる）と、きのうのにんじん
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, farm: { beds: { 1: ['tomato', jstDay(4)], 2: ['ninjin', jstDay(1)] }, got: {}, odd: {} } }, rev: 1 } })
  await page.addInitScript(sayRecorder)
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(farm, { timeout: 20_000 }).toMatchObject({ on: false, size: 4, beds: [null, 'tomato:3', 'ninjin:2', null] })
  // LaRa が、できたよと教えてくれる（1 日 1 回）
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.farmReady')), { timeout: 90_000 }).toBe(jstDay(0))
  await expect.poll(async () => (await saidSoFar(page)).some((t) => VOICE_LINES['farm.ready'].some((l) => t === l[0])), { timeout: 15_000 }).toBe(true)

  // キーボードだけで: はじめる → とる → まく → 図かん → おわる
  const open = page.getByRole('button', { name: 'はたけ', exact: true })
  await open.focus()
  await page.keyboard.press('Enter')
  const panel = page.getByTestId('farm-panel'), got = page.getByTestId('farm-got')
  await expect(panel).toBeVisible()
  await expect(page.getByRole('button', { name: /お店の外へ|お店にもどる|つりをする/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  await expect.poll(async () => (await farm()).on).toBe(true)
  const ripe = page.getByTestId('farm-bed-1')
  await expect(ripe).toHaveAttribute('data-stage', '3')
  await ripe.focus()
  await page.keyboard.press('Enter')
  const odd = isOdd('club/1001', 1, 'tomato', jstDay(4)), shells = cropShells(cropById('tomato')!, true, odd)
  await expect(got).toHaveAttribute('data-crop', 'tomato')
  await expect(got).toContainText('はじめて！')
  await expect(page.getByTestId('farm-shells')).toHaveText(`貝がら +${shells}`)
  await expect.poll(async () => (await farm()).watching, { timeout: 90_000, message: 'LaRa comes to the field' }).toBe(true)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-farm-got.png` })
  await page.getByTestId('farm-again').press('Enter')
  const soil = page.getByTestId('farm-bed-0')
  await soil.focus()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-note', 'sown')
  await expect.poll(async () => (await farm()).beds).toEqual(['ninjin:1', null, 'ninjin:2', null])
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-farm.png` })
  await page.getByTestId('farm-book-open').press('Enter')
  await expect(page.getByTestId('farm-book').locator('button[data-got]')).toHaveCount(1)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-farm-book.png` })
  await page.keyboard.press('Escape')
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // サーバーの記録にも入る（ほかのスマホで、とったトマトがもどってこない）
  type Row = { data: { farm?: { beds: Record<string, string[]>; got: Record<string, { n: number }> }; shells?: { n: number } } }
  await expect.poll(() => (db.play as unknown as Row).data.farm?.got.tomato?.n, { timeout: 20_000 }).toBe(1)
  const saved = (db.play as unknown as Row).data
  expect(saved.shells?.n).toBe(shells)
  expect(saved.farm!.beds[0]).toEqual(['ninjin', jstDay(0)])
  await page.reload()
  await worldReady(page)
  await expect.poll(farm, { timeout: 20_000 }).toMatchObject({ beds: ['ninjin:1', null, 'ninjin:2', null] })
})

test('club world: the lookout with the keyboard alone — the four buttons bring what is out there to the middle of the lens, LaRa\'s guidance is read out, and what was found goes to the server and to the family\'s other phones', async ({ page }, info) => {
  test.setTimeout(300_000)
  type S = { on: boolean; in: boolean; got: boolean; a: { az: number; up: number }; to: { az: number; up: number } | null }
  const scope = () => page.evaluate(() => (window as unknown as { __lara: { debugScope(): S } }).__lara.debugScope())
  // ほかのスマホで、前に見つけたイルカ
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, scope: { seen: { iruka: { n: 2, first: jstDay(5) } }, last: { at: `${jstDay(5)}.2`, id: 'iruka' } } }, rev: 1 } })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.scope:1001')), { timeout: 20_000 }).toContain('iruka')
  const open = page.getByRole('button', { name: '見はらし台', exact: true })
  await open.focus()
  await page.keyboard.press('Enter')
  const panel = page.getByTestId('scope-panel'), got = page.getByTestId('scope-got')
  await expect(panel).toBeVisible()
  await expect(page.getByTestId('scope-lens')).toHaveAttribute('data-on', '', { timeout: 30_000 })
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-lookout.png` })
  // 向きのボタンを、着くまで押す（1 回ぶんは 5 度と 3 度）
  const press = async (name: string, n: number) => { const b = page.getByRole('button', { name, exact: true }); for (let i = 0; i < n; i++) await b.press('Enter') }
  const { a, to } = await scope()
  const dx = Math.round((to!.az - a.az) / 5), dy = Math.round((to!.up - a.up) / 3)
  await press(dx > 0 ? '右を見る' : '左を見る', Math.abs(dx))
  await press(dy > 0 ? '上を見る' : '下を見る', Math.abs(dy))
  await expect(got).toBeVisible({ timeout: 20_000 })
  const id = (await got.getAttribute('data-thing'))!, isNew = id !== 'iruka'
  await expect(page.getByTestId('scope-shells')).toHaveText(`貝がら +${foundShells(isNew)}`)
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-lookout-got.png` })
  await page.getByTestId('scope-book-open').press('Enter')
  await expect(page.getByTestId('scope-book').locator('button[data-got]')).toHaveCount(isNew ? 2 : 1)
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-lookout-book.png` })
  await page.keyboard.press('Escape')
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // サーバーの記録にも入る（前に見つけたイルカは、そのまま）
  type Row = { data: { scope?: { seen: Record<string, { n: number; first: string }>; last: { id: string } }; shells?: { n: number } } }
  await expect.poll(() => (db.play as unknown as Row).data.scope?.last.id, { timeout: 20_000 }).toBe(id)
  const saved = (db.play as unknown as Row).data
  expect(saved.scope!.seen.iruka).toEqual({ n: isNew ? 2 : 3, first: jstDay(5) })
  expect(saved.scope!.seen[id].n).toBe(isNew ? 1 : 3)
  expect(saved.shells?.n).toBe(foundShells(isNew))
})

test('club world: the islet with the keyboard alone, and with less motion — every square can be dug, all three of the day turn up, the last part mends the ship, and it all goes to the server with what the family found before', async ({ page }, info) => {
  test.setTimeout(240_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const isle = () => page.evaluate(() => (window as unknown as { __lara: { debugIsle(): { on: boolean; parts: number; relic: boolean } } }).__lara.debugIsle())
  // ほかのスマホで、前に 39 こ見つけている（あと 1 つで、船がなおる）
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, isle: { day: jstDay(5), found: [0, 1], got: { coin: { n: 39, first: jstDay(30) } } } }, rev: 1 } })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.isle:1001')), { timeout: 20_000 }).toContain('coin')
  await expect.poll(isle).toMatchObject({ on: false, parts: 9 })
  const open = page.getByRole('button', { name: '小島のたからさがし', exact: true })
  await open.focus()
  await page.keyboard.press('Enter')
  const panel = page.getByTestId('isle-panel'), got = page.getByTestId('isle-got')
  await expect(panel).toBeVisible()
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-islet.png` })
  // ますを、はしから順にほる（1 ますに 2 つ入っている日もあるので、2 回まわる）
  const today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  const relics = buriedOn(today, 'club/1001').map((o) => relicById(o.relic)!), seen: string[] = []
  let shells = 0
  dig: for (let round = 0; round < 2; round++) for (const c of digCells()) {
    await page.getByRole('group', { name: 'ほるところ' }).getByRole('button', { name: `${c.name}をほる`, exact: true }).press('Enter')
    await expect(panel).toHaveAttribute('data-note', /^(near|got)$/, { timeout: 15_000 })
    // 何もなければ、近さを読み上げる
    if (!seen.length && !round && c.i === 0 && 'near' in digAt(EMPTY_ISLE, today, 'club/1001', ...cellSpot(EMPTY_ISLE, today, 'club/1001', 0))) await expect(panel.getByRole('status')).toContainText(loose(/あつあつ|あったかい|ひんやり/))
    if ((await panel.getAttribute('data-note')) !== 'got') continue
    const id = (await got.getAttribute('data-relic'))!, relic = relicById(id)!, isNew = id !== 'coin'
    await expect(page.getByTestId('isle-shells')).toHaveText(`貝がら +${relicShells(relic, isNew)}`)
    seen.push(id); shells += relicShells(relic, isNew)
    if (seen.length === 1) {
      await expect(page.getByTestId('isle-part')).toContainText(plain('船の「金の三日月」も出てきた。船が、なおったよ！'))
      await expect.poll(isle).toMatchObject({ parts: 10, relic: true })
      await page.waitForTimeout(300)
      await page.screenshot({ path: `screenshots/${info.project.name}-club-islet-ship.png` })
    } else await expect(page.getByTestId('isle-part')).toHaveCount(0)
    if (seen.length === 3) break dig
    // ボタンが入れかわっても、つづきが押せるところにいる
    await expect(page.getByTestId('isle-more')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('isle-cell-0')).toBeFocused()
  }
  expect(seen.sort()).toEqual(relics.map((r) => r.id).sort())
  // 今日の分は、おしまい。せかさない・また明日
  await expect(page.getByTestId('isle-done')).toContainText(plain('きょうは、ぜんぶ見つけたよ'))
  await expect(page.getByRole('group', { name: 'ほるところ' })).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'おわる' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // サーバーの記録にも入る（家族が前に見つけた分は、そのまま足される）
  type Row = { data: { isle?: { day: string; found: number[]; got: Record<string, { n: number; first: string }> }; shells?: { n: number } } }
  await expect.poll(() => (db.play as unknown as Row).data.isle?.found, { timeout: 20_000 }).toEqual([0, 1, 2])
  const saved = (db.play as unknown as Row).data
  expect(saved.isle!.day).toBe(today)
  expect(saved.isle!.got.coin).toEqual({ n: seen.includes('coin') ? 40 : 39, first: jstDay(30) })
  for (const id of seen) if (id !== 'coin') expect(saved.isle!.got[id]).toEqual({ n: 1, first: today })
  expect(saved.shells?.n).toBe(shells)
})

test('club world: shell music with the keyboard alone, less motion, and LuRu as your own friend — the family song is the one played on walks, LuRu says it his way, the next button is always under your fingers, and it goes to the server', async ({ page }, info) => {
  test.setTimeout(240_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // ほかのスマホで、前に歌を作っている
  const old = { id: '000000001aa', day: jstDay(5), s: '024', d: 'yura', v: 0, w: 'p' }
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, buddy: { id: 'luru' }, tunes: { day: jstDay(5), n: 1, list: [old], got: { hashi: { n: 1, first: jstDay(5) } } } }, rev: 1 } })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.tunes:1001')), { timeout: 20_000 }).toContain('hashi')
  await page.evaluate(() => { const l = (window as unknown as { __lara: { debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  // 家族の歌が、散歩で鳴らす歌になっている
  await expect.poll(() => page.evaluate(() => (window as unknown as { __lara: { debugTunes(): { newest: string | null } } }).__lara.debugTunes().newest)).toBe('024')
  const panel = page.getByTestId('tunes-panel'), done = page.getByTestId('tunes-done'), kai = (i: number) => page.getByTestId(`tunes-kai-${i}`), song = songById('kinobori')!
  await page.getByRole('button', { name: '貝がらの音あそび', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'make')
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  // 貝がらは、ひとつずつボタンでも鳴らせる（音の名前つき）。下から上まで、じゅんばんに = 木のぼりの歌
  await expect(kai(0)).toBeFocused()
  const names = await panel.getByRole('group', { name: '貝がら' }).getByRole('button').allTextContents()
  expect(names).toHaveLength(8); expect(new Set(names).size).toBe(8)
  for (const c of song.art) await kai(Number(c)).press('Enter')
  await expect(panel).toHaveAttribute('data-score', song.art)
  await page.getByTestId('tunes-dance').press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'dance')
  await expect(page.getByTestId('tunes-dance-pyon')).toBeFocused()
  await page.getByTestId('tunes-dance-furi').press('Enter')
  await expect(page.getByTestId('tunes-dance-furi')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('tunes-ready').press('Enter')
  await expect(done).toHaveAttribute('data-secret', 'kinobori', { timeout: 20_000 })
  await expect(done).toContainText(plain(LURU_ITEM_LINES['tunes.kinobori']))
  await expect(page.getByTestId('tunes-shells')).toHaveText(`貝がら +${TUNE_SHELLS + NEW_BONUS}`)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-tunes-done.png` })
  await expect(page.getByTestId('tunes-again')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'make')
  await expect(kai(0)).toBeFocused()
  await panel.getByRole('button', { name: 'おわる' }).press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // サーバーの記録にも入る（前に作った歌も、のこっている）
  const today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  type Row = { data: { tunes?: { day: string; n: number; list: object[]; got: Record<string, { n: number; first: string }> }; shells?: { n: number } } }
  await expect.poll(() => (db.play as unknown as Row).data.tunes?.list.length ?? 0, { timeout: 20_000 }).toBe(2)
  const saved = (db.play as unknown as Row).data
  expect(saved.tunes).toMatchObject({ day: today, n: 1, got: { hashi: { n: 1, first: jstDay(5) }, kinobori: { n: 1, first: today } } })
  expect(saved.tunes!.list[0]).toEqual(old)
  expect(saved.tunes!.list[1]).toMatchObject({ day: today, s: song.art, d: 'furi', v: 1, w: `*${song.c}` })
  expect(saved.shells!.n).toBeGreaterThanOrEqual(TUNE_SHELLS + NEW_BONUS)
  expect(db.strays).toEqual([])
})

test('club world: a rolling course with the keyboard alone, less motion, and LuRu as your own friend — the board wears the last course the family made, LuRu says it his way, the next button is always under your fingers, and it goes to the server', async ({ page }, info) => {
  test.setTimeout(200_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // ほかのスマホで、前に作っている（おまつりのコース）
  const fest = courseById('matsuri')!, old = { id: '000000001aa', day: jstDay(5), c: courseCode(fest.sample) }
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, buddy: { id: 'luru' }, rolls: { day: jstDay(5), n: 1, list: [old], got: { matsuri: { n: 1, first: jstDay(5) } } } }, rev: 1 } })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.rolls:1001')), { timeout: 20_000 }).toContain('matsuri')
  type R = { code: string; balls: number; done: number; rolling: boolean }
  type W = { __lara: { debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugRolls(): R; debugRollSkip(sec: number): void } }
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  const board = () => page.evaluate(() => (window as unknown as W).__lara.debugRolls())
  // 家族の作ったコースが、もう浜べに立っている
  await expect.poll(async () => (await board()).code).toBe(old.c)
  const panel = page.getByTestId('rolls-panel'), done = page.getByTestId('rolls-done')
  await page.getByRole('button', { name: 'ころころコース', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'make')
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  await expect(panel).toHaveAttribute('data-course', [fest.sample.ball, ...fest.sample.rows].join('/'))
  await expect(page.getByTestId('rolls-go')).toBeFocused()
  // かねを、ぜんぶ木きんに = 木きんの、大えんそう
  for (const i of [0, 2, 4]) { await page.getByTestId(`rolls-tab-${i}`).press('Enter'); await page.getByTestId('rolls-piece-kaidan').press('Enter') }
  await expect(page.getByTestId('rolls-piece-kaidan')).toHaveAttribute('aria-pressed', 'true')
  await expect(panel).toHaveAttribute('data-course', 'ki/kaidan/kaidan/kaidan/kaidan/kaidan')
  await page.getByTestId('rolls-go').press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'roll')
  await expect(page.getByTestId('rolls-more')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('rolls-balls')).toContainText('いま 2 こ')
  await page.evaluate(() => (window as unknown as W).__lara.debugRollSkip(20))
  await expect(done).toHaveAttribute('data-secret', 'mokkin', { timeout: 30_000 })
  expect(await board()).toMatchObject({ rolling: false, balls: 2, done: 2 })
  await expect(done).toContainText(plain(LURU_ITEM_LINES['rolls.mokkin']))
  await expect(page.getByTestId('rolls-shells')).toHaveText(`貝がら +${ROLL_SHELLS + NEW_BONUS}`)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-rolls-done.png` })
  await expect(page.getByTestId('rolls-again')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'make')
  await expect(page.getByTestId('rolls-go')).toBeFocused()
  await panel.getByRole('button', { name: 'おわる' }).press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // サーバーの記録にも入る（前に作ったコースも、のこっている）
  const today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  type Row = { data: { rolls?: { day: string; n: number; list: object[]; got: Record<string, { n: number; first: string }> }; shells?: { n: number } } }
  await expect.poll(() => (db.play as unknown as Row).data.rolls?.list.length, { timeout: 20_000 }).toBe(2)
  const saved = (db.play as unknown as Row).data
  expect(saved.rolls).toMatchObject({ day: today, n: 1, got: { matsuri: { n: 1, first: jstDay(5) }, mokkin: { n: 1, first: today } } })
  expect(saved.rolls!.list[0]).toEqual(old)
  expect(saved.rolls!.list[1]).toMatchObject({ day: today, c: 'kkkkkk' })
  expect(saved.shells!.n).toBeGreaterThanOrEqual(ROLL_SHELLS + NEW_BONUS)
  expect(db.strays).toEqual([])
})

test('club world: a drawn latte with the keyboard alone, less motion, and LuRu as your own friend — the arrows and the space key draw, the little cup shows what the family drew last, LuRu asks and answers his way, the next button is always under your fingers, and it goes to the server', async ({ page }, info) => {
  test.setTimeout(200_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // ほかのスマホで、前にかいている（星空のラテ）
  const night = LATTES.find((s) => s.id === 'hoshizora')!, old = { id: '000000001aa', day: jstDay(5), s: latteCode(night.sample), w: 'l' }
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, buddy: { id: 'luru' }, lattes: { day: jstDay(5), n: 1, list: [old], got: { hoshizora: { n: 1, first: jstDay(5) } } } }, rev: 1 } })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.lattes:1001')), { timeout: 20_000 }).toContain('hoshizora')
  type C = { mini: string; foam: boolean; here: boolean }
  type W = { __lara: { debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugLatte(): C } }
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  const cup = () => page.evaluate(() => (window as unknown as W).__lara.debugLatte())
  // 家族のかいた絵が、もうカウンターにある
  await expect.poll(async () => (await cup()).mini).toBe(old.s)
  const panel = page.getByTestId('latte-panel'), served = page.getByTestId('latte-served'), keys = page.getByTestId('latte-keys')
  await page.getByRole('button', { name: 'お絵かきラテ', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'drink')
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  await expect(page.getByTestId('latte-drink-milk')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'draw')
  // 矢印で目印を動かして、スペースでかきはじめて、スペースでとめる
  await expect(keys).toBeFocused()
  await expect(keys).toHaveAccessibleName('矢印でうごかす・スペースでかく')
  expect((await keys.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await page.keyboard.press('Space')
  await expect(keys).toHaveAttribute('aria-pressed', 'true')
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(k)
  await expect(panel).toHaveAttribute('data-ops', '0')
  await page.keyboard.press('Space')
  await expect(keys).toHaveAttribute('aria-pressed', 'false')
  await expect(panel).toHaveAttribute('data-ops', '1')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-latte-keys.png` })
  // 消して、こなの はっぱを 1 まいだけ = しあわせのラテ
  await page.getByTestId('latte-undo').press('Enter')
  await expect(panel).toHaveAttribute('data-ops', '0')
  await page.getByTestId('latte-tool-stamp').press('Enter')
  await page.getByTestId('latte-stamp-clover').press('Enter')
  await keys.focus()
  await page.keyboard.press('Space')
  await expect(panel).toHaveAttribute('data-ops', '1')
  await page.getByTestId('latte-done').press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'ask')
  await expect(panel).toContainText(plain(LURU_ITEM_LINES['latte.ask']))
  await expect(page.getByTestId('latte-what-lara')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(served).toHaveAttribute('data-secret', 'yotsuba')
  await expect(page.getByTestId('latte-name')).toHaveText(loose(/ララのラテ/))
  await expect(served).toContainText(LURU_ITEM_LINES['latte.yotsuba'])
  await expect(page.getByTestId('latte-shells')).toHaveText(`貝がら +${LATTE_SHELLS + NEW_BONUS}`)
  await expect.poll(async () => (await cup()).foam, { timeout: 30_000, message: 'LuRu takes a sip too' }).toBe(true)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-latte-done.png` })
  await expect(page.getByTestId('latte-again')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'drink')
  await expect(page.getByTestId('latte-drink-milk')).toBeFocused()
  await panel.getByRole('button', { name: 'おわる' }).press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // サーバーの記録にも入る（前にかいた絵も、のこっている）
  const today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  type Row = { data: { lattes?: { day: string; n: number; list: { w?: string }[]; got: Record<string, { n: number; first: string }> }; shells?: { n: number } } }
  await expect.poll(() => (db.play as unknown as Row).data.lattes?.list.at(-1)?.w, { timeout: 20_000 }).toBe('a')
  const saved = (db.play as unknown as Row).data
  expect(saved.lattes).toMatchObject({ day: today, n: 1, got: { hoshizora: { n: 1, first: jstDay(5) }, yotsuba: { n: 1, first: today } } })
  expect(saved.lattes!.list).toHaveLength(2)
  expect(saved.lattes!.list[0]).toEqual(old)
  expect(saved.lattes!.list[1]).toMatchObject({ day: today, w: 'a' })
  expect(whatOf('a')!.id).toBe('lara')
  expect(saved.shells!.n).toBeGreaterThanOrEqual(LATTE_SHELLS + NEW_BONUS)
  expect(db.strays).toEqual([])
})

test('club world: clothes with the keyboard alone, less motion, and LuRu as your own friend — what the family made hangs on the line, the arrows and the space key draw, LuRu asks and answers his way in his new clothes, the next button is always under your fingers, and it goes to the server', async ({ page }, info) => {
  test.setTimeout(200_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // ほかのスマホで、前に作っている（よぞらのドレス）
  const night = clothesById('yozora')!, moon = clothesById('otsuki')!, old = { id: '000000001aa', day: jstDay(5), s: clothesCode(night.sample), w: 'e' }
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, buddy: { id: 'luru' }, clothes: { day: jstDay(5), n: 1, list: [old], got: { yozora: { n: 1, first: jstDay(5) } }, wear: { id: old.id, day: jstDay(5), at: 1 } } }, rev: 1 } })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.clothes:1001')), { timeout: 20_000 }).toContain('yozora')
  type C = { made: string | null; hung: string[]; here: boolean }
  type W = { __lara: { debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugClothes(): C } }
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  const now = () => page.evaluate(() => (window as unknown as W).__lara.debugClothes())
  // 家族の作ったふくが、もうロープにほしてある。5 日前のふくは、もうきていない
  await expect.poll(async () => (await now()).hung).toEqual([old.s])
  expect((await now()).made).toBeNull()
  const panel = page.getByTestId('clothes-panel'), card = page.getByTestId('clothes-made'), keys = page.getByTestId('clothes-keys')
  await page.getByRole('button', { name: 'おようふくづくり', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'cut')
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  await expect(page.getByTestId('clothes-cut-shirt')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'cloth')
  await expect(page.getByTestId('clothes-next')).toBeFocused()
  await page.getByTestId('clothes-color-kiiro').press('Enter')
  await page.getByTestId('clothes-print-muji').press('Enter')
  await page.getByTestId('clothes-next').press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'draw')
  // 矢印で目印を動かして、スペースでかきはじめて、スペースでとめる
  await expect(keys).toBeFocused()
  await expect(keys).toHaveAccessibleName('矢印でうごかす・スペースでかく')
  expect((await keys.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await page.keyboard.press('Space')
  await expect(keys).toHaveAttribute('aria-pressed', 'true')
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(k)
  await expect(panel).toHaveAttribute('data-ops', '0')
  await page.keyboard.press('Space')
  await expect(keys).toHaveAttribute('aria-pressed', 'false')
  await expect(panel).toHaveAttribute('data-ops', '1')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-clothes-keys.png` })
  // 消して、つきのワッペンを、ぺたん = おつきさま
  await page.getByTestId('clothes-undo').press('Enter')
  await expect(panel).toHaveAttribute('data-ops', '0')
  await page.getByTestId('clothes-tool-stamp').press('Enter')
  await page.getByTestId('clothes-stamp-moon').press('Enter')
  await keys.focus()
  await page.keyboard.press('Space')
  await expect(panel).toHaveAttribute('data-ops', '1')
  await page.getByTestId('clothes-done').press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'go')
  await expect(panel).toContainText(plain(LURU_ITEM_LINES['clothes.ask']))
  await expect(page.getByTestId('clothes-where-umi')).toBeFocused()
  await page.getByTestId('clothes-where-kouen').press('Enter')
  await expect(card).toHaveAttribute('data-secret', moon.id)
  const name = clothesName({ s: clothesCode({ ...moon.sample, cut: 0 }), w: 'b' })
  await expect(page.getByTestId('clothes-name')).toHaveText(loose(new RegExp(name)))
  await expect(card).toContainText(LURU_ITEM_LINES['clothes.otsuki'])
  await expect(page.getByTestId('clothes-shells')).toHaveText(`貝がら +${CLOTHES_SHELLS + NEW_BONUS}`)
  await expect.poll(async () => (await now()).made?.slice(0, 3), { timeout: 30_000, message: 'LuRu puts them on too' }).toBe('aba')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-clothes-done.png` })
  await expect(page.getByTestId('clothes-again')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'cut')
  await expect(page.getByTestId('clothes-cut-shirt')).toBeFocused()
  await panel.getByRole('button', { name: 'おわる' }).press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  expect((await now()).made?.slice(0, 3)).toBe('aba')

  // サーバーの記録にも入る（前に作ったふくも、のこっている）
  const today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  type Row = { data: { clothes?: { day: string; n: number; list: { id: string; w?: string }[]; got: Record<string, { n: number; first: string }>; wear: { id: string; day: string } }; shells?: { n: number } } }
  await expect.poll(() => (db.play as unknown as Row).data.clothes?.list.at(-1)?.w, { timeout: 20_000 }).toBe('b')
  const saved = (db.play as unknown as Row).data
  expect(saved.clothes).toMatchObject({ day: today, n: 1, got: { yozora: { n: 1, first: jstDay(5) }, otsuki: { n: 1, first: today } } })
  expect(saved.clothes!.list).toHaveLength(2)
  expect(saved.clothes!.list[0]).toEqual(old)
  expect(saved.clothes!.list[1]).toMatchObject({ day: today, w: 'b' })
  expect(saved.clothes!.wear).toMatchObject({ id: saved.clothes!.list[1].id, day: today })
  expect(saved.shells!.n).toBeGreaterThanOrEqual(CLOTHES_SHELLS + NEW_BONUS)
  expect(db.strays).toEqual([])
})

test('club world: a kite with the keyboard alone, less motion, and LuRu as your own friend — it starts from the last kite the family flew, LuRu says it his way, the next button is always under your fingers, and it goes to the server', async ({ page }, info) => {
  test.setTimeout(240_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // ほかのスマホで、前にたこをあげている（お月さまのたこ）
  const moon = kiteById('tsuki')!, squid = kiteById('tako')!, old = { id: '000000001aa', day: jstDay(5), k: kiteCode(moon.art) }
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, buddy: { id: 'luru' }, kites: { day: jstDay(5), n: 1, list: [old], got: { tsuki: { n: 1, first: jstDay(5) } }, met: { fusen: { n: 2, first: jstDay(5) } } } }, rev: 1 } })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.kites:1001')), { timeout: 20_000 }).toContain('tsuki')
  await page.evaluate(() => { const l = (window as unknown as { __lara: { debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  // 家族のたこが、もう島の空に浮かんでいる
  type K = { flying: number; flight: { stops: { id: string; met: boolean }[] } }
  const stand = () => page.evaluate(() => (window as unknown as { __lara: { debugKites(): K } }).__lara.debugKites())
  await expect.poll(async () => (await stand()).flying).toBe(1)
  const panel = page.getByTestId('kites-panel'), done = page.getByTestId('kites-done')
  await page.getByRole('button', { name: 'たこあげ', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'make')
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  await expect(panel).toHaveAttribute('data-kite', Object.values(moon.art).join('/'))
  await expect(page.getByTestId('kites-fly')).toBeFocused()
  // 黄色いまるの顔 → 赤くして、足をくねくねに = タコのたこ
  await page.getByTestId('kites-tab-color').press('Enter'); await page.getByTestId('kites-color-aka').press('Enter')
  await expect(page.getByTestId('kites-color-aka')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('kites-tab-tail').press('Enter'); await page.getByTestId('kites-tail-ashi').press('Enter')
  await expect(panel).toHaveAttribute('data-kite', Object.values(squid.art).join('/'))
  await page.getByTestId('kites-fly').press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'fly')
  await expect(page.getByTestId('kites-up')).toBeFocused()
  for (let i = 1; i <= KITE_STOPS; i++) {
    await page.getByTestId('kites-up').press('Enter')
    await expect.poll(async () => (await stand()).flight.stops.filter((s) => s.met).length, { timeout: 30_000 }).toBe(i)
  }
  // 空で何に会うかは、そのつどちがう。まいごの風船には、もう会っている（はじめて会ったものだけ、貝がらがふえる）
  const things = (await stand()).flight.stops.map((s) => s.id), won = KITE_SHELLS + NEW_BONUS + MEET_SHELLS * things.filter((id) => id !== 'fusen').length
  await expect(done).toHaveAttribute('data-secret', 'tako', { timeout: 30_000 })
  await expect(done).toContainText(plain(LURU_ITEM_LINES['kites.tako']))
  await expect(page.getByTestId('kites-shells')).toHaveText(`貝がら +${won}`)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-kites-done.png` })
  await expect(page.getByTestId('kites-again')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'make')
  await expect(page.getByTestId('kites-fly')).toBeFocused()
  await panel.getByRole('button', { name: 'おわる' }).press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  await expect.poll(async () => (await stand()).flying).toBe(2)

  // サーバーの記録にも入る（前にあげたたこも、会ったものも、のこっている）
  const today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  type Got = Record<string, { n: number; first: string }>
  type Row = { data: { kites?: { day: string; n: number; list: object[]; got: Got; met: Got }; shells?: { n: number } } }
  await expect.poll(() => { const k = (db.play as unknown as Row).data.kites; return k ? [k.list.length, Object.keys(k.met).filter((id) => things.includes(id)).length] : [] }, { timeout: 20_000 }).toEqual([2, KITE_STOPS])
  const saved = (db.play as unknown as Row).data
  expect(saved.kites).toMatchObject({ day: today, n: 1, got: { tsuki: { n: 1, first: jstDay(5) }, tako: { n: 1, first: today } } })
  expect(saved.kites!.met.fusen).toEqual({ n: things.includes('fusen') ? 3 : 2, first: jstDay(5) })
  expect(saved.kites!.list[0]).toEqual(old)
  expect(saved.kites!.list[1]).toMatchObject({ day: today, k: kiteCode(squid.art) })
  expect(saved.shells!.n).toBeGreaterThanOrEqual(won)
  expect(db.strays).toEqual([])
})

test('club world: joining stars with the keyboard alone, less motion, and LuRu as your own friend — the family constellation is on the board, LuRu says it his way, the next button is always under your fingers, and it goes to the server', async ({ page }, info) => {
  test.setTimeout(240_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // ほかのスマホで、前に星座を作っている
  const old = { id: '000000001aa', day: jstDay(5), k: 4, s: 'ABCD', w: '*h', t: 1000 }
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, buddy: { id: 'luru' }, stars: { day: jstDay(5), n: 1, list: [old], got: { hashi: { n: 1, first: jstDay(5) } } } }, rev: 1 } })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.stars:1001')), { timeout: 20_000 }).toContain('hashi')
  await page.evaluate(() => { const l = (window as unknown as { __lara: { debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  // 家族の星座は、もうテントの板に出ている
  const tent = () => page.evaluate(() => (window as unknown as { __lara: { debugStars(): { k: number; lines: string[] } } }).__lara.debugStars())
  await expect.poll(tent).toMatchObject({ k: 4, lines: ['AB', 'CD'] })
  const panel = page.getByTestId('stars-panel'), done = page.getByTestId('stars-done'), star = (i: number) => page.getByTestId(`stars-star-${i}`)
  await page.getByRole('button', { name: '星つなぎ', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'draw')
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  // 星は、ひとつずつボタンでも選べる（場所の名前つき）。四角の上に三角のやね = おうち座
  await expect(star(0)).toBeFocused()
  const names = await panel.getByRole('group', { name: '星' }).getByRole('button').allTextContents()
  expect(new Set(names).size).toBe(names.length)
  for (const i of [0, 1, 2, 3, 0]) await star(i).press('Enter')
  await expect(panel).toHaveAttribute('data-count', '4')
  await expect(star(0)).toHaveAttribute('aria-pressed', 'true')
  await star(4).press('Enter'); await star(1).press('Enter')
  await expect(panel).toHaveAttribute('data-count', '6')
  await page.getByTestId('stars-ready').press('Enter')
  await expect(done).toHaveAttribute('data-secret', 'ie', { timeout: 20_000 })
  await expect(done).toContainText(plain(LURU_ITEM_LINES['stars.ie']))
  await expect(page.getByTestId('stars-shells')).toHaveText(`貝がら +${STAR_SHELLS + NEW_BONUS}`)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-stars-done.png` })
  // 名前をつける: キーボードだけで
  await expect(page.getByTestId('stars-name')).toBeFocused()
  await page.keyboard.press('Enter')
  await page.getByTestId('star-name-any').press('Enter')
  await page.getByTestId('star-name-ok').press('Enter')
  await expect(page.getByTestId('star-name')).toHaveCount(0, { timeout: 20_000 })
  await page.getByTestId('stars-again').press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'draw')
  await expect(star(0)).toBeFocused()
  await panel.getByRole('button', { name: 'おわる' }).press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // サーバーの記録にも入る（前に作った星座も、のこっている）
  const today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  type Row = { data: { stars?: { day: string; n: number; list: { id: string; day: string; s: string; w: string }[]; got: Record<string, { n: number; first: string }> }; shells?: { n: number } } }
  await expect.poll(() => (db.play as unknown as Row).data.stars?.list[1]?.w ?? '*', { timeout: 20_000 }).not.toContain('*')
  const saved = (db.play as unknown as Row).data
  expect(saved.stars).toMatchObject({ day: today, n: 1, got: { hashi: { n: 1, first: jstDay(5) }, ie: { n: 1, first: today } } })
  expect(saved.stars!.list).toHaveLength(2)
  expect(saved.stars!.list[0]).toEqual(old)
  expect(saved.shells!.n).toBeGreaterThanOrEqual(STAR_SHELLS + NEW_BONUS)
  expect(db.strays).toEqual([])
})

test('club world: a sand castle with the keyboard alone, less motion, and LuRu as your own friend — the family castle is already standing, LuRu says it his way, the next button is always under your fingers, and it goes to the server', async ({ page }, info) => {
  test.setTimeout(240_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // ほかのスマホで、前にお城を作っている（いちばん小さいお城）
  const old = { id: '000000001aa', day: jstDay(5), s: 'Hth', t: 1000 }
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, buddy: { id: 'luru' }, castle: { day: jstDay(5), n: 1, cur: old.id, curT: 1000, list: [old], got: { chibi: { n: 1, first: jstDay(5) } } } }, rev: 1 } })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.castle:1001')), { timeout: 20_000 }).toContain('chibi')
  await page.evaluate(() => { const l = (window as unknown as { __lara: { debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  // 家族のお城は、もう浜辺に立っている
  await expect.poll(() => page.evaluate(() => (window as unknown as { __lara: { debugCastle(): { count: number } } }).__lara.debugCastle().count)).toBe(2)
  const panel = page.getByTestId('castle-panel'), done = page.getByTestId('castle-done')
  const open = page.getByRole('button', { name: 'すなのお城づくり', exact: true })
  await open.focus()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'sand')
  await expect(panel).toHaveAttribute('data-count', '2')
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  // ボタンが入れかわっても、つづきが押せるところにいる
  await expect(page.getByTestId('castle-kabe')).toBeFocused()
  await page.getByTestId('castle-turn').press('Enter')
  await expect(page.getByTestId('castle-hata')).toBeFocused()
  for (let i = 1; i <= 6; i++) { await page.getByTestId('castle-kai').press('Enter'); await expect(panel).toHaveAttribute('data-count', String(2 + i)) }
  await page.getByTestId('castle-ready').press('Enter')
  await expect(done).toHaveAttribute('data-secret', 'kai', { timeout: 20_000 })
  await expect(done).toContainText(plain(LURU_ITEM_LINES['castle.kai']))
  await expect(page.getByTestId('castle-shells')).toHaveText(`貝がら +${CASTLE_SHELLS + NEW_BONUS}`)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-castle-done.png` })
  await expect(page.getByTestId('castle-more')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'sand')
  await expect(page.getByTestId('castle-kabe')).toBeFocused()
  await panel.getByRole('button', { name: 'おわる' }).press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // サーバーの記録にも入る（家族のお城のつづきなので、同じお城のまま）
  const today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  type Row = { data: { castle?: { day: string; n: number; cur: string; list: { id: string; day: string; s: string; paid?: string }[]; got: Record<string, { n: number; first: string }> }; shells?: { n: number } } }
  await expect.poll(() => (db.play as unknown as Row).data.castle?.got.kai?.first, { timeout: 20_000 }).toBe(today)
  const saved = (db.play as unknown as Row).data
  expect(saved.castle).toMatchObject({ day: today, cur: old.id, got: { chibi: { n: 1, first: jstDay(5) }, kai: { n: 1, first: today } } })
  expect(saved.castle!.list).toHaveLength(1)
  expect(saved.castle!.list[0]).toMatchObject({ id: old.id, day: today, s: expect.stringMatching(/Hth/) })
  expect(saved.shells!.n).toBeGreaterThanOrEqual(CASTLE_SHELLS + NEW_BONUS)
  expect(db.strays).toEqual([])
})

test('club world: making a sweet with the keyboard alone, less motion, and LuRu as your own friend — LuRu eats it and says it his way, the next button is always under your fingers, and it goes to the server with what the family made before', async ({ page }, info) => {
  test.setTimeout(240_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // ほかのスマホで、前に 1 つ作っている（そのまんま のクッキー）
  const old = { id: '000000001aa', day: jstDay(5), s: 'ec' }
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, buddy: { id: 'luru' }, sweets: { day: jstDay(5), n: 1, all: 1, list: [old], got: { mama: { n: 1, first: jstDay(5) } } } }, rev: 1 } })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.sweets:1001')), { timeout: 20_000 }).toContain('mama')
  await page.evaluate(() => { const l = (window as unknown as { __lara: { debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  const panel = page.getByTestId('sweets-panel'), done = page.getByTestId('sweets-done')
  const open = page.getByRole('button', { name: 'おかしづくり', exact: true })
  await open.focus()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'base')
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  // ボタンが入れかわっても、つづきが押せるところにいる
  await expect(page.getByTestId('sweets-base-cake')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('sweets-cream-tsuki')).toBeFocused()
  await page.getByTestId('sweets-cream-wakaba').press('Enter')
  await expect(page.getByTestId('sweets-top-star')).toBeFocused()
  for (let i = 1; i <= 4; i++) { await page.getByTestId('sweets-top-leaf').press('Enter'); await expect(panel).toHaveAttribute('data-tops', String(i)) }
  await page.getByTestId('sweets-ready').press('Enter')
  await expect(done).toHaveAttribute('data-secret', 'luru', { timeout: 20_000 })
  await expect(done).toContainText(plain(LURU_ITEM_LINES['sweets.luru']))
  await expect(page.getByTestId('sweets-shells')).toHaveText(`貝がら +${BAKE_SHELLS + NEW_BONUS}`)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-sweets-done.png` })
  await expect(page.getByTestId('sweets-again')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'base')
  await expect(page.getByTestId('sweets-base-cake')).toBeFocused()
  await panel.getByRole('button', { name: 'おわる' }).press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // サーバーの記録にも入る（家族が前に作ったおかしも、そのまま）
  const today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  type Row = { data: { sweets?: { day: string; n: number; all: number; list: { id: string; day: string; s: string }[]; got: Record<string, { n: number; first: string }> }; shells?: { n: number } } }
  await expect.poll(() => (db.play as unknown as Row).data.sweets?.day, { timeout: 20_000 }).toBe(today)
  const saved = (db.play as unknown as Row).data
  expect(saved.sweets).toMatchObject({ n: 1, all: 2, got: { mama: { n: 1, first: jstDay(5) }, luru: { n: 1, first: today } } })
  expect(saved.sweets!.list).toEqual([old, { id: expect.any(String), day: today, s: expect.stringMatching(/^a/) }])
  expect(saved.shells?.n).toBe(BAKE_SHELLS + NEW_BONUS)
})

test('club world: hide and seek with the keyboard alone, less motion, and LuRu as your own friend — LaRa comes over to hide too, every place can be looked at, and it goes to the server with what the family found before', async ({ page }, info) => {
  test.setTimeout(240_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  type H = { on: boolean; spot: string | null; palm: number | null; lara: boolean; luru: boolean }
  const hide = () => page.evaluate(() => (window as unknown as { __lara: { debugHide(): H } }).__lara.debugHide())
  // ほかのスマホで、前に 5 回（たるのうしろで）見つけている
  const db = await stubClub(page, { days: [jstDay(9)], play: { data: { v: 1, buddy: { id: 'luru' }, hide: { day: jstDay(5), n: 5, got: { taru: { n: 5, first: jstDay(30) } } } }, rev: 1 } })
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  // 手がかり（6・15・30 秒）は、本物の時計で出る。はしから順に見ていく間に 30 秒の「手をふってる！」が出ると、いない所の言葉が読めなくなるので、
  // 止めておく（手がかりそのものは、お店側のかくれんぼのテストで確かめている）
  await page.evaluate(() => (window as unknown as { __lara: { debugHideHints(on: boolean): void } }).__lara.debugHideHints(false))
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.club.hide:1001')), { timeout: 20_000 }).toContain('taru')
  const open = page.getByRole('button', { name: 'かくれんぼ', exact: true })
  await open.focus()
  await page.keyboard.press('Enter')
  const count = page.getByTestId('hide-count'), panel = page.getByTestId('hide-panel'), found = page.getByTestId('hide-found'), places = page.getByRole('group', { name: 'さがすところ' })
  await expect(count).toBeVisible()
  await expect(panel).toHaveAttribute('data-phase', 'seek', { timeout: 15_000 })
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  const run = await hide()
  expect(run).toMatchObject({ on: true, lara: false, luru: false })
  await expect(places.getByRole('button')).toHaveCount(SPOTS.length + HIDE_PALMS.length)

  // はしから順に見ていく。いなければ、どっちかを読み上げる
  let miss = 0
  for (const s of SPOTS) {
    await places.getByRole('button', { name: `${s.name}を見る`, exact: true }).press('Enter')
    if (s.id === run.spot) break
    miss++
    await expect(panel.getByRole('status')).toContainText(loose(/LaRa は、(すぐ近くにいるよ|(もっと|ずーっと)(右|左))/))
  }
  const place = SPOTS[miss], isNew = place.id !== 'taru', today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  await expect(found).toHaveAttribute('data-place', run.spot!)
  await expect(found.getByText('はじめての場所！')).toHaveCount(isNew ? 1 : 0)
  await expect(page.getByTestId('hide-shells')).toHaveText(`貝がら +${ROUND_SHELLS + (isNew ? NEW_BONUS : 0)}`)
  // LaRa を見つけたら、のこりは LuRu（自分の友だち）: ヤシの木だけになる
  await expect(places.getByRole('button')).toHaveCount(HIDE_PALMS.length)
  for (const p of HIDE_PALMS) {
    await places.getByRole('button', { name: `${p.name}を見る`, exact: true }).press('Enter')
    if (p.i === run.palm) break
    await expect(panel.getByRole('status')).toContainText(plain('ただの、ヤシの木だったよ'))
  }
  await expect(found).toHaveAttribute('data-who', 'luru')
  await expect(panel).toHaveAttribute('data-phase', 'done')
  await expect(places).toHaveCount(0)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-hide-done.png` })
  // ボタンが入れかわっても、つづきが押せるところにいる
  await expect(page.getByTestId('hide-again')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(count).toBeVisible()
  await expect(panel).toHaveAttribute('data-phase', 'seek', { timeout: 15_000 })
  expect((await hide()).spot).not.toBe(run.spot)
  await panel.getByRole('button', { name: 'おわる' }).press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // サーバーの記録にも入る（家族が前に見つけた分は、そのまま足される）
  type Row = { data: { hide?: { day: string; n: number; got: Record<string, { n: number; first: string }> }; shells?: { n: number } } }
  await expect.poll(() => (db.play as unknown as Row).data.hide?.day, { timeout: 20_000 }).toBe(today)
  const saved = (db.play as unknown as Row).data
  expect(saved.hide!.n).toBe(1)
  expect(saved.hide!.got).toEqual({ taru: { n: isNew ? 5 : 6, first: jstDay(30) }, ...(isNew ? { [place.id]: { n: 1, first: today } } : {}) })
  expect(saved.shells?.n).toBe(ROUND_SHELLS + (isNew ? NEW_BONUS : 0))
})

test('club world: the visit gacha — one turn per stamp from the card, the machine itself can be tapped, what comes out is kept per member, and a repeat turns into shells', async ({ page }, info) => {
  test.setTimeout(300_000)
  type G = { on: boolean; ready: boolean; turning: boolean; watching: boolean; wear: string[]; screen: { x: number; y: number } }
  const state = () => page.evaluate(() => (window as unknown as { __lara: { debugState(): { gacha: G } } }).__lara.debugState().gacha)
  const kept = () => page.evaluate(() => ({ gacha: JSON.parse(localStorage.getItem('lara.club.gacha:1001') ?? '{}') as { n?: number }, shells: JSON.parse(localStorage.getItem('lara.club.shells:1001') ?? '{}') as { n?: number; owned?: Record<string, string> }, shop: localStorage.getItem('lara.gacha') }))
  const db = await stubClub(page, { days: [jstDay(4), jstDay(3)] })
  await stubWeather(page)
  // 原っぱのもの 4 つは、もう出ている（何が出るかは、持っているもので決まる。ここでは、つけるもの → うた の順に出る）
  await page.addInitScript(() => {
    if (localStorage.getItem('lara.club.shells:1001')) return
    localStorage.setItem('lara.club.shells:1001', JSON.stringify({ n: 0, owned: Object.fromEntries(['yard-fountain', 'yard-moonlamp', 'yard-kinoko', 'yard-kakashi'].map((id) => [id, '2027-01-05'])), off: [] }))
  })
  await page.goto(CLUB)
  // 会員証: まわせるときだけ、入口が出る。押すと、すぐ機械の前へ
  const link = page.getByTestId('club-gacha-link')
  await expect(link).toContainText('ガチャが、2 回まわせるよ')
  await link.click()
  await worldReady(page)
  const panel = page.getByTestId('gacha-panel'), left = page.getByTestId('gacha-left'), got = page.getByTestId('gacha-got')
  await expect(panel).toHaveAttribute('data-stage', 'ready', { timeout: 20_000 })
  await expect(page).toHaveURL(/#\/world$/)
  await expect(left).toHaveText('あと 2 回')
  // ガチャの間は、ほかのボタンをしまう。会員証へ戻るボタンは残る
  await expect(page.getByRole('button', { name: /お店の外へ|お店にもどる|つりをする/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  // LaRa が見に来る（来なくても、まわせる）
  await expect.poll(async () => (await state()).watching, { timeout: 90_000 }).toBe(true)
  await page.waitForTimeout(900)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-gacha-ready.png` })

  // 機械をタップしても、まわる。開くまでは、何回まわしたかも、出たものも覚えない（途中で閉じても損をしない）
  const at = (await state()).screen
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [at.x, at.y]), `the machine is in view: ${JSON.stringify(at)}`).toBe('CANVAS')
  await page.mouse.click(at.x, at.y)
  await expect(panel).toHaveAttribute('data-stage', 'turning')
  expect((await kept()).gacha.n ?? 0).toBe(0)
  await expect(panel).toHaveAttribute('data-stage', 'got', { timeout: 15_000 })
  await expect(got).toHaveAttribute('data-item', 'wear-ribbon')
  await expect(got).toContainText('はじめて！')
  await expect(left).toHaveText('あと 1 回')
  expect(await kept()).toMatchObject({ gacha: { n: 1 }, shells: { owned: { 'wear-ribbon': jstDay(0) } }, shop: null })
  expect((await state()).wear).toEqual(['wear-ribbon'])
  await page.waitForTimeout(700)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-gacha-got.png` })

  // もう 1 回。うたは、その場できける。使い切ったら、まわすボタンは無くなる
  await page.getByTestId('gacha-turn').click()
  await expect(got).toHaveAttribute('data-item', 'song-umi', { timeout: 15_000 })
  await expect(page.getByTestId('gacha-turn')).toHaveCount(0)
  await page.getByRole('button', { name: 'きいてみる' }).click()
  await page.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()

  // まわせない日も、機械の前で「あつめたもの」は見られる。まだのものは、名前を出さない
  const open = page.getByRole('button', { name: 'ガチャ', exact: true })
  await open.focus()
  await page.keyboard.press('Enter')
  await expect(panel).toContainText('また、お店に来たらまわせるよ')
  await expect(page.getByTestId('gacha-turn')).toHaveCount(0)
  await page.getByRole('button', { name: 'あつめたもの' }).click()
  const list = page.getByTestId('gacha-list')
  await expect(list).toContainText('16 しゅるいのうち、6 しゅるい あつまったよ')
  await expect(list.locator('li')).toHaveCount(16)
  await expect(list.locator('button[data-owned]')).toHaveCount(6)
  await expect(list.locator('button[data-item="haniwa"]')).toHaveText('？？？')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-gacha-list.png` })
  // 身につけるものは、はずせる
  await list.locator('button[data-item="wear-ribbon"]').click()
  // シートが下からせり上がっている間は押せない（force だと、画面の外のうちに押してしまう）ので、止まるのを待つふつうの押し方で
  await page.getByTestId('gacha-item').locator('label').click()
  await expect(page.getByRole('switch', { name: 'しっぽのリボンをつける' })).not.toBeChecked()
  await expect.poll(async () => (await state()).wear).toEqual([])
  // 原っぱのものは、ここから「原っぱに物を置く」へ行ける
  // 閉じないときは、何が残っているかを言う（遅い機械だけで、閉じないことがあった）
  await page.evaluate(() => {
    const w = window as unknown as { __esc: { key: number; frames: number[] } }; w.__esc = { key: 0, frames: [] }
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') w.__esc.key = Math.round(performance.now()) }, { capture: true })
    const f = () => { w.__esc.frames.push(Math.round(performance.now())); if (w.__esc.frames.length < 400) requestAnimationFrame(f) }; requestAnimationFrame(f)
  })
  await page.keyboard.press('Escape')
  await expect.poll(() => page.evaluate(() => {
    if (!document.querySelector('[data-testid="gacha-item"]')) return 'closed'
    const { key, frames } = (window as unknown as { __esc: { key: number; frames: number[] } }).__esc
    const sheets = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].map((d) => `${d.getAttribute('aria-label')}: ${[...d.children].map((c) => c.getAttribute('style')).join(' / ')}`)
    return `now ${Math.round(performance.now())}, Escape at ${key}, frames at ${frames.filter((t) => t > key).join(' ')}, focus ${document.activeElement?.outerHTML.slice(0, 120)}, sheets ${sheets.join(' | ')}`
  }), { timeout: 15_000 }).toBe('closed')
  await list.locator('button[data-item="yard-fountain"]').click()
  await page.getByTestId('gacha-item').getByRole('button', { name: '原っぱに物を置く' }).click()
  await expect(page.getByTestId('yard-panel')).toBeVisible()
  await expect(page.getByTestId('yard-tray').locator('button')).toHaveCount(5)
  await expect(panel).toHaveCount(0)
  await page.getByTestId('yard-panel').getByRole('button', { name: 'おわる' }).click()

  // 10 回目はかぶり: 貝がらになる（会員証の入口も、来た日がふえたらまた出る）
  const owned = ['wear-ribbon', 'song-umi', 'furin', 'bubbles', 'haniwa', 'wear-kazaguruma', 'song-oyatsu', 'luru-plush', 'wear-pochette']
  await page.evaluate(([ids, day]) => {
    localStorage.setItem('lara.club.gacha:1001', JSON.stringify({ n: 9, dup: false, recent: [...ids].reverse().slice(0, 6) }))
    localStorage.setItem('lara.club.shells:1001', JSON.stringify({ n: 7, owned: Object.fromEntries((ids as string[]).map((id) => [id, day])), off: [] }))
  }, [owned, jstDay(3)] as const)
  db.days.splice(0, db.days.length, ...Array.from({ length: 10 }, (_, i) => jstDay(3 + i)))
  await page.goto(CLUB)
  await page.reload()
  await expect(link).toContainText('ガチャが、1 回まわせるよ')
  await link.click()
  await worldReady(page)
  await expect(panel).toHaveAttribute('data-stage', 'ready', { timeout: 20_000 })
  await page.getByTestId('gacha-turn').click()
  await expect(got).toHaveAttribute('data-item', 'wear-ribbon', { timeout: 15_000 })
  await expect(got).toContainText('かぶったよ')
  await expect(page.getByTestId('gacha-shells')).toContainText('+20')
  expect(await kept()).toMatchObject({ gacha: { n: 10 }, shells: { n: 27 } })
  expect(db.strays).toEqual([])
})

test('club world: shells are kept per member — the catalog sells in customer words, the bought thing lands on the island, and a stamp today pays the visit bonus once', async ({ page }, info) => {
  test.setTimeout(240_000)
  type L = { debugState(): { decorOn: string[]; decorSeen: string[]; float: string | null }; debugGoto(a: string | null): void }
  type Book = { n: number; owned: Record<string, string>; visit: boolean; seen: boolean }
  const state = () => page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugState())
  const book = () => page.evaluate(() => JSON.parse(localStorage.getItem('lara.club.shells:1001') ?? '{}') as Book)
  // 今日はまだスタンプを押していない。貝がらは 12 こ（いちばん安い品が買えるだけ）たまったところで、カタログはまだ開いたことがない
  const db = await stubClub(page, { days: [jstDay(3)], freshShells: true })
  await stubWeather(page)
  await page.addInitScript(() => {
    if (localStorage.getItem('lara.club.shells:1001') || sessionStorage.getItem('club.smoke.out')) return
    localStorage.setItem('lara.club.shells:1001', JSON.stringify({ n: 12, owned: {}, off: [], float: null, day: null, find: false, visit: false, bait: false, seen: false }))
  })
  await page.goto(CLUB)
  await page.getByTestId('club-world-link').click()
  await worldReady(page)
  await page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugGoto('counter'))
  const chip = page.getByTestId('shell-chip')
  await expect(chip).toHaveAttribute('data-shells', '12')
  expect((await chip.boundingBox())!.height, 'the chip is big enough to press').toBeGreaterThanOrEqual(44)
  expect((await state()).decorOn).toEqual([])
  // LaRa が 1 回だけ、カタログのことを教えてくれる
  await expect(page.getByRole('status', { name: 'LaRa のひとこと' }).last()).toHaveText(loose(new RegExp(`^(${VOICE_LINES['shell.hint'].flat().join('|')})$`)), { timeout: 60_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.club.shellHint'))).toBe('1')

  // お店でスタンプを押してもらった日: おまけの貝がら 10 こ（1 日 1 回。開き直しても、もうふえない）
  db.days.push(jstDay(0))
  await page.reload()
  await worldReady(page)
  await page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugGoto('counter'))
  await expect(chip).toHaveAttribute('data-shells', '22')
  expect((await book()).visit).toBe(true)
  await page.reload()
  await worldReady(page)
  await page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugGoto('counter'))
  await expect(chip).toHaveAttribute('data-shells', '22')

  // カタログ: お客さん向けの言い方。今日の 4 つは、お店側のアプリと同じ（日付で決まる）
  await page.evaluate(() => { const b = JSON.parse(localStorage.getItem('lara.club.shells:1001')!) as Book; localStorage.setItem('lara.club.shells:1001', JSON.stringify({ ...b, n: 200 })); window.dispatchEvent(new Event('lara-shells')) })
  await chip.click()
  const catalog = page.getByRole('dialog', { name: 'カタログ' })
  await expect(catalog).toContainText('釣り・浜辺のたからもの・お店に来た日のおまけで、たまるよ。')
  await expect(catalog).not.toContainText('記録をつけた日')
  await expect(page.getByTestId('catalog-shells')).toHaveText('貝がら 200 こ')
  const day = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })
  const today4 = dailyCatalog(day)
  expect(await page.getByTestId('catalog-island').locator('button[data-item]').evaluateAll((els) => els.map((e) => e.getAttribute('data-item')))).toEqual(today4.map((i) => i.id))
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-shells-catalog.png` })
  const item = today4[0]
  await catalog.locator(`ul.grid button[data-item="${item.id}"]`).click()
  await recordSays(page)
  await page.getByTestId('catalog-item').getByRole('button', { name: `${item.price} こで、これにする` }).click()
  await expectSaid(page, item.kind === 'float' ? `${item.name}に替えたよ` : `${item.name}を、${item.where}に置いたよ`)
  await expect(catalog).toHaveCount(0, { timeout: 20_000 })   // 3D が重い機械では、飾りを出す間、閉じる動きがゆっくりになる
  await expect(chip).toHaveAttribute('data-shells', String(200 - item.price))
  if (item.kind === 'float') await expect.poll(async () => (await state()).float).toBe(item.id)
  else await expect.poll(async () => (await state()).decorSeen).toEqual([item.id])
  // LaRa のひとことは、カメラがいつもの眺めに戻ってから
  await expectSaid(page, item.line)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-shells-bought.png` })
  // 会員ごとにこの端末に覚える。お店側のアプリの貝がら（同じ場所に置いてある別アプリの記録）にはさわらない
  expect((await book()).owned[item.id]).toBe(day)
  expect(await page.evaluate(() => localStorage.getItem('lara.shells'))).toBeNull()
  // お店の中身は読みに行かない
  expect(db.strays).toEqual([])
})

test('club world: the meadow is kept per member — the seedling everyone starts with can be planted, turned, moved with the arrows and put away, by keyboard too', async ({ page }, info) => {
  test.setTimeout(240_000)
  type Y = { n: number; put: string[]; edit: boolean }
  type L = { debugState(): { yard: Y; area: string }; debugArea(a: 'inside' | 'outside'): void; debugGoto(a: string | null): void; debugYardScreenPos(c: number, r: number): { x: number; y: number } }
  const yard = () => page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugState().yard)
  await stubClub(page, { days: [jstDay(3)] })
  await stubWeather(page)
  await page.goto(CLUB)
  await page.getByTestId('club-world-link').click()
  await worldReady(page)
  await page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugGoto('counter'))
  expect(await yard()).toMatchObject({ n: 0, edit: false })
  // LaRa が外にいる間は、「模様替え」の代わりに「原っぱ」。中にいる間も、キーボードと読み上げでは押せる
  const btn = page.getByRole('button', { name: '原っぱに物を置く' })
  await expect(btn).toHaveCount(1)
  await page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugArea('outside'))
  await expect.poll(async () => (await btn.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await btn.click()
  const panel = page.getByTestId('yard-panel'), hint = page.getByTestId('yard-hint'), tray = page.getByTestId('yard-tray')
  await expect(panel).toBeVisible()
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  // はじめから持っているのは、ハイビスカスのなえだけ
  await expect(tray.locator('button')).toHaveCount(1)
  await tray.locator('button[data-item="yard-hibiscus"]').click()
  await expect(hint).toHaveText('原っぱのマスを押すと、置けるよ')
  // キーボードで: 空いているところに置く → まわす → 矢印で動かす → しまう
  const auto = panel.getByRole('button', { name: '空いているところに置く' })
  await auto.focus(); await page.keyboard.press('Enter')
  await expect.poll(async () => (await yard()).n).toBe(1)
  await expect(panel).toHaveAttribute('data-piece', 'yard-hibiscus')
  const [, c, r] = /@(\d+),(\d+),0$/.exec((await yard()).put[0])!.map(Number)
  await panel.getByRole('button', { name: 'まわす' }).click()
  await expect.poll(async () => (await yard()).put).toEqual([`yard-hibiscus@${c},${r},1`])
  for (const n of ['左へ', '奥へ', '手前へ', '右へ']) expect((await panel.getByRole('button', { name: n }).boundingBox())!.width, n).toBeGreaterThanOrEqual(44)
  await panel.getByRole('button', { name: '右へ' }).click()
  await panel.getByRole('button', { name: '奥へ' }).click()
  await expect.poll(async () => (await yard()).put).toEqual([`yard-hibiscus@${c + 1},${r - 1},1`])
  await page.waitForTimeout(900)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-yard-edit.png` })
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lara.club.yard:1001')!) as object)).toEqual({ put: { [`${c + 1},${r - 1}`]: ['yard-hibiscus', 1] } })
  expect(await page.evaluate(() => localStorage.getItem('lara.yard'))).toBeNull()
  await panel.getByRole('button', { name: 'しまう' }).click()
  await expect.poll(async () => (await yard()).n).toBe(0)
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  expect((await yard()).edit).toBe(false)
})

test('club world: 模様替え is kept per member — furniture bought with shells can be moved between the marked spots, and the buttons are big enough', async ({ page }, info) => {
  test.setTimeout(240_000)
  type Room = { rug: string | null; spots: Record<string, string>; seen: string[]; edit: boolean; skins: { rug: boolean } }
  type L = { debugState(): { room: Room }; debugGoto(a: string | null): void }
  const room = () => page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugState().room)
  const db = await stubClub(page, { days: [jstDay(3)] })
  await stubWeather(page)
  // ビーズクッションと三日月のラグは、前に貝がらで買ってある（クッションは「入口の左」に置いて、ラグは敷いてある）
  await page.addInitScript(() => {
    if (localStorage.getItem('lara.club.shells:1001')) return
    localStorage.setItem('lara.club.shells:1001', JSON.stringify({ n: 5, owned: { cushion: '2027-01-05', 'rug-moon': '2027-01-06' }, off: [], float: null, day: null, find: false, visit: false, bait: false, seen: true }))
    localStorage.setItem('lara.club.room:1001', JSON.stringify({ wall: null, floor: null, rug: 'rug-moon', spots: { cornerL: 'cushion' } }))
  })
  await page.goto(CLUB)
  await page.getByTestId('club-world-link').click()
  await worldReady(page)
  await page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugGoto('counter'))
  await expect.poll(async () => (await room()).spots).toEqual({ cornerL: 'cushion' })
  expect(await room()).toMatchObject({ rug: 'rug-moon', seen: ['cushion'], edit: false, skins: { rug: true } })

  // 「模様替え」: お店の中のものを持っている人にだけ出る。押すところは 44px 以上
  const editBtn = page.getByRole('button', { name: '模様替えをする' })
  expect((await editBtn.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await editBtn.click()
  const panel = page.getByTestId('room-panel')
  await expect(panel).toBeVisible()
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  await expect(page.getByTestId('room-slot')).toHaveCount(8)
  const slot = (id: string) => page.locator(`[data-testid="room-slot"][data-slot="${id}"]`)
  for (const id of ['nook', 'cornerL', 'front', 'frontR', 'mid', 'right', 'wallBack', 'wallLeft']) {
    await expect(slot(id)).toBeVisible()
    expect((await slot(id).boundingBox())!.width, id).toBeGreaterThanOrEqual(44)
  }
  await page.waitForTimeout(700)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-room-edit.png` })
  // クッションを「お店のまん中」へ動かす
  await slot('mid').click()
  const sheet = page.getByTestId('room-slot-sheet')
  await expect(sheet.locator('button[data-item="cushion"]')).toContainText('いまは「入口の左」にあるよ')
  await sheet.locator('button[data-item="cushion"]').click()
  await expect.poll(async () => (await room()).spots).toEqual({ mid: 'cushion' })
  // かべ飾りは、まだ持っていない: 押せないボタンは出さずに、どこで手に入るかを言う
  await slot('wallBack').click()
  await expect(sheet).toContainText('かべ飾りは、まだ持っていないよ。カタログの「お店の中」に並ぶから、のぞいてみてね。')
  await expect(sheet.getByRole('radio')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  // ラグは、いつものに戻せる
  await panel.getByRole('button', { name: 'ラグを替える' }).click()
  await page.getByTestId('room-style-sheet').locator('button[data-style="plain"]').click()
  await expect.poll(async () => (await room()).skins.rug).toBe(false)
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  // 会員ごとにこの端末に覚える。お店側のアプリの置き方（同じ場所に置いてある別アプリの記録）にはさわらない
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lara.club.room:1001')!) as object)).toEqual({ wall: null, floor: null, rug: null, spots: { mid: 'cushion' } })
  expect(await page.evaluate(() => localStorage.getItem('lara.room'))).toBeNull()
  // お店の中身は読みに行かない
  expect(db.strays).toEqual([])
})

test('club world: when the picture stops, LaRa says so, and it can be opened again or left for the card', async ({ page }) => {
  await stubClub(page)
  await stubWeather(page)
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  await page.evaluate(() => (window as unknown as World).__lara!.debugLoseContext())
  const note = page.getByTestId('world-note')
  await expect(note).toContainText('お店の絵が止まっちゃった。もう一度ひらいてみてね。', { timeout: 15_000 })
  await expect(page.getByRole('button', { name: '会員証にもどる' })).toBeVisible()
  await page.getByRole('button', { name: 'もう一度ひらく' }).click()
  await worldReady(page)
  await expect(note).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
})

test('club world: on a phone that cannot draw 3D, the card shows no way in, and the address says why', async ({ page }) => {
  await stubClub(page)
  // 3D（WebGL）だけ使えない端末のふり。紙ふぶきなどの 2D の絵は使える
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return /webgl/.test(kind) ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest)
    } as typeof real
  })
  await page.goto(CLUB)
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
  await expect(page.getByTestId('club-world-link')).toHaveCount(0)
  await page.goto(`${CLUB}#/world`)
  await expect(page.getByTestId('world-note')).toContainText('この端末では、お店の絵を出せないみたい。ごめんね。')
  await page.getByRole('button', { name: '会員証にもどる' }).click()
  await expect(page.getByTestId('club-name')).toHaveText('はな さん')
})

test.describe('club world, before it has been saved for offline', () => {
  // サービスワーカーがしまう前（はじめて開いてすぐ・プライベートブラウズ）に、圏外でお店を開こうとしたとき
  test.use({ serviceWorkers: 'block' })
  test('club world: if the shop cannot be loaded, LaRa says why and the card is one tap away', async ({ page }) => {
    await stubClub(page)
    await page.route('**/assets/WorldPage-*.js', (route) => route.abort())
    await page.goto(CLUB)
    await page.getByTestId('club-world-link').click()
    await expect(page.getByTestId('world-note')).toContainText('いまは、お店をひらけないみたい。電波のいいところで、もう一度ためしてね。')
    await expect(page.getByRole('button', { name: 'もう一度ためす' })).toBeVisible()
    await page.getByRole('button', { name: '会員証にもどる' }).click()
    await expect(page.getByTestId('club-name')).toHaveText('はな さん')
    await expect(page.getByRole('img', { name: '会員証の QR コード' })).toBeVisible()
  })
})

test('club: the name read aloud includes what is written on every button — the welcome screen and the menu before joining', async ({ page }) => {
  await stubClub(page, { loggedIn: false, menu: MENU, calendar: calendarOf([shopDay({ kind: 'event', day: jstDay(0), title: 'クッキーづくり' })]) })
  await page.goto(CLUB)
  await expect(page.getByRole('button', { name: 'LINE でログイン' })).toBeVisible()
  await expect(page.getByTestId('club-calendar-link')).toBeVisible()
  expect(await mismatchedLabels(page), 'welcome').toEqual([])
  await page.goto(`${CLUB}#/menu`)
  await page.waitForTimeout(1200)
  expect(await mismatchedLabels(page), 'menu').toEqual([])
  await page.goto(`${CLUB}#/calendar`)
  await expect(page.getByTestId('shop-month')).toBeVisible()
  expect(await mismatchedLabels(page), 'calendar').toEqual([])
})

test('club world: the name read aloud includes what is written on every button — the card, settings, the family page, the friends page, the menu and the shop', async ({ page }) => {
  test.setTimeout(120_000)
  const db = await stubClub(page, { days: [jstDay(0), jstDay(3)], menu: MENU })
  await stubWeather(page)
  db.friends = [{ id: '99999999-9999-4999-8999-000000000001', mine: null, name: 'けん' }]
  for (const at of ['/', '/settings', '/family', '/friends', '/menu']) {
    await page.goto(`${CLUB}#${at}`)
    if (at === '/') await expect(page.getByTestId('club-name')).toBeVisible()
    await page.waitForTimeout(1200)
    expect(await mismatchedLabels(page), at).toEqual([])
  }
  await page.goto(`${CLUB}#/world`)
  await worldReady(page)
  // つりのボタンは、会員が分かってから出る
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible({ timeout: 20_000 })
  expect(await mismatchedLabels(page), 'the shop').toEqual([])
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

test('club world: on a meteor-shower night the member looks up at the sky too — stamps and wishes are kept per member, and the card page shows them', async ({ page }, info) => {
  test.setTimeout(150_000)
  type L = { debugState(): { figure: boolean; sky: { watch: boolean } }; debugMeteor(): void }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 2026-12-13 21 時（ふたご座流星群の夜）。時計の針は進めない
  await page.clock.setFixedTime(new Date('2026-12-13T21:00:00+09:00'))
  await stubClub(page, { days: [], freshSeasons: true })
  await stubWeather(page)
  await watchSays(page)
  await page.goto(CLUB)
  await page.getByTestId('club-world-link').click()
  await page.waitForFunction(() => (window as unknown as { __lara?: L }).__lara?.debugState().figure, null, { timeout: 20_000 })
  const start = page.getByTestId('sky-start')
  await expect(start).toHaveText('流れ星を見る', { timeout: 10_000 })
  await start.click()
  const panel = page.getByTestId('sky-panel')
  await expect(panel).toContainText('今夜はふたご座流星群')
  // 見ている間は、ほかのボタンをしまう。会員証へ戻るボタンは残る
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: '会員証にもどる' })).toBeVisible()
  // もらったものはパネルの中に少しの間だけ出る（重い機械では見のがすので、出たことを覚えておいて確かめる）
  await expectSkyStamp(page, 'lara.club.events:1001', 'shower', '2026-12-13')
  await expectSaid(page, 'アルバムに「流星群」のスタンプ。貝がら +10')
  await wishOnMeteor(page)
  await expectSaid(page, 'アルバムに「流れ星」のスタンプ。貝がら +13')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-sky.png` })
  await panel.getByRole('button', { name: 'もどる' }).click()
  await expect(panel).toHaveCount(0)
  // 会員ごとに、この端末に覚える（お店側のアルバムには入らない）
  const book = await page.evaluate(() => JSON.parse(localStorage.getItem('lara.club.events:1001') ?? '{}') as { seen: Record<string, string>; wishes: number })
  expect(Object.keys(book.seen).sort()).toEqual(['meteor', 'shower'])
  expect(book.wishes).toBe(1)
  expect(await page.evaluate(() => localStorage.getItem('lara.events'))).toBeNull()
  const shells = await page.evaluate(() => JSON.parse(localStorage.getItem('lara.club.shells:1001') ?? '{}') as { n: number })
  expect(shells.n).toBe(23)
  // 会員証のページに「行事と夜空」
  await page.getByRole('link', { name: '会員証にもどる' }).click()
  const section = page.getByRole('region', { name: '行事と夜空' })
  await expect(section.getByTestId('event-stamps-count')).toHaveText('2')
  await expect(section.locator('[data-stamp="shower"]')).toContainText('12/13 に見た')
  await section.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `screenshots/${info.project.name}-club-event-stamps.png` })
  expect(errors, errors.join('\n')).toEqual([])
})
