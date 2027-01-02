import { test, expect, type Locator, type Page, type Route } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import jsQR from 'jsqr'
import qrcode from 'qrcode-generator'
import { GARDEN_PLANTED, shopGarden } from '../src/features/home/garden'
import { dayPart } from '../src/lib/dates'
import { SHOP_TERRACE_AT } from '../src/features/home/terrace'
import { SHOP_BOUQUET_EVERY, SHOP_GARDEN_FULL_AT } from '../src/features/home/bouquets'
import { PARK_SWING, SANDBOX, SLIDE, TERRACE_LOOK, yardAt } from '../src/features/home/shop3d/outside'
import { TREE_AT } from '../src/features/home/tree'
import { ISLAND_BOX, LOOK, shopHides, wrapAngle } from '../src/features/home/shop3d/lookAround'
import { VOICE_LINES } from '../src/features/home/shop3d/voiceLines'
import { TREASURES } from '../src/features/home/album'
import { FISH } from '../src/features/home/fishing'
import { seasonOf, treeLookOf } from '../src/features/home/fourSeasons'
import { ITEMS, NEW_BONUS, catchShells, dailyCatalog, dailyRoomCatalog, dailyYardCatalog } from '../src/features/home/shells'
import { FURN_USE } from '../src/features/home/room'
import { CROPS, cropById, cropShells, isOdd } from '../src/features/home/farm'
import { THINGS, foundShells, thingById } from '../src/features/home/scope'
import { EMPTY_ISLE, RELICS, SHIP_PARTS, buriedOn, digAt, relicById, relicShells } from '../src/features/home/isle'
import { DIG, inDig } from '../src/features/home/shop3d/outside'
import { ROUND_SHELLS, SPOTS, placeById, type HideId } from '../src/features/home/hide'
import { ASLEEP, BAKE_SHELLS, SECRETS, TOP_MAX, decode, secretById } from '../src/features/home/sweets'
import { ASLEEP as CASTLE_ASLEEP, CASTLE_SHELLS, HIGH, SECRETS as CASTLES, secretById as castleById } from '../src/features/home/castle'
import { ASLEEP as STARS_ASLEEP, HOWS, SECRETS as STAR_SECRETS, STARS, STAR_SHELLS, THINGS as STAR_THINGS, secretById as starById, skyFor } from '../src/features/home/stars'
import { ASLEEP as TUNES_ASLEEP, MAX as TONES_MAX, SECRETS as SONGS, TONES, TUNE_SHELLS, secretById as songById, tuneName } from '../src/features/home/tunes'
import { ASLEEP as LATTE_ASLEEP, LATTE_SHELLS, SECRETS as LATTES, decode as latteDecode, fromGrid, secretById as latteById, whatOf } from '../src/features/home/latte'
import { ASLEEP as CLOTHES_ASLEEP, CLOTHES_SHELLS, FIRST_CLOTHES, SECRETS as CLOTHES_SECRETS, decode as clothesDecode, encode as clothesCode, secretById as clothesById, startWith, whereOf } from '../src/features/home/clothes'
import { ASLEEP as ROLLS_ASLEEP, FIRST_COURSE, ROLL_SHELLS, SECRETS as ROLLS, courseName, encode as courseCode, secretById as courseById, type Course } from '../src/features/home/rolls'
import { ASLEEP as KITES_ASLEEP, KITE_SHELLS, MEETS as KITE_MEETS, MEET_SHELLS, SECRETS as KITES, STOPS as KITE_STOPS, encode as kiteCode, kiteName, secretById as kiteById, type Kite } from '../src/features/home/kites'
import { HIDE_PALMS, HIDE_SPOTS, HIDE_X, camOf } from '../src/features/home/shop3d/hideSpots'
import { loose, plain } from './loose'
import { stopDate } from './stopDate'
import { tapOutside } from './tapOutside'

/** カタログとお礼の品の数（来店ガチャのものは、数えない） */
const CATALOG_ALL = ITEMS.filter((i) => !i.gacha && !i.starter).length

// ビルド時に VITE_SUPABASE_URL=https://lara-smoke.supabase.co を渡している前提
const REF = 'lara-smoke'
const USER_ID = '11111111-1111-4111-8111-111111111111'

function fakeJwt(payload: object) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.c2lnbmF0dXJl`
}
function iso(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }   // 端末ローカル（アプリの today() と同じ）
/** 一覧の「しぼりこみ」シートを開いて、中の操作をして閉じる */
async function inFilters(page: Page, fn: (sheet: Locator) => Promise<unknown>) {
  await page.getByRole('button', { name: /^しぼりこみ/ }).click()
  const sheet = page.getByRole('dialog', { name: 'しぼりこみ・並び順' })
  await fn(sheet)
  await sheet.getByRole('button', { name: 'これで見る' }).click()
  await expect(sheet).toBeHidden()
}
/** ジャンルのバー（ボタン 1 つ）を押して、下のシートの中からえらぶ */
async function pickGenre(page: Page, name: RegExp | string) {
  await page.getByTestId('genre-bar').click()
  const sheet = page.getByRole('dialog', { name: 'ジャンルをえらぶ' })
  await sheet.getByRole('radio', { name }).click()
  await expect(sheet).toBeHidden()
}
/** ジャンルのシートの下の「ジャンルを追加・編集」を開く */
async function openGenreManager(page: Page) {
  await page.getByTestId('genre-bar').click()
  await page.getByRole('dialog', { name: 'ジャンルをえらぶ' }).getByRole('button', { name: 'ジャンルを追加・編集' }).click()
}
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d }
const ts = (n: number) => daysAgo(n).toISOString()

function session() {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30
  const user = { id: USER_ID, aud: 'authenticated', role: 'authenticated', email: 'smoke@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: new Date().toISOString() }
  return { access_token: fakeJwt({ sub: USER_ID, email: user.email, role: 'authenticated', aud: 'authenticated', exp }), refresh_token: 'refresh', expires_at: exp, expires_in: 60 * 60 * 24 * 30, token_type: 'bearer', user }
}

const G = { coffee: 'aaaaaaaa-0000-4000-8000-000000000001', american: 'aaaaaaaa-0000-4000-8000-000000000002', croissant: 'aaaaaaaa-0000-4000-8000-000000000003', bev: 'aaaaaaaa-0000-4000-8000-000000000004' }
const SHOP_ID = 's1000000-0000-4000-8000-000000000001'
const base = { user_id: USER_ID, created_at: ts(3), updated_at: ts(3) }
/** 日本時間の今日（スタンプは日本時間で数える）。テストの途中で 0 時をまたいでもずれないように、使うときに数える */
const jstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
const fixtures: Record<string, object[]> = {
  club_visits: [
    { id: 'e1000000-0000-4000-8000-000000000001', user_id: '22222222-2222-4222-8222-222222222222', shop_id: 's1', get day() { return jstToday() }, staff_id: USER_ID, created_at: ts(0) },
    { id: 'e1000000-0000-4000-8000-000000000002', user_id: '22222222-2222-4222-8222-222222222223', shop_id: 's1', get day() { return jstToday() }, staff_id: USER_ID, created_at: ts(0) },
  ],
  genres: [
    { ...base, id: G.coffee, name: 'コーヒー', color: 'wood', emoji: '', sort_order: 1 },
    { ...base, id: G.american, name: 'アメリカンサンド', color: 'brick', emoji: '', sort_order: 2 },
    { ...base, id: G.croissant, name: 'クロワッサンサンド', color: 'mustard', emoji: '', sort_order: 3 },
    { ...base, id: G.bev, name: 'ベバレッジ', color: 'green', emoji: '', sort_order: 4 },
  ],
  clips: [
    { ...base, id: 'c1000000-0000-4000-8000-000000000001', genre_id: G.american, purpose: 'reference', type: 'photo', title: 'クロックムッシュ ¥980', note: 'ベシャメル多め。パンは厚切り', url: null, images: [], preview: null, category: 'sandwich', tags: ['価格メモ', '真似したい'], shop_name: 'コーヒースタンド Y', favorite: true, rating: 4, needs_review: false, created_at: ts(1), updated_at: ts(1) },
    { ...base, id: 'c1000000-0000-4000-8000-000000000002', genre_id: G.american, purpose: 'reference', type: 'link', title: '', note: '断面の見せ方が良い', url: 'https://www.instagram.com/p/xxxx/', images: [], preview: { title: '', instagram_blocked: true }, category: 'sandwich', tags: ['Instagram', '見せ方'], shop_name: null, favorite: false, rating: null, needs_review: false, created_at: ts(2), updated_at: ts(2) },
    { ...base, id: 'c1000000-0000-4000-8000-000000000003', genre_id: null, purpose: 'idea', type: 'idea', title: '秋メニュー案', note: '栗とマスカルポーネのクロワッサン。はちみつ少し。', url: null, images: [], preview: null, category: 'other', tags: [], shop_name: null, favorite: false, rating: null, needs_review: false, created_at: ts(4), updated_at: ts(4) },
    { ...base, id: 'c1000000-0000-4000-8000-000000000004', genre_id: null, purpose: 'reference', type: 'note', title: 'ヴィーニョ・ヴェルデ 2024', note: '軽くて昼向き。BLT と合いそう', url: null, images: [], preview: null, category: 'wine', tags: ['仕入れ候補'], shop_name: null, favorite: false, rating: 3, needs_review: false, created_at: ts(6), updated_at: ts(6) },
    { ...base, id: 'c1000000-0000-4000-8000-000000000005', genre_id: G.bev, purpose: 'unsorted', type: 'photo', title: 'ピスタチオラテ ¥720', note: 'AI が読み取ったメモ（要確認）\nピスタチオペースト入り。上にクラッシュナッツ', url: null, images: [], preview: null, category: 'drink', tags: ['ラテ', '季節'], shop_name: 'カフェ Z', favorite: false, rating: null, needs_review: true, created_at: ts(0), updated_at: ts(0) },
  ],
  clip_categories: [
    { ...base, id: 'k1000000-0000-4000-8000-000000000001', key: 'sandwich', name: 'サンド', emoji: '🥪', sort_order: 1 },
    { ...base, id: 'k1000000-0000-4000-8000-000000000002', key: 'drink', name: 'ドリンク', emoji: '🥤', sort_order: 2 },
    { ...base, id: 'k1000000-0000-4000-8000-000000000003', key: 'coffee', name: 'コーヒー', emoji: '☕', sort_order: 3 },
    { ...base, id: 'k1000000-0000-4000-8000-000000000004', key: 'wine', name: 'ワイン', emoji: '🍷', sort_order: 4 },
    { ...base, id: 'k1000000-0000-4000-8000-000000000005', key: 'beer', name: 'ビール', emoji: '🍺', sort_order: 5 },
    { ...base, id: 'k1000000-0000-4000-8000-000000000006', key: 'shop', name: 'お店', emoji: '🏪', sort_order: 6 },
    { ...base, id: 'k1000000-0000-4000-8000-000000000007', key: 'other', name: 'その他', emoji: '✨', sort_order: 7 },
  ],
  recipes: [
    { ...base, id: 'd1000000-0000-4000-8000-000000000001', title: 'BLT サンド', genre_id: G.american, hero_image: null, ingredients: [{ name: '食パン', amount: '2枚' }, { name: 'ベーコン', amount: '3枚' }, { name: 'レタス', amount: '2枚' }, { name: 'トマト', amount: '1/2個' }], steps: ['ベーコンをカリカリに焼く', 'パンをトーストしてマヨを塗る', '具をはさんで半分に切る'], notes: '', source_clip_id: 'c1000000-0000-4000-8000-000000000001', source_kind: 'manual', source_job_id: null, status: 'published', favorite: true, rating: 2, family_id: null, variant_label: '', is_main: false, purpose: 'menu', created_at: ts(5), updated_at: ts(5) },
    { ...base, id: 'd1000000-0000-4000-8000-000000000005', title: 'BLT サンド', price: 980, genre_id: G.american, hero_image: null, ingredients: [{ name: '食パン', amount: '2枚' }, { name: 'ベーコン', amount: '4枚' }, { name: 'レタス', amount: '2枚' }, { name: 'アボカド', amount: '1/4個' }], steps: ['ベーコンをカリカリに焼く', 'パンをトーストして粒マスタードとマヨを塗る', '具をはさんで半分に切る'], notes: 'ベーコン増量、トマト→アボカド', source_clip_id: null, source_kind: 'manual', source_job_id: null, status: 'published', favorite: false, rating: 3, family_id: 'd1000000-0000-4000-8000-000000000001', variant_label: '試作2', is_main: true, purpose: 'menu', created_at: ts(1), updated_at: ts(1) },
    { ...base, id: 'd1000000-0000-4000-8000-000000000002', title: 'エッグサラダ', genre_id: G.american, hero_image: null, ingredients: [{ name: '卵', amount: '2個' }, { name: 'マヨ', amount: '大さじ2' }], steps: ['ゆで卵を作る', '刻んで和える'], notes: 'ディル少々', source_clip_id: null, source_kind: 'text_paste', source_job_id: null, status: 'published', favorite: false, rating: null, family_id: null, variant_label: '', is_main: false, purpose: 'menu', created_at: ts(12), updated_at: ts(12) },
    { ...base, id: 'd1000000-0000-4000-8000-000000000003', title: 'ハンドドリップ 深煎り', genre_id: G.coffee, hero_image: null, ingredients: [{ name: '豆', amount: '15g' }, { name: '湯', amount: '240ml' }], steps: ['92℃で蒸らし 30 秒', '3 回に分けて注ぐ'], notes: '', source_clip_id: null, source_kind: 'manual', source_job_id: null, status: 'published', favorite: false, rating: null, family_id: null, variant_label: '', is_main: false, purpose: 'unsorted', created_at: ts(20), updated_at: ts(20) },
    { ...base, id: 'd1000000-0000-4000-8000-000000000006', title: '栗のカフェラテ 試作', genre_id: G.coffee, hero_image: null, ingredients: [{ name: 'エスプレッソ', amount: '30ml' }, { name: '栗ペースト', amount: '20g' }], steps: ['栗ペーストをミルクで伸ばす', 'エスプレッソを注ぐ'], notes: '甘さ控えめ', source_clip_id: null, source_kind: 'manual', source_job_id: null, status: 'published', favorite: false, rating: null, family_id: null, variant_label: '', is_main: false, purpose: 'idea', created_at: ts(3), updated_at: ts(3) },
    { ...base, id: 'd1000000-0000-4000-8000-000000000004', title: 'ハムチーズクロワッサン', genre_id: G.croissant, hero_image: null, ingredients: [{ name: 'クロワッサン', amount: '1個' }], steps: ['温める'], notes: '', source_clip_id: null, source_kind: 'ai_image', source_job_id: null, status: 'draft', favorite: false, rating: null, family_id: null, variant_label: '', is_main: false, purpose: 'reference', created_at: ts(0), updated_at: ts(0) },
  ],
  ai_jobs: [
    { id: 'e1000000-0000-4000-8000-000000000001', user_id: USER_ID, kind: 'recipe_from_image', status: 'pending', payload: { image_paths: ['x/a.jpg', 'x/b.jpg'], hint: '裏面あり' }, result: null, error: null, attempts: 0, started_at: null, finished_at: null, created_at: ts(0) },
    { id: 'e1000000-0000-4000-8000-000000000002', user_id: USER_ID, kind: 'recipe_from_text', status: 'failed', payload: { text: '材料 食パン 2枚 …' }, result: null, error: 'レシピらしい内容が見つかりませんでした', attempts: 1, started_at: ts(1), finished_at: ts(1), created_at: ts(1) },
  ],
  menu_logs: Array.from({ length: 9 }, (_, i) => {
    const d = daysAgo(i + (i > 4 ? 2 : 0))
    const items = [
      { id: `f${i}000000-0000-4000-8000-000000000001`, user_id: USER_ID, menu_log_id: `f${i}000000-0000-4000-8000-00000000000a`, recipe_id: 'd1000000-0000-4000-8000-000000000001', sold_count: 8 + i, created_at: ts(i) },
      { id: `f${i}000000-0000-4000-8000-000000000002`, user_id: USER_ID, menu_log_id: `f${i}000000-0000-4000-8000-00000000000a`, recipe_id: 'd1000000-0000-4000-8000-000000000003', sold_count: 20, created_at: ts(i) },
      ...(i % 3 === 0 ? [{ id: `f${i}000000-0000-4000-8000-000000000003`, user_id: USER_ID, menu_log_id: `f${i}000000-0000-4000-8000-00000000000a`, recipe_id: 'd1000000-0000-4000-8000-000000000002', sold_count: 4, created_at: ts(i) }] : []),
    ]
    return { id: `f${i}000000-0000-4000-8000-00000000000a`, user_id: USER_ID, log_date: iso(d), note: i === 0 ? '雨。BLT 早めに売り切れ' : '', created_at: ts(i), updated_at: ts(i), menu_log_items: items }
  }),
  menu_log_items: [],
  // 日ごとの天気（きのうから。雨: 1・2・4 日前、晴れ: 3・8・9 日前、くもり: 7・10 日前）
  day_weather: ([[1, 'rain', 11.2, 7.9, 23.5, 0], [2, 'rain', 12.4, 9.1, 6, 0.2], [3, 'clear', 17.3, 5.1, 0, 8.2], [4, 'rain', 10.8, 8.3, 41, 0], [7, 'cloudy', 14, 8, 0, 1.5], [8, 'clear', 16.9, 4.4, 0, 8.6], [9, 'clear', 18.1, 6, 0, 7.9], [10, 'cloudy', 13.2, 9.4, 0.5, 0.8]] as const)
    .map(([n, sky, tmax, tmin, rain_mm, sun_hours]) => ({ user_id: USER_ID, day: iso(daysAgo(n)), place: '宮崎', sky, summary: '', tmax, tmin, rain_mm, sun_hours, final: true, created_at: ts(n), updated_at: ts(n) })),
  ingredient_prices: [
    { ...base, id: 'p1000000-0000-4000-8000-000000000001', name: 'ベーコン', buy_amount: 1, buy_unit: 'kg', buy_price: 1800 },
    { ...base, id: 'p1000000-0000-4000-8000-000000000002', name: '食パン', buy_amount: 8, buy_unit: '枚', buy_price: 400 },
    { ...base, id: 'p1000000-0000-4000-8000-000000000003', name: '卵', buy_amount: 10, buy_unit: '個', buy_price: 300 },
  ],
  // お客さんのメニュー（LaRa Club）: BLT（試作でない版）と LaRa ブレンドを出していて、栗のカフェラテは休み。BLT（もう 1 つの版）とエッグサラダは、まだ出していない
  menu_items: [
    { id: 'm1000000-0000-4000-8000-000000000001', shop_id: 's1000000-0000-4000-8000-000000000001', recipe_id: 'd1000000-0000-4000-8000-000000000005', name: 'BLT サンド', blurb: 'カリカリのベーコンと、たっぷりのレタス', price: 980, section: 'sandwich', allergens: ['wheat', 'egg'], photo: null, visible: true, sort: 0, created_by: USER_ID, created_at: ts(2), updated_at: ts(2) },
    { id: 'm1000000-0000-4000-8000-000000000002', shop_id: 's1000000-0000-4000-8000-000000000001', recipe_id: 'd1000000-0000-4000-8000-000000000003', name: 'LaRa ブレンド', blurb: '', price: 500, section: 'drink', allergens: [], photo: null, visible: true, sort: 0, created_by: USER_ID, created_at: ts(2), updated_at: ts(2) },
    { id: 'm1000000-0000-4000-8000-000000000003', shop_id: 's1000000-0000-4000-8000-000000000001', recipe_id: 'd1000000-0000-4000-8000-000000000006', name: '栗のカフェラテ', blurb: '', price: 650, section: 'drink', allergens: null, photo: null, visible: false, sort: 1, created_by: USER_ID, created_at: ts(2), updated_at: ts(2) },
  ],
  shop_members: [
    { shop_id: 's1000000-0000-4000-8000-000000000001', user_id: USER_ID, role: 'owner', display_name: '侑磨', created_at: ts(30), shops: { name: 'LaRa' } },
    { shop_id: 's1000000-0000-4000-8000-000000000001', user_id: 'u2000000-0000-4000-8000-000000000002', role: 'staff', display_name: '彩加', created_at: ts(20), shops: { name: 'LaRa' } },
  ],
  // ノートの「📍 お店」: 場所あり 2 軒・なし 1 軒
  places: [
    { ...base, id: 'f1000000-0000-4000-8000-000000000001', name: 'コーヒースタンド Y', url: 'https://maps.app.goo.gl/smokeY', maps_url: null, lat: 35.6702, lng: 139.7027, address: '東京都渋谷区神宮前1-2-3', area: '渋谷区', cuisine: 'カフェ', price_band: 2, rating: 5, revisit: true, note: '浅煎りのエチオピアが絶品', images: [], visited_on: iso(daysAgo(10)), created_at: ts(1), updated_at: ts(1) },
    { ...base, id: 'f1000000-0000-4000-8000-000000000002', name: 'トラットリア K', url: null, maps_url: null, lat: 35.3192, lng: 139.5467, address: '神奈川県鎌倉市小町1-1', area: '鎌倉市', cuisine: 'イタリアン', price_band: 4, rating: 4, revisit: true, note: '', images: [], visited_on: null, created_at: ts(2), updated_at: ts(2) },
    { ...base, id: 'f1000000-0000-4000-8000-000000000003', name: 'ベーカリー M', url: null, maps_url: null, lat: null, lng: null, address: '', area: '渋谷区', cuisine: 'ベーカリー', price_band: 1, rating: 4, revisit: false, note: '', images: [], visited_on: null, created_at: ts(5), updated_at: ts(5) },
  ],
  ai_preferences: [
    { ...base, id: 'h1000000-0000-4000-8000-000000000001', rule: '手書きのレシピノートの写真は、写っているレシピを 1 つずつすべてレシピの下書きにする', example: 'レシピが書いてあるので、1つずつ文字起こししてレシピとして保存して', source_job_id: null, active: true },
  ],
  // LaRa が話しておぼえたこと（新しい順）。やりかけは今日おぼえたばかりなので、LaRa のほうからはまだ聞かない
  lara_memories: [
    { ...base, id: 'i1000000-0000-4000-8000-000000000001', shop_id: SHOP_ID, kind: 'plan', text: '1 月に日向夏のタルトを試作する', created_at: ts(0), updated_at: ts(0) },
    { ...base, id: 'i1000000-0000-4000-8000-000000000002', shop_id: SHOP_ID, kind: 'person', text: '深煎りの苦いコーヒーが好き', created_at: ts(2), updated_at: ts(2) },
    { ...base, id: 'i1000000-0000-4000-8000-000000000003', user_id: 'u2000000-0000-4000-8000-000000000002', shop_id: SHOP_ID, kind: 'shop', text: '開店は 2027 年 3 月。子連れでも来やすいお店にする', created_at: ts(9), updated_at: ts(9) },
  ],
  lara_chat_usage: [{ cost_usd: 1.5 }, { cost_usd: '0.62' }],
  ai_insights: [
    { id: 'g1000000-0000-4000-8000-000000000001', user_id: USER_ID, week_start: iso(daysAgo(7)), model: 'claude-code', created_at: ts(0), insights: [
      { kind: 'praise', emoji: '👏', title: '6日記録できた', body: '先週は 6 日ぶんのメニューを記録してたよ。ちゃんと続いてるね。' },
      { kind: 'bias', emoji: '⚖️', title: 'アメリカンサンドが7割', body: '先週はアメリカンサンドが 14/20 だったよ。クロワッサン系は 2 品だけ。' },
      { kind: 'popular', emoji: '🥇', title: 'BLTが一番', body: 'BLTサンドは 6 日連続で出てたよ。定番として、つよいね。' },
      { kind: 'suggestion', emoji: '💡', title: '1品だけ入れ替え', body: '木曜だけクロワッサンサンドを 1 品足すと、かたよりがやわらぐかも。' },
    ] },
  ],
}

/** Planner（予定・ToDo のアプリ）の今日のまとめ。既定は予定も ToDo も無い日 */
const emptyAgenda = (date: string) => ({ date, today: iso(daysAgo(0)), events: [], tasks: [], url: 'https://planner-mu-lovat.vercel.app/' })

const BLANK_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
/** 気象庁の代わりに返す天気（宮崎）。予報は本物を写したもの（2026-12-19: くもり 夜 雨）、いまの空だけ差し替える */
// 気象庁の予報（宮崎）の見本。日付は「今日」に合わせてずらす（見本は 2026-12-19 のもの）
const JMA_FORECAST = readFileSync(new URL('../src/features/weather/fixtures/forecast-450000.json', import.meta.url), 'utf8')
  .replace(/2026-12-(\d{2})/g, (_, dd: string) => iso(daysAgo(19 - Number(dd))))
const JMA_NOW = {
  clear: { maxTemp: [16.8, 0], minTemp: [5.2, 0], precipitation24h: [0, 0], temp: [15.2, 0], wind: [2.1, 0], precipitation10m: [0, 0], precipitation1h: [0, 0], sun10m: [10, 0], sun1h: [1, 0], weather: [0, 0] },
  cloudy: { maxTemp: [15.1, 0], minTemp: [8.4, 0], precipitation24h: [0, 0], temp: [14.5, 0], wind: [2.4, 0], precipitation10m: [0, 0], precipitation1h: [0, 0], sun10m: [0, 0], sun1h: [0, 0], weather: [1, 0] },
  rain: { maxTemp: [13.4, 0], minTemp: [9.6, 0], precipitation24h: [12.5, 0], temp: [12.8, 0], wind: [3.6, 0], precipitation10m: [1, 0], precipitation1h: [5.5, 0], sun10m: [0, 0], sun1h: [0, 0], weather: [7, 0] },
}
type StubWeather = keyof typeof JMA_NOW
// キャラの id の一覧（src/characters/types.ts の CharacterId から。キャラの定義は画像を読み込むので、ここでは import しない）
const CHARACTER_IDS = [...(readFileSync(new URL('../src/characters/types.ts', import.meta.url), 'utf8').match(/export type CharacterId = ([^\n]+)/)?.[1] ?? '').matchAll(/'([\w-]+)'/g)].map((m) => m[1])
if (!CHARACTER_IDS.includes('luru')) throw new Error('smoke: could not read the character ids from src/characters/types.ts')

/** お店のカレンダー（shop_hours / shop_days）。missing: データベースの更新の前（表が無い）。writes = 届いた書きこみ */
interface ShopCal { missing?: boolean; hours: Record<string, unknown> | null; days: Record<string, unknown>[]; writes: { what: string; body: Record<string, unknown> | null }[] }
/** お店の LaRa の島（shop_play）。row が 'missing' なら、データベースの更新の前（表が無い）。reads / writes = 読んだ・書いた回数 */
interface ShopPlay { row: { data: Record<string, unknown>; rev: number } | null | 'missing'; reads?: number; writes: number }
/**
 * このスマホだけの島（サーバーの島とは合わせない）。開いたあとで、覚えた中身（localStorage の lara.shells など）を書きかえて読み直すテストは、これを渡す。
 * 渡さないと、書きかえる前の中身がもうサーバーにあって、読み直したあとに合わさる（きょうのおまけは、もうもらったことになる など）。どちらが先かは、そのときしだい
 */
const alone = (): ShopPlay => ({ row: 'missing', writes: 0 })

async function stubSupabase(page: Page, opts: { noKey?: boolean; noRpc?: boolean; agenda?: (date: string) => object; weather?: StubWeather; rpc?: Record<string, (args: unknown) => unknown>; freshGarden?: boolean; freshTerrace?: boolean; freshBouquets?: boolean; freshLook?: boolean; freshTaps?: boolean; freshQuiz?: boolean; freshAsk?: boolean; freshFish?: boolean; freshGacha?: boolean; freshShells?: boolean; freshFarm?: boolean; freshScope?: boolean; freshIsle?: boolean; freshHide?: boolean; freshSweets?: boolean; freshCastle?: boolean; freshStars?: boolean; freshTunes?: boolean; freshKites?: boolean; freshRolls?: boolean; freshLatte?: boolean; freshClothes?: boolean; freshSeasons?: boolean; shopPlay?: ShopPlay; shopCal?: ShopCal } = {}) {
  const s = session()
  // LaRa の島の記録（お店の人みんなで 1 行）。テストが渡さなければ、まだ何も無いところから
  const shopPlay: ShopPlay = opts.shopPlay ?? { row: null, writes: 0 }
  const shopCal: ShopCal = opts.shopCal ?? { hours: null, days: [], writes: [] }
  // お客さんのメニューは、直した分（並べ替えなど）を覚えておく（読み直したときに、もとに戻らないように）。テストごとに別の写し
  const menuItems = structuredClone(fixtures.menu_items) as { id: string }[]
  // 天気（気象庁）は外に取りに行かず、決まった空を返す（ふだんは晴れ）
  await page.route('https://www.jma.go.jp/bosai/**', (route) => {
    const p = new URL(route.request().url()).pathname
    const headers = { 'access-control-allow-origin': '*' }
    if (p.endsWith('/latest_time.txt')) return route.fulfill({ status: 200, contentType: 'text/plain', headers, body: `${iso(daysAgo(0))}T12:00:00+09:00` })
    if (p.includes('/amedas/data/point/')) return route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify({ [`${iso(daysAgo(0)).replace(/-/g, '')}120000`]: JMA_NOW[opts.weather ?? 'clear'] }) })
    if (p.includes('/forecast/data/forecast/')) return route.fulfill({ status: 200, contentType: 'application/json', headers, body: JMA_FORECAST })
    return route.fulfill({ status: 404, headers, body: '' })
  })
  await page.route('https://planner-mu-lovat.vercel.app/api/v1/agenda**', (route) => {
    const date = new URL(route.request().url()).searchParams.get('date') ?? ''
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization' }, body: JSON.stringify((opts.agenda ?? emptyAgenda)(date)) })
  })
  // お店の地図のタイル（国土地理院）は外に取りに行かず、空の画像を返す
  await page.route('https://cyberjapandata.gsi.go.jp/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: BLANK_PNG }))
  // 'lara.smoke.out': ログアウトしたあとに開きなおしても、ログインしたことにしない
  await page.addInitScript(([key, value]) => { if (!localStorage.getItem('lara.smoke.out')) localStorage.setItem(key, value) }, [`sb-${REF}-auth-token`, JSON.stringify(s)])
  // はじめての案内は見たことにしておく（案内そのもののテストでは消す）
  await page.addInitScript(() => { if (!sessionStorage.getItem('lara.smoke.keepOnboarding')) localStorage.setItem('lara.onboarded', '1') })
  // 友達（LuRu）は、テストが呼んだときだけ来る。ふだんは昼の 10〜20 時に 4 回に 1 回の抽選で遊びに来て、
  // 外にいる LaRa を呼び戻したり、先に話しはじめたりする（関係のないテストが、走る時刻しだいでたまに落ちる）
  await page.addInitScript((ids: string[]) => {
    if (localStorage.getItem('lara.visits')) return
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem('lara.visits', JSON.stringify({ date: day, rolled: Object.fromEntries(ids.map((id) => [id, false])), done: {} }))
  }, CHARACTER_IDS)
  // 花壇は、もう見たことにしておく（テストのデータの「記録した日」は 3 日 → その姿）。見たことが無いと、LaRa が花壇の話をしに立ち止まって、
  // 関係のないテストの歩く時間がずれる。花壇のテスト（freshGarden）では、覚えていないところから始める
  if (!opts.freshGarden) await page.addInitScript((seen: string) => { if (!localStorage.getItem('lara.home.gardenSeen')) localStorage.setItem('lara.home.gardenSeen', seen) }, JSON.stringify(shopGarden(3)))
  // テラスの家具も、もう見たことにしておく（届いた家具があると、LaRa が教えに立ち止まったり、外で案内したりする）。
  // テラスのテスト（freshTerrace）では、覚えていないところから始める
  if (!opts.freshTerrace) await page.addInitScript(() => localStorage.setItem('lara.home.terraceSeen', '5'))
  // 花束（花壇がいっぱいになったあと）も、もう見たことにしておく。そのテスト（freshBouquets）では、覚えていないところから
  if (!opts.freshBouquets) await page.addInitScript(() => localStorage.setItem('lara.home.bouquetSeen', '999'))
  // 指で見まわせることも、もう知っていることにしておく（知らないと、LaRa が手のあいたときに 1 回教えてくれて、ほかのテストのセリフとぶつかる）。
  // 見まわすテスト（freshLook）では、まだ知らないところから始める
  if (!opts.freshLook) await page.addInitScript(() => localStorage.setItem('lara.home.lookHint', '1'))
  // LaRa をタップすると話せること・外をタップするとおでかけすることも、もう知っていることにしておく（同じ理由）。そのテスト（freshTaps）では、まだ知らないところから
  if (!opts.freshTaps) await page.addInitScript(() => { localStorage.setItem('lara.home.talkHint', '1'); localStorage.setItem('lara.home.outHint', '1') })
  // LaRa のほうからさそうのは、今日はもう済んだことにしておく（ときどきのことなので、ほかのテストのセリフとぶつかる）。さそいのテスト（freshAsk）では、これから
  if (!opts.freshAsk) await page.addInitScript(() => {
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem('lara.home.ask', JSON.stringify({ day, n: 99, rest: 0, last: null }))
  })
  // LaRa が家族のことを聞くのも、今日はもう済んだことにしておく（同じ理由）。そのテスト（freshQuiz）では、これから
  if (!opts.freshQuiz) await page.addInitScript(() => {
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem('lara.talk.quiz', JSON.stringify({ day, a: {} }))
  })
  // 桟橋で釣りができることも、もう知っていることにしておく（同じ理由）。釣りのテスト（freshFish）では、まだ知らないところから始める
  if (!opts.freshFish) await page.addInitScript(() => localStorage.setItem('lara.home.fishHint', '1'))
  // お店の前のガチャのことも（テストのデータの「記録した日」は 3 日なので、いつもまわせる）。そのテスト（freshGacha）では、まだ知らないところから
  if (!opts.freshGacha) await page.addInitScript(() => localStorage.setItem('lara.home.gachaHint', '1'))
  // 貝がらのカタログのことも、もう知っていることにしておく（釣れると貝がらがたまって、LaRa が 1 回教えてくれる）。そのテスト（freshShells）では、まだ知らないところから
  if (!opts.freshShells) await page.addInitScript(() => localStorage.setItem('lara.home.shellHint', '1'))
  // はたけでやさいを育てられることも（同じ理由）
  if (!opts.freshFarm) await page.addInitScript(() => { if (!sessionStorage.getItem('smoke.farm')) { sessionStorage.setItem('smoke.farm', '1'); localStorage.setItem('lara.home.farmHint', '1') } })
  // 見はらし台のことも（同じ理由）
  if (!opts.freshScope) await page.addInitScript(() => localStorage.setItem('lara.home.scopeHint', '1'))
  // もうひとつの小島のことも（同じ理由）
  if (!opts.freshIsle) await page.addInitScript(() => localStorage.setItem('lara.home.isleHint', '1'))
  // かくれんぼのことも（同じ理由）
  if (!opts.freshHide) await page.addInitScript(() => localStorage.setItem('lara.home.hideHint', '1'))
  if (!opts.freshSweets) await page.addInitScript(() => localStorage.setItem('lara.home.sweetsHint', '1'))
  if (!opts.freshCastle) await page.addInitScript(() => localStorage.setItem('lara.home.castleHint', '1'))
  if (!opts.freshStars) await page.addInitScript(() => localStorage.setItem('lara.home.starsHint', '1'))
  if (!opts.freshTunes) await page.addInitScript(() => localStorage.setItem('lara.home.tunesHint', '1'))
  if (!opts.freshKites) await page.addInitScript(() => localStorage.setItem('lara.home.kitesHint', '1'))
  if (!opts.freshRolls) await page.addInitScript(() => localStorage.setItem('lara.home.rollsHint', '1'))
  if (!opts.freshLatte) await page.addInitScript(() => localStorage.setItem('lara.home.latteHint', '1'))
  if (!opts.freshClothes) await page.addInitScript(() => localStorage.setItem('lara.home.clothesHint', '1'))
  // 季節と行事は、今日（今夜）の分はもう教わったことにしておく（行事の日・特別な夜だと、LaRa が手のあいたときに 1 回教えてくれて、
  // おくりものの知らせも出る。関係のないテストが、走る日しだいでたまに落ちないように）。季節のテスト（freshSeasons）では、覚えていないところから
  if (!opts.freshSeasons) await page.addInitScript(() => {
    if (localStorage.getItem('lara.events')) return
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const d = new Date(), day = iso(d), night = iso(new Date(d.getTime() - (d.getHours() < 5 ? 86_400_000 : 0)))
    localStorage.setItem('lara.events', JSON.stringify({ said: { newyear: day, tanabata: day, tsukimi: day, halloween: day, christmas: day, drift: day, sky: night } }))
  })
  // 今日のたからものは拾ったことにしておく（家具のタップの邪魔をしないように。たからもののテストでは消す）
  await page.addInitScript(() => {
    if (sessionStorage.getItem('lara.smoke.keepTreasure') || localStorage.getItem('lara.album')) return
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem('lara.album', JSON.stringify({ pickedOn: day }))
  })
  await page.route(`https://${REF}.supabase.co/**`, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const p = url.pathname
    const headers = { 'access-control-expose-headers': 'content-range' }
    if (p.startsWith('/auth/v1/token')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(s) })
    if (p.startsWith('/auth/v1/user')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(s.user) })
    if (p.endsWith('/functions/v1/lara-chat')) {
      if (opts.noKey) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'NO_API_KEY', message: 'Claude API キーが未設定です' } }) })
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'さっぱりなら [[R2]] がおすすめ。ネタ帳の [[C1]] の見せ方も合いそう！', refs: { R2: { type: 'recipe', id: 'd1000000-0000-4000-8000-000000000005', title: 'BLT サンド（試作2）' }, C1: { type: 'clip', id: 'c1000000-0000-4000-8000-000000000001', title: 'クロックムッシュ ¥980' } },
        // 仕入れの話をしたら、返事のついでにおぼえる
        memory: JSON.stringify(req.postDataJSON()).includes('山田農園') ? [{ op: 'add', id: 'i1000000-0000-4000-8000-0000000000aa', kind: 'shop', text: '日向夏は山田農園から仕入れる' }] : [] }) })
    }
    // リンクのプレビュー: Google マップの短縮リンクは、たどった先と og:title を返す
    if (p.endsWith('/functions/v1/link-preview')) {
      const { url: target = '', geocode } = req.postDataJSON() as { url?: string; geocode?: string }
      // 住所から場所（国土地理院の住所検索のかわり）: 墨田区向島なら見つかる
      if (geocode !== undefined) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(geocode.includes('墨田区向島') ? { lat: 35.7155, lng: 139.8155, title: '東京都墨田区向島三丁目' } : {}) })
      // iPhone の共有リンクの行き先: 座標なし、?q= に「〒番号 住所 店名」
      if (target.includes('maps.app.goo.gl/iphone')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ final_url: 'https://maps.google.com/?q=%E3%80%92131-0033+%E6%9D%B1%E4%BA%AC%E9%83%BD%E5%A2%A8%E7%94%B0%E5%8C%BA%E5%90%91%E5%B3%B6%EF%BC%93%E4%B8%81%E7%9B%AE%EF%BC%92%EF%BC%96%E2%88%92%EF%BC%97+GRAB+and+GO+GOODIES+Sandwich+%26+Brunch&ftid=0x60188f48214baaf1:0x5b61a1e3bbc1de8&entry=gps&g_st=ic' }) })
      if (target.includes('maps.app.goo.gl')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ final_url: 'https://www.google.com/maps/place/%E3%83%91%E3%83%B3%E5%B1%8B+A/@35.66,139.70,17z/data=!3d35.6612!4d139.7012', title: 'パン屋 A · 〒150-0001 東京都渋谷区神宮前4-5-6' }) })
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ title: '' }) })
    }
    // 記録した日: 自分の分も、お店のみんなの分（shop_activity_days）も、同じ日を返す
    if (/\/rest\/v1\/rpc\/(shop_)?activity_days/.test(p)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(opts.rpc?.activity_days ? opts.rpc.activity_days(req.postDataJSON()) : [iso(daysAgo(2)), iso(daysAgo(1)), iso(daysAgo(0))]) })
    // DB 関数（RPC）: save_menu_log はその日の記録の id（無ければ新しい id）、それ以外は null
    const rpc = p.match(/\/rest\/v1\/rpc\/([a-z_]+)/)
    if (rpc) {
      if (opts.noRpc) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: `Could not find the function public.${rpc[1]}`, details: null, hint: null }) })
      const own = opts.rpc?.[rpc[1]]
      if (own) {
        // 行を返す関数（shop_*）は、表と同じく id で 1 件に絞れる
        const out = own(req.postDataJSON()), one = url.searchParams.get('id')
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Array.isArray(out) && one ? out.filter((r) => (r as { id: string }).id === one.slice(3)) : out) })
      }
      if (rpc[1] === 'save_menu_log') {
        const date = (req.postDataJSON() as { p_date: string }).p_date
        const log = (fixtures.menu_logs as { id: string; log_date: string }[]).find((l) => l.log_date === date)
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(log?.id ?? crypto.randomUUID()) })
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' })
    }
    // お店の LaRa の島（お店で 1 行）。rev が読んだときのままなら書ける
    if (p.endsWith('/rest/v1/shop_play')) {
      const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
      if (req.method() === 'GET') shopPlay.reads = (shopPlay.reads ?? 0) + 1
      if (shopPlay.row === 'missing') return json({ code: 'PGRST205', message: "Could not find the table 'public.shop_play' in the schema cache" }, 404)
      if (req.method() === 'GET') return json(shopPlay.row ? [shopPlay.row] : [])
      const { data } = req.postDataJSON() as { data: Record<string, unknown> }
      if (req.method() === 'POST') {
        if (shopPlay.row) return json({ code: '23505', message: 'duplicate key value violates unique constraint' }, 409)
        shopPlay.row = { data, rev: 1 }; shopPlay.writes++
        return route.fulfill({ status: 201, body: '' })
      }
      if (!shopPlay.row || url.searchParams.get('rev') !== `eq.${shopPlay.row.rev}`) return json([])
      shopPlay.row = { data, rev: shopPlay.row.rev + 1 }; shopPlay.writes++
      return json([{ rev: shopPlay.row.rev }])
    }
    // お店のカレンダー: いつもの時間（お店で 1 行）と、お休み・時間がちがう日・イベント
    const calTable = p.match(/\/rest\/v1\/shop_(hours|days)$/)?.[1]
    if (calTable) {
      const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
      if (shopCal.missing) return json({ code: 'PGRST205', message: `Could not find the table 'public.shop_${calTable}' in the schema cache` }, 404)
      if (req.method() === 'GET') return json(calTable === 'hours' ? (shopCal.hours ? [shopCal.hours] : []) : shopCal.days.filter((d) => `gte.${d.last_day}` >= (url.searchParams.get('last_day') ?? '')))
      const body = (req.method() === 'DELETE' ? null : req.postDataJSON()) as Record<string, unknown> | null
      const id = url.searchParams.get('id')?.replace('eq.', '')
      shopCal.writes.push({ what: `${req.method()} ${calTable}`, body })
      if (calTable === 'hours') shopCal.hours = { ...shopCal.hours, ...body, updated_at: new Date().toISOString() }
      else if (req.method() === 'DELETE') shopCal.days = shopCal.days.filter((d) => d.id !== id)
      else if (req.method() === 'PATCH') shopCal.days = shopCal.days.map((d) => (d.id === id ? { ...d, ...body } : d))
      else shopCal.days = [...shopCal.days, { id: crypto.randomUUID(), title: '', note: '', opens: null, closes: null, updated_at: new Date().toISOString(), ...body }]
      return route.fulfill({ status: req.method() === 'POST' ? 201 : 204, body: '' })
    }
    const m = p.match(/\/rest\/v1\/([a-z_]+)/)
    if (m) {
      const table = m[1]
      let rows = table === 'menu_items' ? menuItems : fixtures[table] ?? []
      const status = url.searchParams.get('status')
      if (status?.startsWith('eq.')) rows = rows.filter((r) => (r as { status?: string }).status === status.slice(3))
      const id = url.searchParams.get('id')
      if (id?.startsWith('eq.')) rows = rows.filter((r) => (r as { id: string }).id === id.slice(3))
      // お客さんのメニュー: お客さん（LaRa Club）の読み方（列を名指し）なら、データベースと同じく、見せている品の、見せる列だけ
      const cols = url.searchParams.get('select') ?? '*'
      if (table === 'menu_items' && !cols.includes('*')) {
        const keep = cols.split(',').map((c) => c.trim())
        rows = rows.filter((r) => (r as { visible: boolean }).visible).map((r) => Object.fromEntries(keep.map((k) => [k, (r as Record<string, unknown>)[k]])))
      }
      const logDate = url.searchParams.get('log_date')
      if (logDate?.startsWith('eq.')) rows = rows.filter((r) => (r as { log_date: string }).log_date === logDate.slice(3))
      // 日ごとの天気: day=eq. / gte. / lte.
      for (const f of url.searchParams.getAll('day')) {
        const [op, v] = [f.slice(0, f.indexOf('.')), f.slice(f.indexOf('.') + 1)]
        rows = rows.filter((r) => { const d = (r as { day: string }).day; return op === 'eq' ? d === v : op === 'gte' ? d >= v : op === 'lte' ? d <= v : true })
      }
      const head = req.method() === 'HEAD'
      if (req.method() === 'POST' || req.method() === 'PATCH') {
        const body = req.postDataJSON() as object
        if (table === 'menu_items' && req.method() === 'PATCH') for (const r of rows) Object.assign(r, body)
        return route.fulfill({ status: 201, contentType: 'application/json', headers, body: JSON.stringify(Array.isArray(body) ? body : { ...base, id: crypto.randomUUID(), ...body }) })
      }
      const single = (req.headers()['accept'] ?? '').includes('object')
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { ...headers, 'content-range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}` }, body: head ? '' : JSON.stringify(single ? rows[0] ?? null : rows) })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
  })
}

const routes = ['/', '/clips', '/clips/c1000000-0000-4000-8000-000000000001', '/add', '/recipes', '/shop-menu', '/shop-menu/public', '/recipes/d1000000-0000-4000-8000-000000000001', '/recipes/new', '/menu', `/menu/${iso(daysAgo(0))}`, '/menu/stats', '/inbox', '/settings', '/settings/calendar', '/settings/club', '/ask', '/recipes/d1000000-0000-4000-8000-000000000005/compare']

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

for (const r of routes) {
  test(`renders ${r}`, async ({ page }, info) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_CERT|net::ERR/.test(m.text())) errors.push(m.text()) })
    await stubSupabase(page)
    await page.goto(`#${r}`)
    await page.waitForTimeout(r === '/' ? 3500 : 1200)
    const isPhone = info.project.name === 'phone'
    if (isPhone) await expect(page.getByRole('navigation', { name: 'メイン' }).last()).toBeVisible()
    else await expect(page.getByRole('navigation', { name: 'メイン' }).first()).toBeVisible()
    const slug = r === '/' ? 'home' : r.replace(/\//g, '-').replace(/^-/, '').replace(/-[0-9a-f-]{36}$/, '-detail').replace(/-[0-9a-f-]{36}-compare$/, '-compare').replace(/-\d{4}-\d{2}-\d{2}$/, '-day')
    await page.screenshot({ path: `screenshots/${info.project.name}-${slug}.png`, fullPage: r !== '/' })
    expect(await mismatchedLabels(page), 'the name read aloud includes what is written on the button').toEqual([])
    expect(errors, errors.join('\n')).toEqual([])
  })
}

test('3D home: tapping each piece of furniture opens its card', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as { __lara?: { debugState(): { figure: boolean } } }).__lara?.debugState().figure, null, { timeout: 20_000 })
  // 住人が家具の前に立ってタップを受け止めないように、いったんお店から出てもらう
  await page.evaluate(() => (window as unknown as { __lara: { setResident(v: boolean): void } }).__lara.setResident(false))
  const cards: [string, string][] = [
    ['inbox', 'LaRa が読んだものが届く場所'], ['recipes', 'ジャンル別のレシピカード'], ['menu', '今日出したメニューの記録と、週・月のふりかえり'],
    ['clips', '気になったお店・SNS・ワインやビールのメモ'], ['add', 'ネタ・お店・今日の記録'],
  ]
  for (const [id, sub] of cards) {
    const pos = await page.evaluate((id) => (window as unknown as { __lara: { debugHotspotScreenPos(h: string): { x: number; y: number } | null } }).__lara.debugHotspotScreenPos(id), id)
    expect(pos, `${id} is on screen`).not.toBeNull()
    await page.mouse.click(pos!.x, pos!.y)
    await expect(page.getByText(sub), `${id} card`).toBeVisible()
  }
  await page.screenshot({ path: `screenshots/${info.project.name}-home-tap.png` })
})

test('3D home: LaRa keeps her daily schedule and never gets stuck', async ({ page }) => {
  type W = { __lara: {
    debugState(): { figure: boolean; state: string; life: string; forced: string | null; counts: { inbox: number } }
    debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugNext(): void; setCounts(c: { inbox: number }): void
  } }
  const state = () => page.evaluate(() => (window as unknown as W).__lara.debugState())
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
  // 夜 9 時半は照明は夜でも起きている（夜ふかし）、夜中の 1 時は寝ている
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(21.5))
  const late = await state()
  expect(late.life).toBe('late')
  expect(late.forced).not.toBe('sleep')
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(1))
  expect(await state()).toMatchObject({ life: 'sleep', forced: 'sleep', state: 'sleep' })
  // 昼: 郵便受けで知らせた後は郵便受けに縛られず次の行動を選べる。新しい未読が届くとまた郵便受けへ
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  expect((await state()).forced).toBeNull()
  await page.evaluate(() => (window as unknown as W).__lara.debugNext())
  expect((await state()).state).not.toBe('mailbox')
  const again = await page.evaluate(() => { const l = (window as unknown as W).__lara; l.setCounts({ inbox: l.debugState().counts.inbox + 1 }); return l.debugState() })
  expect(again).toMatchObject({ forced: 'mailbox', state: 'mailbox' })
})

test('3D home: drawn on the CPU (no GPU, like this test machine) it keeps to a pixel budget, so the shop stays quick', async ({ page }) => {
  type S = { figure: boolean; softwareGl: boolean; pixels: number }
  type W = { __lara: { debugState(): S; debugSharp(on?: boolean): void } }
  const state = () => page.evaluate(() => (window as unknown as W).__lara.debugState())
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
  // このテストは SwiftShader（CPU 描画）で走る。全画面の細かさで描くと 1 コマに 0.3 秒以上かかり、ほかの 3D のテストが時間切れになる
  const s = await state()
  expect(s.softwareGl, 'the test browser draws on the CPU').toBe(true)
  expect(s.pixels, 'drawn pixels').toBeLessThanOrEqual(220_000 * 1.02)
  expect(s.pixels, 'still fine enough to read').toBeGreaterThan(150_000)
  // 見せる画像を撮るとき用: 画面のままの細かさに戻せる
  await page.evaluate(() => (window as unknown as W).__lara.debugSharp())
  const box = (await page.locator('canvas').first().boundingBox())!
  const dpr = await page.evaluate(() => Math.min(window.devicePixelRatio, 1.75))
  expect((await state()).pixels).toBeGreaterThan(box.width * box.height * dpr * dpr * 0.95)
})

test('3D home: LaRa plays with the balance ball (bounce, belly, balance, roll)', async ({ page }, info) => {
  type S = { figure: boolean; state: string; arrived: boolean; resident: [number, number, number] | null; ballDecor: boolean | null }
  type W = { __lara: { debugState(): S; debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const state = () => page.evaluate(() => (window as unknown as W).__lara.debugState())
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
  // 昼にして、届いている郵便を先に見せておく（見ていないと郵便受けへ呼び戻される）
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  expect((await state()).ballDecor, 'the ball sits on the floor').toBe(true)
  for (const act of ['ballBounce', 'ballBelly', 'ballBalance', 'ballRoll']) {
    await page.evaluate((a) => (window as unknown as W).__lara.debugGoto(a), act)
    await page.waitForTimeout(1200)
    const s = await state()
    expect(s, act).toMatchObject({ state: act, arrived: true, ballDecor: false })
    // ボールの上に座る遊びは、ボールのてっぺん（2R − 0.14）の高さにいる。転がす遊びは床の上
    expect(s.resident![1], `${act}: height`).toBeCloseTo(act === 'ballRoll' ? 0 : 0.42, 2)
    await page.screenshot({ path: `screenshots/${info.project.name}-ball-${act}.png` })
  }
  // 遊び終わったら、ボールは床に戻る
  await page.evaluate(() => (window as unknown as W).__lara.debugGoto('counter'))
  expect((await state()).ballDecor).toBe(true)
  expect(errors, errors.join('\n')).toEqual([])
})

test('3D home: LaRa walks out the door into the garden, goes where you tap, and comes back', async ({ page }, info) => {
  test.setTimeout(180_000)
  type S = { figure: boolean; area: string; shell: number; resident: [number, number, number] | null; out: { dest: [number, number] | null; spot: string | null } }
  type W = { __lara: { debugState(): S; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugOutsideScreenPos(x: number, z: number): { x: number; y: number }; debugFreeGround(ok?: (x: number, y: number) => boolean, around?: [number, number]): { x: number; y: number; dest: [number, number] } | null; debugHotspotScreenPos(h: string): { x: number; y: number } | null } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const state = () => page.evaluate(() => (window as unknown as W).__lara.debugState())
  // いま見えていて、ボタンも重なっていない、空いた地面（本当の夜に走ると「夜空を見る」ボタンが増えて、下のボタンの並びがずれる）
  const freeGround = (around?: [number, number]) => page.evaluate((around) => (window as unknown as W).__lara.debugFreeGround((x, y) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', around ?? undefined), around ?? null)
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
  // 昼にして、届いている郵便を先に見せておく（見ていないと、外へ出てもすぐ郵便受けへ呼び戻される）
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  expect((await state()).shell, 'inside: the shop is open (no front wall, no roof)').toBe(0)
  await page.getByRole('button', { name: 'お店の外へ' }).press('Enter')
  // 玄関マットまで歩いて、そのままドアから庭へ。外へ出ると、お店に壁と屋根がかぶさる
  await page.waitForFunction(() => { const s = (window as unknown as W).__lara.debugState(); return s.area === 'outside' && s.shell === 1 }, null, { timeout: 45_000 })
  expect((await state()).resident![2], 'LaRa is in front of the shop').toBeGreaterThan(5.5)
  await expect(page.getByRole('button', { name: 'お店にもどる' })).toBeVisible()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `screenshots/${info.project.name}-outside.png` })
  // 地面をタップすると、そこへ歩いていく
  // （LaRa は外を気ままに歩き、カメラもついていく。決め打ちの場所は物陰に入ることがあるので、いま見えている空いた地面を選ぶ）
  const spot = await freeGround()
  expect(spot, 'some clear ground near LaRa is on screen').not.toBeNull()
  await page.mouse.click(spot!.x, spot!.y)
  await expect.poll(async () => { const d = (await state()).out.dest; return d ? Math.hypot(d[0] - spot!.dest[0], d[1] - spot!.dest[1]) : 99 }, { timeout: 5_000 }).toBeLessThan(0.6)
  await page.waitForTimeout(3000)
  await page.screenshot({ path: `screenshots/${info.project.name}-outside-walk.png` })
  // 外から見たお店のドアをタップすると、歩いて中へ戻る（壁と屋根が外れて、また中が見える）
  const door = await page.evaluate(() => (window as unknown as W).__lara.debugHotspotScreenPos('door'))
  if (door) await page.mouse.click(door.x, door.y)
  else await page.getByRole('button', { name: 'お店にもどる' }).click()
  await page.waitForFunction(() => { const s = (window as unknown as W).__lara.debugState(); return s.area === 'inside' && s.shell === 0 }, null, { timeout: 45_000 })
  await expect(page.getByRole('button', { name: 'お店にもどる' })).toHaveCount(0)
  // お店の中から庭をタップしても、LaRa がそこへ出かける
  await page.evaluate(() => (window as unknown as W).__lara.debugGoto('mailbox'))
  // （玄関の前の、花壇などの物ではない空いている地面。花壇そのものをタップすると、LaRa は花壇の話をする）
  const yard = await freeGround([1.0, 9.3])
  expect(yard, 'some of the yard is on screen and not under a button').not.toBeNull()
  await page.mouse.click(yard!.x, yard!.y)
  await expect.poll(async () => (await state()).area, { timeout: 5_000 }).toMatch(/going-out|outside/)
  await page.waitForFunction((aim) => { const s = (window as unknown as W).__lara.debugState(); return s.area === 'outside' && !!s.out.dest && Math.hypot(s.out.dest[0] - aim[0], s.out.dest[1] - aim[1]) < 0.6 }, yard!.dest, { timeout: 45_000 })
  // 外からお店（ドアでなくても、壁や屋根）をタップすると、お店へ帰る
  await page.waitForFunction(() => (window as unknown as W).__lara.debugState().shell === 1, null, { timeout: 30_000 })
  const shop = await page.evaluate(() => {
    const l = (window as unknown as W).__lara
    for (const [x, z] of [[0.6, 3], [0.6, 1], [-1.5, 3], [2, 1], [-1.5, 1]]) { const p = l.debugOutsideScreenPos(x, z); if (p.y > 180 && document.elementFromPoint(p.x, p.y)?.tagName === 'CANVAS') return p }
    return null
  })
  expect(shop, 'the shop is on screen').not.toBeNull()
  await page.mouse.click(shop!.x, shop!.y)
  await expect.poll(async () => (await state()).area, { timeout: 45_000 }).toBe('inside')
  expect(errors, errors.join('\n')).toEqual([])
})

test('garden: the flowerbed grows with the days you record — LaRa says how at first, shows what grew next time, and talks about it when tapped', async ({ page }, info) => {
  test.setTimeout(180_000)
  type G = { figure: boolean; garden: number[]; gardenGrew: number; gardenInView: boolean }
  type W = { __lara?: { debugState(): G; debugSetHour(h: number | null): void; debugHotspotScreenPos(h: string): { x: number; y: number } | null } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 花壇を植えた日からの「記録した日」の数。テストの中で増やす（連続記録の方の問い合わせは、いつもの 3 日のまま）
  let recorded = 0
  await stubSupabase(page, { freshGarden: true, rpc: { activity_days: (args) => ((args as { since: string }).since === GARDEN_PLANTED ? Array.from({ length: recorded }, (_, i) => iso(daysAgo(i))) : [iso(daysAgo(2)), iso(daysAgo(1)), iso(daysAgo(0))]) } })
  const ready = async () => {
    await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
    // 昼にする（GitHub の機械は UTC なので、日本の昼は「夜」。寝ていると LaRa は話さない）
    await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(12))
    await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  }
  const state = () => page.evaluate(() => (window as unknown as W).__lara!.debugState())
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' }).last()
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const oneOf = (key: string) => new RegExp(`^(${VOICE_LINES[key].flat().map(esc).join('|')})$`)

  // はじめて: 植えたばかりの花壇（右の列に、花がひとつ咲いていて、奥に芽）。スマホの画面でも花壇が見えている
  await page.goto('#/')
  await ready()
  expect((await state()).garden).toEqual(shopGarden(0))
  expect(shopGarden(0)).toEqual([3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  expect((await state()).gardenInView, 'the flowerbed is on screen').toBe(true)
  // あいさつのあとで、どうすると育つかを LaRa が教えてくれる（1 回だけ。見た姿は端末に覚える）
  await expect(bubble).toHaveText(oneOf('garden.intro'), { timeout: 40_000 })
  await expect(bubble).toHaveText(loose(/記録した日に、ひとつ(ずつ)?育つ/), { timeout: 15_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.home.gardenSeen'))).toBe(JSON.stringify(shopGarden(0)))
  await page.screenshot({ path: `screenshots/${info.project.name}-garden-intro.png` })

  // 2 日記録して、開き直す: 前に見た姿でまず出て、あいさつのあとに、ぽんと育つ（奥の野菜が育ちきって、となりの列に次の芽）
  // （端末に残した問い合わせの結果は 30 秒は新しい扱いなので、ここでは「日をあらためて開いた」ことにして捨てる。
  //   アプリの中で記録したときは、記録の保存が数え直しを呼ぶ）
  recorded = 2
  await page.addInitScript(() => localStorage.removeItem('lara.query-cache'))
  await page.reload()
  await ready()
  await expect.poll(async () => (await state()).gardenGrew, { timeout: 40_000 }).toBe(2)
  expect((await state()).garden).toEqual([3, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  await expect(bubble).toHaveText(oneOf('garden.grew.veg'), { timeout: 15_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.home.gardenSeen'))).toBe(JSON.stringify(shopGarden(2)))
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `screenshots/${info.project.name}-garden-grew.png` })

  // 花壇をタップ: 開くページは無い。LaRa が花壇のことをひとこと
  await expect(bubble).toHaveCount(0, { timeout: 15_000 })
  const at = await page.evaluate(() => (window as unknown as W).__lara!.debugHotspotScreenPos('garden'))
  expect(at, 'the flowerbed can be tapped').not.toBeNull()
  await page.mouse.click(at!.x, at!.y)
  // 花壇のこと（ときどき、季節の花のこと）
  await expect(bubble).toHaveText(new RegExp(`${oneOf('garden.tap.growing').source}|${oneOf(`season.tap.${seasonOf(iso(daysAgo(0)))}`).source}`))
  await expect(page.getByRole('button', { name: '開く →' })).toHaveCount(0)
  await expect(page).toHaveURL(/#\/$/)

  // もう一度開いても、同じ育ち方は言わない（育っていないので、そのままの姿）
  await page.reload()
  await ready()
  await page.waitForTimeout(9000)
  expect((await state()).gardenGrew).toBe(0)
  expect((await state()).garden).toEqual(shopGarden(2))
  expect(errors, errors.join('\n')).toEqual([])
})

// ---------- 指で見まわす（360°）----------
type LookWall = 'front' | 'right' | 'back' | 'left'
type LookS = {
  figure: boolean; area: string; shell: number; arrived: boolean; resident: [number, number, number] | null
  look: { yaw: number; home: number; pitch: number; zoom: number; zoomMax: number; pan: [number, number]; hold: [number, number] | null; to: boolean; turning: boolean; turned: boolean; back: boolean; panBack: boolean; lara: boolean | null; target: [number, number, number]; cam: [number, number, number] }
  walls: Record<LookWall, number>
}
type LookW = { __lara: { debugState(): LookS; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; goOutside(dest?: [number, number]): void; holdResident(sec: number): void; debugHotspotScreenPos(h: string): { x: number; y: number } | null } }
/**
 * 見まわすテストの道具: 3D の絵の上を、マウスでなぞる。step = 4 分の 1 周ぶんの幅（px）。
 * drag = ふつうになぞる（指 1 本と同じ: 見ている場所が動く）。turn = 右ボタンで引っぱる（回す・見下ろす角。「まわす」のボタンの上からなぞるのと同じ動き）
 */
async function lookTools(page: Page) {
  const box = (await page.locator('canvas').first().boundingBox())!
  const cx = box.x + box.width / 2, cy = box.y + box.height * 0.46
  const step = Math.min(900, Math.max(360, box.width)) / 2
  const state = () => page.evaluate(() => (window as unknown as LookW).__lara.debugState())
  const drag = async (dx: number, dy: number, button: 'left' | 'right' = 'left') => {
    await page.mouse.move(cx - dx / 2, cy - dy / 2)
    await page.mouse.down({ button })
    await page.mouse.move(cx + dx / 2, cy + dy / 2, { steps: 4 })
    await page.mouse.up({ button })
  }
  const turn = (dx: number, dy: number) => drag(dx, dy, 'right')
  /** いつもの向きから、どれだけ回っているか（−π〜π） */
  const turned = async () => { const l = (await state()).look; return wrapAngle(l.yaw - l.home) }
  return { box, cx, cy, step, state, drag, turn, turned }
}

/**
 * 3D の世界の物を、画面でタップする。LaRa もカメラも動いているので、場所を読むのとタップを、同じ瞬間にする
 * （場所を読んでから、あらためてマウスを動かすと、その間に歩いてきた LaRa をタップして、会話が始まることがある）
 */
async function tapHot(page: Page, id: string, message: string) {
  await expect.poll(() => page.evaluate((id) => {
    const at = (window as unknown as { __lara: { debugHotspotScreenPos(id: string): { x: number; y: number } | null } }).__lara.debugHotspotScreenPos(id)
    const el = at && document.elementFromPoint(at.x, at.y)
    if (!at || el?.tagName !== 'CANVAS') return false
    for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { clientX: at.x, clientY: at.y, pointerId: 1, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true }))
    return true
  }, id), { timeout: 60_000, message }).toBe(true)
}

test('look around: a finger moves the view, the まわす buttons and a twist turn it a full 360°, the walls on your side drop, tilt and zoom stop at their limits, and 向きを戻す brings the usual view back', async ({ page }, info) => {
  test.setTimeout(240_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // まだ見まわしたことがない人として始める
  await stubSupabase(page, { freshLook: true })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<LookW>).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as LookW).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  const { box, cx, cy, step, state, drag, turn, turned } = await lookTools(page)
  const back = page.getByRole('button', { name: '向きを戻す' })
  const left = page.getByRole('button', { name: '左へまわす' }), right = page.getByRole('button', { name: '右へまわす' })
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' }).last()
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const home = async () => {
    await back.click()
    await expect.poll(async () => (await state()).look.turned, { timeout: 8_000 }).toBe(false)
    await expect(back).toHaveCount(0)
    await expect.poll(async () => (await state()).look.back, { timeout: 8_000 }).toBe(false)
    const l = (await state()).look
    expect(l.zoom).toBeCloseTo(1, 3)
    expect(Math.hypot(...l.pan)).toBeLessThan(0.01)
    expect(l.hold).toBeNull()
    expect(Math.abs(wrapAngle(l.yaw - l.home))).toBeLessThan(0.001)
  }

  // いつもの向き: 手前と右の壁が外れている。「向きを戻す」は出ていない。見わたすボタン（まわす・ぜんたい）は、いつも出ている
  const s0 = await state()
  expect(s0.look.turned).toBe(false)
  expect(s0.walls, 'usual view: the front and right walls are down').toEqual({ front: 0, right: 0, back: 1, left: 1 })
  await expect(back).toHaveCount(0)
  for (const b of [left, right, page.getByRole('button', { name: 'ぜんたい' })]) {
    await expect(b).toBeVisible()
    const r = (await b.boundingBox())!
    expect(Math.min(r.width, r.height), 'big enough to press').toBeGreaterThanOrEqual(44)
  }
  // まだ動かしたことがない人には、LaRa が手のあいたときに 1 回だけ教える
  expect(await page.evaluate(() => localStorage.getItem('lara.home.lookHint'))).toBeNull()
  await expect(bubble).toHaveText(loose(new RegExp(`^(${VOICE_LINES['look.hint'].flat().map(esc).join('|')})$`)), { timeout: 60_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.home.lookHint'))).toBe('1')

  // 1 本の指でなぞる: 見ている場所が動く。向きは変わらない。つかんだ地面（まん中の床）が、指についてくる
  const spot = (at: [number, number, number]) => page.evaluate(([x, y, z]) => (window as unknown as { __lara: { debugScreenOf(x: number, y: number, z: number): { x: number; y: number } } }).__lara.debugScreenOf(x, y, z), at)
  const floor = s0.look.target, f0 = await spot([floor[0], 0, floor[2]])
  await drag(90, 50)
  const moved = (await state()).look, f1 = await spot([floor[0], 0, floor[2]])
  expect(Math.hypot(...moved.pan), 'a one-finger drag moves the view').toBeGreaterThan(0.5)
  expect(moved.hold, 'the place you moved to is kept').not.toBeNull()
  expect(Math.abs(wrapAngle(moved.yaw - moved.home)), 'moving does not turn').toBeLessThan(0.001)
  expect(Math.abs(f1.x - f0.x - 90), 'the ground follows the finger (x)').toBeLessThan(14)
  expect(Math.abs(f1.y - f0.y - 50), 'the ground follows the finger (y)').toBeLessThan(14)
  await expect(back).toBeVisible()
  await home()

  // 見下ろす角（右ボタンで上下に引っぱる。スマホは「まわす」のボタンの上からなぞる）。行きすぎない（地面の下・真上までは行かない）
  await turn(0, -box.height * 0.36)
  expect((await state()).look.pitch, 'dragging up stops at the lowest eye level').toBeCloseTo(LOOK.pitchMax, 3)
  await expect(back).toBeVisible()
  await turn(0, box.height * 0.36); await turn(0, box.height * 0.36)
  expect((await state()).look.pitch, 'dragging down stops before straight overhead').toBeCloseTo(LOOK.pitchMin, 3)

  // 寄る / 引く、ひねって回す: スマホは 2 本の指、パソコンはホイール。引くのは、島ぜんたいが入るところまで
  const far = (await state()).look.zoomMax
  expect(far, 'the farthest view holds the whole island').toBeGreaterThan(LOOK.zoomMax * 1.5)
  if (info.project.name === 'phone') {
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: [number, number][]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
    const pinch = async (from: number, to: number, shift: [number, number] = [0, 0]) => {
      await touch('touchStart', [[cx - from, cy], [cx + from, cy]])
      for (let i = 1; i <= 4; i++) { const h = from + ((to - from) * i) / 4, mx = (shift[0] * i) / 4, my = (shift[1] * i) / 4; await touch('touchMove', [[cx - h + mx, cy + my], [cx + h + mx, cy + my]]) }
      await touch('touchEnd', [])
    }
    /** 2 本の指を、まん中のまわりにひねる（a = 画面の上で時計回りに回す角） */
    const twist = async (a: number) => {
      const at = (k: number): [number, number][] => [[cx - 80 * Math.cos(k), cy - 80 * Math.sin(k)], [cx + 80 * Math.cos(k), cy + 80 * Math.sin(k)]]
      await touch('touchStart', at(0))
      for (let i = 1; i <= 6; i++) await touch('touchMove', at((a * i) / 6))
      await touch('touchEnd', [])
    }
    await pinch(30, 150)   // 指を広げる: 寄る
    expect((await state()).look.zoom, 'pinching out stops at the closest').toBeCloseTo(LOOK.zoomMin, 3)
    await pinch(160, 20); await pinch(160, 20)   // つまむ: 引く
    expect((await state()).look.zoom, 'pinching in stops at the farthest').toBeCloseTo(far, 3)
    await pinch(160, 80)   // 少し寄って、そこから
    const z = (await state()).look
    await pinch(60, 60, [70, 50])   // 2 本そろえて動かす: 見ている場所が動く（寄り具合と向きはそのまま）
    const l = (await state()).look
    expect(l.zoom).toBeCloseTo(z.zoom, 3)
    expect(Math.hypot(l.pan[0] - z.pan[0], l.pan[1] - z.pan[1]), 'two fingers moved together shift the view').toBeGreaterThan(0.5)
    expect(Math.abs(wrapAngle(l.yaw - z.yaw)), 'a pinch does not turn').toBeLessThan(0.001)
    // ひねる: 指の回った向きへ、世界が回る。つまむときの小さなぶれでは回らない
    await twist(0.1)
    expect(Math.abs(wrapAngle((await state()).look.yaw - l.yaw)), 'a tiny wobble does not turn').toBeLessThan(0.001)
    await twist(0.9)
    expect(wrapAngle((await state()).look.yaw - l.yaw), 'a clockwise twist turns the world clockwise').toBeCloseTo(0.9 - LOOK.twistStart, 2)
    await twist(-0.9)
    expect(wrapAngle((await state()).look.yaw - l.yaw), 'and back').toBeCloseTo(0, 2)
    // 2 本の指は、タップ（家具を開く・LaRa を呼ぶ）にはならない
    await expect(page.getByRole('button', { name: '開く →' })).toHaveCount(0)
  } else {
    await page.mouse.move(cx, cy)
    for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -300)
    await expect.poll(async () => (await state()).look.zoom, { message: 'the wheel stops at the closest' }).toBeCloseTo(LOOK.zoomMin, 3)
    for (let i = 0; i < 14; i++) await page.mouse.wheel(0, 300)
    await expect.poll(async () => (await state()).look.zoom, { message: 'the wheel stops at the farthest' }).toBeCloseTo(far, 3)
    for (let i = 0; i < 2; i++) await page.mouse.wheel(0, -300)
    const z = (await state()).look
    await turn(160, 0)   // 右ボタンで引っぱる: 回る（見ている場所は動かない）
    const l = (await state()).look
    expect(Math.abs(wrapAngle(l.yaw - z.yaw)), 'a right-button drag turns the view').toBeGreaterThan(0.3)
    expect(Math.hypot(l.pan[0] - z.pan[0], l.pan[1] - z.pan[1])).toBeLessThan(0.01)
  }
  await page.screenshot({ path: `screenshots/${info.project.name}-look-far.png` })

  // 「向きを戻す」: いつもの向き・角・距離・場所へ戻って、ボタンは消える
  await home()

  // 「まわす」のボタン: 押すたびに 8 分の 1 周。4 回で裏へ回ると、奥と左の壁が下がって、手前と右の壁が立つ（どこから見ても中が見える）
  await right.click()
  await expect.poll(turned, { timeout: 8_000, message: '右へまわす: an eighth of a turn, clockwise' }).toBeCloseTo(LOOK.turnStep, 2)
  await left.click()
  await expect.poll(turned, { timeout: 8_000, message: '左へまわす: back again' }).toBeCloseTo(0, 2)
  for (let i = 0; i < 4; i++) await left.click()
  await expect.poll(async () => Math.abs(await turned()), { timeout: 12_000, message: 'four presses reach the far side' }).toBeGreaterThan(Math.PI - 0.05)
  await expect.poll(async () => (await state()).walls, { timeout: 8_000, message: 'from behind: the back and left walls are down' }).toEqual({ front: 1, right: 1, back: 0, left: 0 })
  await expect(back).toBeVisible()
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-look-behind.png` })
  // 回したあとも、家具はタップで開ける
  const cards: [string, string][] = [['add', 'ネタ・お店・今日の記録'], ['recipes', 'ジャンル別のレシピカード'], ['inbox', 'LaRa が読んだものが届く場所']]
  let tapped = false
  for (const [id, sub] of cards) {
    const pos = await page.evaluate((id) => (window as unknown as LookW).__lara.debugHotspotScreenPos(id), id)
    if (!pos) continue
    await page.mouse.click(pos.x, pos.y)
    await expect(page.getByText(sub), `${id} card, from behind`).toBeVisible()
    await page.getByRole('button', { name: '閉じる' }).click()
    tapped = true
    break
  }
  expect(tapped, 'some furniture can be tapped from behind').toBe(true)
  // 下がっている壁にかかっているもの（ネタ帳のボード）は、押せない
  expect(await page.evaluate(() => (window as unknown as LookW).__lara.debugHotspotScreenPos('clips'))).toBeNull()

  // ボタンの上からなぞると、指についてぐるっと回る。同じ向きへ半周ぶん回しつづけると、1 周していつもの向きに戻る（360°）。壁も元どおりで、「向きを戻す」は消える
  const pad = (await left.boundingBox())!, px = pad.x + pad.width / 2, py = pad.y + pad.height / 2
  for (let i = 0; i < 2; i++) { await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.move(px - step, py, { steps: 5 }); await page.mouse.up() }
  expect(Math.abs(await turned()), 'two more quarter-turns come back around').toBeLessThan(0.1)
  await expect.poll(async () => (await state()).walls, { timeout: 8_000 }).toEqual({ front: 0, right: 0, back: 1, left: 1 })
  await expect(back).toHaveCount(0)
  expect(errors).toEqual([])
})

test('look around at night: 夜空を見る adds a row of buttons, and ぜんたい still keeps the whole island above them', async ({ page }) => {
  test.setTimeout(120_000)
  // 夜は、下のボタンに「夜空を見る」の段がふえて、「向きを戻す」がその上に出る。島は、その上に収まる
  // （時計を夜にする。短いテストなので、時計を止めてよい）
  await page.clock.setFixedTime(new Date(2026, 11, 30, 21, 0))
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<LookW>).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as LookW).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  const { box, state } = await lookTools(page)
  const sky = page.getByTestId('sky-start'), back = page.getByRole('button', { name: '向きを戻す' })
  const spot = (x: number, z: number) => page.evaluate(([x, z]) => (window as unknown as { __lara: { debugScreenOf(x: number, y: number, z: number): { x: number; y: number } } }).__lara.debugScreenOf(x, 0, z), [x, z])
  await expect(sky).toBeVisible()
  await page.getByRole('button', { name: 'ぜんたい' }).click()
  await expect(back).toBeVisible()
  const low = Math.min((await back.boundingBox())!.y, (await sky.boundingBox())!.y)
  const corners = [[ISLAND_BOX.x0, ISLAND_BOX.z0], [ISLAND_BOX.x1, ISLAND_BOX.z0], [ISLAND_BOX.x0, ISLAND_BOX.z1], [ISLAND_BOX.x1, ISLAND_BOX.z1]]
  await expect.poll(async () => Math.max(...(await Promise.all(corners.map(([x, z]) => spot(x, z)))).map((p) => p.y)), { timeout: 20_000, message: 'the island settles above 向きを戻す and 夜空を見る' }).toBeLessThan(low)
  await expect.poll(async () => { const l = (await state()).look; return l.to || l.zoom < l.zoomMax - 0.01 }, { timeout: 20_000, message: 'the view has settled at the whole island' }).toBe(false)
  for (const [x, z] of corners) {
    const p = await spot(x, z)
    expect(p.x, `corner ${x},${z} is on screen (x)`).toBeGreaterThan(box.x); expect(p.x).toBeLessThan(box.x + box.width)
    expect(p.y, `corner ${x},${z} is on screen (y)`).toBeGreaterThan(box.y); expect(p.y, `corner ${x},${z} is above the bottom buttons`).toBeLessThan(low)
  }
  // 「向きを戻す」で、いつもの眺めへ
  await back.click()
  await expect(back).toHaveCount(0, { timeout: 20_000 })
})

test('look around: ぜんたい shows the whole island, a place you moved to stays while LaRa walks, and the view comes back to her when she is out of sight', async ({ page }, info) => {
  test.setTimeout(240_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<LookW>).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as LookW).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  const { box, state, drag } = await lookTools(page)
  const back = page.getByRole('button', { name: '向きを戻す' }), all = page.getByRole('button', { name: 'ぜんたい' })
  const spot = (x: number, z: number) => page.evaluate(([x, z]) => (window as unknown as { __lara: { debugScreenOf(x: number, y: number, z: number): { x: number; y: number } } }).__lara.debugScreenOf(x, 0, z), [x, z])

  // 「ぜんたい」: 島ぜんたいが入るところまで引いて、真上に近い角から見下ろす（地図のように）
  await all.click()
  await expect.poll(async () => { const l = (await state()).look; return l.to || l.zoom < l.zoomMax - 0.01 }, { timeout: 20_000, message: 'the view pulls back to the whole island' }).toBe(false)
  await expect.poll(async () => (await state()).look.pitch, { timeout: 20_000, message: 'looking down from high above' }).toBeLessThan(LOOK.pitchAll + 0.02)
  await expect(back).toBeVisible()
  // 島の 4 すみ（西の小島・東の原っぱ・奥の木立・桟橋の先）が、どれも画面の中。上の見出しと下のボタンにも隠れない。
  // 下のボタンの段は、時間で変わる（夜は「夜空を見る」）。「向きを戻す」が出て段がふえたら、島はその上に収まり直す
  const top = (await page.getByRole('button', { name: /今日の予定と ToDo/ }).first().boundingBox())!, low = (await back.boundingBox())!
  const corners = [[ISLAND_BOX.x0, ISLAND_BOX.z0], [ISLAND_BOX.x1, ISLAND_BOX.z0], [ISLAND_BOX.x0, ISLAND_BOX.z1], [ISLAND_BOX.x1, ISLAND_BOX.z1]]
  await expect.poll(async () => Math.max(...(await Promise.all(corners.map(([x, z]) => spot(x, z)))).map((p) => p.y)), { timeout: 20_000, message: 'the island settles above the bottom buttons' }).toBeLessThan(low.y)
  await expect.poll(async () => (await state()).look.to, { timeout: 20_000, message: 'the view has settled' }).toBe(false)
  for (const [x, z] of corners) {
    const p = await spot(x, z)
    expect(p.x, `corner ${x},${z} is on screen (x)`).toBeGreaterThan(box.x); expect(p.x).toBeLessThan(box.x + box.width)
    expect(p.y, `corner ${x},${z} is below the top bar`).toBeGreaterThan(top.y + top.height); expect(p.y, `corner ${x},${z} is above the bottom buttons`).toBeLessThan(low.y)
  }
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-look-all.png` })
  // 遠くからでも、なぞれば動く。押せば戻る
  await drag(60, 0)
  expect((await state()).look.hold, 'the far view can be moved too').not.toBeNull()
  await back.click()
  await expect.poll(async () => { const l = (await state()).look; return l.turned || l.back }, { timeout: 12_000 }).toBe(false)
  expect((await state()).look.zoom).toBeCloseTo(1, 3)

  // 外へ出てもらう。カメラは LaRa についていく
  await page.evaluate(() => (window as unknown as LookW).__lara.goOutside([3.0, 7.4]))
  await page.waitForFunction(() => { const s = (window as unknown as LookW).__lara.debugState(); return s.area === 'outside' && s.shell === 1 && s.arrived }, null, { timeout: 60_000 })
  await page.evaluate(() => (window as unknown as LookW).__lara.holdResident(120))
  await expect.poll(async () => (await state()).look.lara, { timeout: 10_000 }).toBe(true)
  // 東の原っぱのほうへ、何度かなぞって動かす: LaRa は画面の外へ。そこを見たまま（すぐには戻らない）
  for (let i = 0; i < 4; i++) await drag(-Math.min(260, box.width * 0.7), 0)
  const away = (await state()).look
  expect(away.hold).not.toBeNull()
  expect(away.lara, 'LaRa is out of sight now').toBe(false)
  await page.waitForTimeout(1500)
  const kept = (await state()).look
  expect(kept.hold).toEqual(away.hold)
  expect(Math.hypot(kept.target[0] - away.hold![0], kept.target[2] - away.hold![1]), 'the camera stays where you moved it').toBeLessThan(1.5)
  await page.screenshot({ path: `screenshots/${info.project.name}-look-moved.png` })
  // さわらずにいると、LaRa のところへ戻る（置いてきぼりにしない）。「向きを戻す」も消える
  await expect.poll(async () => (await state()).look.hold, { timeout: (LOOK.idleBack + 15) * 1000, message: 'left alone, the view lets go of the place' }).toBeNull()
  await expect.poll(async () => (await state()).look.lara, { timeout: 20_000, message: 'and comes back to LaRa' }).toBe(true)
  await expect(back).toHaveCount(0, { timeout: 15_000 })

  // キーボード: 見ている場所を動かすボタンは、キーで選んだときだけ見える（指では、なぞる）
  const east = page.getByRole('button', { name: '右へうごかす' })
  const p0 = (await state()).look.pan
  await east.focus(); await page.keyboard.press('Enter')
  const p1 = (await state()).look
  expect(Math.hypot(p1.pan[0] - p0[0], p1.pan[1] - p0[1]), 'the key button moves the view').toBeGreaterThan(0.5)
  expect(errors).toEqual([])
})

test('look around outside: going behind the shop takes its roof and walls off so LaRa stays in view, and they come back when you return', async ({ page }, info) => {
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshLook: true })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<LookW>).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as LookW).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  const { step, state, drag, turn, turned } = await lookTools(page)
  const back = page.getByRole('button', { name: '向きを戻す' })
  // 自分で動かせた人には、LaRa はもう教えない（その場で「知っている」と覚える）
  expect(await page.evaluate(() => localStorage.getItem('lara.home.lookHint'))).toBeNull()
  await drag(-step / 2, 0)
  expect(await page.evaluate(() => localStorage.getItem('lara.home.lookHint'))).toBe('1')
  await back.click()
  await expect.poll(async () => { const l = (await state()).look; return l.turned || l.back }, { timeout: 8_000 }).toBe(false)

  // ドアのすぐ前へ出てもらう（着いたら、しばらくそこにいてもらう）。外では、お店に壁と屋根がかぶさっている
  await page.evaluate(() => (window as unknown as LookW).__lara.goOutside([3.0, 7.4]))
  await page.waitForFunction(() => { const s = (window as unknown as LookW).__lara.debugState(); return s.area === 'outside' && s.shell === 1 && s.arrived }, null, { timeout: 60_000 })
  await page.evaluate(() => (window as unknown as LookW).__lara.holdResident(120))
  const hidden = async () => { const s = await state(), [x, y, z] = s.look.cam, [px, , pz] = s.resident!; return shopHides({ x, y, z }, { x: px, y: 0.95, z: pz }) }
  expect(await hidden(), 'usual view: the shop is not in the way').toBe(false)
  expect((await state()).walls).toEqual({ front: 1, right: 1, back: 1, left: 1 })

  // 裏へ回る: お店が LaRa の手前に来るので、屋根と、さえぎっている壁が外れる（LaRa を見失わない）
  for (let i = 0; i < 2; i++) await turn(-step, 0)
  expect(Math.abs(await turned())).toBeGreaterThan(Math.PI - 0.2)
  expect(await hidden(), 'from behind, the closed shop would hide LaRa').toBe(true)
  await expect.poll(async () => (await state()).shell, { timeout: 8_000, message: 'the roof comes off' }).toBe(0)
  await expect.poll(async () => (await state()).walls.front, { timeout: 8_000, message: 'the wall in the way goes down' }).toBe(0)
  await expect(page.getByRole('button', { name: 'お店にもどる' })).toBeVisible()
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-look-outside-behind.png` })

  // 「向きを戻す」: いつもの向きに戻ると、壁と屋根もかぶさり直す
  await back.click()
  await expect.poll(async () => { const l = (await state()).look; return l.turned || l.back }, { timeout: 8_000 }).toBe(false)
  await expect.poll(async () => (await state()).shell, { timeout: 10_000, message: 'the roof comes back' }).toBe(1)
  await expect.poll(async () => (await state()).walls, { timeout: 8_000 }).toEqual({ front: 1, right: 1, back: 1, left: 1 })
  await expect(back).toHaveCount(0)
  expect(errors).toEqual([])
})

test('seasons: the flowerbed is replanted with the season — LaRa notices once, and nothing that has grown is lost', async ({ page }) => {
  test.setTimeout(120_000)
  type W = { __lara?: { debugState(): { figure: boolean; petals: boolean }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }
  await stubSupabase(page)
  const day = iso(daysAgo(0)), season = seasonOf(day), look = treeLookOf(day)
  // 前に開いたのは、ちがう季節（桜や紅葉のころなら、その話はもう聞いた）。花壇は、ぜんぶ咲いている
  await page.addInitScript(({ was, tree }) => {
    if (localStorage.getItem('lara.home.season')) return
    localStorage.setItem('lara.home.season', `${was}:${tree}`)
    localStorage.setItem('lara.home.gardenSeen', JSON.stringify(Array(12).fill(3)))
  }, { was: season === 'summer' ? 'spring' : 'summer', tree: look === 'blossom' || look === 'red' ? look : '' })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as W).__lara!; l.debugSetHour(14); l.debugGoto('mailbox') })
  const said = VOICE_LINES[`season.${season}`].map((l) => l.join(''))
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' })
  await expect.poll(async () => { const t = (await bubble.allTextContents()).map(plain).join(''); return said.some((l) => t.includes(l) || l.includes(t) && t.length > 6) }, { timeout: 80_000 }).toBe(true)
  // 1 回だけ。覚えておく
  expect(await page.evaluate(() => localStorage.getItem('lara.home.season'))).toMatch(new RegExp(`^${season}:`))
  // 花びらが舞うのは、桜と紅葉のころだけ
  expect(await page.evaluate(() => (window as unknown as W).__lara!.debugState().petals)).toBe(look === 'blossom' || look === 'red')
})

test('yard: things bought from the catalog go on the meadow, tapped cells place, turn and move them, LaRa walks round them and comes to sit on the bench, and it all stays after a reload', async ({ page }, info) => {
  test.setTimeout(360_000)
  type S = { figure: boolean; area: string; arrived: boolean; resident: [number, number, number] | null; yard: { n: number; put: string[]; edit: boolean; visiting: string | null } }
  type W = { __lara: { debugState(): S; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: 'inside' | 'outside'): void; debugOutWalk(x: number, z: number): void; debugVisitYard(): boolean; debugYardScreenPos(c: number, r: number): { x: number; y: number }; debugHotspotScreenPos(h: string): { x: number; y: number } | null } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { shopPlay: alone() })
  await page.goto('#/')
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  }
  await ready()
  // ベンチとテントは前に手に入れてある。貝がらは 300 こ。覚えた中身に、持っていない品や知らない品がまじっていても、こわれない
  await page.evaluate(() => {
    localStorage.setItem('lara.shells', JSON.stringify({ n: 290, owned: { 'yard-bench': '2027-01-05', 'yard-tent': '2027-01-06', 'yard-fence': '2027-01-07' }, off: [], float: null, day: null, find: false, visit: false, bait: false, seen: true }))
    localStorage.setItem('lara.yard', JSON.stringify({ put: { '2,3': ['yard-bench', 0], '6,3': ['yard-kakashi', 0], '0,0': ['nope', 0] } }))
    localStorage.removeItem('lara.home.yardHint')
  })
  await page.reload()
  await ready()
  const yard = () => page.evaluate(() => (window as unknown as W).__lara.debugState().yard)
  const state = () => page.evaluate(() => (window as unknown as W).__lara.debugState())
  await expect.poll(yard).toMatchObject({ n: 1, put: ['yard-bench@2,3,0'], edit: false })

  // カタログの 3 つめの棚: 今日の 4 つ。買うと、原っぱの空いているところに 1 つ置かれる
  const day = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })
  const shelf = dailyYardCatalog(day), buyIt = shelf.find((i) => !['yard-bench', 'yard-tent', 'yard-fence'].includes(i.id))!
  await page.getByTestId('shell-chip').click()
  const catalog = page.getByRole('dialog', { name: 'カタログ' })
  await expect(page.getByTestId('catalog-yard').locator('button[data-item]')).toHaveCount(4)
  await expect(page.getByTestId('catalog-yard-mine').locator('li[data-item="yard-bench"]')).toContainText('1 こ置いてあるよ（4 こまで）')
  await catalog.locator(`[data-testid="catalog-yard"] button[data-item="${buyIt.id}"]`).click()
  await page.getByRole('button', { name: `${buyIt.price} こで、これにする` }).click()
  await expect(catalog).toHaveCount(0)
  await expect(page.getByText(`${buyIt.name}を、原っぱに置いたよ`)).toBeVisible()
  await expect.poll(async () => (await yard()).n).toBe(2)
  expect(await page.evaluate(() => localStorage.getItem('lara.home.yardHint')), 'LaRa told about the sign').toBe('1')
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `screenshots/${info.project.name}-yard-bought.png` })
  await expect.poll(async () => (await yard()).put.some((p) => p.startsWith(buyIt.id))).toBe(true)

  // 「もちもの」から、物を置く画面へ。カメラが原っぱへ行って、マス目が出る
  await page.waitForTimeout(3500)
  await page.getByTestId('shell-chip').click()
  await catalog.getByRole('button', { name: '原っぱに物を置く' }).click()
  const panel = page.getByTestId('yard-panel'), hint = page.getByTestId('yard-hint'), tray = page.getByTestId('yard-tray')
  await expect(panel).toBeVisible()
  await expect.poll(async () => (await yard()).edit).toBe(true)
  const at = (c: number, r: number) => page.evaluate(([x, y]) => (window as unknown as W).__lara.debugYardScreenPos(x, y), [c, r] as const)
  // カメラが着くまで待つ: 四すみのマスが、どれもパネルより上に見えていて、何コマか描いても動かない
  // （時間だけで見ると、コマの遅い機械では、動きだす前の「止まっている」を「着いた」と数えてしまう）
  const box = (await panel.boundingBox())!, view = page.viewportSize()!, CORNERS = [[0, 0], [9, 0], [0, 13], [9, 13]] as const
  const frames = () => page.evaluate(() => new Promise<void>((done) => { let n = 4; const next = () => { if (--n) requestAnimationFrame(next); else done() }; requestAnimationFrame(next) }))
  const arrived = async () => {
    const a = await Promise.all(CORNERS.map(([c, r]) => at(c, r)))
    await frames(); await page.waitForTimeout(300)
    const b = await Promise.all(CORNERS.map(([c, r]) => at(c, r)))
    const out = b.flatMap((p, i) => (p.x > 0 && p.x < view.width && p.y > 40 && p.y < box.y ? [] : [`${CORNERS[i].join(',')} is out of view`]))
    return out.length ? out.join(' / ') : b.some((p, i) => Math.hypot(p.x - a[i].x, p.y - a[i].y) > 1.5) ? 'still moving' : 'arrived'
  }
  await expect.poll(arrived, { timeout: 60_000 }).toBe('arrived')
  const tap = async (c: number, r: number) => { const p = await at(c, r); await page.mouse.click(p.x, p.y) }
  // 何もえらんでいないとき・もう物があるとき・入らないとき
  await tap(8, 12)
  await expect(hint).toHaveText('下の棚から、置くものをえらんでね')
  // さくを 3 つ続けて置く
  await tray.locator('button[data-item="yard-fence"]').click()
  for (const c of [4, 5, 6]) await tap(c, 11)
  await expect.poll(async () => (await yard()).put.filter((p) => p.startsWith('yard-fence'))).toEqual(['yard-fence@4,11,0', 'yard-fence@5,11,0', 'yard-fence@6,11,0'])
  await expect(tray.locator('button[data-item="yard-fence"]')).toHaveAttribute('data-left', '37')
  // テントは 2 × 2。1 つしか置けないので、置いたら棚で押せなくなる
  await tray.locator('button[data-item="yard-tent"]').scrollIntoViewIfNeeded()
  await tray.locator('button[data-item="yard-tent"]').click()
  await tap(8, 8)
  await expect.poll(async () => (await yard()).put).toContain('yard-tent@8,8,0')
  await expect(tray.locator('button[data-item="yard-tent"]')).toBeDisabled()
  await page.waitForTimeout(900)
  await page.screenshot({ path: `screenshots/${info.project.name}-yard-edit.png` })
  // 置いてある物を押す → まわす → ほかのマスへ動かす
  await tap(2, 3)
  await expect(panel).toHaveAttribute('data-piece', 'yard-bench')
  await panel.getByRole('button', { name: 'まわす' }).click()
  await expect.poll(async () => (await yard()).put).toContain('yard-bench@2,3,1')
  for (let i = 0; i < 3; i++) await panel.getByRole('button', { name: 'まわす' }).click()
  await tap(3, 8)
  await expect.poll(async () => (await yard()).put).toContain('yard-bench@3,8,0')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-yard-piece.png` })
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)

  // LaRa: 外へ出て、ベンチに座りに来る。座っている間に、ベンチをしまっても、ちゃんと立つ
  await page.evaluate(() => (window as unknown as W).__lara.debugArea('outside'))
  await expect.poll(async () => (await state()).area).toBe('outside')
  await expect(page.getByRole('button', { name: '原っぱに物を置く' })).toBeVisible()
  await expect.poll(async () => {
    const s = await state()
    if (s.yard.visiting !== 'yard-bench@3,8,0') await page.evaluate(() => (window as unknown as W).__lara.debugVisitYard())
    return s.yard.visiting
  }, { timeout: 60_000 }).toBe('yard-bench@3,8,0')
  const [bx, bz] = yardAt(3, 8)
  await expect.poll(async () => { const p = (await state()).resident!; return Math.hypot(p[0] - bx, p[2] - bz) }, { timeout: 90_000, message: 'LaRa sits on the bench' }).toBeLessThan(0.15)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `screenshots/${info.project.name}-yard-bench.png` })
  await page.getByRole('button', { name: '原っぱに物を置く' }).click()
  await expect.poll(arrived, { timeout: 60_000 }).toBe('arrived')
  await tap(3, 8)
  await panel.getByRole('button', { name: 'しまう' }).click()
  await expect.poll(async () => (await yard()).put.some((p) => p.startsWith('yard-bench'))).toBe(false)
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect.poll(async () => (await state()).resident![1], { timeout: 20_000, message: 'she stands on the grass again' }).toBeLessThan(0.05)

  // 開き直しても、そのまま
  const kept = (await yard()).put
  await page.reload()
  await ready()
  await expect.poll(async () => (await yard()).put).toEqual(kept)
  expect(errors).toEqual([])
})

test('farm: the field between the terrace and the park — tapping it brings the camera, tapping soil sows the chosen seed, a growing bed waits, a ready one is picked for shells and the book, more beds open, and it all stays after a reload', async ({ page }, info) => {
  test.setTimeout(300_000)
  type F = { on: boolean; size: number; beds: (string | null)[]; watching: boolean }
  type W = { __lara: { debugState(): { figure: boolean; area: string; farm: F }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: 'inside' | 'outside'): void; debugOutGoto(a: string, stay?: number): void; debugHotspotScreenPos(id: string): { x: number; y: number } | null; debugFarmScreenPos(bed: number): { x: number; y: number } } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { shopPlay: alone() })
  await page.goto('#/')
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  }
  await ready()
  // にんじんは 3 日前（とれる）、ピーマンは昨日（あと 1 日）。にんじんは、もう 7 本とれている（次の 1 本で、うねがふえる）。知らない野菜がまじっていても、こわれない
  const ago = (n: number) => page.evaluate((k) => { const d = new Date(); d.setDate(d.getDate() - k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }, n)
  const today = await ago(0), old = await ago(3), yesterday = await ago(1)
  await page.evaluate((book) => { localStorage.setItem('lara.farm', JSON.stringify(book)); localStorage.removeItem('lara.home.farmHint') },
    { beds: { 0: ['ninjin', old], 1: ['piman', yesterday], 2: ['mango', old] }, got: { ninjin: { n: 7, first: '2026-05-01' } }, odd: { ninjin: '2026-05-01' } })
  await page.reload()
  await ready()
  const farm = () => page.evaluate(() => (window as unknown as W).__lara.debugState().farm)
  const kept = () => page.evaluate(() => ({ farm: JSON.parse(localStorage.getItem('lara.farm') ?? '{}') as { beds: Record<string, string[]>; got: Record<string, { n: number }> }, shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 }))
  await expect.poll(farm).toMatchObject({ on: false, size: 4, beds: ['ninjin:3', 'piman:2', null, null] })

  // 外へ出て、畑をタップすると、畑の画面へ
  await page.evaluate(() => (window as unknown as W).__lara.debugArea('outside'))
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__lara.debugState().area)).toBe('outside')
  await page.evaluate(() => (window as unknown as W).__lara.debugOutGoto('farm', 60))
  await tapHot(page, 'farm', 'the field comes into view')
  const panel = page.getByTestId('farm-panel'), got = page.getByTestId('farm-got')
  await expect(panel).toBeVisible()
  await expect(panel).toContainText('できたやさいが、あるよ')
  await expect.poll(farm).toMatchObject({ on: true })
  expect(await page.evaluate(() => localStorage.getItem('lara.home.farmHint')), 'no need to be told any more').toBe('1')
  // カメラが着くまで待つ: 四すみのうねが、どれもパネルより上に見えていて、何コマか描いても動かない
  const box = (await panel.boundingBox())!, view = page.viewportSize()!
  const bed = (i: number) => page.evaluate((n) => (window as unknown as W).__lara.debugFarmScreenPos(n), i)
  const frames = () => page.evaluate(() => new Promise<void>((done) => { let n = 4; const next = () => { if (--n) requestAnimationFrame(next); else done() }; requestAnimationFrame(next) }))
  const arrived = async () => {
    const a = await Promise.all([0, 3, 4, 7].map(bed))
    await frames(); await page.waitForTimeout(300)
    const b = await Promise.all([0, 3, 4, 7].map(bed))
    const out = b.filter((p) => !(p.x > 0 && p.x < view.width && p.y > 40 && p.y < box.y))
    return out.length ? `out of view: ${JSON.stringify(out)}` : b.some((p, i) => Math.hypot(p.x - a[i].x, p.y - a[i].y) > 1.5) ? 'still moving' : 'arrived'
  }
  await expect.poll(arrived, { timeout: 60_000 }).toBe('arrived')
  const tap = async (i: number) => { const p = await bed(i); await page.mouse.click(p.x, p.y) }

  // 土: えらんだたねをまく。そだっているところ: あと何日か言うだけ（早くはならない）
  await page.getByTestId('farm-seeds').locator('button[data-crop="kyuri"]').click()
  await expect(panel).toHaveAttribute('data-seed', 'kyuri')
  await tap(3)
  await expect(panel).toHaveAttribute('data-note', 'sown')
  await expect(panel).toContainText('きゅうりのたねを、まいたよ')
  await expect.poll(async () => (await farm()).beds).toEqual(['ninjin:3', 'piman:2', null, 'kyuri:1'])
  await tap(1)
  await expect(panel).toHaveAttribute('data-note', 'wait')
  await expect.poll(async () => (await farm()).beds[1]).toBe('piman:2')
  expect((await kept()).farm.beds).toMatchObject({ 1: ['piman', yesterday], 3: ['kyuri', today] })
  await expect.poll(async () => (await farm()).watching, { timeout: 90_000, message: 'LaRa comes to the field' }).toBe(true)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-farm.png` })

  // できたのをとる: 貝がら・図鑑・ふえたうね。とったあとの土には、また何かまける
  const was = await kept(), odd = isOdd('shop', 0, 'ninjin', old), shells = cropShells(cropById('ninjin')!, false, odd)
  await tap(0)
  await expect(got).toHaveAttribute('data-crop', 'ninjin')
  await expect(got).toContainText(odd ? 'ふたごのにんじん' : 'にんじん')
  await expect(got).not.toContainText('はじめて！')
  await expect(page.getByTestId('farm-shells')).toHaveText(`貝がら +${shells}`)
  await expect(page.getByTestId('farm-more')).toHaveText('土が 2 つふえたよ。もっとまけるね')
  await expect.poll(async () => await farm()).toMatchObject({ size: 6, beds: [null, 'piman:2', null, 'kyuri:1', null, null] })
  expect(await kept()).toMatchObject({ farm: { got: { ninjin: { n: 8 } } }, shells: was.shells + shells })
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-farm-got.png` })
  await page.getByTestId('farm-again').click()
  await expect(got).toHaveCount(0)

  // 図かん: まだのものは、名前を出さない
  await page.getByTestId('farm-book-open').click()
  const book = page.getByTestId('farm-book')
  await expect(book).toContainText(`${CROPS.length} しゅるいのうち、1 しゅるい とれたよ`)
  await expect(page.getByTestId('farm-next')).toHaveText('あと 16 ことれると、土が 2 つふえるよ。')
  await expect(book.locator('button[data-crop]')).toHaveCount(CROPS.length)
  await expect(book.locator('button[data-crop="tomato"]')).toContainText('？？？')
  await book.locator('button[data-crop="ninjin"]').click()
  await expect(page.getByTestId('farm-detail')).toHaveAttribute('data-crop', 'ninjin')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('farm-detail')).toHaveCount(0, { timeout: 20_000 })   // 描くのがおそい機械では、閉じる動きもゆっくりになる
  await page.keyboard.press('Escape')
  await expect(book).toHaveCount(0, { timeout: 20_000 })

  // おわると、いつもの画面へ。開き直しても、そのまま
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect.poll(async () => (await farm()).on).toBe(false)
  await page.reload()
  await ready()
  await expect.poll(farm).toMatchObject({ on: false, size: 6, beds: [null, 'piman:2', null, 'kyuri:1', null, null] })
  expect(errors).toEqual([])
})

test('lookout: the hill behind the park — tapping the telescope opens the round lens, dragging looks around while LaRa says which way, centring it finds the thing of the day for shells and the book, and it is still there after a reload', async ({ page }, info) => {
  test.setTimeout(300_000)
  type S = { on: boolean; in: boolean; got: boolean; sign: string | null; watching: boolean; a: { az: number; up: number }; to: { az: number; up: number } | null }
  type W = { __lara: { debugState(): { figure: boolean; area: string }; debugScope(): S; debugScopeLook(az: number, up: number): void; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: 'inside' | 'outside'): void; debugOutGoto(a: string, stay?: number): void; debugHotspotScreenPos(id: string): { x: number; y: number } | null } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshScope: true })
  await page.goto('#/')
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  }
  await ready()
  const scope = () => page.evaluate(() => (window as unknown as W).__lara.debugScope())
  const kept = () => page.evaluate(() => ({ scope: JSON.parse(localStorage.getItem('lara.scope') ?? '{}') as { seen?: Record<string, { n: number }>; last?: { id: string } }, shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 }))

  // 外へ出て、おかの上のぼうえんきょうをタップすると、のぞく画面へ
  await page.evaluate(() => (window as unknown as W).__lara.debugArea('outside'))
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__lara.debugState().area)).toBe('outside')
  await page.evaluate(() => (window as unknown as W).__lara.debugOutGoto('lookout', 60))
  await tapHot(page, 'scope', 'the telescope comes into view')
  const panel = page.getByTestId('scope-panel'), got = page.getByTestId('scope-got'), lens = page.getByTestId('scope-lens')
  await expect(panel).toBeVisible()
  await expect(lens).toHaveAttribute('data-on', '', { timeout: 30_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.home.scopeHint')), 'no need to be told any more').toBe('1')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)

  // はじめは、まだ見えていない。LaRa が、どっちのほうか教えてくれる
  const first = await scope()
  expect(Math.abs(first.to!.az - first.a.az)).toBeGreaterThan(12)
  await expect(panel).toContainText(first.to!.az > 0 ? '右のほう' : '左のほう', { timeout: 15_000 })
  // 指で引っぱると、海と空が、指についてくる（左へ引っぱると、右が見える）
  const view = page.viewportSize()!, box = (await panel.boundingBox())!, y = Math.min(box.y - 40, view.height * 0.4), x = view.width / 2
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 60, y, { steps: 6 }); await page.mouse.up()
  await expect.poll(async () => (await scope()).a.az).toBeGreaterThan(first.a.az + 2)
  // もうすこしで見つかるところ
  await page.evaluate(() => { const l = (window as unknown as W).__lara, t = l.debugScope().to!; l.debugScopeLook(t.az - 6.5, t.up) })
  await expect(panel).toHaveAttribute('data-note', 'near', { timeout: 15_000 })
  await expect(panel).toContainText('いま何か見えた')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-lookout-near.png` })
  const was = await kept()
  await page.evaluate(() => { const l = (window as unknown as W).__lara, t = l.debugScope().to!; l.debugScopeLook(t.az, t.up) })
  await expect(got).toBeVisible({ timeout: 20_000 })
  const id = (await got.getAttribute('data-thing'))!, thing = thingById(id)!
  await expect(got).toContainText(thing.name)
  await expect(got).toContainText(`「${thing.line}」`)
  await expect(got).toContainText('はじめて！')
  await expect(page.getByTestId('scope-shells')).toHaveText(`貝がら +${foundShells(true)}`)
  expect(await kept()).toMatchObject({ scope: { seen: { [id]: { n: 1 } }, last: { id } }, shells: was.shells + foundShells(true) })
  await expect.poll(async () => (await scope()).watching, { timeout: 90_000, message: 'LaRa comes up to look' }).toBe(true)
  await page.screenshot({ path: `screenshots/${info.project.name}-lookout-got.png` })

  // 見つけたもの: まだのものは、名前を出さない。見えるときは分かる
  await page.getByTestId('scope-book-open').click()
  const book = page.getByTestId('scope-book')
  await expect(book).toContainText(`${THINGS.length} このうち、1 こ見つけたよ`)
  await expect(book.locator('button[data-thing]')).toHaveCount(THINGS.length)
  const other = THINGS.find((t) => t.id !== id)!
  await expect(book.locator(`button[data-thing="${other.id}"]`)).toContainText('？？？')
  await expect(book.locator(`button[data-thing="${other.id}"]`)).toContainText(other.when)
  await book.locator(`button[data-thing="${id}"]`).click()
  await expect(page.getByTestId('scope-detail')).toContainText(thing.note)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('scope-detail')).toHaveCount(0, { timeout: 20_000 })   // 描くのがおそい機械では、閉じる動きもゆっくりになる
  await page.keyboard.press('Escape')
  await expect(book).toHaveCount(0, { timeout: 20_000 })

  // おわると、いつもの画面へ。開き直しても、同じものが、まだそこにいる（貝がらは、もう増えない）
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(lens).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  const after = await kept()
  await page.reload()
  await ready()
  await page.getByRole('button', { name: '見はらし台', exact: true }).press('Enter')
  await expect(lens).toHaveAttribute('data-on', '', { timeout: 30_000 })
  await expect(panel).toContainText(`さっきの${thing.name}、まだいるよ`)
  await page.evaluate(() => { const l = (window as unknown as W).__lara, t = l.debugScope().to!; l.debugScopeLook(t.az, t.up) })
  await expect(got).toContainText('見つけた！', { timeout: 20_000 })
  await expect(page.getByTestId('scope-shells')).toHaveCount(0)
  expect(await kept()).toEqual(after)
  expect(errors).toEqual([])
})

test('islet: over the bridge — tapping the little island starts the hunt, LaRa digs where you tap, the balls say how close it is, a find gives shells, a page in the book and a part for the wrecked ship, and it is still there after a reload', async ({ page }, info) => {
  test.setTimeout(300_000)
  type W = { __lara: { debugState(): { figure: boolean; area: string }; debugIsle(): { on: boolean; parts: number; here: boolean; relic: boolean; still: boolean }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: 'inside' | 'outside'): void; debugOutGoto(a: string, stay?: number): void; resident: { position: { set(x: number, y: number, z: number): void } }; camera: { position: { clone(): { set(x: number, y: number, z: number): { project(c: unknown): { x: number; y: number } } } } }; renderer: { domElement: HTMLCanvasElement } } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshIsle: true })
  await page.goto('#/')
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  }
  await ready()
  const isle = () => page.evaluate(() => (window as unknown as W).__lara.debugIsle())
  const kept = () => page.evaluate(() => ({ isle: JSON.parse(localStorage.getItem('lara.isle') ?? '{}') as { day?: string; found?: number[]; got?: Record<string, { n: number }> }, shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 }))

  // 小島で遊んでいる LaRa のそばで、小島（立て札か船）をタップすると、たからさがしが始まる
  await page.evaluate(() => (window as unknown as W).__lara.debugArea('outside'))
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__lara.debugState().area)).toBe('outside')
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.resident.position.set(-20, 0, 6.3); l.debugOutGoto('islet', 60) })
  await tapHot(page, 'isle', 'the little island comes into view')
  const panel = page.getByTestId('isle-panel'), got = page.getByTestId('isle-got')
  await expect(panel).toBeVisible()
  await expect(panel).toContainText('砂の中に、3 つうまってるよ')
  expect(await page.evaluate(() => localStorage.getItem('lara.home.isleHint')), 'no need to be told any more').toBe('1')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  expect(await isle()).toMatchObject({ on: true, parts: 0, here: true })

  // カメラが落ち着いてから、砂の場所を、画面の位置に直してタップする
  const today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  const at = (x: number, z: number) => page.evaluate(([x, z]) => {
    const l = (window as unknown as W).__lara, p = l.camera.position.clone().set(x, 0, z).project(l.camera), r = l.renderer.domElement.getBoundingClientRect()
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }
  }, [x, z] as const)
  // （画面の位置を 2 回くらべて「動いていない」とは決めない: 重い機械では、絵が 1 枚も進まないうちに 2 回見てしまう）
  await expect.poll(async () => (await isle()).still, { timeout: 60_000 }).toBe(true)
  const digHere = async (x: number, z: number) => { const p = await at(x, z); await page.mouse.click(p.x, p.y); await expect(panel).not.toHaveAttribute('data-note', 'digging', { timeout: 60_000 }) }
  // はじめは、いちばん遠いところ。何も出ないけれど、どれくらい近いか分かる（玉の数）
  const spots = Array.from({ length: 48 }, (_, k): [number, number] => [DIG.x + Math.cos(k) * DIG.rx * 0.8, DIG.z + Math.sin(k) * DIG.rz * 0.8]).filter(([x, z]) => inDig(x, z))
  const miss = spots.map(([x, z]) => ({ x, z, r: digAt(EMPTY_ISLE, today, 'shop', x, z), d: Math.min(...buriedOn(today, 'shop').map((o) => Math.hypot(o.x - x, o.z - z))) })).sort((a, b) => b.d - a.d)[0]
  const before = await kept()
  await digHere(miss.x, miss.z)
  await expect(panel).toHaveAttribute('data-note', 'near')
  await expect(panel).toHaveAttribute('data-near', String('near' in miss.r ? miss.r.near : ''))
  await expect(page.getByTestId('isle-balls').locator('span')).toHaveCount('near' in miss.r ? miss.r.near : 0)
  expect(await kept(), 'nothing is lost by digging in the wrong place').toEqual(before)
  await page.screenshot({ path: `screenshots/${info.project.name}-islet-near.png` })
  // 宝の真上: 出てくる
  const [gold] = buriedOn(today, 'shop'), relic = relicById(gold.relic)!
  await digHere(gold.x, gold.z)
  await expect(got).toBeVisible()
  await expect(got).toHaveAttribute('data-relic', relic.id)
  await expect(got).toContainText(`「${relic.line}」`)
  await expect(got).toContainText('はじめて！')
  await expect(page.getByTestId('isle-shells')).toHaveText(`貝がら +${relicShells(relic, true)}`)
  // はじめのひとつといっしょに、船の「木の板」
  await expect(page.getByTestId('isle-part')).toContainText(plain('船の「木の板」も出てきたよ！'))
  expect(await kept()).toMatchObject({ isle: { day: today, found: [0], got: { [relic.id]: { n: 1 } } }, shells: before.shells + relicShells(relic, true) })
  await expect.poll(isle).toMatchObject({ parts: 1, here: true, relic: true })
  await page.waitForTimeout(700)
  await page.screenshot({ path: `screenshots/${info.project.name}-islet-got.png` })

  // 図かん: まだのものは、名前を出さない。船のぶひんは、ついた分だけ
  await page.getByTestId('isle-book-open').click()
  const book = page.getByTestId('isle-book')
  await expect(book).toContainText(plain(`${RELICS.length} このうち、1 こ見つけたよ`))
  await expect(book.locator('button[data-relic]')).toHaveCount(RELICS.length)
  await expect(book.locator('button[data-got]')).toHaveCount(1)
  await expect(book.locator(`button[data-relic="${RELICS.find((r) => r.id !== relic.id)!.id}"]`)).toContainText('？？？')
  await expect(page.getByTestId('isle-parts')).toHaveAttribute('data-on', '1')
  await expect(page.getByTestId('isle-parts')).toContainText('木の板')
  await expect(page.getByTestId('isle-parts')).not.toContainText(SHIP_PARTS[1].name)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-islet-book.png` })
  await book.locator(`button[data-relic="${relic.id}"]`).click()
  await expect(page.getByTestId('isle-detail')).toContainText(plain(relic.note))
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('isle-detail')).toHaveCount(0, { timeout: 20_000 })   // 描くのがおそい機械では、閉じる動きもゆっくりになる
  await page.keyboard.press('Escape')
  await expect(book).toHaveCount(0, { timeout: 20_000 })

  // つづける → おわる。いつもの画面へもどる。開き直しても、見つけたことと、船のぶひんは、そのまま
  await page.getByTestId('isle-more').click()
  await expect(got).toHaveCount(0)
  await expect(panel).toContainText(plain('あと 2 つ、うまってるよ'))
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  expect(await isle()).toMatchObject({ on: false, parts: 1 })
  const after = await kept()
  await page.reload()
  await ready()
  await expect.poll(isle).toMatchObject({ parts: 1 })
  await page.getByRole('button', { name: '小島のたからさがし', exact: true }).press('Enter')
  await expect(panel).toHaveAttribute('data-left', '2')
  await panel.getByRole('button', { name: 'おわる' }).click()
  expect(await kept()).toEqual(after)
  expect(errors).toEqual([])
})

test('plays: moving the view first does not pull a play\'s camera away — hide and seek still slides under the finger, and the kite and the marble course still come into place', async ({ page }) => {
  test.setTimeout(240_000)
  type W = { __lara: { debugState(): { figure: boolean }; debugHide(): { x: number; still: boolean }; debugHideHints(on: boolean): void; debugKites(): { still: boolean }; debugRolls(): { still: boolean }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; target: { x: number; z: number } } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('counter'); l.debugHideHints(false) })
  const hide = () => page.evaluate(() => { const l = (window as unknown as W).__lara; return { ...l.debugHide(), z: l.target.z } })
  const back = page.getByRole('button', { name: '向きを戻す' }), box = (await page.locator('canvas').first().boundingBox())!
  /** 指で、景色を動かしておく（お店の左の、木のあるほうへ） */
  const pan = async () => {
    const x = box.x + box.width * 0.3, y = box.y + box.height * 0.4
    await page.mouse.move(x, y); await page.mouse.down()
    for (let i = 1; i <= 6; i++) await page.mouse.move(x + box.width * 0.07 * i, y + 8 * i)
    await page.mouse.up()
    await expect(back, 'the view has been moved').toBeVisible()
  }
  const start = (name: string) => page.getByRole('button', { name, exact: true }).dispatchEvent('click')

  // 動かしていないときの、かくれんぼのカメラ（奥ゆき）
  await start('かくれんぼ')
  await expect.poll(async () => (await hide()).still, { timeout: 30_000 }).toBe(true)
  const z = (await hide()).z, panel = page.getByTestId('hide-panel')
  await expect(panel).toHaveAttribute('data-phase', 'seek', { timeout: 30_000 })
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)

  // 動かしてから始めても、同じカメラ。すべらせたら、指をはなしても、そこにいる（動かした場所へ、引きもどされない）
  await pan()
  await start('かくれんぼ')
  await expect(panel).toHaveAttribute('data-phase', 'seek', { timeout: 30_000 })
  await expect.poll(async () => (await hide()).still, { timeout: 30_000, message: 'the camera stands where hide and seek wants it' }).toBe(true)
  expect((await hide()).z).toBeCloseTo(z, 1)
  /** 指（id）を、画面のはしからはしへ（f0 → f1 は、幅の何割か）。up: はなすところまで */
  const finger = (id: number, primary: boolean, f0: number, f1: number, up: boolean) => page.evaluate(([id, primary, f0, f1, up]) => {
    const el = document.querySelector('canvas')!, r = el.getBoundingClientRect(), y = r.top + r.height * 0.4
    const say = (type: string, f: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, isPrimary: primary, pointerType: 'touch', clientX: r.left + r.width * f, clientY: y, bubbles: true, cancelable: true }))
    say('pointerdown', f0)
    for (let i = 1; i <= 8; i++) say('pointermove', f0 + ((f1 - f0) * i) / 8)
    if (up) say('pointerup', f1)
  }, [id, primary, f0, f1, up] as const)
  const slides = async (what: string, act: () => Promise<unknown>) => {
    const from = (await hide()).x
    await act()
    await expect.poll(async () => (await hide()).still, { timeout: 30_000, message: `${what}: the camera settles where the finger took it` }).toBe(true)
    expect((await hide()).x, what).toBeGreaterThan(from + 1)
  }
  await slides('one finger', () => finger(11, true, 0.8, 0.5, true))
  // スマホを持つ手の指が、画面のはしにふれたままでも、もう 1 本ですべらせられる。その指がはなれたことが届かなくても、次からは、いつもどおり
  await slides('a thumb resting on the edge', async () => { await finger(21, true, 0.02, 0.02, false); await finger(22, false, 0.8, 0.5, true) })
  await slides('a finger that never said goodbye', () => finger(31, true, 0.8, 0.5, true))
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)

  // たこあげ・ころころコース（カメラが、島のふちより手前を見る遊び）も、動かしてから始めて、決まったところへ
  for (const [name, at] of [['たこあげ', 'debugKites'], ['ころころコース', 'debugRolls']] as const) {
    await pan()
    await start(name)
    await expect.poll(() => page.evaluate((f) => (window as unknown as W).__lara[f]().still, at), { timeout: 30_000, message: `${name}: the camera comes into place` }).toBe(true)
    await page.getByRole('button', { name: 'おわる', exact: true }).click()
    await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  }
  expect(errors).toEqual([])
})

test('hide and seek: tapping the stump by the door starts it — you shut your eyes while they hide, a wrong place says which way to look, LaRa jumps out where you tap, the arrow leads to LuRu beside a palm, and the place goes in the book', async ({ page }, info) => {
  test.setTimeout(300_000)
  type H = { on: boolean; x: number; spot: HideId | null; palm: number | null; hint: number; lara: boolean; luru: boolean; still: boolean }
  type W = { __lara: { debugState(): { figure: boolean; area: string }; debugHide(): H; debugHideHints(on: boolean): void; hideTo(x: number): void; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; camera: { position: { clone(): { set(x: number, y: number, z: number): { project(c: unknown): { x: number; y: number } } } } }; renderer: { domElement: HTMLCanvasElement } } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshHide: true })
  await page.goto('#/')
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  }
  await ready()
  // 1 回目は、手がかり（6・15・30 秒で出る）を止めておく。本物の時計で出るので、遅い機械だと、30 秒の「手をふってる！」が
  // ちがう所を押したときの言葉より先に出て、手順と競争になる。手がかりは、2 回目（もういっかい）で確かめる
  await page.evaluate(() => (window as unknown as W).__lara.debugHideHints(false))
  const hide = () => page.evaluate(() => (window as unknown as W).__lara.debugHide())
  const kept = () => page.evaluate(() => ({ hide: JSON.parse(localStorage.getItem('lara.hide') ?? '{}') as { day?: string; n?: number; got?: Record<string, { n: number; first: string }> }, shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 }))
  const at = ([x, y, z]: readonly [number, number, number]) => page.evaluate(([x, y, z]) => {
    const l = (window as unknown as W).__lara, p = l.camera.position.clone().set(x, y, z).project(l.camera), r = l.renderer.domElement.getBoundingClientRect()
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }
  }, [x, y, z] as const)
  /** その場所まで島をすべらせて、カメラが落ち着いてから、タップする */
  const tapAt = async (x: number, p: readonly [number, number, number]) => {
    await page.evaluate((x) => (window as unknown as W).__lara.hideTo(x), x)
    await expect.poll(async () => (await hide()).still, { timeout: 30_000 }).toBe(true)
    const s = await at(p)
    await page.mouse.click(s.x, s.y)
  }
  const count = page.getByTestId('hide-count'), panel = page.getByTestId('hide-panel'), found = page.getByTestId('hide-found')

  // お店の中にいるときの、いつもの画面からも、玄関のすぐ前の切りかぶが見える。タップすると、目をつぶって「もういいかーい？」
  // （かけ声は 1 秒ずつ、さがし始めの言葉も 6 秒で手がかりに替わる。写真を撮っている間に過ぎてもいいように、
  //   かけ声は出た順に、パネルは出たときの言葉を、ページの中で書きとめておく。遅い機械では、写真 1 枚に 10 秒かかることがある）
  await page.evaluate(() => {
    const w = window as unknown as { __said: string[]; __first: string | null }
    const said: string[] = w.__said = []
    w.__first = null
    new MutationObserver(() => {
      const t = document.querySelector('[data-testid="hide-count"] [role="status"]')?.textContent
      if (t && t !== said.at(-1)) said.push(t)
      w.__first ??= document.querySelector('[data-testid="hide-panel"]')?.textContent?.replace(/\u200b/g, '') ?? null
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await tapHot(page, 'hide', 'the stump by the door comes into view')
  await expect(count).toBeVisible()
  await expect(panel).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-hide-count.png` })
  // 目をあけると、LaRa も LuRu もいない（はじめは、お店のすぐ前のどこか）
  await expect(panel).toHaveAttribute('data-phase', 'seek')
  expect(await page.evaluate(() => (window as unknown as { __first: string | null }).__first), 'the first words when the eyes open').toContain('もういいよ〜。さがしてね')
  await expect(count).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { __said: string[] }).__said)).toEqual(['もういいかーい？', 'まーだだよ〜', 'もういいよ〜'])
  expect(await page.evaluate(() => localStorage.getItem('lara.home.hideHint')), 'no need to be told any more').toBe('1')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  const run = await hide(), spot = run.spot!, palm = HIDE_PALMS[run.palm!], place = placeById(spot)!
  expect(run).toMatchObject({ on: true, lara: false, luru: false })
  expect(['kanban', 'taru', 'gacha', 'shigemi']).toContain(spot)

  // 指で横にすべらせると、島がついてくる
  const box = (await page.locator('canvas').first().boundingBox())!, y = box.y + box.height * 0.45
  await page.mouse.move(box.x + box.width * 0.7, y)
  await page.mouse.down()
  for (let i = 1; i <= 6; i++) await page.mouse.move(box.x + box.width * (0.7 - i * 0.07), y)
  await page.mouse.up()
  await expect.poll(async () => (await hide()).x, { message: 'dragging to the left shows more of the right' }).toBeGreaterThan(run.x + 1)
  expect(await hide(), 'dragging is not a tap').toMatchObject({ lara: false, luru: false })
  await expect(panel).toHaveAttribute('data-note', '')

  // ちがう所: 何もなくさない。どっちにいるかを教えてくれる
  const before = await kept()
  await tapAt(camOf('hako'), HIDE_SPOTS.hako.at)
  await expect(panel).toHaveAttribute('data-note', 'miss')
  await expect(panel).toContainText(plain('ここには、いないみたい'))
  await expect(panel).toContainText(loose(/LaRa は、(もっと|ずーっと)右/))
  const other = HIDE_PALMS.find((p) => p.i !== palm.i && Math.abs(p.at[0] - HIDE_SPOTS[spot].at[0]) > 6)!
  await tapAt(other.at[0], [other.at[0], 1.2, other.at[1]])
  await expect(panel).toContainText(plain('ただの、ヤシの木だったよ'))
  expect(await kept(), 'nothing is lost by looking in the wrong place').toEqual(before)

  // かくれている所をタップすると、とび出してくる
  const today = await page.evaluate(() => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` })
  await tapAt(camOf(spot), HIDE_SPOTS[spot].at)
  await expect(found).toHaveAttribute('data-who', 'lara')
  await expect(found).toHaveAttribute('data-place', spot)
  await expect(found).toContainText(plain('LaRa、みーつけた！'))
  await expect(found).toContainText(plain(`「${place.line}」`))
  await expect(found).toContainText('はじめての場所！')
  await expect(page.getByTestId('hide-shells')).toHaveText(`貝がら +${ROUND_SHELLS + NEW_BONUS}`)
  expect(await kept()).toEqual({ hide: expect.objectContaining({ day: today, n: 1, got: { [spot]: { n: 1, first: today } } }), shells: before.shells + ROUND_SHELLS + NEW_BONUS })
  expect(await hide()).toMatchObject({ lara: true, luru: false })
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `screenshots/${info.project.name}-hide-found.png` })

  // あとは LuRu だけ: 画面の外にいるなら、矢じるしが教えてくれる。押すと、そこまで動く
  const far = palm.stand[0] > 1 ? -22 : 24, arrow = page.getByTestId('hide-arrow')
  await page.evaluate((x) => (window as unknown as W).__lara.hideTo(x), far)
  await expect(arrow).toHaveAttribute('data-side', far < 0 ? 'right' : 'left')
  await expect.poll(async () => (await hide()).still, { timeout: 30_000 }).toBe(true)
  await page.screenshot({ path: `screenshots/${info.project.name}-hide-arrow.png` })
  await arrow.click()
  await expect(arrow).toHaveCount(0, { timeout: 30_000 })
  expect((await hide()).x).toBeCloseTo(Math.min(HIDE_X[1], Math.max(HIDE_X[0], palm.stand[0])), 1)
  await tapAt(palm.stand[0], [palm.stand[0], 0.6, palm.stand[1]])
  await expect(found).toHaveAttribute('data-who', 'luru')
  await expect(found).toContainText(plain('LuRu、みーつけた！'))
  await expect(panel).toHaveAttribute('data-phase', 'done')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `screenshots/${info.project.name}-hide-done.png` })

  // 図かん: まだの場所は、名前を出さない（どのあたりかだけ）
  await page.getByTestId('hide-book-open').click()
  const book = page.getByTestId('hide-book')
  await expect(book).toContainText(plain(`${SPOTS.length} かしょのうち、1 かしょで見つけたよ`))
  await expect(book.locator('button[data-place]')).toHaveCount(SPOTS.length)
  await expect(book.locator('button[data-got]')).toHaveCount(1)
  await expect(book.locator('button[data-place="fune"]')).toContainText('？？？')
  await expect(book.locator('button[data-place="fune"]')).not.toContainText(placeById('fune')!.name)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-hide-book.png` })
  await book.locator(`button[data-place="${spot}"]`).click()
  await expect(page.getByTestId('hide-detail')).toContainText(plain(place.line))
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('hide-detail')).toHaveCount(0, { timeout: 20_000 })   // 描くのがおそい機械では、閉じる動きもゆっくりになる
  await page.keyboard.press('Escape')
  await expect(book).toHaveCount(0, { timeout: 20_000 })

  // もういっかい: 待たずに、タップで目をあけられる。さっきとはちがう所。見つからないと、だんだん手がかりが出る（せかさない・おわらない）
  await page.evaluate(() => (window as unknown as W).__lara.debugHideHints(true))
  await page.getByTestId('hide-again').click()
  await expect(count).toBeVisible()
  await count.click()
  await expect(panel).toHaveAttribute('data-phase', 'seek')
  const next = await hide()
  expect(next).toMatchObject({ lara: false, luru: false })
  expect(next.spot).not.toBe(spot)
  await expect(panel).toContainText(plain('どこかから、耳が出てるかも'), { timeout: 20_000 })
  await expect(panel).toContainText(plain('くすくすって、聞こえるよ'), { timeout: 20_000 })
  await expect(panel).toContainText(plain('あ、手をふってる！'), { timeout: 30_000 })
  expect(await hide()).toMatchObject({ hint: 3, lara: false })
  const after = await kept()

  // 途中でおわっても、何もなくさない。いつもの画面へもどって、LaRa は外にいる
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  expect((await hide()).on).toBe(false)
  expect(await page.evaluate(() => (window as unknown as W).__lara.debugState().area)).toBe('outside')
  await page.reload()
  await ready()
  expect(await kept()).toEqual(after)
  expect(after.hide.got).toEqual({ [spot]: { n: 1, first: today } })
  expect(errors).toEqual([])
})

test('park: the island reaches east to a playground — LaRa walks there, swings, climbs the slide and slides down again and again, and digs in the sandbox', async ({ page }, info) => {
  test.setTimeout(300_000)
  type S = { figure: boolean; area: string; arrived: boolean; resident: [number, number, number] | null; out: { spot: string | null }; park: { swing: boolean; slide: boolean; high: boolean; sway: number[] } | null }
  type W = { __lara: { debugState(): S; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: 'inside' | 'outside'): void; debugOutGoto(a: string): void; debugOutsidePicks(n: number): string[]; debugLook(to: { yaw?: number; pitch?: number; zoom?: number }): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  const state = () => page.evaluate(() => (window as unknown as W).__lara.debugState())
  const go = (a: string) => page.evaluate((x) => (window as unknown as W).__lara.debugOutGoto(x), a)
  expect((await state()).park, 'the playground is built with the island').toMatchObject({ swing: false, slide: false })
  // 昼の外ですることに、公園の 3 つが入っている
  expect(await page.evaluate(() => (window as unknown as W).__lara.debugOutsidePicks(600))).toEqual(expect.arrayContaining(['parkswing', 'slide', 'sandbox']))

  // 外へ出て、ブランコへ歩いていく（お店のドアから公園まで、ひと続きの道）。座ると、だんだん大きくゆれる
  await page.evaluate(() => (window as unknown as W).__lara.debugArea('outside'))
  await expect.poll(async () => (await state()).area).toBe('outside')
  await go('parkswing')
  await expect.poll(async () => (await state()).park?.swing, { timeout: 90_000, message: 'LaRa sits on the swing' }).toBe(true)
  await expect.poll(async () => (await state()).park!.sway[0], { timeout: 20_000, message: 'the swing she sits on swings wide' }).toBeGreaterThan(0.25)
  const onSwing = await state()
  expect(onSwing.resident![0]).toBeCloseTo(PARK_SWING.x + PARK_SWING.seats[0], 1)
  expect(onSwing.park!.sway[1], 'the empty swing only stirs').toBeLessThan(0.08)
  await page.screenshot({ path: `screenshots/${info.project.name}-park-swing.png` })

  // すべり台: はしごを上って（台の上）、すべって（下）、また上る
  await go('slide')
  await expect.poll(async () => (await state()).park?.slide, { timeout: 90_000, message: 'LaRa is up on the slide' }).toBe(true)
  const y = async () => (await state()).resident![1]
  await expect.poll(y, { timeout: 10_000, message: 'at the top' }).toBeGreaterThan(SLIDE.h - 0.3)
  await page.screenshot({ path: `screenshots/${info.project.name}-park-slide.png` })
  await expect.poll(async () => { const s = await state(); return s.resident![1] < SLIDE.endH && s.resident![2] > SLIDE.end - 0.5 }, { timeout: 15_000, message: 'she slid down' }).toBe(true)
  await expect.poll(y, { timeout: 30_000, message: 'and climbed up again' }).toBeGreaterThan(SLIDE.h - 0.3)
  expect((await state()).out.spot).toBe('slide')

  // 砂場: 砂の山の前にしゃがむ
  await go('sandbox')
  await expect.poll(async () => { const s = await state(); return s.out.spot === 'sandbox' && s.arrived }, { timeout: 60_000 }).toBe(true)
  const inBox = (await state()).resident!
  expect(inBox[0]).toBeGreaterThan(SANDBOX.x0); expect(inBox[0]).toBeLessThan(SANDBOX.x1)
  expect(inBox[2]).toBeGreaterThan(SANDBOX.z0); expect(inBox[2]).toBeLessThan(SANDBOX.z1)
  expect(inBox[1], 'back on the ground').toBeLessThan(0.05)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `screenshots/${info.project.name}-park-sandbox.png` })

  // 引いて見ると、お店から公園、その先の原っぱまで、ひとつの島
  await page.evaluate(() => (window as unknown as W).__lara.debugLook({ zoom: 1.7, pitch: -0.25 }))
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `screenshots/${info.project.name}-park-island.png` })
  expect(errors).toEqual([])
})

test("home 3D: LaRa's tree — the shop sees the same tree its guests grow, a new stage appears in front of you, and tapping it gets a word", async ({ page }, info) => {
  test.setTimeout(240_000)
  type S = { figure: boolean; area: string; tree: { level: number; gifts: number } | null }
  type W = { __lara?: { debugState(): S; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; treeInView(): boolean; debugHotspotScreenPos(h: string): { x: number; y: number } | null } }
  // みんなのスタンプの合計（club_trees の grown）。テストの中で増やす
  let grown = TREE_AT[0] - 1
  await stubSupabase(page)
  await page.route('**/rest/v1/club_trees**', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{ grown }]) }))
  const ready = async () => {
    await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
    await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(14))
    await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => (window as unknown as W).__lara!.debugGoto('mailbox'))
  }
  const state = () => page.evaluate(() => (window as unknown as W).__lara!.debugState())
  const stored = (key: string) => page.evaluate((k) => localStorage.getItem(k), key)
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' }).last()
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const oneOf = (key: string) => new RegExp(`^(${VOICE_LINES[key].flat().map(esc).join('|')})$`)

  // はじめて見る人には、いまの姿をそのまま出す（だまって）
  await page.goto('#/')
  await ready()
  await expect.poll(() => stored('lara.home.treeSeen'), { timeout: 20_000 }).toBe(String(TREE_AT[0] - 1))
  expect((await state()).tree).toMatchObject({ level: 0, gifts: 0 })

  // お客さんが来て、芽が出るところまで育った。開き直すと、まず前に見た姿で出る
  grown = TREE_AT[0]
  await page.addInitScript(() => localStorage.removeItem('lara.query-cache'))
  await page.reload()
  await ready()
  expect((await state()).tree, 'first shown as it was last time').toMatchObject({ level: 0 })
  if (!(await page.evaluate(() => (window as unknown as W).__lara!.treeInView()))) {
    await expect(bubble).toHaveText(oneOf('tree.hint'), { timeout: 60_000 })
    expect(await stored('lara.home.treeHint')).toBe(iso(daysAgo(0)))
    expect((await state()).tree, 'not shown behind your back').toMatchObject({ level: 0 })
    await expect(bubble).toHaveCount(0, { timeout: 20_000 })
    await tapOutside(page)
  }
  await expect.poll(async () => (await state()).tree?.level, { timeout: 120_000 }).toBe(1)
  await expect(bubble).toHaveText(oneOf('tree.new.sprout'), { timeout: 15_000 })
  expect(await stored('lara.home.treeSeen')).toBe(String(TREE_AT[0]))
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `screenshots/${info.project.name}-tree-new.png` })
  // タップすると、いまの姿のことを話す（ページは開かない）
  await expect(bubble).toHaveCount(0, { timeout: 30_000 })
  const at = await page.evaluate(() => (window as unknown as W).__lara!.debugHotspotScreenPos('tree'))
  expect(at).not.toBeNull()
  await page.mouse.click(at!.x, at!.y)
  await expect(bubble).toHaveText(oneOf('tree.tap.sprout'), { timeout: 10_000 })
  await expect(page).toHaveURL(/#\/$/)
})

test('terrace: furniture arrives as the recorded days add up — LaRa says so, leads the way once outside, and it pops in before your eyes', async ({ page }, info) => {
  test.setTimeout(300_000)
  type S = { figure: boolean; terrace: number; area: string; arrived: boolean; resident: [number, number, number] | null }
  type W = { __lara?: { debugState(): S; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; terraceInView(i: number): boolean; setCounts(c: { terrace: number }): void; debugOutsidePicks(n: number): string[] } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 花壇を植えた日からの「記録した日」の数。テストの中で増やす
  let recorded = SHOP_TERRACE_AT[0] - 1
  await stubSupabase(page, { freshTerrace: true, rpc: { activity_days: (args) => ((args as { since: string }).since === GARDEN_PLANTED ? Array.from({ length: recorded }, (_, i) => iso(daysAgo(i))) : [iso(daysAgo(2)), iso(daysAgo(1)), iso(daysAgo(0))]) } })
  // 花壇は、もう見たことにしておく（このテストでは、テラスの話だけを聞く）
  await page.addInitScript((seen: string) => localStorage.setItem('lara.home.gardenSeen', seen), JSON.stringify(shopGarden(SHOP_TERRACE_AT[0])))
  const ready = async () => {
    await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
    // 昼にして（GitHub の機械は UTC）、届いている郵便を先に見せておく（見ていないと、外へ出てもすぐ郵便受けへ呼び戻される）
    await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(14))
    await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => (window as unknown as W).__lara!.debugGoto('mailbox'))
  }
  const state = () => page.evaluate(() => (window as unknown as W).__lara!.debugState())
  const stored = (key: string) => page.evaluate((k) => localStorage.getItem(k), key)
  const picks = () => page.evaluate(() => (window as unknown as W).__lara!.debugOutsidePicks(400))
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' }).last()
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const oneOf = (key: string) => new RegExp(`^(${VOICE_LINES[key].flat().map(esc).join('|')})$`)

  // 記録した日が 4 日: テラスは今までどおり（テーブルと椅子だけ）。LaRa もテラスの話はしない
  await page.goto('#/')
  await ready()
  await expect.poll(() => stored('lara.home.terraceSeen'), { timeout: 20_000 }).toBe('0')
  expect((await state()).terrace).toBe(0)

  // 5 日目を記録して、開き直す: まず前に見た姿（まだ無い）で出る
  recorded = SHOP_TERRACE_AT[0]
  await page.addInitScript(() => localStorage.removeItem('lara.query-cache'))
  await page.reload()
  await ready()
  expect((await state()).terrace, 'first shown as it was last time').toBe(0)
  const inView = await page.evaluate(() => (window as unknown as W).__lara!.terraceInView(0))
  if (!inView) {
    // テラスが画面に見えていない（スマホ）: あいさつのあとで、LaRa が「テラスに何か届いたよ」と教える（1 日 1 回）。まだ出さない
    await expect(bubble).toHaveText(oneOf('terrace.hint'), { timeout: 60_000 })
    expect(await stored('lara.home.terraceHint')).toBe(iso(daysAgo(0)))
    await page.screenshot({ path: `screenshots/${info.project.name}-terrace-hint.png` })
    expect((await state()).terrace, 'not shown behind your back').toBe(0)
    await expect(bubble).toHaveCount(0, { timeout: 20_000 })
    // 教わったとおりに外をタップすると、LaRa が外へ出て、届いた家具のそばまで歩いていく（カメラがついていくので、テラスが見える）
    await tapOutside(page)
  }
  // 見えているところで、ぽんと出て、LaRa がひとこと（はじめのひとつなので、どうすると増えるかも）
  await expect.poll(async () => (await state()).terrace, { timeout: 120_000 }).toBe(1)
  await expect(bubble).toHaveText(oneOf('terrace.new.lantern'), { timeout: 15_000 })
  await expect(bubble).toHaveText(loose(/^記録(をつづけると、家具がふえるよ|した日がふえると、また届くの)$/), { timeout: 20_000 })
  expect(await stored('lara.home.terraceSeen')).toBe('1')
  expect(await page.evaluate(() => (window as unknown as W).__lara!.terraceInView(0)), 'the new piece is on screen').toBe(true)
  if (!inView) {
    const s = await state()
    expect(s.area).toBe('outside')
    expect(Math.hypot(s.resident![0] - TERRACE_LOOK[0][0], s.resident![2] - TERRACE_LOOK[0][1]), 'LaRa stands by the new piece').toBeLessThan(1)
  }
  await page.screenshot({ path: `screenshots/${info.project.name}-terrace-new.png` })

  // もう一度開いても、同じ家具のことは言わない（はじめから置いてある）
  await page.reload()
  await ready()
  expect((await state()).terrace).toBe(1)
  await page.waitForTimeout(12_000)
  expect((await state()).terrace).toBe(1)
  const said = (await bubble.count()) ? plain(await bubble.textContent()) : ''
  expect(said ?? '', 'no terrace talk the second time').not.toMatch(/テラス|ランタン/)

  // ベンチでウクレレ・ハンモックで昼寝は、その家具が届いてから
  expect((await picks()).filter((x) => x === 'bench' || x === 'hammock')).toEqual([])
  await page.evaluate(() => (window as unknown as W).__lara!.setCounts({ terrace: 3 }))
  const three = await picks()
  expect(three).toContain('bench')
  expect(three).not.toContain('hammock')
  await page.evaluate(() => (window as unknown as W).__lara!.setCounts({ terrace: 5 }))
  const five = await picks()
  expect(five).toContain('bench')
  expect(five).toContain('hammock')
  expect((await state()).terrace).toBe(5)
  expect(errors, errors.join('\n')).toEqual([])
})

test('bouquets: once every flower is out, going on brings a bouquet every few recorded days — LaRa puts it where you can see it, says so once, and the oldest vase is refilled when all five are full', async ({ page }, info) => {
  test.setTimeout(150_000)
  type L = { debugState(): { figure: boolean; bouquets: number[] }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; setCounts(c: { bouquets: number }): void; bouquetInView(n: number): boolean }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 花壇がいっぱいになった日（22 日）から始めて、テストの中で 3 日ふやす
  let recorded = SHOP_GARDEN_FULL_AT + SHOP_BOUQUET_EVERY - 1
  await stubSupabase(page, { freshBouquets: true, rpc: { activity_days: (args) => ((args as { since: string }).since === GARDEN_PLANTED ? Array.from({ length: recorded }, (_, i) => iso(daysAgo(i))) : [iso(daysAgo(2)), iso(daysAgo(1)), iso(daysAgo(0))]) } })
  await page.addInitScript((seen: string) => localStorage.setItem('lara.home.gardenSeen', seen), JSON.stringify(shopGarden(SHOP_GARDEN_FULL_AT)))
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as { __lara?: L }).__lara?.debugState().figure, null, { timeout: 40_000 })
    await page.evaluate(() => { const l = (window as unknown as { __lara: L }).__lara; l.debugSetHour(14); l.debugGoto('wipe') })
  }
  const vases = () => page.evaluate(() => (window as unknown as { __lara: L }).__lara.debugState().bouquets)
  const seen = () => page.evaluate(() => localStorage.getItem('lara.home.bouquetSeen'))
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' }).last()
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const oneOf = (key: string) => new RegExp(`^(${VOICE_LINES[key].flat().map(esc).join('|')})$`)

  // 花壇はいっぱいだけど、まだ 2 日: 花びんは無い
  await page.goto('#/')
  await ready()
  await expect.poll(seen, { timeout: 20_000 }).toBe('0')
  expect(await vases()).toEqual([0, 0, 0, 0, 0])

  // もう 1 日記録して、開き直す: まず前に見た姿で出て、LaRa の手があいたら、カウンターに飾って、どうするとふえるかを教える
  recorded++
  // （端末に残した問い合わせの結果は 30 秒は新しい扱いなので、花壇のテストと同じに、捨ててから開く。アプリの中で記録したときは、数え直す）
  await page.addInitScript(() => localStorage.removeItem('lara.query-cache'))
  await page.reload()
  await ready()
  expect(await vases(), 'first shown as it was last time').toEqual([0, 0, 0, 0, 0])
  expect(await page.evaluate(() => [1, 2, 3, 4, 5].map((n) => (window as unknown as { __lara: L }).__lara.bouquetInView(n))), 'every place can be seen from the usual view').toEqual([true, true, true, true, true])
  await expect.poll(vases, { timeout: 60_000 }).toEqual([1, 0, 0, 0, 0])
  await expect(bubble).toHaveText(oneOf('bouquet.intro'), { timeout: 15_000 })
  expect(await seen()).toBe('1')

  // もう一度開くと、はじめから飾ってあって、同じことは言わない
  await page.reload()
  await ready()
  expect(await vases()).toEqual([1, 0, 0, 0, 0])
  await page.waitForTimeout(8_000)
  expect((await bubble.count()) ? plain(await bubble.textContent()) : '', 'not told twice').not.toMatch(/花束/)

  // 5 つぜんぶ飾ったあとは、いちばん前の花びんが新しくなる（空になる花びんは無い）
  const put = (n: number) => page.evaluate((k) => (window as unknown as { __lara: L }).__lara.setCounts({ bouquets: k }), n)
  await put(5)
  expect(await vases()).toEqual([1, 2, 3, 4, 5])
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `screenshots/${info.project.name}-bouquets.png` })
  await put(7)
  expect(await vases()).toEqual([6, 7, 3, 4, 5])
  expect(errors, errors.join('\n')).toEqual([])
})

test("beach find: today's treasure lies on the sand — tap it and LaRa walks out, picks it up, and it goes in the album; one a day", async ({ page }, info) => {
  test.setTimeout(240_000)
  type T = { at: [number, number]; going: boolean; gone: boolean } | null
  type W = { __lara?: { debugState(): { figure: boolean; treasure: T; area: string }; debugSetHour(h: number | null): void; debugHotspotScreenPos(h: string): { x: number; y: number } | null } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page)
  // 今日のたからものは、まだ拾っていない（スタブは「拾ったこと」にしているので、最初の 1 回だけ消す。開き直したときは残す）
  await page.addInitScript(() => { if (!sessionStorage.getItem('lara.smoke.keepTreasure')) { sessionStorage.setItem('lara.smoke.keepTreasure', '1'); localStorage.removeItem('lara.album') } })
  const ready = async () => {
    await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
    await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(12))
    await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  }
  const state = () => page.evaluate(() => (window as unknown as W).__lara!.debugState())
  const bubble = page.getByRole('status', { name: 'LaRa のひとこと' }).last()

  await page.goto('#/')
  await ready()
  // 砂浜のどこかに置かれる。お店の中を見ている画面のままで見えていて、ボタンの下になっていない（指で押せる）
  await expect.poll(async () => (await state()).treasure?.at ?? null, { timeout: 15_000 }).not.toBeNull()
  const at = await page.evaluate(() => (window as unknown as W).__lara!.debugHotspotScreenPos('treasure'))
  expect(at, 'the find can be tapped').not.toBeNull()
  const vp = page.viewportSize()!
  expect(at!.x > 22 && at!.x < vp.width - 22 && at!.y > 22 && at!.y < vp.height - 22, `on screen: ${JSON.stringify(at)}`).toBe(true)
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [at!.x, at!.y])).toBe('CANVAS')
  // 前の「画面に浮かぶボタン」は、3D のホームにはもう無い
  await expect(page.getByRole('button', { name: '何か落ちてる' })).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-beach-find.png` })
  // 小さな光だけでは気づきにくいので、あいさつのあとで LaRa が 1 回だけ教えてくれる（その日はもう言わない）
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  await expect(bubble).toHaveText(loose(new RegExp(`^(${VOICE_LINES['find.hint'].flat().map(esc).join('|')})$`)), { timeout: 45_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.home.findHint'))).toBe(iso(daysAgo(0)))
  await expect(bubble).toHaveCount(0, { timeout: 15_000 })

  // タップ: LaRa がドアから出て、拾いに行く
  await page.mouse.click(at!.x, at!.y)
  await expect.poll(async () => (await state()).treasure?.going ?? null, { timeout: 5_000 }).toBe(true)
  await expect.poll(async () => (await state()).area, { timeout: 15_000 }).toMatch(/going-out|outside/)
  // 着いて、しゃがんで、拾う: アルバムに入って、LaRa がひとこと。砂浜からは消える
  await expect(page.getByText('を拾った！アルバムに入れたよ')).toBeVisible({ timeout: 90_000 })
  await expect(bubble).toBeVisible({ timeout: 5_000 })
  await page.screenshot({ path: `screenshots/${info.project.name}-beach-found.png` })
  const album = await page.evaluate(() => JSON.parse(localStorage.getItem('lara.album') ?? '{}') as { pickedOn?: string; treasures?: Record<string, number> })
  expect(album.pickedOn).toBe(iso(daysAgo(0)))
  expect(Object.values(album.treasures ?? {})).toEqual([1])
  await expect.poll(async () => (await state()).treasure, { timeout: 5_000 }).toBeNull()

  // 1 日 1 つ: 開き直しても、もう落ちていない
  await page.reload()
  await ready()
  await page.waitForTimeout(2500)
  expect((await state()).treasure).toBeNull()
  expect(errors, errors.join('\n')).toEqual([])
})

test('gacha: LaRa says once that the machine can be turned, a recorded day is one turn, and what comes out can be seen right away', async ({ page }, info) => {
  test.setTimeout(240_000)
  type G = { on: boolean; watching: boolean; wear: string[] }
  type W = { __lara?: { debugState(): { figure: boolean; gacha: G }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshGacha: true })
  await page.goto('#/')
  await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(12))
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as W).__lara!.debugGoto('mailbox'))
  // まだまわしたことがなくて、まわせる人には、LaRa が 1 回だけ教えてくれる
  await expect(page.getByRole('status', { name: 'LaRa のひとこと' }).last()).toHaveText(loose(new RegExp(`^(${VOICE_LINES['gacha.hint'].flat().join('|')})$`)), { timeout: 60_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.home.gachaHint'))).toBe('1')

  // 画面のボタンは増やさない（キーボードと読み上げの人には、ボタンがある）
  const open = page.getByRole('button', { name: 'ガチャ', exact: true })
  await open.focus()
  await page.keyboard.press('Enter')
  const panel = page.getByTestId('gacha-panel'), got = page.getByTestId('gacha-got')
  await expect(panel).toHaveAttribute('data-stage', 'ready')
  // テストのデータの「記録をつけた日」は 3 日
  await expect(page.getByTestId('gacha-left')).toHaveText('あと 3 回')
  await expect(panel).toContainText('記録をつけた日に 1 回')
  // 原っぱのもの 4 つは、もう出ていることにする（何が出るかは、持っているもので決まる。ここでは、つけるものが続けて出る）
  await page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { owned?: object }
    localStorage.setItem('lara.shells', JSON.stringify({ ...b, owned: { ...b.owned, ...Object.fromEntries(['yard-fountain', 'yard-moonlamp', 'yard-kinoko', 'yard-kakashi'].map((id) => [id, '2027-01-05'])) } }))
    window.dispatchEvent(new Event('lara-shells'))
  })
  await expect(panel).toContainText('16 しゅるいのうち、4 しゅるい')
  await page.getByTestId('gacha-turn').click()
  await expect(got).toHaveAttribute('data-item', 'wear-kazaguruma', { timeout: 15_000 })
  // LuRu がつけるものは、LuRu が来たときに見られる（見にいくボタンは無い）
  await expect(page.getByTestId('gacha-look')).toHaveCount(0)
  await page.getByTestId('gacha-turn').click()
  await expect(got).toHaveAttribute('data-item', 'wear-pochette', { timeout: 15_000 })
  await page.waitForTimeout(700)
  await page.screenshot({ path: `screenshots/${info.project.name}-gacha-got.png` })
  // LaRa がつけるものは、すぐ見られる: ガチャを終えて、カメラが LaRa のそばへ
  await page.getByRole('button', { name: '見てみる' }).click()
  await expect(panel).toHaveCount(0)
  const g = await page.evaluate(() => (window as unknown as W).__lara!.debugState().gacha)
  expect({ on: g.on, wear: [...g.wear].sort() }).toEqual({ on: false, wear: ['wear-kazaguruma', 'wear-pochette'] })
  await page.waitForTimeout(1800)
  await page.screenshot({ path: `screenshots/${info.project.name}-gacha-wear.png` })
  expect(await page.evaluate(() => ({ n: (JSON.parse(localStorage.getItem('lara.gacha') ?? '{}') as { n?: number }).n, owned: Object.keys((JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { owned?: object }).owned ?? {}).filter((id) => !id.startsWith('yard-')).sort() }))).toEqual({ n: 2, owned: ['wear-kazaguruma', 'wear-pochette'] })
  expect(errors).toEqual([])
})

test('fishing: つり takes the camera to the pier — pulling too early or too late loses nothing, a sunk float and ひく！ lands a catch, and it goes in the book', async ({ page }, info) => {
  test.setTimeout(300_000)
  type F = { on: boolean; phase: string; landed: boolean; watching: boolean; shadow: boolean; screen: { x: number; y: number } }
  type W = { __lara?: { debugState(): { figure: boolean; fishing: F | null; area: string }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshFish: true })
  await page.goto('#/')
  await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(12))
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  // LaRa は起きていて、郵便受けの前にいる（気ままに昼寝を始めると、ひとことが言えるまで待つことになる）
  await page.evaluate(() => (window as unknown as W).__lara!.debugGoto('mailbox'))
  const state = async () => (await page.evaluate(() => (window as unknown as W).__lara!.debugState())).fishing!
  const panel = page.getByTestId('fishing-panel'), bait = page.getByTestId('fishing-bait'), pull = page.getByTestId('fishing-pull')
  const book = () => page.evaluate(() => JSON.parse(localStorage.getItem('lara.fish') ?? '{}') as { caught?: Record<string, { n: number; best: number | null; first: string }>; used?: number; taught?: boolean })

  // 竿は桟橋に置いてある。まだ釣りをしたことがない人には、あいさつのあとで LaRa が 1 回だけ教えてくれる
  expect(await state()).toMatchObject({ on: false, phase: 'rest' })
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  await expect(page.getByRole('status', { name: 'LaRa のひとこと' }).last()).toHaveText(loose(new RegExp(`^(${VOICE_LINES['fish.hint'].flat().map(esc).join('|')})$`)), { timeout: 60_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.home.fishHint'))).toBe('1')

  // 「つり」: 下のボタンが釣りのパネルに替わって、カメラが桟橋の先へ。LaRa は桟橋まで見に来る
  await page.getByRole('button', { name: 'つりをする' }).click()
  await expect(panel).toHaveAttribute('data-stage', 'ready')
  await expect(panel).toContainText('沈んだら「ひく！」だよ')
  await expect(bait).toHaveText('えさ あと 10 こ')   // 今日の記録をつけた日は 6 + 4
  await expect(page.getByRole('button', { name: '今日を記録' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  expect((await state()).on).toBe(true)
  await expect.poll(async () => (await state()).watching, { timeout: 90_000 }).toBe(true)
  await page.screenshot({ path: `screenshots/${info.project.name}-fishing-ready.png` })
  // 釣りの間は、桟橋や砂浜にさわっても LaRa は歩いていかない（うきを見たまま）
  const plank = await page.evaluate(() => (window as unknown as { __lara: { debugOutsideScreenPos(x: number, z: number): { x: number; y: number } } }).__lara.debugOutsideScreenPos(1.2, 11.6))
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [plank.x, plank.y]), `the pier is in view: ${JSON.stringify(plank)}`).toBe('CANVAS')
  await page.mouse.click(plank.x, plank.y)
  await page.waitForTimeout(900)
  expect((await state()).watching, 'LaRa keeps watching the float').toBe(true)

  // 投げる: うきが海に落ちる。画面に見えていて、パネルの下になっていない
  await page.getByRole('button', { name: '投げる' }).click()
  await expect(panel).toHaveAttribute('data-stage', /cast|wait/)
  await expect.poll(async () => (await state()).landed, { timeout: 10_000 }).toBe(true)
  await expect(panel).toHaveAttribute('data-stage', 'wait')
  const at = (await state()).screen
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [at.x, at.y]), `the float is in view: ${JSON.stringify(at)}`).toBe('CANVAS')
  // 早すぎた: 逃げられるけれど、えさは減らない（ここで画面を撮ると、絵を撮るのが遅い機械では、その間にうきが沈んでしまう）
  await pull.dispatchEvent('pointerdown')
  await expect(panel).toHaveAttribute('data-stage', 'ready')
  await expect(panel).toContainText('まだ早かったみたい')
  await expect(bait).toHaveText('えさ あと 10 こ')
  // 沈んでも引かない: 逃げられる。えさは減らない
  await page.getByRole('button', { name: '投げる' }).click()
  await expect(panel).toHaveAttribute('data-stage', 'bite', { timeout: 25_000 })
  await expect(panel).toContainText('いまだよ！')
  expect((await state()).phase).toBe('bite')
  await page.screenshot({ path: `screenshots/${info.project.name}-fishing-bite.png` })
  await expect(panel).toContainText('あ、逃げられちゃった', { timeout: 10_000 })
  await expect(bait).toHaveText('えさ あと 10 こ')
  expect((await book()).caught ?? {}).toEqual({})

  // 沈んだら「ひく！」: 釣れる。えさがひとつ減って、図鑑に入る
  await page.getByRole('button', { name: '投げる' }).click()
  await expect(panel).toHaveAttribute('data-stage', 'bite', { timeout: 25_000 })
  await pull.dispatchEvent('pointerdown')
  const card = page.getByTestId('fishing-catch')
  await expect(card).toBeVisible({ timeout: 10_000 })
  const id = (await card.getAttribute('data-fish'))!
  await expect(card).toContainText('はじめて！')
  await expect(bait).toHaveText('えさ あと 9 こ')
  const b = await book()
  expect(Object.keys(b.caught ?? {})).toEqual([id])
  expect(b.caught![id].n).toBe(1)
  expect(b).toMatchObject({ used: 1, taught: true })
  // 釣れたら、貝がらももらえる（めずらしいほど多い。はじめては、おまけつき）。今日の記録をつけた日のおまけ 10 こに足される
  const paid = catchShells(FISH.find((f) => f.id === id)!, b.caught![id].best, true)
  expect(paid).toBeGreaterThan(0)
  await expect(page.getByTestId('fishing-shells')).toHaveText(`貝がら +${paid}`)
  await expect(page.getByTestId('shell-chip')).toHaveAttribute('data-shells', String(10 + paid))
  await page.waitForTimeout(900)
  await page.screenshot({ path: `screenshots/${info.project.name}-fishing-catch.png` })

  // 図鑑: 釣ったものは絵と名前、まだのものは影と手がかり
  await page.getByRole('button', { name: '図鑑' }).click()
  const sheet = page.getByRole('dialog', { name: 'つり図鑑' })
  await expect(sheet).toContainText(`${FISH.length} 種類のうち、1 種類に会えたよ`)
  await expect(sheet.locator('button[data-caught]')).toHaveCount(1)
  await expect(sheet.locator(`button[data-fish="${id}"]`)).toHaveAttribute('data-caught', '')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-fishing-book.png` })
  await sheet.locator('button[data-fish]:not([data-caught])').first().click()
  const detail = page.getByTestId('fish-detail')
  await expect(detail).toContainText('手がかり')
  await expect(page.getByRole('dialog', { name: '？？？' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(detail).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)

  // おわる: いつものボタンに戻る。竿は桟橋に置いたまま
  await page.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: '今日を記録' })).toBeVisible()
  expect(await state()).toMatchObject({ on: false })
  await expect.poll(async () => (await state()).phase, { timeout: 5_000 }).toBe('rest')
  expect(errors, errors.join('\n')).toEqual([])
})

test('shells: the chip opens the catalog — four things a day, a thin purse is told how many more, a bought thing lands on the island, it can be put away, the float can be changed, and bait is topped up once a day', async ({ page }, info) => {
  test.setTimeout(300_000)
  type St = { figure: boolean; decorOn: string[]; decorSeen: string[]; decorShows: number; float: string | null; focus: boolean }
  type W = { __lara?: { debugState(): St; debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }
  type Book = { n: number; owned: Record<string, string>; off: string[]; float: string | null; bait: boolean; visit: boolean; seen: boolean }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshShells: true })
  // 貝がらは 190 こ。うきわと、あひるのうきは、もう持っている
  await page.addInitScript(() => {
    if (localStorage.getItem('lara.shells')) return
    localStorage.setItem('lara.shells', JSON.stringify({ n: 190, owned: { ring: '2027-01-05', 'float-duck': '2027-01-06' }, off: [], float: null, day: null, find: false, visit: false, bait: false, seen: false }))
  })
  await page.goto('#/')
  await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(12))
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as W).__lara!.debugGoto('mailbox'))
  const state = () => page.evaluate(() => (window as unknown as W).__lara!.debugState())
  const book = () => page.evaluate(() => JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as Book)
  const setShells = (n: number) => page.evaluate((to) => { const b = JSON.parse(localStorage.getItem('lara.shells')!) as Book; localStorage.setItem('lara.shells', JSON.stringify({ ...b, n: to })); window.dispatchEvent(new Event('lara-shells')) }, n)
  const chip = page.getByTestId('shell-chip')
  const catalog = page.getByRole('dialog', { name: 'カタログ' })

  // 今日の記録をつけた日は、おまけの貝がら 10 こ（1 日 1 回）。持っている飾りは島に置いてあって、うきはいつもの
  await expect(chip).toHaveAttribute('data-shells', '200')
  await expect(chip).toHaveAccessibleName('貝がら 200 こ。カタログを開く')
  expect((await book()).visit).toBe(true)
  await expect.poll(async () => (await state()).decorOn).toEqual(['ring'])
  expect((await state()).float).toBe('plain')
  // カタログをまだ開いたことがない人には、買えるだけたまったら LaRa が 1 回だけ教えてくれる
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  await expect(page.getByRole('status', { name: 'LaRa のひとこと' }).last()).toHaveText(loose(new RegExp(`^(${VOICE_LINES['shell.hint'].flat().map(esc).join('|')})$`)), { timeout: 60_000 })
  expect(await page.evaluate(() => localStorage.getItem('lara.home.shellHint'))).toBe('1')

  // カタログ: 今日の 4 つ（日付で決まる）。持っているものは「もっているよ」
  const day = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })
  const today4 = dailyCatalog(day)
  expect(today4).toHaveLength(4)
  await chip.click()
  await expect(catalog).toBeVisible()
  await expect(page.getByTestId('catalog-shells')).toHaveText('貝がら 200 こ')
  await expect(catalog).toContainText('釣り・浜辺のたからもの・記録をつけた日のおまけで、たまるよ。')
  const cells = page.getByTestId('catalog-island').locator('button[data-item]')
  await expect(cells).toHaveCount(4)
  expect(await cells.evaluateAll((els) => els.map((e) => e.getAttribute('data-item')))).toEqual(today4.map((i) => i.id))
  for (const i of today4) await expect(catalog.locator(`ul.grid button[data-item="${i.id}"]`)).toContainText(['ring', 'float-duck'].includes(i.id) ? 'もっているよ' : String(i.price))
  expect((await book()).seen).toBe(true)
  await expect(page.getByTestId('catalog-count')).toHaveText(`カタログとお礼の品は、${CATALOG_ALL} このうち 2 こ`)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-shells-catalog.png` })

  // えらぶ → 絵と説明と値段。「これにする」で買える: 貝がらが減って、カタログが閉じて、島に置かれる（うきなら、釣りのうきが替わる）
  const [first, second] = today4.filter((i) => !['ring', 'float-duck'].includes(i.id))
  await catalog.locator(`ul.grid button[data-item="${first.id}"]`).click()
  const detail = page.getByTestId('catalog-item')
  await expect(detail).toHaveAttribute('data-item', first.id)
  await expect(detail).toContainText(first.note)
  await expect(detail).toContainText(first.where)
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-shells-item.png` })
  await recordSays(page)
  await detail.getByRole('button', { name: `${first.price} こで、これにする` }).click()
  // 買えたら、貝がらはすぐ減る。シートは閉じる動きのあとで消える（3D が重い機械では、飾りを出す間ゆっくりになる）
  await expect(chip).toHaveAttribute('data-shells', String(200 - first.price))
  await expectSaid(page, first.kind === 'float' ? `${first.name}に替えたよ` : `${first.name}を、${first.where}に置いたよ`)
  await expect(detail).toHaveCount(0, { timeout: 20_000 })
  await expect(catalog).toHaveCount(0, { timeout: 20_000 })
  if (first.kind === 'float') await expect.poll(async () => (await state()).float).toBe(first.id)
  else {
    // 飾りは、カメラがそこへ寄ってから、ぽんと現れる。少ししたら、いつもの眺めに戻る
    expect((await state()).decorShows, 'the camera goes to see it').toBe(1)
    await expect.poll(async () => (await state()).decorSeen).toEqual(expect.arrayContaining(['ring', first.id]))
    expect((await state()).decorOn).toEqual(expect.arrayContaining(['ring', first.id]))
  }
  // LaRa のひとことは、いつもの眺めに戻ってから
  await expectSaid(page, first.line)
  await expect.poll(async () => (await state()).focus).toBe(false)
  expect((await book()).owned[first.id]).toBe(day)
  await page.screenshot({ path: `screenshots/${info.project.name}-shells-bought.png` })

  // 貝がらが足りないとき: 押せないボタンは出さずに、あといくつかを言う（えさのおかわりも同じ）
  await setShells(3)
  await chip.click()
  await expect(page.getByTestId('catalog-shells')).toHaveText('貝がら 3 こ')
  await expect(catalog.locator(`ul.grid button[data-item="${first.id}"]`)).toContainText('もっているよ')
  await catalog.locator(`ul.grid button[data-item="${second.id}"]`).click()
  await expect(page.getByTestId('catalog-short')).toHaveText(`貝がらが、あと ${second.price - 3} こ たりないよ`)
  await expect(detail.getByRole('button')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(detail).toHaveCount(0)
  const baitBox = page.getByTestId('catalog-bait')
  await expect(baitBox).toContainText('貝がらが、あと 7 こ たりないよ')
  await expect(baitBox.getByRole('button')).toHaveCount(0)

  // えさのおかわり: 10 こで、今日のえさが 3 つふえる。1 日 1 回
  await setShells(25)
  await baitBox.getByRole('button', { name: '10 こで、おかわり' }).click()
  await expect(baitBox).toContainText('今日は、もうおかわりしたよ。また明日ね')
  await expect(baitBox.getByRole('button')).toHaveCount(0)
  await expect(page.getByTestId('catalog-shells')).toHaveText('貝がら 15 こ')
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('lara.fish') ?? '{}') as { more?: number }).more)).toBe(3)

  // もちもの: 飾りは、しまえる / また置ける
  const mine = page.getByTestId('catalog-mine')
  await expect(page.getByTestId('catalog-count')).toHaveText(`カタログとお礼の品は、${CATALOG_ALL} このうち 3 こ`)
  const ring = mine.getByRole('switch', { name: 'うきわを置く' })
  await expect(ring).toBeChecked()
  await expect(mine.locator('li[data-item="ring"]')).toContainText('桟橋に置いてあるよ')
  await ring.uncheck({ force: true })
  await expect(mine.locator('li[data-item="ring"]')).toContainText('しまってあるよ')
  await expect.poll(async () => (await state()).decorOn).not.toContain('ring')
  await ring.check({ force: true })
  await expect.poll(async () => (await state()).decorOn).toContain('ring')
  // うきは、持っているものから選ぶ（いつものうきにも戻せる）
  const duck = mine.locator('button[data-float="float-duck"]'), plain = mine.locator('button[data-float="plain"]')
  if (first.kind !== 'float') await expect(plain).toHaveAttribute('aria-checked', 'true')
  await duck.click()
  await expect(duck).toHaveAttribute('aria-checked', 'true')
  await expect(duck).toContainText('つかっているよ')
  await expect.poll(async () => (await state()).float).toBe('float-duck')
  await mine.scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-shells-mine.png` })
  await plain.click()
  await expect.poll(async () => (await state()).float).toBe('plain')
  await duck.click()
  await page.keyboard.press('Escape')
  await expect(catalog).toHaveCount(0, { timeout: 20_000 })   // 3D が重い機械では、うきを替える間ゆっくりになる

  // 開き直しても、そのまま（この端末に覚えている）。来た日のおまけは 1 日 1 回なので、もうふえない
  await page.reload()
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  await expect(chip).toHaveAttribute('data-shells', '15')
  await expect.poll(async () => (await state()).float).toBe('float-duck')
  expect((await state()).decorOn).toEqual(expect.arrayContaining(['ring']))
  // 釣りのえさは、おかわりのぶんだけ多い（今日の記録をつけた日の 10 こ + 3 こ）
  await page.evaluate(() => { const l = (window as unknown as W).__lara!; l.debugSetHour(12); l.debugGoto('mailbox') })
  await page.getByRole('button', { name: 'つりをする' }).click()
  await expect(page.getByTestId('fishing-bait')).toHaveText('えさ あと 13 こ')
  expect(errors, errors.join('\n')).toEqual([])
})

test('shared island: what the other owner did shows up here, mine reaches them, neither loses anything — and what LaRa said stays on this phone', async ({ page }, info) => {
  test.setTimeout(180_000)
  type W = { __lara?: { debugState(): { figure: boolean; room: { spots: Record<string, string>; wall: string | null }; decorOn: string[] }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // もうひとりのスマホの島が、先にサーバーにある: 貝がら 50 こ・うきわ・ゴムの木を置いて、つりも 1 匹
  const book = { off: [], float: null, day: null, find: false, visit: false, bait: false, seen: true }
  const shopPlay: ShopPlay = { writes: 0, row: { rev: 4, data: { v: 1, by: { other: 4 },
    shells: { ...book, n: 50, owned: { ring: '2026-12-21', plant: '2026-12-22' } }, room: { wall: null, floor: null, rug: null, spots: { right: 'plant' } },
    fish: { caught: { [FISH[0].id]: { n: 2, best: 20, first: '2026-12-22' } }, day: null, used: 0, more: 0, taught: true } } } }
  await stubSupabase(page, { shopPlay })
  // このスマホの島: 貝がら 30 こ・クッションを同じ場所に置いてある・LaRa が言ったこと
  await page.addInitScript((shells) => {
    if (localStorage.getItem('lara.shells')) return
    localStorage.setItem('lara.shells', JSON.stringify(shells))
    localStorage.setItem('lara.room', JSON.stringify({ wall: null, floor: null, rug: null, spots: { right: 'cushion' } }))
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem('lara.album', JSON.stringify({ outfits: {}, sayings: [{ text: 'ないしょの予定、がんばってね', date: day }], treasures: { acorn: 1 }, pickedOn: day }))
  }, { ...book, n: 30, owned: { cushion: '2026-12-23' } })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as W).__lara!; l.debugSetHour(12); l.debugGoto('mailbox') })
  const chip = page.getByTestId('shell-chip')
  const state = () => page.evaluate(() => (window as unknown as W).__lara!.debugState())
  const row = () => shopPlay.row as { data: { shells: { n: number; owned: Record<string, string> }; finds: Record<string, unknown> }; rev: number }

  // はじめてひとつになったら、知らせる。貝がらは 50 + 30（+ 今日の記録のおまけ 10）。同じ場所の家具は、先にあったほう
  await expect(page.getByText('ふたりの島が、ひとつになったよ〜')).toBeVisible({ timeout: 15_000 })
  await expect(chip).toHaveAttribute('data-shells', '90')
  await expect.poll(async () => (await state()).room.spots).toEqual({ right: 'plant' })
  await expect.poll(async () => (await state()).decorOn).toEqual(['ring'])
  await page.screenshot({ path: `screenshots/${info.project.name}-shared-island.png` })
  // 相手にも、こっちの分が届く。LaRa が言ったことは、送らない
  await expect.poll(() => row().data.shells.n, { timeout: 15_000 }).toBe(90)
  expect(Object.keys(row().data.shells.owned).sort()).toEqual(['cushion', 'plant', 'ring'])
  expect(row().data.finds).toMatchObject({ treasures: { acorn: 1 } })
  expect(JSON.stringify(row().data)).not.toContain('ないしょ')

  // 相手が続きを遊んだ（貝がら +5・ゴムの木をクッションに置きかえ）。こっちが開いたままでも、そのうち出てくる（電波が戻ったときにも見に行く）
  const now = row()
  shopPlay.row = { rev: now.rev + 1, data: { ...now.data, shells: { ...now.data.shells, n: 95 }, room: { wall: null, floor: null, rug: null, spots: { right: 'cushion' } } } }
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(chip).toHaveAttribute('data-shells', '95')
  await expect.poll(async () => (await state()).room.spots).toEqual({ right: 'cushion' })
  // 2 回目からは、いちいち知らせない。語録は、このスマホに残っている
  await page.reload()
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  await expect(chip).toHaveAttribute('data-shells', '95')
  await page.waitForTimeout(1500)
  await expect(page.getByText('ふたりの島が、ひとつになったよ〜')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('lara.album'))).toContain('ないしょの予定')
  expect(errors, errors.join('\n')).toEqual([])
})

test('shared island: before the database is updated everything works as it did, on this phone only, and the app asks just once', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const shopPlay: ShopPlay = { row: 'missing', reads: 0, writes: 0 }
  await stubSupabase(page, { shopPlay })
  await page.goto('#/settings')
  await expect(page.getByRole('heading', { name: '設定' }).first()).toBeVisible()
  await expect.poll(() => shopPlay.reads).toBe(1)
  await page.evaluate(() => { localStorage.setItem('lara.shells', JSON.stringify({ n: 7, owned: {} })); window.dispatchEvent(new Event('lara-shells')); window.dispatchEvent(new Event('online')) })
  await page.waitForTimeout(5000)   // 遊んで 4 秒たっても、もう聞かない
  expect(shopPlay).toMatchObject({ reads: 1, writes: 0 })
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lara.shells')!).n)).toBe(7)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(errors, errors.join('\n')).toEqual([])
})

test('room: bought furniture lands in the shop, 模様替え moves it between marked spots, wallpaper changes at once, LaRa uses what is placed, and it all stays after a reload', async ({ page }, info) => {
  test.setTimeout(360_000)
  type Room = { wall: string | null; floor: string | null; rug: string | null; spots: Record<string, string>; seen: string[]; edit: boolean; skins: { wall: boolean; floor: boolean; rug: boolean }; use: string | null }
  type W = { __lara?: { debugState(): { figure: boolean; state: string; room: Room }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { shopPlay: alone() })
  await page.goto('#/')
  await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
  // 今日のカタログ（お店の中のもの 4 つ）は日付で決まる: 今日買う家具とかべ紙（か、ゆか・ラグ）と、前から持っているもの（今日の棚に無いもの）を決める
  const day = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })
  const shelf = dailyRoomCatalog(day), onShelf = new Set(shelf.map((i) => i.id))
  const furn = shelf.find((i) => i.kind === 'furn')!, skin = shelf.find((i) => i.kind === 'wall' || i.kind === 'floor' || i.kind === 'rug')!
  expect(furn && skin, 'every day sells a piece of furniture and a wallpaper, floor or rug').toBeTruthy()
  const kind = skin.kind as 'wall' | 'floor' | 'rug'
  const seat = onShelf.has('cushion') ? 'stove' : 'cushion', art = onShelf.has('clock') ? 'neon' : 'clock'
  const artName = ITEMS.find((i) => i.id === art)!.name, seatName = ITEMS.find((i) => i.id === seat)!.name
  // 貝がらは 290 こ（今日の記録をつけた日のおまけ 10 こで、300 こになる）。クッション（か、ストーブ）と かべ時計（か、ネオン）は前に買って、置いてある。覚えた中身に知らない品がまじっていても、こわれない
  await page.evaluate(({ seat, art }) => {
    localStorage.setItem('lara.shells', JSON.stringify({ n: 290, owned: { [seat]: '2027-01-05', [art]: '2027-01-06' }, off: [], float: null, day: null, find: false, visit: false, bait: false, seen: true }))
    localStorage.setItem('lara.room', JSON.stringify({ wall: 'wall-nope', floor: null, rug: null, spots: { right: seat, wallLeft: art, nook: 'ghost', attic: seat } }))
    localStorage.removeItem('lara.home.roomHint')
  }, { seat, art })
  await page.reload()
  await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(12))
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as W).__lara!.debugGoto('mailbox'))
  const room = () => page.evaluate(() => (window as unknown as W).__lara!.debugState().room)
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('lara.room') ?? '{}') as { wall: string | null; floor: string | null; rug: string | null; spots: Record<string, string> })
  const chip = page.getByTestId('shell-chip')
  const catalog = page.getByRole('dialog', { name: 'カタログ' })
  const editBtn = page.getByRole('button', { name: '模様替えをする' })
  const panel = page.getByTestId('room-panel')
  const slot = (id: string) => page.locator(`[data-testid="room-slot"][data-slot="${id}"]`)

  // 置いてあったものは、開いたときから置いてある。持っていないもの・知らない場所は、出さない
  await expect(chip).toHaveAttribute('data-shells', '300')
  await expect.poll(async () => (await room()).spots).toEqual({ right: seat, wallLeft: art })
  expect((await room()).seen.sort()).toEqual([seat, art].sort())
  expect(await room()).toMatchObject({ wall: null, edit: false, skins: { wall: false, floor: false, rug: false } })
  // LaRa は、置いた家具を使う（クッションなら座って本を読む、ストーブならあたる）
  const use = FURN_USE[seat]
  await page.evaluate((act) => (window as unknown as W).__lara!.debugGoto(act), use.act)
  expect(await page.evaluate(() => (window as unknown as W).__lara!.debugState().state)).toBe(use.act)
  expect((await room()).use).toBe('right')
  await page.waitForTimeout(900)
  await page.screenshot({ path: `screenshots/${info.project.name}-room-use.png` })

  // カタログの「お店の中のもの」: 今日の 4 つ。家具を買うと、空いている最初の場所（棚の下）に、ぽんと置かれる
  await chip.click()
  await expect(catalog).toBeVisible()
  const cells = page.getByTestId('catalog-room').locator('button[data-item]')
  expect(await cells.evaluateAll((els) => els.map((e) => e.getAttribute('data-item')))).toEqual(shelf.map((i) => i.id))
  await page.getByTestId('catalog-room').scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-room-catalog.png` })
  await cells.and(page.locator(`[data-item="${furn.id}"]`)).click()
  const detail = page.getByTestId('catalog-item')
  await expect(detail).toContainText(furn.note)
  await expect(detail).toContainText('お店の中')
  await recordSays(page)
  await detail.getByRole('button', { name: `${furn.price} こで、これにする` }).click()
  await expectSaid(page, `${furn.name}を、棚の下に置いたよ`)
  await expect(catalog).toHaveCount(0, { timeout: 20_000 })   // 3D が重い機械では、家具を出す間、閉じる動きがゆっくりになる
  await expect(chip).toHaveAttribute('data-shells', String(300 - furn.price))
  expect((await room()).spots).toEqual({ nook: furn.id, right: seat, wallLeft: art })
  // LaRa のひとこと。はじめての家具のときは、「模様替え」のことも 1 回だけ教えてくれる
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const roomHint = new RegExp(`^(${VOICE_LINES['room.hint'].flat().map(esc).join('|')})$`)
  await expectSaid(page, furn.line)
  await expectSaid(page, roomHint)
  const said = await saidSoFar(page)
  expect(said.findIndex((t) => t.includes(furn.line)), said.join(' / ')).toBeLessThan(said.findIndex((t) => roomHint.test(t)))
  expect(await page.evaluate(() => localStorage.getItem('lara.home.roomHint'))).toBe('1')
  await expect.poll(async () => (await room()).seen).toContain(furn.id)
  expect((await saved()).spots).toEqual({ nook: furn.id, right: seat, wallLeft: art })

  // 模様替え: 置き場所ごとに、押せる丸いボタンが出る（床 6 つ・かべ 2 つ）。ほかのボタンは、いったんしまう
  await editBtn.click()
  await expect(panel).toBeVisible()
  await expect(panel).toContainText('しるしの場所を押して、置くものをえらんでね。')
  expect((await room()).edit).toBe(true)
  await expect(page.getByTestId('room-slot')).toHaveCount(8)
  await expect(page.getByRole('button', { name: '今日を記録' })).toHaveCount(0)
  await expect(editBtn).toHaveCount(0)
  await expect(slot('nook')).toHaveAttribute('data-item', furn.id)
  await expect(slot('nook')).toHaveAccessibleName(`棚の下（${furn.name}を置いてあるよ）。置くものをえらぶ`)
  await expect(slot('front')).toHaveAccessibleName('入口のまん中（空いているよ）。置くものをえらぶ')
  const view = page.viewportSize()!
  for (const id of ['nook', 'cornerL', 'front', 'frontR', 'mid', 'right', 'wallBack', 'wallLeft']) {
    await expect(slot(id)).toBeVisible()
    const box = (await slot(id).boundingBox())!
    expect(box.width, `${id}: big enough to press`).toBeGreaterThanOrEqual(44)
    expect(box.x + box.width / 2, `${id}: on the screen`).toBeGreaterThan(0)
    expect(box.x + box.width / 2, `${id}: on the screen`).toBeLessThan(view.width)
    expect(box.y, `${id}: below the top buttons`).toBeGreaterThan(60)
  }
  await page.waitForTimeout(700)
  await page.screenshot({ path: `screenshots/${info.project.name}-room-edit.png` })

  // 空いている場所を押す → 持っている家具から選ぶ。ほかの場所にあるものは、そこから動かす
  await slot('front').click()
  const sheet = page.getByTestId('room-slot-sheet')
  await expect(page.getByRole('dialog', { name: '入口のまん中に置くもの' })).toBeVisible()
  await expect(sheet.locator('button[data-item]')).toHaveCount(2)
  await expect(sheet.locator(`button[data-item="${furn.id}"]`)).toContainText('いまは「棚の下」にあるよ')
  await expect(sheet.locator(`button[data-item="${furn.id}"]`)).toContainText('ここへ動かす')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-room-slot.png` })
  await sheet.locator(`button[data-item="${furn.id}"]`).click()
  // シートの閉じる動きは、混んだ機械ではゆっくりになる（ほかのシートと同じだけ待つ）
  await expect(sheet).toHaveCount(0, { timeout: 20_000 })
  await expect.poll(async () => (await room()).spots).toEqual({ front: furn.id, right: seat, wallLeft: art })
  await expect(slot('front')).toHaveAttribute('data-item', furn.id)
  await expect(slot('nook')).toHaveAttribute('data-item', '')
  // かべの場所には、かべ飾りだけ
  await slot('wallBack').click()
  await expect(sheet.locator('button[data-item]')).toHaveCount(1)
  await expect(sheet.locator(`button[data-item="${art}"]`)).toContainText(artName)
  await sheet.locator(`button[data-item="${art}"]`).click()
  await expect.poll(async () => (await room()).spots).toEqual({ front: furn.id, right: seat, wallBack: art })
  // 置いてある場所を押す → 「何も置かない」で、しまえる（なくならない）。LaRa が使っていたら、ほかのことを始める
  await slot('right').click()
  await expect(sheet.locator(`button[data-item="${seat}"]`)).toHaveAttribute('aria-checked', 'true')
  await expect(sheet.locator(`button[data-item="${seat}"]`)).toContainText('ここにあるよ')
  await sheet.locator('button[data-item="none"]').click()
  await expect.poll(async () => (await room()).spots).toEqual({ front: furn.id, wallBack: art })
  await expect.poll(async () => (await room()).seen.sort()).toEqual([furn.id, art].sort())
  expect((await room()).use).toBeNull()
  // しまったものは、また置ける
  await slot('mid').click()
  await expect(sheet.locator(`button[data-item="${seat}"]`)).toContainText(seatName)
  await expect(sheet.locator(`button[data-item="${seat}"]`)).toContainText('ここに置く')
  await sheet.locator(`button[data-item="${seat}"]`).click()
  await expect.poll(async () => (await room()).spots).toEqual({ front: furn.id, mid: seat, wallBack: art })

  // かべ紙・ゆか・ラグ: まだ持っていない間は、ボタンを出さない。模様替えの途中でも、カタログで買える → すぐ替わる
  await expect(panel.locator('[data-style-kind]')).toHaveCount(0)
  await chip.click()
  await cells.and(page.locator(`[data-item="${skin.id}"]`)).click()
  await expect(detail).toContainText('替えるところ')
  await recordSays(page)
  await detail.getByRole('button', { name: `${skin.price} こで、これにする` }).click()
  await expectSaid(page, `${skin.name}に替えたよ`)
  await expect(catalog).toHaveCount(0, { timeout: 20_000 })
  await expect.poll(async () => (await room())[kind]).toBe(skin.id)
  expect((await room()).skins[kind]).toBe(true)
  // 持っているものから選ぶ。「いつもの」にも戻せる
  const kindName = { wall: 'かべ紙', floor: 'ゆか', rug: 'ラグ' }[kind]
  await panel.getByRole('button', { name: `${kindName}を替える` }).click()
  const styles = page.getByTestId('room-style-sheet')
  await expect(styles.locator('button[data-style]')).toHaveCount(2)
  await expect(styles.locator(`button[data-style="${skin.id}"]`)).toHaveAttribute('aria-checked', 'true')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-room-style.png` })
  await styles.locator('button[data-style="plain"]').click()
  await expect(styles).toHaveCount(0)
  await expect.poll(async () => (await room()).skins[kind]).toBe(false)
  expect((await room())[kind]).toBeNull()
  await panel.getByRole('button', { name: `${kindName}を替える` }).click()
  await styles.locator(`button[data-style="${skin.id}"]`).click()
  await expect.poll(async () => (await room()).skins[kind]).toBe(true)
  await page.waitForTimeout(900)
  await page.screenshot({ path: `screenshots/${info.project.name}-room-done.png` })

  // 「おわる」で、いつもの画面に戻る
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByTestId('room-slot')).toHaveCount(0)
  expect((await room()).edit).toBe(false)
  await expect(page.getByRole('button', { name: '今日を記録' })).toBeVisible()
  await expect(editBtn).toBeVisible()
  // カタログの「もちもの」に、どこにあるかが出る。「模様替えをする」からも始められる
  await chip.click()
  const mine = page.getByTestId('catalog-room-mine')
  await expect(mine.locator(`li[data-item="${furn.id}"]`)).toContainText('入口のまん中にあるよ')
  await expect(mine.locator(`li[data-item="${skin.id}"]`)).toContainText('つかっているよ')
  await mine.getByRole('button', { name: '模様替えをする' }).click()
  await expect(catalog).toHaveCount(0)
  await expect(panel).toBeVisible()
  await panel.getByRole('button', { name: 'おわる' }).click()

  // 開き直しても、そのまま（この端末に覚えている）
  expect(await saved()).toMatchObject({ [kind]: skin.id, spots: { front: furn.id, mid: seat, wallBack: art } })
  await page.reload()
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  await expect.poll(async () => (await room()).spots).toEqual({ front: furn.id, mid: seat, wallBack: art })
  expect(await room()).toMatchObject({ [kind]: skin.id, edit: false })
  expect((await room()).seen.sort()).toEqual([furn.id, seat, art].sort())
  expect((await room()).skins[kind]).toBe(true)
  expect(errors, errors.join('\n')).toEqual([])
})

test('fishing: the rod on the pier can be tapped; at night LaRa sleeps on and it still works; when the bait is gone there is nothing to cast until tomorrow', async ({ page }, info) => {
  test.setTimeout(300_000)
  type F = { on: boolean; phase: string; landed: boolean; watching: boolean; screen: { x: number; y: number } }
  type W = { __lara?: { debugState(): { figure: boolean; fishing: F | null; area: string; resident: number[] | null; arrived: boolean; state: string }; debugSetHour(h: number | null): void; debugHotspotScreenPos(h: string): { x: number; y: number } | null; residentStatus(): { sleeping: boolean }; goOutside(dest?: [number, number]): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page)
  // えさは、あと 1 つ（今日は記録をつけた日なので 10 個。そのうち 9 個を使ったところから）
  await page.addInitScript(() => {
    if (sessionStorage.getItem('lara.smoke.fishSeeded')) return
    sessionStorage.setItem('lara.smoke.fishSeeded', '1')
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem('lara.fish', JSON.stringify({ caught: { aji: { n: 9, best: 20.5, first: day } }, day, used: 9, taught: true }))
  })
  await page.goto('#/')
  await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(12))
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  const state = async () => (await page.evaluate(() => (window as unknown as W).__lara!.debugState())).fishing!
  const panel = page.getByTestId('fishing-panel'), bait = page.getByTestId('fishing-bait'), pull = page.getByTestId('fishing-pull')

  // まず、届いているトレイ（ポスト）を見終わるまで待つ（見るまでは、外に出てもすぐポストへ戻ってしまって、カメラが落ち着かない）
  await expect.poll(async () => { const s = await page.evaluate(() => (window as unknown as W).__lara!.debugState()); return s.state === 'mailbox' && s.arrived }, { timeout: 60_000 }).toBe(true)
  // LaRa が桟橋まで歩いていくと（桟橋の板をタップしたのと同じ）、カメラもついていって、置いてある釣り竿が見える。押すと釣りが始まる（「つり」のボタンと同じ）
  await page.evaluate(() => (window as unknown as W).__lara!.goOutside([1.05, 13.7]))
  await expect.poll(async () => { const s = await page.evaluate(() => (window as unknown as W).__lara!.debugState()); return s.arrived && (s.resident?.[2] ?? 0) > 13.4 }, { timeout: 90_000 }).toBe(true)
  await page.waitForTimeout(1200)
  const rod = await page.evaluate(() => (window as unknown as W).__lara!.debugHotspotScreenPos('pier'))
  await page.screenshot({ path: `screenshots/${info.project.name}-fishing-pier.png` })
  expect(rod, 'the rod is on screen').not.toBeNull()
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [rod!.x, rod!.y])).toBe('CANVAS')
  await page.mouse.click(rod!.x, rod!.y)
  await expect(panel).toHaveAttribute('data-stage', 'ready')
  await expect(panel).toContainText('さあ、何が釣れるかな')
  await expect(panel).toContainText('記録をつけた日は、ふしぎな生きものも来るよ')
  await expect(bait).toHaveText('えさ あと 1 こ')
  await page.getByRole('button', { name: 'やめる' }).click()
  await expect(panel).toHaveCount(0)

  // 夜中: LaRa は寝ている。釣りは、起こさずにそのままできる（LaRa は見に来ない）
  await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(2))
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__lara!.residentStatus().sleeping), { timeout: 120_000 }).toBe(true)
  await page.getByRole('button', { name: 'つりをする' }).click()
  await expect(panel).toHaveAttribute('data-stage', 'ready')
  await page.getByRole('button', { name: '投げる' }).click()
  await expect(panel).toHaveAttribute('data-stage', 'bite', { timeout: 25_000 })
  await pull.dispatchEvent('pointerdown')
  await expect(page.getByTestId('fishing-catch')).toBeVisible({ timeout: 10_000 })
  expect(await page.evaluate(() => (window as unknown as W).__lara!.residentStatus().sleeping)).toBe(true)
  expect((await state()).watching).toBe(false)
  // えさを使い切った: 「もう 1 回」は出ない。図鑑は見られる
  await expect(bait).toHaveText('えさ あと 0 こ')
  await expect(page.getByRole('button', { name: 'もう 1 回' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '図鑑' })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-fishing-night.png` })
  await page.getByRole('button', { name: 'おわる' }).click()
  // もう一度開いても、今日はもう投げられない（明日また 10 個）。減るものは何も無い
  await page.getByRole('button', { name: 'つりをする' }).click()
  await expect(panel).toContainText('今日のえさは、おしまい')
  await expect(panel).toContainText('また明日、釣ろうね')
  await expect(page.getByRole('button', { name: '投げる' })).toHaveCount(0)
  await page.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  expect(errors, errors.join('\n')).toEqual([])
})

test('fishing: with reduced motion the float sinks without teasing and waits a long time for the pull', async ({ page }) => {
  test.setTimeout(180_000)
  type F = { on: boolean; phase: string; landed: boolean }
  type W = { __lara?: { debugState(): { figure: boolean; fishing: F | null }; debugSetHour(h: number | null): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(12))
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  const panel = page.getByTestId('fishing-panel')
  await page.getByRole('button', { name: 'つりをする' }).click()
  await page.getByRole('button', { name: '投げる' }).click()
  // ちょんちょん無しで、すぐ沈む。4 秒待ってくれる（2.5 秒たっても、まだ間に合う）
  await expect(panel).toHaveAttribute('data-stage', 'bite', { timeout: 5_000 })
  await page.waitForTimeout(2500)
  await expect(panel).toHaveAttribute('data-stage', 'bite')
  await page.getByTestId('fishing-pull').dispatchEvent('pointerdown')
  await expect(page.getByTestId('fishing-catch')).toBeVisible({ timeout: 5_000 })
  await page.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  expect(errors, errors.join('\n')).toEqual([])
})

test('beach find: while LaRa sleeps, a tap picks it up on the spot (she is not woken)', async ({ page }) => {
  test.setTimeout(120_000)
  type T = { at: [number, number]; going: boolean; gone: boolean } | null
  type W = { __lara?: { debugState(): { figure: boolean; treasure: T; area: string; state: string }; debugSetHour(h: number | null): void; debugHotspotScreenPos(h: string): { x: number; y: number } | null } }
  await stubSupabase(page)
  await page.addInitScript(() => { if (!sessionStorage.getItem('lara.smoke.keepTreasure')) { sessionStorage.setItem('lara.smoke.keepTreasure', '1'); localStorage.removeItem('lara.album') } })
  await page.goto('#/')
  await page.waitForFunction(() => !!(window as unknown as W).__lara, null, { timeout: 20_000 })
  // 夜中の 2 時: LaRa は寝ている
  await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(2))
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  const state = () => page.evaluate(() => (window as unknown as W).__lara!.debugState())
  await expect.poll(async () => (await state()).treasure?.at ?? null, { timeout: 15_000 }).not.toBeNull()
  const at = await page.evaluate(() => (window as unknown as W).__lara!.debugHotspotScreenPos('treasure'))
  expect(at).not.toBeNull()
  await recordSays(page)
  await page.mouse.click(at!.x, at!.y)
  await expect(page.getByText('を拾った！アルバムに入れたよ')).toBeVisible({ timeout: 5_000 })
  expect((await state()).area).toBe('inside')
  // 寝ているので、LaRa は起こされず、拾ったもののひとことも言わない（寝言や、ベッドへ行く途中でつまずいたときのひとことは、言うことがある）
  await page.waitForTimeout(1500)
  expect((await state()).state).toBe('sleep')
  const said = (await saidSoFar(page)).join('\n')
  expect(TREASURES.filter((x) => said.includes(x.line))).toEqual([])
  await expect.poll(async () => (await state()).treasure, { timeout: 5_000 }).toBeNull()
})

test('3D home: sound wakes on the first tap (waves, footsteps, ukulele), follows LaRa outside, and the 音 switch turns it off', async ({ page }) => {
  test.setTimeout(180_000)
  type D = { enabled: boolean; active: boolean; state: string; ambient: boolean; want: { outside: number; night: boolean } | null; counts: Record<string, number> }
  type W = { __lara: { debugState(): { figure: boolean; area: string; shell: number }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugHotspotScreenPos(h: string): { x: number; y: number } | null }; __laraSound: { debug(): D } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const snd = () => page.evaluate(() => (window as unknown as W).__laraSound.debug())
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  // 夜（20〜6 時）は虫の声が重なる。夜かどうかは、いまの本当の時刻で決まる（debugSetHour は LaRa の過ごし方だけを変える）。
  // GitHub の機械は UTC なので、日本の朝〜昼すぎに走ると「夜」になる。どちらの時間に走っても、時計のとおりであることを確かめる
  // 夜かどうかは、本物の日の入りで決まる（ブラウザの時計で。テストを回す時刻や時差に左右されない）
  const night = async () => {
    const [y, mo, d, h, mi] = await page.evaluate(() => { const n = new Date(); return [n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes()] })
    return dayPart(new Date(y, mo, d, h, mi)) === 'night'
  }
  // 画面に触れるまでは、音の出口を作らない（ブラウザの決まり。電池も使わない）
  expect(await snd()).toMatchObject({ enabled: true, active: true, state: 'none', ambient: false, want: { outside: 0, night: await night() } })
  // 最初のタップ（家具）で目を覚まし、そのタップの音から鳴る。お店の中では、波が遠くにかすかに
  const clips = await page.evaluate(() => (window as unknown as W).__lara.debugHotspotScreenPos('clips'))
  await page.mouse.click(clips!.x, clips!.y)
  await expect.poll(async () => { const d = await snd(); return d.state === 'running' && d.ambient }, { timeout: 5_000 }).toBe(true)
  expect((await snd()).counts.tap, 'the very first tap already makes its sound').toBe(1)
  // LaRa がウクレレを弾いている間は、手の動きに合わせてじゃらんと鳴る
  await page.evaluate(() => (window as unknown as W).__lara.debugGoto('ukulele'))
  await expect.poll(async () => (await snd()).counts.strum ?? 0, { timeout: 10_000 }).toBeGreaterThanOrEqual(4)
  // カウンターからドアまで歩かせる（数メートル。足が着くたびに 1 回 = 約 0.35 秒に 1 回鳴る）
  await page.evaluate(() => (window as unknown as W).__lara.debugGoto('counter'))
  await page.getByRole('button', { name: 'お店の外へ' }).press('Enter')
  await expect.poll(async () => (await snd()).counts.click ?? 0, { timeout: 3_000 }).toBe(1)
  // 歩けば足音、外へ出ればお店に壁と屋根がかぶさる音、波は近くに
  await page.waitForFunction(() => { const s = (window as unknown as W).__lara.debugState(); return s.area === 'outside' && s.shell === 1 }, null, { timeout: 45_000 })
  const out = await snd()
  expect(out.counts.step, 'footsteps on the way to the door').toBeGreaterThan(3)
  expect(out.counts.shell, 'the walls and roof pop up once').toBe(1)
  expect(out.want).toEqual({ outside: 1, night: await night(), rain: 0 })
  // 設定へ移ると（ホームを離れると）、波は止まり、音の出口も休む
  await page.getByRole('link', { name: '設定', exact: true }).click()
  await expect(page).toHaveURL(/#\/settings$/)
  await expect.poll(async () => { const d = await snd(); return !d.active && !d.ambient && d.state === 'suspended' }, { timeout: 5_000 }).toBe(true)
  // 「音」をオフにすると、ホームへ戻って触っても鳴らない
  const sw = page.getByRole('switch', { name: '音', exact: true })
  await expect(sw).toBeChecked()
  await sw.uncheck({ force: true })   // 見えているのは上にかぶせたつまみ。ほかのスイッチのテストと同じ押し方
  await expect(sw).not.toBeChecked()
  await expect(page.getByText('オフ: 音は出ません')).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lara.settings') ?? '{}').sound)).toBe(false)
  await page.goBack()
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
  const before = (await snd()).counts
  await page.getByRole('button', { name: /お店の外へ|お店にもどる/ }).press('Enter')
  await page.waitForTimeout(1500)
  const off = await snd()
  expect(off).toMatchObject({ enabled: false, active: true, state: 'suspended', ambient: false })
  expect(off.counts, 'nothing new was played').toEqual(before)
  expect(errors, errors.join('\n')).toEqual([])
})

test('3D home: real weather — on a rainy day the lamps are on, rain falls, LaRa goes out under an umbrella, and the 天気 switch turns it off', async ({ page }, info) => {
  test.setTimeout(180_000)
  type S = { figure: boolean; area: string; shell: number; prop: string | null; out: { spot: string | null }; weather: { sky: string; fall: number; lamp: number; drops: number } }
  type W = { __lara: { debugState(): S; debugSetHour(h: number | null): void; debugGoto(a: string | null): void }; __laraSound: { debug(): { want: { outside: number; night: boolean; rain?: number } | null } } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const state = () => page.evaluate(() => (window as unknown as W).__lara.debugState())
  await stubSupabase(page, { weather: 'rain' })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  // 気象庁の「いま雨」が、お店に映る: 空がくもり、昼でも灯りがつき、雨つぶが降る。波の音に雨の音が重なる
  await expect.poll(async () => (await state()).weather.sky, { timeout: 10_000 }).toBe('rain')
  const wet = (await state()).weather
  expect(wet.fall, 'how hard it rains follows the observed rainfall').toBeGreaterThan(0.5)
  expect(wet.lamp, 'lamps are lit on a rainy day').toBeGreaterThan(0)
  if (!(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))) expect(wet.drops, 'rain is falling').toBeGreaterThan(300)
  expect((await page.evaluate(() => (window as unknown as W).__laraSound.debug())).want).toMatchObject({ outside: 0, rain: wet.fall })
  // 左上に、いまの空と気温。押すと LaRa が、いまの天気とこのあとの予報を教えてくれる
  const chip = page.getByTestId('weather-chip')
  await expect(chip).toHaveAttribute('data-sky', 'rain')
  await expect(chip).toHaveText('13°')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `screenshots/${info.project.name}-rain-inside.png` })
  await chip.click()
  await expect(page.getByText('いまの宮崎は 雨、12.8℃だよ')).toBeVisible()
  await expect(page.getByText('このあとは「くもり 夜 雨」')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText('雨は 70% くらい。傘、あるといいよ')).toBeVisible({ timeout: 10_000 })
  // 外へ出るときは、傘をさしていく（外では、立っていられる場所にだけ行く）
  await page.getByRole('button', { name: 'お店の外へ' }).press('Enter')
  await page.waitForFunction(() => { const s = (window as unknown as W).__lara.debugState(); return s.area === 'outside' && s.shell === 1 }, null, { timeout: 45_000 })
  expect((await state()).prop, 'LaRa holds an umbrella outside').toBe('umbrella')
  await page.waitForTimeout(2500)
  expect(['sea', 'stroll', 'pier', null]).toContain((await state()).out.spot)
  await page.screenshot({ path: `screenshots/${info.project.name}-rain-outside.png` })
  // 帰ってきたら、傘はたたむ
  await page.getByRole('button', { name: 'お店にもどる' }).click()
  await page.waitForFunction(() => { const s = (window as unknown as W).__lara.debugState(); return s.area === 'inside' && s.shell === 0 }, null, { timeout: 60_000 })
  expect((await state()).prop).not.toBe('umbrella')
  // 設定の「天気」をオフにすると、お店はいつもの晴れに戻る（天気のボタンも出ない）
  await page.getByRole('link', { name: '設定', exact: true }).click()
  const sw = page.getByRole('switch', { name: '天気', exact: true })
  await expect(sw).toBeChecked()
  await expect(page.getByText('出典: 気象庁ホームページ')).toBeVisible()
  await sw.uncheck({ force: true })
  await expect(page.getByText('オフ: お店はいつも晴れ')).toBeVisible()
  await page.goBack()
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
  expect((await state()).weather).toMatchObject({ sky: 'clear', fall: 0, drops: 0 })
  await expect(page.getByTestId('weather-chip')).toHaveCount(0)
  expect(errors, errors.join('\n')).toEqual([])
})

test('records + weather: a day shows its sky, the calendar marks it, analysis compares rainy days, and today is saved', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const saved: Record<string, unknown>[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/day_weather')) saved.push(r.postDataJSON() as Record<string, unknown>) })
  await stubSupabase(page, { weather: 'rain' })
  const t = iso(daysAgo(0)), y = iso(daysAgo(1))
  const shot = (name: string) => page.screenshot({ path: `screenshots/${info.project.name}-weather-${name}.png`, fullPage: true })

  // 今日: いまの空（降っているので雨）と、予報のことば
  await page.goto(`#/menu/${t}`)
  const line = page.getByTestId('day-weather')
  await expect(line).toHaveAttribute('data-sky', 'rain')
  await expect(line).toContainText('くもり 夜 雨')
  await expect(line).toContainText('最高 13℃ ・ 最低 10℃ ・ 雨 13 mm')
  await shot('day')
  // 今日の天気は、記録に付けるために残す（まだ途中の値として）
  await expect.poll(() => saved.length).toBeGreaterThan(0)
  expect(saved[0]).toMatchObject({ day: t, place: '宮崎', sky: 'rain', summary: 'くもり 夜 雨', final: false })

  // きのう: 残してある天気
  await page.goto(`#/menu/${y}`)
  await expect(line).toHaveText(loose(/雨.*最高 11℃ ・ 最低 8℃ ・ 雨 24 mm/))
  // 天気を残していない日は、何も出さない
  await page.goto(`#/menu/${iso(daysAgo(5))}`)
  await expect(page.getByLabel('メモ（任意）')).toBeVisible()
  await expect(line).toHaveCount(0)

  // カレンダー: その日の空が、日付の右上に小さく付く
  await page.goto(`#/menu?m=${y.slice(0, 7)}`)
  await expect(page.getByRole('img', { name: '雨' }).first()).toBeVisible()
  await shot('calendar')

  // 分析: 天気ごとの売れ方と、あしたの予報
  await page.goto('#/menu/stats')
  const card = page.getByTestId('weather-sales')
  await expect(card.getByRole('listitem').filter({ hasText: '晴れ' })).toContainText(loose(/36 個\s*3 日/))
  await expect(card.getByRole('listitem').filter({ hasText: 'くもり' })).toContainText(loose(/35 個\s*2 日/))
  await expect(card.getByRole('listitem').filter({ hasText: '雨' })).toContainText(loose(/30 個\s*3 日/))
  await expect(page.getByTestId('rain-effect')).toContainText('雨の日は、降らない日の 9 割くらい')
  await expect(card).toContainText('出典: 気象庁ホームページ')
  const prep = page.getByTestId('prep-forecast')
  await expect(prep).toContainText('あしたは「雨 夕方から くもり」の予報')
  await expect(prep).toContainText('雨の日は、降らない日の 9 割くらい売れてるよ。少なめでもよさそう')
  await prep.screenshot({ path: `screenshots/${info.project.name}-weather-prep.png` })
  await card.screenshot({ path: `screenshots/${info.project.name}-weather-stats.png` })
  expect(errors, errors.join('\n')).toEqual([])
})

// ---- お知らせ（プッシュ通知）----
/** ブラウザのお知らせのしくみを、にせものに差し替える（テストでは本物の許可も宛先も取れないので） */
async function fakePush(page: Page, permission: 'default' | 'denied' = 'default') {
  await page.addInitScript((perm) => {
    const w = window as unknown as Record<string, unknown>
    let state: string = perm
    w.Notification = class { static get permission() { return state } static async requestPermission() { if (state === 'default') state = 'granted'; return state } }
    w.PushManager = class {}
    let sub: unknown = null
    const made = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/smoke-device', options: { applicationServerKey: null as ArrayBufferLike | null },
      toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/smoke-device', keys: { p256dh: `B${'A'.repeat(86)}`, auth: 'A'.repeat(22) } }),
      unsubscribe: async () => { sub = null; return true },
    }
    const reg = { active: {}, pushManager: { getSubscription: async () => sub, subscribe: async (o: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }) => { made.options.applicationServerKey = o.applicationServerKey.buffer; w.__pushAsked = { userVisibleOnly: o.userVisibleOnly, keyBytes: o.applicationServerKey.length }; sub = made; return made } } }
    Object.defineProperty(navigator.serviceWorker, 'getRegistration', { value: async () => reg })
  }, permission)
}
/**
 * 「お知らせを受け取る」のスイッチを、見えている部分の真ん中で押す。
 * 中の input は読み上げ用の 1px で、スイッチの左はしの外にある。それを force で押すと、少しずれただけで空振りする
 */
const pressNotifySwitch = (page: Page) => page.locator('label').filter({ has: page.getByRole('switch', { name: 'お知らせを受け取る' }) }).click()
/** push_subscriptions の 1 行を覚えておく、にせものの表。送られた書き込みも残す */
async function stubPushTable(page: Page) {
  const state: { row: Record<string, unknown> | null; writes: { method: string; body: Record<string, unknown> | null }[]; tests: unknown[] } = { row: null, writes: [], tests: [] }
  await page.route(`https://${REF}.supabase.co/rest/v1/push_subscriptions**`, (route) => {
    const req = route.request(), m = req.method()
    const one = (req.headers()['accept'] ?? '').includes('object')
    const send = (status: number, rows: unknown[]) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(one ? rows[0] ?? null : rows) })
    if (m === 'GET') return send(200, state.row ? [state.row] : [])
    const body = m === 'DELETE' ? null : req.postDataJSON() as Record<string, unknown>
    state.writes.push({ method: m, body })
    if (m === 'POST') state.row = { id: 'h1000000-0000-4000-8000-000000000001', user_id: USER_ID, morning: true, morning_time: '07:30', weekly: true, fail_count: 0, last_ok_at: null, created_at: ts(0), updated_at: ts(0), ...state.row, ...body }
    else if (m === 'PATCH') state.row = { ...state.row, ...body }
    else if (m === 'DELETE') { state.row = null; return route.fulfill({ status: 204, body: '' }) }
    return send(m === 'POST' ? 201 : 200, [state.row])
  })
  await page.route(`https://${REF}.supabase.co/functions/v1/lara-push`, (route) => {
    state.tests.push(route.request().postDataJSON())
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sent: 1, failed: 0 }) })
  })
  return state
}

test('notify: お知らせ can be turned on for this device, tuned, tried, and turned off', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await fakePush(page)
  await stubSupabase(page)
  const db = await stubPushTable(page)
  await page.goto('#/settings')
  const entry = page.getByRole('link', { name: /お知らせ/ })
  await expect(entry).toContainText('オフ')
  await entry.click()
  await expect(page.getByRole('heading', { name: 'お知らせ' })).toBeVisible()
  const main = page.getByRole('switch', { name: 'お知らせを受け取る' })
  await expect(main).not.toBeChecked()
  await expect(page.getByRole('region', { name: '知らせること' })).toHaveCount(0)

  // オンにする: 許可をもらい、宛先を作り、行に残す（設定は書かない = 表の初期値）
  await main.click({ force: true })
  await expect(page.getByText('お知らせをオンにしたよ')).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __pushAsked: unknown }).__pushAsked)).toEqual({ userVisibleOnly: true, keyBytes: 65 })
  expect(db.writes[0].method).toBe('POST')
  expect(db.writes[0].body).toEqual({ endpoint: 'https://fcm.googleapis.com/fcm/send/smoke-device', p256dh: `B${'A'.repeat(86)}`, auth: 'A'.repeat(22), device: expect.any(String), fail_count: 0 })
  await expect(main).toBeChecked()
  const morning = page.getByRole('switch', { name: '朝の天気と仕込みのヒント' }), weekly = page.getByRole('switch', { name: '週のはじめの手紙' })
  const time = page.getByRole('combobox', { name: '届く時刻' })
  await expect(morning).toBeChecked()
  await expect(weekly).toBeChecked()
  await expect(time).toHaveValue('07:30')
  await page.screenshot({ path: `screenshots/${info.project.name}-notify.png`, fullPage: true })

  // 時刻と中身を変える
  await time.selectOption('06:00')
  await expect.poll(() => db.writes.at(-1)).toEqual({ method: 'PATCH', body: { morning_time: '06:00' } })
  await morning.click({ force: true })
  await expect.poll(() => db.writes.at(-1)).toEqual({ method: 'PATCH', body: { morning: false } })
  await expect(time, 'the letter still needs a time').toBeVisible()
  await weekly.click({ force: true })
  await expect(time).toHaveCount(0)
  await weekly.click({ force: true })

  // ためしに送ってみる
  await page.getByRole('button', { name: 'ためしに送ってみる' }).click()
  await expect(page.getByText('送ったよ。すぐ届くはず')).toBeVisible()
  expect(db.tests).toEqual([{ action: 'test', endpoint: 'https://fcm.googleapis.com/fcm/send/smoke-device' }])

  // 設定の一覧にも「オン」と出る
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page.getByRole('link', { name: /お知らせ/ })).toContainText('オン')
  await page.getByRole('link', { name: /お知らせ/ }).click()

  // オフにする: 行を消して、宛先も手放す
  await pressNotifySwitch(page)
  await expect(page.getByText('お知らせをオフにしたよ')).toBeVisible()
  expect(db.writes.at(-1)).toEqual({ method: 'DELETE', body: null })
  await expect(page.getByRole('region', { name: '知らせること' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'ためしに送ってみる' })).toHaveCount(0)
  expect(errors, errors.join('\n')).toEqual([])
})

test('notify: logging out turns お知らせ off on this device, so the next person here does not get them', async ({ page }) => {
  await fakePush(page)
  await stubSupabase(page)
  const db = await stubPushTable(page)
  await page.goto('#/settings/notify')
  await pressNotifySwitch(page)
  await expect(page.getByText('お知らせをオンにしたよ')).toBeVisible()
  await page.getByRole('button', { name: '戻る' }).click()
  await page.evaluate(() => localStorage.setItem('lara.smoke.out', '1'))
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await page.getByRole('alertdialog', { name: 'ログアウトしますか？' }).getByRole('button', { name: 'ログアウト' }).click()
  await expect.poll(() => db.writes.at(-1)).toEqual({ method: 'DELETE', body: null })
  expect(db.row).toBeNull()
  await expect(page).toHaveURL(/#\/login$/)
  await expect(page.getByRole('button', { name: 'ログイン', exact: true })).toBeVisible()
})

test('notify: when the phone says no, or cannot take notifications, LaRa explains instead of showing a dead switch', async ({ page }) => {
  // 「許可しない」になっている
  await fakePush(page, 'denied')
  await stubSupabase(page)
  const db = await stubPushTable(page)
  await page.goto('#/settings/notify')
  await expect(page.getByTestId('push-denied')).toContainText('「設定」→「通知」→「LaRa」')
  await pressNotifySwitch(page)
  await expect(page.getByText('お知らせが「許可しない」になってるみたい')).toBeVisible()
  expect(db.writes).toEqual([])
  await expect(page.getByRole('switch', { name: 'お知らせを受け取る' })).not.toBeChecked()
})

test('notify: on an iPhone that has not added LaRa to the home screen, it says how', async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as unknown as Record<string, unknown>).PushManager
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1' })
  })
  await stubSupabase(page)
  await page.goto('#/settings/notify')
  await expect(page.getByTestId('push-needs-install')).toContainText('ホーム画面に追加した LaRa にだけ届くよ')
  await expect(page.getByRole('switch')).toHaveCount(0)
  await page.getByRole('link', { name: 'ホーム画面に追加するには' }).click()
  await expect(page.getByRole('heading', { name: 'ホーム画面に追加するには' })).toBeVisible()
})

test('3D home: LaRa wears each princess dress when it is fixed in settings', async ({ page }, info) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page)
  await page.goto('#/')
  type W = { __lara?: { debugState(): { figure: boolean; outfit: string } } }
  for (const id of ['rose', 'mermaid', 'blossom', 'apple', 'glass']) {
    await page.evaluate((id) => localStorage.setItem('lara.settings', JSON.stringify({ home3d: true, outfit: id })), id)
    await page.reload()
    await page.waitForFunction((id) => { const s = (window as unknown as W).__lara?.debugState(); return !!s?.figure && s.outfit === id }, id, { timeout: 20_000 })
    await page.waitForTimeout(600)
    await page.screenshot({ path: `screenshots/${info.project.name}-outfit-${id}.png` })
  }
  expect(errors, errors.join('\n')).toEqual([])
})

test('outfit: the white one picked before it was renamed is still worn, under its new name', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page)
  await page.addInitScript(() => {
    localStorage.setItem('lara.settings', JSON.stringify({ home3d: true, outfit: 'baymax' }))
    localStorage.setItem('lara.album', JSON.stringify({ outfits: { baymax: '2026-10-02' } }))
  })
  await page.goto('#/')
  await page.waitForFunction(() => { const s = (window as unknown as { __lara?: { debugState(): { figure: boolean; outfit: string } } }).__lara?.debugState(); return !!s?.figure && s.outfit === 'marumaru' }, null, { timeout: 20_000 })
  await page.goto('#/settings/outfit')
  await expect(page.getByRole('radio', { name: /まんまるお月さま/ })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText(loose(/ベイマックス/))).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-outfit-renamed.png`, fullPage: true })
  expect(errors, errors.join('\n')).toEqual([])
})

test('home: settings button opens settings', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/')
  // スマホはホーム右上の歯車、パソコンは左のメニューの「設定」（どちらか見えている 1 つ）
  await page.getByRole('link', { name: '設定', exact: true }).click()
  await expect(page).toHaveURL(/#\/settings$/)
  await expect(page.getByText('LaRa の服', { exact: true })).toBeVisible()
})

test('home: the 2D / 3D button next to settings switches the home', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/')
  await expect(page.locator('canvas')).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: '2D のホームにする' }).click()
  await expect(page.locator('canvas')).toHaveCount(0)
  const to3d = page.getByRole('button', { name: '3D のホームにする' })
  await expect(to3d).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-home-mode-2d.png` })
  await to3d.click()
  await expect(page.locator('canvas')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: '2D のホームにする' })).toBeVisible()
  // 設定画面のスイッチも同じ値
  await page.goto('#/settings')
  await expect(page.getByRole('switch', { name: '3D のお店ホーム' })).toBeChecked()
  await expect(page.getByText('ネタ帳のカテゴリ')).toHaveCount(0)
  await expect(page.getByRole('link', { name: /ジャンル/ })).toBeVisible()
})

test('home: only settings at the top, talking to LaRa answers in a bubble and links to the ask page', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/')
  await expect(page.getByRole('button', { name: '今日を記録' })).toBeVisible({ timeout: 20_000 })   // 機械が混んでいると、3D の部品の読み込みに時間がかかる
  await expect(page.getByText(loose(/話しかける|日連続|今日から記録/))).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-home-top.png` })
  await startTalk(page)
  await expect(page.getByRole('status', { name: 'LaRa の返事' })).toBeVisible()
  await page.getByRole('link', { name: /くわしく探す/ }).click()
  await expect(page).toHaveURL(/#\/ask$/)
})

test('clip editor opens from list', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/clips')
  await page.getByRole('button', { name: '追加', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-clip-editor.png` })
})

test('login page without session', async ({ page }, info) => {
  await page.route(`https://${REF}.supabase.co/**`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  await page.goto('#/login')
  await expect(page.getByRole('button', { name: 'ログイン' })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-login.png` })
})

test('inbox shows LaRa results and the review sheet takes a 3-step rating', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/inbox')
  await expect(page.getByRole('heading', { name: '確認待ち' })).toBeVisible()
  await page.getByText('ピスタチオラテ ¥720').click()
  const dialog = page.getByRole('dialog', { name: /これでいい/ })
  await expect(dialog).toBeVisible()
  // 最初に見えるのは写真・名前・OK だけ。★や種類は「直す」を押したときだけ
  await expect(dialog.getByRole('radio')).toHaveCount(0)
  await expect(dialog.getByLabel('名前')).toHaveValue('ピスタチオラテ ¥720')
  await dialog.getByRole('button', { name: /直す/ }).click()
  // 表の画面は 3 段階。「保留」ボタンは無く、同じ★をもう一度押しても消えない
  await expect(dialog.getByRole('radio')).toHaveCount(3 + 2)   // ★ 3 つ ＋ どっちのネタ？ の 2 つ
  await expect(dialog.getByRole('button', { name: '保留' })).toHaveCount(0)
  await dialog.getByRole('radio', { name: '3 つ星' }).click()
  await expect(dialog.getByText('また食べたい')).toBeVisible()
  await dialog.getByRole('radio', { name: '3 つ星' }).click()
  await expect(dialog.getByText('また食べたい')).toBeVisible()
  await dialog.getByRole('button', { name: '消す' }).click()
  await expect(dialog.getByText('まだ付けてないよ')).toBeVisible()
  await dialog.getByRole('radio', { name: '2 つ星' }).click()
  await expect(dialog.getByText('ふつう')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-review-clip.png` })
  await dialog.getByRole('button', { name: '閉じる' }).click()
  await page.getByText('ハムチーズクロワッサン').click()
  await page.getByRole('dialog').getByRole('button', { name: /直す/ }).click()
  await expect(page.getByRole('dialog').getByText('同じ料理のレシピはもうある？')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-review-recipe.png` })
})

test('recipe versions: detail shows latest and compare highlights changes', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000001')
  await expect(page.getByText('この料理の版')).toBeVisible()
  await expect(page.getByText('最新は「試作2」→')).toBeVisible()
  await page.getByRole('link', { name: '比べる →' }).click()
  await expect(page.getByText('アボカド').first()).toBeVisible()
  await expect(page.getByText('3か所の違い')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-compare.png`, fullPage: true })
})

test('ask LaRa: local search, chat answer links, and no-key fallback', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/ask')
  const box = page.getByRole('textbox', { name: 'LaRa に相談する' })
  await box.fill('ベーコン')
  await expect(page.getByText('手元で見つかったもの')).toBeVisible()
  await box.fill('さっぱりしたい')
  await page.getByRole('button', { name: '送る' }).click()
  await expect(page.getByRole('link', { name: /BLT サンド（試作2）/ })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-ask.png`, fullPage: true })

  const p2 = await page.context().newPage()
  await stubSupabase(p2, { noKey: true })
  await p2.goto('#/ask')
  await p2.evaluate(() => sessionStorage.clear())
  await p2.getByRole('textbox', { name: 'LaRa に相談する' }).fill('BLT をもっと美味しくしたい')
  await p2.getByRole('button', { name: '送る' }).click()
  await expect(p2.getByRole('button', { name: 'トレイに入れて答えてもらう' })).toBeVisible()
})

test('LaRa grows: a chat reply says what she remembered, and one tap takes it back', async ({ page }, info) => {
  await stubSupabase(page)
  const deleted: string[] = []
  page.on('request', (r) => { if (r.method() === 'DELETE' && r.url().includes('/rest/v1/lara_memories')) deleted.push(new URL(r.url()).searchParams.get('id') ?? '') })
  await page.goto('#/ask')
  const box = page.getByRole('textbox', { name: 'LaRa に相談する' })
  await box.fill('日向夏は山田農園から仕入れることにしたよ。合いそうなのある？')
  await page.getByRole('button', { name: '送る' }).click()
  const notes = page.getByRole('list', { name: 'おぼえたこと' })
  await expect(notes).toContainText('おぼえたよ「日向夏は山田農園から仕入れる」')
  expect((await notes.getByRole('button', { name: '元に戻す' }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await page.screenshot({ path: `screenshots/${info.project.name}-ask-memory.png` })
  await notes.getByRole('button', { name: '元に戻す' }).click()
  await expect(notes).toHaveText('元に戻したよ')
  expect(deleted).toEqual(['eq.i1000000-0000-4000-8000-0000000000aa'])
  // 画面を開き直しても、元に戻したまま（もう一度は戻せない）
  await page.reload()
  await expect(page.getByRole('list', { name: 'おぼえたこと' })).toHaveText('元に戻したよ')
  // おぼえることが無い返事には、何も出ない
  await page.getByRole('button', { name: '新しい相談' }).click()
  await box.fill('さっぱりしたい')
  await page.getByRole('button', { name: '送る' }).click()
  await expect(page.getByRole('link', { name: /BLT サンド（試作2）/ })).toBeVisible()
  await expect(page.getByRole('list', { name: 'おぼえたこと' })).toHaveCount(0)
})

test('LaRa grows: settings shows what she remembers by kind, and it can be added, fixed and forgotten', async ({ page }, info) => {
  await stubSupabase(page)
  const writes: { method: string; body: unknown }[] = []
  page.on('request', (r) => { if (r.method() !== 'GET' && r.method() !== 'OPTIONS' && r.url().includes('/rest/v1/lara_memories')) writes.push({ method: r.method(), body: r.method() === 'DELETE' ? null : r.postDataJSON() }) })
  const says = [['ひゅうがなつ、いいにおい', '…まだかな'], ['24 席、ぜんぶすわってみた'], ['深煎り、LaRa にはにがい'], ['タルト、ゆめに出てきた'], ['侑磨と彩加、きょうもなかよし'], ['3月、もうすこしだね'], ['これは長すぎることばなので、ぜったいに言わせてはいけません']]
  await page.route(`https://${REF}.supabase.co/rest/v1/lara_lines**`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(says.map((say, i) => ({ id: `w100000${i}-0000-4000-8000-000000000001`, shop_id: SHOP_ID, say, scene: 'any', source: 'daily', until_date: null, created_at: ts(i) }))) }))
  await page.goto('#/settings')
  // 今月使った分（2.12 ドル × 150 円）
  await expect(page.getByText('約 318 円')).toBeVisible()
  await expect(page.getByRole('link', { name: /LaRa が覚えたこと/ })).toContainText('4 件')
  await page.getByRole('link', { name: /LaRa が覚えたこと/ }).click()
  // ふたりで同じ LaRa。だれから聞いたかも分かる
  await expect(page.getByRole('region', { name: 'お店のこと' })).toContainText('彩加から')
  await expect(page.getByRole('region', { name: 'やりかけ' })).toContainText('1 月に日向夏のタルトを試作する')
  await expect(page.getByRole('region', { name: 'ふたりのこと' })).toContainText('深煎りの苦いコーヒーが好き')
  // 新しいことば: 5 個まで見せて、残りは「全部見る」。忘れさせると、すぐ消える
  const words = page.getByRole('list', { name: '新しいことば' })
  await expect(words.getByRole('listitem')).toHaveCount(5)
  await page.getByRole('button', { name: '全部見る' }).click()
  await expect(words.getByRole('listitem')).toHaveCount(6)
  await expect(words).not.toContainText('長すぎる')
  // 写真を読むときのルールは、下に分けて今まで通り
  await expect(page.getByRole('heading', { name: '写真を読むときのルール' })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-memories.png`, fullPage: true })
  await page.getByRole('radio', { name: 'ふたりのこと' }).click()
  await page.getByRole('textbox', { name: 'おぼえてほしいこと' }).fill('甘さはひかえめが好き')
  await page.getByRole('button', { name: '追加' }).first().click()
  await expect(page.getByText('おぼえたよ', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '「深煎りの苦いコーヒーが好き」を書き直す' }).click()
  await page.getByRole('textbox', { name: 'おぼえたことを書き直す' }).fill('中煎りが好き')
  await page.getByRole('button', { name: '保存する' }).click()
  await expect.poll(() => writes).toEqual([
    { method: 'POST', body: { shop_id: SHOP_ID, kind: 'person', text: '甘さはひかえめが好き' } },
    { method: 'PATCH', body: { text: '中煎りが好き' } },
  ])
  // 忘れさせる: すぐ消えて、元に戻せる
  await page.getByRole('button', { name: /「1 月に日向夏のタルトを試作する」を忘れさせる/ }).click()
  await expect(page.getByRole('region', { name: 'やりかけ' })).toHaveCount(0)
  await page.getByRole('button', { name: '元に戻す' }).click()
  await expect(page.getByRole('region', { name: 'やりかけ' })).toContainText('1 月に日向夏のタルトを試作する')
  expect(writes).toHaveLength(2)
})

test('LaRa talks like the customers\' LaRa: today\'s count, a visit day, where a reply came from, and the stored replies can be forgotten', async ({ page }, info) => {
  await stubSupabase(page)
  const replies = ['おはよう', '何さい？', 'おなかすいた', 'すきな色は？', 'ありがとう', 'おやすみ'].flatMap((topic, t) => [0, 1, 2].map((i) => ({ id: `e${t}00000${i}-0000-4000-8000-000000000001`, topic, say: `${topic}の返事${i + 1}`, act: null, heard_at: topic === '何さい？' && i === 0 ? daysAgo(1).toISOString() : null, created_at: daysAgo(3).toISOString() })))
  const deleted: string[] = [], sent: { visit?: boolean }[] = []
  await page.route(`https://${REF}.supabase.co/rest/v1/lara_replies**`, (route) => {
    if (route.request().method() === 'DELETE') { deleted.push(new URL(route.request().url()).searchParams.get('id')!); return route.fulfill({ status: 204, body: '' }) }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(replies) })
  })
  await page.route(`https://${REF}.supabase.co/rest/v1/lara_chat_usage?**model=eq.**`, (route) => route.fulfill({ status: 200, headers: { 'access-control-expose-headers': 'content-range', 'content-range': '0-3/4' }, body: '' }))
  await page.route(`https://${REF}.supabase.co/functions/v1/lara-chat`, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    sent.push(route.request().postDataJSON())
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'ララは、たぶん五。', refs: {}, memory: [], via: 'stock', level: 0, left: 26, limit: 30 }) })
  })
  await page.goto('#/settings/rules')
  await expect(page.getByTestId('talked-today')).toHaveText('4 / 10 回')
  await page.getByRole('switch', { name: '今日はお店に来た日にする' }).check({ force: true })
  await expect(page.getByTestId('talked-today')).toHaveText('4 / 30 回')
  await page.getByRole('switch', { name: '返事の出どころを見る' }).check({ force: true })
  // ためてある返事: よく使っている話しかけから 5 つ。開くと中身
  const list = page.getByRole('list', { name: 'ためてある返事' })
  await expect(list.getByRole('button')).toHaveCount(5)
  await expect(list.getByRole('button').first()).toContainText('「何さい？」')
  await page.getByRole('button', { name: '全部見る（6 の話しかけ）' }).click()
  await expect(list.getByRole('button')).toHaveCount(6)
  await list.getByRole('button', { name: /「何さい？」/ }).click()
  await expect(list).toContainText('何さい？の返事2')
  await page.screenshot({ path: `screenshots/${info.project.name}-replies.png`, fullPage: true })
  // 忘れさせる: すぐ消えて、元に戻せる。戻さなければ、少しして消える
  await page.getByRole('button', { name: '「何さい？の返事2」を忘れさせる' }).click()
  await expect(list).not.toContainText('何さい？の返事2')
  await page.getByRole('button', { name: '元に戻す' }).click()
  await expect(list).toContainText('何さい？の返事2')
  expect(deleted).toEqual([])
  await page.getByRole('button', { name: '「何さい？の返事3」を忘れさせる' }).click()
  await expect.poll(() => deleted, { timeout: 15_000 }).toEqual(['eq.e1000002-0000-4000-8000-000000000001'])
  // 話すと、来た日として届いて、返事の下に出どころが出る
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as LaraW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await startTalk(page)
  const box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  await box.fill('何さい？'); await box.press('Enter')
  await expect(page.getByTestId('talk-via')).toHaveText('ためてある返事')
  expect(sent.at(-1)).toMatchObject({ visit: true })
  await page.screenshot({ path: `screenshots/${info.project.name}-talk-via.png` })
})

/** 相手のスマホ（彩加）で開いたところ: 自分のレシピとネタは 0 件。侑磨のものは、関数 shop_* からだけ読める */
async function stubPartner(page: Page, opts: Parameters<typeof stubSupabase>[1] = {}) {
  const theirs = (rows: object[]) => rows.map((r) => ({ ...r, user_id: 'u2000000-0000-4000-8000-000000000002' }))
  await stubSupabase(page, { rpc: { shop_recipes: () => theirs(fixtures.recipes), shop_clips: () => theirs(fixtures.clips) }, ...opts })
  const names = ['彩加', '侑磨']
  await page.route(`https://${REF}.supabase.co/rest/v1/shop_members**`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixtures.shop_members.map((m, i) => ({ ...m, display_name: names[i] }))) }))
  // 1 件だけ読むとき（maybeSingle）も、一覧も、0 件
  await page.route(new RegExp(`https://${REF}\\.supabase\\.co/rest/v1/(recipes|clips)\\?`), (route) => (route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '*/0', 'access-control-expose-headers': 'content-range' }, body: '[]' }) : route.fallback()))
}

test('LaRa grows: whoever asks, she answers from the whole family notebook, and the other one\'s recipe opens read-only', async ({ page }, info) => {
  await stubPartner(page)
  await page.goto('#/ask')
  const box = page.getByRole('textbox', { name: 'LaRa に相談する' })
  // その場で探しても、だれのものか分かる
  await box.fill('ベーコン')
  await expect(page.getByRole('link', { name: /BLT サンド.*侑磨/ }).first()).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-family-search.png` })
  await box.fill('さっぱりしたい')
  await page.getByRole('button', { name: '送る' }).click()
  await page.getByRole('link', { name: /BLT サンド（試作2）/ }).click()
  // 相手のレシピ: 中身は全部見える・作るモードも使える。直す・消すは無い
  await expect(page.getByText(loose(/^侑磨のレシピ ・/))).toBeVisible()
  await expect(page.getByText('アボカド', { exact: true })).toBeVisible()
  for (const name of ['編集', 'お気に入り', '削除']) await expect(page.getByRole('button', { name })).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-family-recipe.png`, fullPage: true })
  await page.getByRole('button', { name: /作るモード/ }).click()
  await page.getByRole('dialog', { name: /作るモード/ }).getByRole('button', { name: /とじる|閉じる|おわる|終わる/ }).click()
  // そのまま相談へ（どのレシピの話かも分かっている）
  await page.getByRole('button', { name: 'LaRa に相談' }).click()
  await expect(page.getByText('相談中:')).toContainText('BLT サンド')
  // 相手のネタも同じ
  await page.goto('#/clips/c1000000-0000-4000-8000-000000000001')
  await expect(page.getByText(loose(/^侑磨のネタ ・/))).toBeVisible()
  await expect(page.getByText('ベシャメル多め。パンは厚切り')).toBeVisible()
  await expect(page.getByRole('button', { name: '編集' })).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-family-clip.png`, fullPage: true })
  // 図鑑は、今まで通り自分の分だけ
  await page.goto('#/recipes')
  await expect(page.getByRole('heading', { name: 'レシピ' }).first()).toBeVisible()
  await expect(page.getByText('BLT サンド')).toHaveCount(0)
  // 隠し方も書いてある
  await page.goto('#/settings/rules')
  await expect(page.getByText('メモに「ないしょ」って書いておいてね')).toBeVisible()
})

test('LaRa grows: before the database can share the notebook, a link to the other one\'s recipe just says not found', async ({ page }) => {
  await stubPartner(page, { noRpc: true })
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000005')
  await expect(page.getByText('見つからなかったよ')).toBeVisible()
  await page.goto('#/ask')
  await page.getByRole('textbox', { name: 'LaRa に相談する' }).fill('さっぱりしたい')
  await page.getByRole('button', { name: '送る' }).click()
  await expect(page.getByRole('link', { name: /BLT サンド（試作2）/ })).toBeVisible()
})

test('home talk: she finds the other one\'s recipe too, and says whose it is', async ({ page }, info) => {
  await stubPartner(page, { noKey: true })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as LaraW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await startTalk(page)
  const bubble = page.getByRole('status', { name: 'LaRa の返事' })
  const box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  await box.fill('エッグサラダある？')
  await box.press('Enter')
  await expect(bubble.getByRole('button', { name: /エッグサラダ（侑磨）/ })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-family-home.png` })
  await bubble.getByRole('button', { name: /エッグサラダ（侑磨）/ }).click()
  await expect(page.getByText(loose(/^侑磨のレシピ ・/))).toBeVisible()
})

test('LaRa grows: before the database has the table, nothing about remembering is shown', async ({ page }) => {
  await stubSupabase(page)
  await page.route(`https://${REF}.supabase.co/rest/v1/lara_*`, (route) => route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST205', message: 'not found' }) }))
  await page.goto('#/settings')
  await expect(page.getByRole('link', { name: /LaRa が覚えたこと/ })).toContainText('1 件')
  await expect(page.getByText('LaRa と話した分')).toHaveCount(0)
  await page.getByRole('link', { name: /LaRa が覚えたこと/ }).click()
  await expect(page.getByRole('heading', { name: '写真を読むときのルール' })).toBeVisible()
  await expect(page.getByText('話しておぼえたこと')).toHaveCount(0)
})

test('AI fix: review sheet sends a redo, settings lists learned rules', async ({ page }, info) => {
  await stubSupabase(page)
  const sent: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/ai_jobs')) sent.push(r.postDataJSON()) })
  await page.goto('#/inbox')
  await page.getByText('ピスタチオラテ ¥720').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /直す/ }).click()
  await dialog.getByRole('button', { name: /読み取りが違う？/ }).click()
  await dialog.getByRole('button', { name: /1つずつ文字起こししてレシピとして保存して/ }).click()
  await page.screenshot({ path: `screenshots/${info.project.name}-ai-fix.png` })
  await dialog.getByRole('button', { name: 'この指示で直してもらう' }).click()
  await expect.poll(() => sent.length).toBe(1)
  const body = (Array.isArray(sent[0]) ? sent[0][0] : sent[0]) as { kind: string; payload: { target_type: string; escalate: string; instruction: string } }
  expect(body.kind).toBe('redo')
  expect(body.payload.target_type).toBe('clip')
  expect(body.payload.escalate).toBe('opus')

  await page.goto('#/settings')
  await page.getByRole('link', { name: /LaRa が覚えたこと/ }).click()
  await expect(page.getByText('写っているレシピを 1 つずつすべてレシピの下書きにする')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-learned.png`, fullPage: true })
})

test('recipes: お店のメニュー lives in its own ノート tab, レシピ has ためしたい as a genre chip, and a recipe can switch sides', async ({ page }, info) => {
  await stubSupabase(page)
  const patches: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/recipes')) patches.push(r.postDataJSON()) })
  // まだ記録のない日のメニュー記録には、お店のメニューだけが並ぶ（記録済みの参考レシピは消さずに残す）
  await page.goto(`#/menu/${iso(daysAgo(5))}`)
  await expect(page.getByRole('button', { name: 'エッグサラダ' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'ハンドドリップ 深煎り' })).toHaveCount(0)

  // ノートの「メニュー」: お店のメニューだけ。種類の段は無い
  await page.goto('#/recipes')
  const notes = page.getByRole('tablist', { name: 'ノート' })
  await expect(notes.getByRole('tab')).toHaveText(['📌 ネタ帳', '📖 レシピ', '🍽️ メニュー', '📍 お店'])
  await notes.getByRole('tab', { name: /メニュー/ }).click()
  await expect(page).toHaveURL(/#\/shop-menu$/)
  await expect(page.getByRole('heading', { name: 'お店のメニュー', level: 1 })).toBeVisible()
  await expect(page.getByText('エッグサラダ')).toBeVisible()
  await expect(page.getByText('BLT サンド').first()).toBeVisible()
  await expect(page.getByText('ハンドドリップ 深煎り')).toHaveCount(0)
  await expect(page.getByRole('tablist', { name: 'レシピの種類' })).toHaveCount(0)
  // お店のメニューのジャンルのシートに「ためしたい」は無い
  const bar = page.getByTestId('genre-bar')
  await bar.click()
  const genreSheet = page.getByRole('dialog', { name: 'ジャンルをえらぶ' })
  await expect(genreSheet.getByRole('radio', { name: /すべて/ })).toBeVisible()
  await expect(genreSheet.getByRole('radio', { name: /ためしたい/ })).toHaveCount(0)
  await genreSheet.getByRole('button', { name: '閉じる' }).click()
  await expect(genreSheet).toBeHidden()
  await page.screenshot({ path: `screenshots/${info.project.name}-shop-menu.png`, fullPage: true })

  // レシピ: 種類の段は無く、🧪 ためしたいはジャンルのシートの中に並ぶ。お店のメニューは出ない
  await notes.getByRole('tab', { name: /レシピ/ }).click()
  await expect(page.getByRole('tablist', { name: 'レシピの種類' })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: /まだ決めてない/ })).toHaveCount(0)
  await expect(bar).toContainText('すべて')
  await expect(page.getByText('ハンドドリップ 深煎り')).toBeVisible()
  await expect(page.getByText('BLT サンド')).toHaveCount(0)
  await pickGenre(page, /🧪 ためしたい/)
  await expect(bar).toContainText('ためしたい')
  await expect(bar).toContainText('1 品')
  await expect(page.getByText('栗のカフェラテ 試作')).toBeVisible()
  await expect(page.getByText('ハンドドリップ 深煎り')).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-recipes-idea.png`, fullPage: true })
  // メニューに行っても「ためしたい」は無いので全部、レシピに戻るとそのまま
  await notes.getByRole('tab', { name: /メニュー/ }).click()
  await expect(page.getByText('エッグサラダ')).toBeVisible()
  await notes.getByRole('tab', { name: /レシピ/ }).click()
  await expect(bar).toContainText('ためしたい')
  await pickGenre(page, /すべて/)

  await page.getByText('ハンドドリップ 深煎り').click()
  await expect(page.getByRole('radiogroup', { name: 'レシピの種類' }).getByRole('radio')).toHaveCount(3)
  await page.getByRole('radio', { name: /お店のメニュー/ }).click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0]).toMatchObject({ purpose: 'menu' })
  await page.getByRole('radio', { name: /ためしたい/ }).click()
  await expect.poll(() => patches.length).toBe(2)
  expect(patches[1]).toMatchObject({ purpose: 'idea' })
})

test('recipes: 作る starts as お店のメニュー from メニュー, and as ためしたい from レシピ', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/shop-menu')
  await page.getByRole('button', { name: '作る' }).click()
  await expect(page.getByRole('radio', { name: /お店のメニュー/ })).toHaveAttribute('aria-checked', 'true')
  await page.goto('#/recipes')
  await page.getByRole('button', { name: '作る' }).click()
  await expect(page.getByRole('radio', { name: /ためしたい/ })).toHaveAttribute('aria-checked', 'true')
  // ノートのタブは、最後に見たものを開く
  await page.goto('#/shop-menu')
  await page.goto('#/settings')
  const nav = page.getByRole('navigation', { name: 'メイン' })
  await nav.getByRole('link', { name: 'ノート' }).filter({ visible: true }).first().click()
  await expect(page).toHaveURL(/#\/shop-menu$/)
  await expect(page.getByRole('tablist', { name: 'ノート' }).getByRole('tab', { name: /メニュー/ })).toHaveAttribute('aria-selected', 'true')
})

test('genres: add and edit from the recipe list and the recipe editor', async ({ page }, info) => {
  await stubSupabase(page)
  const writes: { method: string; body: unknown }[] = []
  page.on('request', (r) => { if (['POST', 'PATCH'].includes(r.method()) && r.url().includes('/rest/v1/genres')) writes.push({ method: r.method(), body: r.postDataJSON() }) })

  await page.goto('#/recipes')
  await openGenreManager(page)
  const manager = page.getByRole('dialog', { name: 'ジャンルの追加・編集' })
  await expect(manager).toBeVisible()
  // 既存のジャンルを開いて、アイコンと名前を変える
  await manager.getByRole('button', { name: 'コーヒー を編集' }).click()
  const edit = page.getByRole('dialog', { name: 'ジャンルを編集' })
  await edit.getByLabel('ジャンル名').fill('コーヒー・ティー')
  await edit.getByRole('radio', { name: '🍵' }).click()
  await edit.getByRole('radio', { name: 'セージ' }).click()
  await page.screenshot({ path: `screenshots/${info.project.name}-genre-edit.png` })
  await edit.getByRole('button', { name: '保存する' }).click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]).toMatchObject({ method: 'PATCH', body: { name: 'コーヒー・ティー', emoji: '🍵', color: 'sage' } })

  // レシピを作る画面から新しいジャンルを足す
  await page.goto('#/recipes/new')
  await page.getByRole('button', { name: '新しいジャンル' }).click()
  const add = page.getByRole('dialog', { name: 'ジャンルを追加' })
  await add.getByLabel('ジャンル名').fill('デザート')
  await add.getByRole('button', { name: '保存する' }).click()
  await expect.poll(() => writes.length).toBe(2)
  expect(writes[1]).toMatchObject({ method: 'POST', body: { name: 'デザート', emoji: '' } })
})

test('recipes: the list keeps its genre after opening a recipe, and the detail page steps to the next one', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/recipes')
  await pickGenre(page, /🧪 ためしたい/)
  await page.getByText('栗のカフェラテ 試作').click()
  await page.goBack()
  // 戻っても「ためしたい」のまま
  await expect(page.getByTestId('genre-bar')).toContainText('ためしたい')

  // お店のメニューから開くと、その並びで「次へ」
  await page.goto('#/shop-menu')
  await page.locator('main a[href*="#/recipes/"]').first().click()
  await expect(page.getByText(loose(/「お店のメニュー」の 1 \/ \d/))).toBeVisible()
  const first = await page.locator('h1').first().textContent()
  await page.getByRole('button', { name: '次へ →' }).click()
  await expect(page.getByText(loose(/「お店のメニュー」の 2 \/ \d/))).toBeVisible()
  await expect(page.locator('h1').first()).not.toHaveText(first ?? '')
  await page.getByRole('button', { name: '戻る' }).first().click()
  await expect(page).toHaveURL(/#\/shop-menu$/)
})

test('clip genres: the clip list shares the genres with レシピ, and the editor saves genre_id', async ({ page }, info) => {
  await stubSupabase(page)
  const genrePosts: unknown[] = []
  const clipPosts: unknown[] = []
  page.on('request', (r) => {
    if (r.method() !== 'POST') return
    if (r.url().includes('/rest/v1/genres')) genrePosts.push(r.postDataJSON())
    if (r.url().includes('/rest/v1/clips')) clipPosts.push(r.postDataJSON())
  })
  await page.goto('#/clips')
  await expect(page.getByRole('button', { name: 'カテゴリを追加・編集' })).toHaveCount(0)
  await openGenreManager(page)
  const manager = page.getByRole('dialog', { name: 'ジャンルの追加・編集' })
  await expect(manager.getByText('クロワッサンサンド')).toBeVisible()
  await manager.getByRole('button', { name: 'ジャンルを追加' }).click()
  const add = page.getByRole('dialog', { name: 'ジャンルを追加' })
  await add.getByLabel('ジャンル名').fill('スイーツ')
  await add.getByRole('radio', { name: '🍰' }).click()
  await page.screenshot({ path: `screenshots/${info.project.name}-category-add.png` })
  await add.getByRole('button', { name: '保存する' }).click()
  await expect.poll(() => genrePosts.length).toBe(1)
  expect(genrePosts[0]).toMatchObject({ name: 'スイーツ', emoji: '🍰' })
  await expect(add).toBeHidden()
  await manager.getByRole('button', { name: '閉じる' }).click()
  await expect(manager).toBeHidden()

  // 新しいネタ: 書いた言葉から同じ名前のジャンルを選んでおく（エスプレッソ → コーヒー）。選び直して保存すると genre_id が入る
  await page.getByRole('button', { name: '追加', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'ネタ帳に追加' })
  await editor.getByLabel('タイトル').fill('エスプレッソトニック')
  await editor.getByRole('button', { name: /ベバレッジ/ }).click()
  await expect(editor.getByRole('button', { name: /ベバレッジ/ })).toHaveAttribute('aria-pressed', 'true')
  await editor.getByRole('button', { name: '保存する' }).click()
  await expect.poll(() => clipPosts.length).toBe(1)
  expect(clipPosts[0]).toMatchObject({ title: 'エスプレッソトニック', genre_id: G.bev })
})

test('notes: the genre you pick stays picked when you switch between ネタ帳 and レシピ', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/clips')
  const bar = page.getByTestId('genre-bar')
  await pickGenre(page, /アメリカンサンド/)
  await expect(page.getByText('クロックムッシュ ¥980')).toBeVisible()
  await expect(page.getByText('ヴィーニョ・ヴェルデ 2024')).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-notes-genre.png` })
  await page.getByRole('tablist', { name: 'ノート' }).getByRole('tab', { name: /レシピ/ }).click()
  await expect(page).toHaveURL(/#\/recipes$/)
  // レシピでもアメリカンサンドが選ばれている（レシピには 0 品でも、選んでいるものはバーに出る）。そのレシピだけ＝何も無い
  await expect(bar).toContainText('アメリカンサンド')
  await expect(page.getByText('ハンドドリップ 深煎り')).toHaveCount(0)
  await expect(page.getByText('見つからなかったよ')).toBeVisible()
  // レシピで変えると、ネタ帳に戻っても同じ
  await pickGenre(page, /コーヒー/)
  await expect(page.getByText('ハンドドリップ 深煎り')).toBeVisible()
  await page.getByRole('tablist', { name: 'ノート' }).getByRole('tab', { name: /ネタ帳/ }).click()
  await expect(bar).toContainText('コーヒー')
  await expect(page.getByText('クロックムッシュ ¥980')).toHaveCount(0)
  // 「うちでやりたい」（ネタ帳）と「ためしたい」（レシピ）は同じ位置で、切り替えても選んだまま
  await pickGenre(page, /🏠 うちでやりたい/)
  await expect(page.getByText('秋メニュー案')).toBeVisible()
  await page.getByRole('tablist', { name: 'ノート' }).getByRole('tab', { name: /レシピ/ }).click()
  await expect(bar).toContainText('ためしたい')
  await expect(page.getByText('栗のカフェラテ 試作')).toBeVisible()
  await page.getByRole('tablist', { name: 'ノート' }).getByRole('tab', { name: /ネタ帳/ }).click()
  await expect(bar).toContainText('うちでやりたい')
  await expect(page.getByText('秋メニュー案')).toBeVisible()
  await expect(page.getByText('クロックムッシュ ¥980')).toHaveCount(0)
})

test('clips: うちでやりたい is a chip next to the genres (no kind tabs), and the review sheet sets purpose and favourite', async ({ page }, info) => {
  await stubSupabase(page)
  const patches: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/clips')) patches.push(r.postDataJSON()) })
  await page.goto('#/clips')
  await expect(page.getByRole('tablist', { name: 'ネタの種類' })).toHaveCount(0)
  await pickGenre(page, /🏠 うちでやりたい/)
  await expect(page.getByText('秋メニュー案')).toBeVisible()
  await expect(page.getByText('クロックムッシュ ¥980')).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-clips-idea.png`, fullPage: true })
  await pickGenre(page, /すべて/)
  await expect(page.getByText('クロックムッシュ ¥980')).toBeVisible()

  await page.goto('#/inbox')
  await page.getByText('ピスタチオラテ ¥720').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /直す/ }).click()
  await dialog.getByRole('radio', { name: /うちでやりたい/ }).click()
  await dialog.getByRole('switch', { name: /お気に入り/ }).click()
  await page.screenshot({ path: `screenshots/${info.project.name}-review-clip-purpose.png` })
  await dialog.getByRole('button', { name: 'これで OK' }).click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0]).toMatchObject({ purpose: 'idea', favorite: true, needs_review: false })
})

type LaraW = { __lara?: { debugState(): { figure: boolean; listening: boolean } } }
const listening = (page: Page) => page.evaluate(() => (window as unknown as LaraW).__lara?.debugState().listening)

test('home talk: LaRa turns around and answers in her bubble, and a consult is handed to the routine', async ({ page }, info) => {
  await stubSupabase(page, { noKey: true })
  const sent: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/ai_jobs')) sent.push(r.postDataJSON()) })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as LaraW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await startTalk(page)
  expect(await listening(page)).toBe(true)
  const bubble = page.getByRole('status', { name: 'LaRa の返事' })
  await expect(bubble).toBeVisible()
  const box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  await box.fill('こんにちは')
  await page.getByRole('button', { name: '送る' }).click()
  // あいさつは、お店の LaRa と同じ口調のセリフ集（昼 / 夜）のどれか
  const { CHAT_LINES } = await import('../src/features/home/chat/chatVoice')
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  await expect(bubble.getByText(loose(new RegExp([...CHAT_LINES.hello, ...CHAT_LINES.helloNight].map(esc).join('|'))))).toBeVisible()
  await box.fill('BLT ある？')
  await box.press('Enter')
  await expect(bubble.getByText(loose(/「BLT」.*見つけた/))).toBeVisible()
  await expect(bubble.getByRole('button', { name: /BLT サンド/ }).first()).toBeVisible()
  await page.getByRole('button', { name: '確認待ちある？' }).click()
  await expect(bubble.getByRole('button', { name: 'トレイを開く →' })).toBeVisible()
  await box.fill('BLT の味をもっと良くしたい')
  await box.press('Enter')
  await bubble.getByRole('button', { name: '預ける' }).click()
  await expect(bubble.getByText(loose(/預かった/))).toBeVisible()
  // 何時ごろ答えが届くかも、ちゃんと言う
  await expect(bubble.getByText(loose(/\d+:\d\d ごろ/))).toBeVisible()
  await expect.poll(() => sent.length).toBe(1)
  const body = (Array.isArray(sent[0]) ? sent[0][0] : sent[0]) as { kind: string; payload: { question: string } }
  expect(body.kind).toBe('consult')
  expect(body.payload.question).toBe('BLT の味をもっと良くしたい')
  await box.fill('BLT ある？')
  await box.press('Enter')
  await page.screenshot({ path: `screenshots/${info.project.name}-home-talk.png` })
  // やめると、また自由に動き出す
  await page.getByRole('button', { name: '話すのをやめる' }).click()
  await expect(bubble).toHaveCount(0)
  expect(await listening(page)).toBe(false)
  // 返事のボタンを押すと、その画面へ
  await startTalk(page)
  await page.getByRole('button', { name: '確認待ちある？' }).click()
  await bubble.getByRole('button', { name: 'トレイを開く →' }).click()
  await expect(page).toHaveURL(/#\/inbox$/)
})

test('home talk: small talk is answered by Claude with what happened on her island, not a canned line', async ({ page }, info) => {
  await stubSupabase(page)
  type Sent = { messages: { role: string; content: string }[]; light?: boolean; visit?: boolean; life?: string[] }
  const sent: Sent[] = []
  let down = false
  await page.route(`https://${REF}.supabase.co/functions/v1/lara-chat`, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback()
    if (down) return route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: { code: 'AI_ERROR', message: 'LaRa に届きませんでした' } }) })
    sent.push(route.request().postDataJSON() as Sent)
    // 本物と同じように、少し考えてから答える
    await new Promise((ok) => setTimeout(ok, 500))
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: '昨日はね、桟橋で釣りしてたの。ヒラメ、ぺったんこだった…。ルルも見てたよ。侑磨は、なにしてたの？', refs: {}, memory: [] }) })
  })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as LaraW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await startTalk(page)
  const bubble = page.getByRole('status', { name: 'LaRa の返事' })
  const box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  // iPhone は、16px より小さい入力欄を押すと画面を拡大したままにする
  expect(await box.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16)
  // LaRa が考えているあいだは送れないので、送れるようになってから送る
  const say = async (q: string) => { await box.fill(q); await expect(page.getByRole('button', { name: '送る' })).toBeEnabled(); await box.press('Enter') }
  await say('昨日は何してたの？')
  await expect(bubble).toContainText('ヒラメ、ぺったんこだった')
  await expect(bubble).not.toContainText('おすすめ教えて')
  // どんな話かは、サーバーの見張り番が見て決める（light）。島であったことを添えて聞いている
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ light: true, visit: false })
  // （どの日でも必ずあるのは、着ている服と、花壇の育ちぐあい）
  expect(sent[0].life?.join('\n')).toMatch(/^服: /m)
  expect(sent[0].life?.join('\n')).toMatch(/^花壇: /m)
  await page.screenshot({ path: `screenshots/${info.project.name}-home-smalltalk.png` })
  // つづきは、前の話もいっしょに渡す。あいさつも、お客さんの LaRa と同じように、サーバーの LaRa が答える
  await say('いいなあ、つれた？')
  await expect.poll(() => sent.length).toBe(2)
  // （ちょうどつぶやいていたときに話しかけると、そのひとことも前に入る。なので、うしろの 3 つを見る）
  expect(sent[1].messages.slice(-3).map((m) => m.role)).toEqual(['user', 'assistant', 'user'])
  await say('ありがとう')
  await expect(bubble.getByText('「ありがとう」')).toBeVisible()
  await expect.poll(() => sent.length).toBe(3)
  // 出どころは、設定で見るようにしたときだけ
  await expect(page.getByTestId('talk-via')).toHaveCount(0)
  // 届かなかったら: あいさつには、手元の言葉で返す
  down = true
  const { CHAT_LINES } = await import('../src/features/home/chat/chatVoice')
  await say('ありがとう')
  await expect.poll(async () => CHAT_LINES.thanks.includes(plain(await bubble.locator('p').last().textContent()))).toBe(true)
  // あぶない話には、電話できるところを必ず出す
  await say('もう消えたい')
  await expect(bubble).toContainText('0120-0-78310')
  await expect(bubble.getByRole('link', { name: '0120-0-78310 に電話する' })).toHaveAttribute('href', 'tel:0120078310')
  await page.screenshot({ path: `screenshots/${info.project.name}-home-safe.png` })
  // そのほかは、とんちんかんな返事をしないで、もう一回言ってもらう
  await say('海きれいだね')
  await expect(bubble).toContainText('もう一回')
  await expect(bubble).not.toContainText('おすすめ教えて')
})

test('home talk: a worrying message never becomes a game, a memory or a search — it always reaches LaRa, or the phone numbers', async ({ page }) => {
  await stubSupabase(page)
  const sent: { messages: { role: string; content: string }[]; light?: boolean }[] = []
  const writes: string[] = []
  let down = false, offline = false
  page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/(lara_memories|ai_jobs)/.test(r.url())) writes.push(r.url()) })
  await page.route(`https://${REF}.supabase.co/functions/v1/lara-chat`, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback()
    if (offline) return route.abort('internetdisconnected')
    if (down) return route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: { code: 'AI_ERROR', message: 'x' } }) })
    sent.push(route.request().postDataJSON() as (typeof sent)[number])
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: `きいてるよ ${sent.length}`, refs: {}, memory: [], via: 'care', level: 3 }) })
  })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as LaraW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await startTalk(page)
  const bubble = page.getByRole('status', { name: 'LaRa の返事' })
  const box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  const say = async (q: string) => { await box.fill(q); await expect(page.getByRole('button', { name: '送る' })).toBeEnabled(); await box.press('Enter') }
  // さそい（〜みたい）・「覚えて」・おすすめ・予定に見える言葉でも、アプリの中だけで返事をしない
  const said = ['夜の海に沈みたい', 'お父さんになぐられたこと覚えておいて', '死に方おすすめ', '明日死ぬ予定']
  for (const [i, q] of said.entries()) {
    await say(q)
    await expect(bubble).toContainText(`きいてるよ ${i + 1}`)
    expect(sent[i]).toMatchObject({ light: true }); expect(sent[i].messages.at(-1)!.content).toBe(q)
  }
  // つらい話のとなりに、遊びのさそいを並べない
  await expect(page.getByRole('button', { name: '釣りしよう' })).toHaveCount(0)
  // そのあとの「おすすめ教えて」も、話のつづきとして LaRa が聞く
  await say('おすすめ教えて')
  await expect(bubble).toContainText('きいてるよ 5')
  // 届かなくても、電話できるところは必ず出す。つづきでは、その話をしたことが LaRa に伝わる
  down = true
  await say('パパに殴られました')
  await expect(bubble.getByRole('link', { name: '189 に電話する' })).toBeVisible()
  down = false
  await say('ありがとう')
  await expect(bubble).toContainText('きいてるよ 6')
  expect(sent[5].messages.map((m) => m.content)).toContain('パパに殴られました')
  // 圏外でも、待たせない
  offline = true
  await page.context().setOffline(true)
  await say('もう死にたい')
  await expect(bubble.getByRole('link', { name: '0120-0-78310 に電話する' })).toBeVisible({ timeout: 5_000 })
  await page.context().setOffline(false)
  // ふたりとも見るところ・この端末には、何も残さない
  expect(writes).toEqual([])
  expect(await page.evaluate(() => sessionStorage.getItem('lara.talk.recent'))).toBeNull()
})

test('ask page: a worrying message gets the phone numbers even when LaRa cannot answer, and is not kept', async ({ page }) => {
  await stubSupabase(page, { noKey: true })
  await page.goto('#/ask')
  const box = page.getByRole('textbox', { name: 'LaRa に相談する' })
  await box.fill('もう消えたい'); await box.press('Enter')
  await expect(page.getByRole('link', { name: '0120-279-338 に電話する' })).toBeVisible()
  await expect(page.getByRole('button', { name: /預/ })).toHaveCount(0)
  expect(await page.evaluate(() => sessionStorage.getItem('lara-ask-chat-v1'))).not.toContain('消えたい')
})

test('home talk: 覚えて is remembered on the spot, and LaRa asks about an old plan herself', async ({ page }, info) => {
  await stubSupabase(page, { noKey: true })
  const plan = { ...base, id: 'i1000000-0000-4000-8000-0000000000bb', shop_id: SHOP_ID, kind: 'plan', text: 'カヌレの型を見に行く', created_at: ts(3), updated_at: ts(3) }
  const writes: { method: string; body: unknown }[] = []
  await page.route(`https://${REF}.supabase.co/rest/v1/lara_memories**`, (route) => {
    const m = route.request().method()
    if (m === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([plan]) })
    if (m !== 'OPTIONS') writes.push({ method: m, body: m === 'DELETE' ? null : route.request().postDataJSON() })
    return route.fallback()
  })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as LaraW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await startTalk(page)
  const bubble = page.getByRole('status', { name: 'LaRa の返事' })
  // 3 日前に言っていたことを、LaRa のほうから聞く
  await expect(bubble).toContainText('「カヌレの型を見に行く」')
  await page.screenshot({ path: `screenshots/${info.project.name}-home-plan.png` })
  await bubble.getByRole('button', { name: '終わったよ' }).click()
  await expect(bubble).toContainText('わすれたよ「カヌレの型を見に行く」')
  const box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  await box.fill('席は 24 席って覚えて')
  await box.press('Enter')
  await expect(bubble).toContainText('おぼえたよ「席は 24 席」')
  await page.screenshot({ path: `screenshots/${info.project.name}-home-remember.png` })
  await box.fill('なに覚えてる？')
  await box.press('Enter')
  await expect(bubble).toContainText('1 個')
  expect(writes).toEqual([{ method: 'DELETE', body: null }, { method: 'POST', body: { shop_id: SHOP_ID, kind: 'shop', text: '席は 24 席' } }])
  // 同じ日に、同じことをもう一度は聞かない
  await page.getByRole('button', { name: '話すのをやめる' }).click()
  await startTalk(page)
  await expect(bubble).toBeVisible()
  await page.waitForTimeout(500)
  await expect(bubble).not.toContainText('カヌレ')
})

test('home voice: LaRa says the new words she learned, and calls the family by name', async ({ page }, info) => {
  test.setTimeout(150_000)
  await stubSupabase(page)
  const word = (say: string[], scene: string) => ({ id: say[0], shop_id: SHOP_ID, say, scene, source: 'daily', until_date: null, created_at: ts(9) })
  // 増えるほどよく言うので、たくさん入れておく。22 文字より長いものは言わない
  const lines = Array.from({ length: 20 }, (_, i) => word([`タルトのゆめ ${i}`, '…店主さんもいた'], 'tap'))
  await page.route(`https://${REF}.supabase.co/rest/v1/lara_lines**`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(lines) }))
  const loaded = page.waitForResponse((r) => r.url().includes('/rest/v1/lara_lines'))
  // 吹き出しは数秒で次に変わる。重い機械では、写真を撮る間に消えてしまうので、言ったことを順に覚えておいて確かめる
  await watchSays(page)
  await page.goto('#/')
  type W = { __lara?: { debugState(): { figure: boolean }; debugSetHour(h: number): void; debugGoto(a: string): void; residentScreenPos(): { x: number; y: number } | null } }
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  await loaded
  await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(14))
  // 歩いている間は、歩いているときのことばになるので、立ち止まらせてからさわる。くじ引きを、さわられたときの新しいことばに当たる目に固定する
  await expect(async () => {
    const at = await page.evaluate(async () => {
      const l = (window as unknown as W).__lara!
      l.debugGoto('counter')
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
      return l.residentScreenPos()
    })
    await page.evaluate(() => { const w = window as unknown as { __rnd?: () => number }; w.__rnd ??= Math.random; Math.random = () => 0.7 })
    await page.mouse.click(at!.x, at!.y + 24)
    await page.evaluate(() => { Math.random = (window as unknown as { __rnd: () => number }).__rnd })
    await expectSaid(page, /タルトのゆめ \d+/, 3000)
  }).toPass({ timeout: 90_000, intervals: [5200] })
  await page.screenshot({ path: `screenshots/${info.project.name}-home-newword.png` })
  // 「店主さん」ではなく、設定の名前で呼ぶ
  await expectSaid(page, '…侑磨もいた')
  expect((await saidSoFar(page)).join('\n')).not.toContain('店主さん')
})

// ---- LaRa をタップすると、しゃべるのと同時に会話が始まる。さそうと、本当にいっしょに始める ----
type TalkW = { __lara: { debugState(): { figure: boolean; area: string; listening: boolean; radius: number; state: string; sky: { mode: string } }; debugSetHour(h: number): void; debugGoto(a: string): void; residentScreenPos(): { x: number; y: number } | null } }
const talkState = (page: Page) => page.evaluate(() => { const s = (window as unknown as TalkW).__lara.debugState(); return { area: s.area, listening: s.listening, mode: s.sky.mode, state: s.state } })
/** 話しかける。LaRa のひとことからではなく「なあに？」から始めたいとき（キーボード・読み上げ用のボタン。3D のお店では目に見えない）。タップで始まるのは tapLara */
const startTalk = (page: Page) => page.getByRole('button', { name: 'LaRa と話す' }).press('Enter')
/** 立ち止まっている LaRa をタップする（歩いている間に位置を読むと、外れることがあるので） */
async function tapLara(page: Page, place = 'counter') {
  const at = await page.evaluate(async (a) => {
    const l = (window as unknown as TalkW).__lara
    if (!l.debugState().listening && l.debugState().area === 'inside') l.debugGoto(a)
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    return l.residentScreenPos()
  }, place)
  await page.mouse.click(at!.x, at!.y + 24)
}

test('home talk: tapping LaRa makes her speak and opens the chat at the same time; tapping elsewhere puts it away', async ({ page }, info) => {
  test.setTimeout(120_000)
  const sent: { messages: { role: string; content: string }[]; can?: string[] }[] = []
  await stubSupabase(page)
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/functions/v1/lara-chat')) sent.push(r.postDataJSON()) })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as TalkW).__lara.debugSetHour(14))
  const bubble = page.getByRole('status', { name: 'LaRa の返事' }), box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  await tapLara(page)
  await expect(bubble).toBeVisible()
  await expect(box).toBeVisible()
  // キーボードは、入力欄にさわるまで出さない（LaRa とお店が隠れないように）
  await expect(box).not.toBeFocused()
  // LaRa はこっちを向いて立ち止まり、カメラがそばへ寄る
  expect(await talkState(page)).toMatchObject({ listening: true, mode: 'talk' })
  await page.screenshot({ path: `screenshots/${info.project.name}-home-taptalk.png` })
  // もう一度さわると、会話はそのまま、別のひとこと（同じことばに当たることもあるので、開いたままかどうかだけ）
  await tapLara(page)
  await expect(box).toBeVisible()
  const said = plain(await bubble.locator('p').last().textContent())
  // そのひとことに返事ができる: LaRa が何を言ったかも、いっしょに Claude へ届く
  await box.fill('えっ、それってどういうこと？'); await box.press('Enter')
  await expect(bubble.getByText('「えっ、それってどういうこと？」')).toBeVisible()
  await expect.poll(() => sent.length).toBe(1)
  expect(sent[0].messages.at(-1)).toMatchObject({ role: 'user', content: 'えっ、それってどういうこと？' })
  expect(sent[0].messages.at(-2)).toMatchObject({ role: 'assistant', content: said })
  expect(sent[0].can).toEqual(expect.arrayContaining(['outside', 'fish']))
  await expect(bubble.getByText(loose(/BLT サンド/)).first()).toBeVisible()
  // 書きかけの文があるうちは、ほかの所をさわってもしまわない
  await page.waitForTimeout(500)
  // LaRa のとなりの床（LaRa にも吹き出しにも当たらない所）
  const ground = await page.evaluate(() => { const p = (window as unknown as TalkW).__lara.residentScreenPos()!; return { x: p.x + 130, y: p.y + 90 } })
  await box.fill('まだ書いてる')
  await page.mouse.click(ground.x, ground.y)
  await expect(box).toHaveValue('まだ書いてる')
  await box.fill('')
  await page.mouse.click(ground.x, ground.y)
  await expect(box).toHaveCount(0)
  expect((await talkState(page)).listening).toBe(false)
  // しまっただけなので、続きから話せる（しまったあとに LaRa がひとりごとを言っていたら、そのひとことの続きになる。
  // 言い終わったのを見てから押すまでの間に、次のひとことが始まることもあるので、見るのと押すのを同じ瞬間にする）
  await page.getByRole('button', { name: 'LaRa と話す' }).evaluate((b: HTMLElement) => new Promise<void>((ok) => {
    const go = () => { if (document.querySelector('[role="status"][aria-label="LaRa のひとこと"]')) setTimeout(go, 100); else { b.click(); ok() } }
    go()
  }))
  await expect(bubble.getByText('「えっ、それってどういうこと？」')).toBeVisible()
  await expect(box).toBeFocused()
})

test('home talk: at night, tapping LaRa in her sleep opens the chat too; the ground outside does not wake her', async ({ page }, info) => {
  test.setTimeout(90_000)
  await stubSupabase(page, { noKey: true })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as TalkW).__lara; l.debugSetHour(2); l.debugGoto('sleep') })
  await tapOutside(page)
  await page.waitForTimeout(600)
  expect(await talkState(page)).toMatchObject({ area: 'inside', state: 'sleep', listening: false })
  await tapLara(page, 'sleep')
  await expect(page.getByRole('textbox', { name: 'LaRa に話しかける' })).toBeVisible()
  expect((await talkState(page)).listening).toBe(true)
  await page.screenshot({ path: `screenshots/${info.project.name}-home-taptalk-night.png` })
})

test('home talk: a tapped chat you leave alone closes by itself, and an invitation to fish — or to the farm — really starts it', async ({ page }) => {
  test.setTimeout(150_000)
  await stubSupabase(page, { noKey: true })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as TalkW).__lara.debugSetHour(14))
  const bubble = page.getByRole('status', { name: 'LaRa の返事' }), box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  await tapLara(page)
  await expect(box).toBeVisible()
  // 何もしなければ、少しして LaRa は自分のことに戻る
  await expect(box).toHaveCount(0, { timeout: 40_000 })
  // 釣りにさそうと、返事をしてから、釣りが始まる
  await startTalk(page)
  await box.fill('いっしょに釣りしよう！'); await box.press('Enter')
  await expect(bubble.getByText('「いっしょに釣りしよう！」')).toBeVisible()
  await expect(page.getByTestId('fishing-panel')).toBeVisible({ timeout: 40_000 })
  await expect(box).toHaveCount(0)
  // はたけにさそうと、畑の画面へ
  await page.getByTestId('fishing-panel').getByRole('button', { name: 'やめる' }).click()
  await expect(page.getByTestId('fishing-panel')).toHaveCount(0)
  await startTalk(page)
  await box.fill('はたけに行こう'); await box.press('Enter')
  await expect(bubble.getByText('「はたけに行こう」')).toBeVisible()
  await expect(page.getByTestId('farm-panel')).toBeVisible({ timeout: 40_000 })
  await expect(box).toHaveCount(0)
})

test('home talk: 外で遊ぼう really takes LaRa outside, and that finished talk is not left behind', async ({ page }, info) => {
  test.setTimeout(120_000)
  await stubSupabase(page, { noKey: true })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as TalkW).__lara.debugSetHour(14))
  const bubble = page.getByRole('status', { name: 'LaRa の返事' }), box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  // 返事をしてから、本当に外へ出る（届いている郵便は、帰ってからでいい）
  await startTalk(page)
  await page.getByRole('button', { name: '外で遊ぼう' }).click()
  await expect(bubble.getByText('「外で遊ぼう」')).toBeVisible()
  const { CHAT_LINES } = await import('../src/features/home/chat/chatVoice')
  expect(CHAT_LINES.act_outside).toContain(plain(await bubble.locator('p').last().textContent()))
  await expect(box).toHaveCount(0, { timeout: 20_000 })
  await expect.poll(async () => (await talkState(page)).area, { timeout: 60_000 }).toBe('outside')
  await page.screenshot({ path: `screenshots/${info.project.name}-home-invite.png` })
  // 済んだ「うん、いこ」は、次に話しかけたときには残っていない。外にいるので「お店に戻ろう」が選べる
  await startTalk(page)
  await expect(bubble).toBeVisible()
  await expect(bubble.getByText('「外で遊ぼう」')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'お店に戻ろう' })).toBeVisible()
})

test('home talk: ボールで遊ぼう brings LaRa and the ball to you', async ({ page }) => {
  test.setTimeout(180_000)
  await stubSupabase(page, { noKey: true })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as TalkW).__lara as unknown as { debugSetHour(h: number): void; debugGoto(a: string): void }; l.debugSetHour(14); l.debugGoto('waterBanana') })
  const bubble = page.getByRole('status', { name: 'LaRa の返事' }), box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  const ball = () => page.evaluate(() => { const d = (window as unknown as { __lara: { debugState(): { state: string; ball: { phase: string; rally: number } } } }).__lara.debugState(); return { state: d.state, ...d.ball } })
  await startTalk(page)
  await page.getByRole('button', { name: 'ボールで遊ぼう' }).click()
  await expect(bubble.getByText('「ボールで遊ぼう」')).toBeVisible()
  const { CHAT_LINES } = await import('../src/features/home/chat/chatVoice')
  expect(CHAT_LINES.act_ball).toContain(plain(await bubble.locator('p').last().textContent()))
  // 返事のあと、会話をしまって、本当にボールを持ってきて、こっちへける
  await expect(box).toHaveCount(0, { timeout: 20_000 })
  await expect.poll(async () => { const { state, phase, rally } = await ball(); return rally === 1 ? 'kicked' : `${state} / ball ${phase}` }, { timeout: 100_000 }).toBe('kicked')
  expect((await ball()).state).toBe('ballCatch')
})

test('home talk: when Claude says yes to an invitation, LaRa goes too; on the 2D home a tap on LaRa opens the chat', async ({ page }) => {
  test.setTimeout(120_000)
  await stubSupabase(page)
  await page.route(`https://${REF}.supabase.co/functions/v1/lara-chat`, (route) => route.request().method() === 'POST'
    ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ text: 'うん、いこ。潮風、あびたかったの', refs: {}, memory: [], act: 'outside' }) })
    : route.fallback())
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as TalkW).__lara.debugSetHour(14))
  await startTalk(page)
  const box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  // 決まった言い回しではないさそいは、Claude が受けて返す
  await box.fill('天気もいいし、どこか連れてってよ'); await box.press('Enter')
  await expect(page.getByRole('status', { name: 'LaRa の返事' }).getByText('うん、いこ。潮風、あびたかったの')).toBeVisible()
  await expect.poll(async () => (await talkState(page)).area, { timeout: 60_000 }).toBe('outside')
  // 2D のホームでも、LaRa をタップすると話せる
  await page.getByRole('button', { name: '2D のホームにする' }).click()
  await expect(page.locator('canvas')).toHaveCount(0)
  await page.getByTestId('home2d-lara').click()
  await expect(box).toBeVisible()
})

/** LaRa に「つり、しない？」などとさそってもらう（ふだんは、ときどき自分からさそう） */
const laraAsks = (page: Page, act: string) => page.evaluate((a) => (window as unknown as { __laraAsk(a: string): void }).__laraAsk(a), act)

test('home quiz: LaRa asks one thing about you a day; one tap is remembered in one line per person, and can be taken back', async ({ page }, info) => {
  test.setTimeout(150_000)
  await stubSupabase(page, { noKey: true, freshQuiz: true })
  // 覚えたことは、書いたとおりに読み返せるように（侑磨のことは、もう 1 件にまとまっている。彩加のことも覚えている）
  const mem = (id: number, text: string) => ({ id: `i200000${id}-0000-4000-8000-000000000001`, user_id: USER_ID, shop_id: SHOP_ID, kind: 'person', text, created_at: ts(3), updated_at: ts(3) })
  const rows = [mem(1, '侑磨のこと: 朝型'), mem(2, '彩加のこと: 甘いもの派')], writes: string[] = []
  await page.route(`https://${REF}.supabase.co/rest/v1/lara_memories**`, (route) => {
    const r = route.request()
    if (r.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) })
    if (r.method() !== 'PATCH') return route.fallback()
    const id = new URL(r.url()).searchParams.get('id')!.replace('eq.', ''), { text } = r.postDataJSON() as { text: string }
    rows.find((m) => m.id === id)!.text = text; writes.push(text)
    return route.fulfill({ status: 204, body: '' })
  })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as TalkW).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  const { QUIZZES } = await import('../src/features/memory/quiz')
  await tapLara(page)
  const bubble = page.getByRole('status', { name: 'LaRa の返事' })
  // タップのひとことのあとで、1 つ聞く。もう知っていること（朝型）は聞かない
  const secret = bubble.getByRole('button', { name: 'ひみつ' })
  await expect(secret).toBeVisible({ timeout: 30_000 })
  const asked = plain(await bubble.locator('p').first().innerText()).replace(/\s/g, '')
  const quiz = QUIZZES.find((q) => q.ask.replace('{you}', '侑磨').replace(/\s/g, '') === asked)!
  expect(quiz, asked).toBeTruthy(); expect(quiz.id).not.toBe('clock')
  const pick = bubble.getByRole('button', { name: quiz.choices[0].label, exact: true })
  // 吹き出しは、ふくらみながら出てくる（途中で測ると小さい）ので、出きるまで待つ
  for (const b of [pick, secret]) await expect.poll(async () => (await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await page.screenshot({ path: `screenshots/${info.project.name}-quiz.png` })
  await pick.click()
  const notes = bubble.getByRole('list', { name: 'おぼえたこと' })
  await expect(notes).toContainText(`おぼえたよ「${quiz.choices[0].note}」`)
  // 1 件ずつ増やさず、前からの 1 件に書き足す
  expect(writes).toEqual([`侑磨のこと: 朝型・${quiz.choices[0].note}`])
  await page.screenshot({ path: `screenshots/${info.project.name}-quiz-answer.png` })
  await notes.getByRole('button', { name: '元に戻す' }).click()
  await expect(notes).toHaveText('元に戻したよ')
  expect(rows[0].text).toBe('侑磨のこと: 朝型')
  // 今日はもう聞かない
  const day = await page.evaluate(() => (JSON.parse(localStorage.getItem('lara.talk.quiz')!) as { day: string }).day)
  expect(day).toBe(iso(daysAgo(0)))
})

test('home ask: LaRa invites you; あとでね lets her be, and いいよ！ really starts it', async ({ page }, info) => {
  test.setTimeout(120_000)
  await stubSupabase(page, { noKey: true, freshAsk: true })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as TalkW).__lara.debugSetHour(14))
  const { CHAT_LINES } = await import('../src/features/home/chat/chatVoice')
  const said = page.getByRole('status', { name: 'LaRa のひとこと' }).last()
  const yes = page.getByRole('button', { name: 'いいよ！' }), no = page.getByRole('button', { name: 'あとでね' })
  await laraAsks(page, 'fish')
  await expect(yes).toBeVisible()
  expect(CHAT_LINES.ask_fish).toContain(plain(await said.textContent()))
  await page.screenshot({ path: `screenshots/${info.project.name}-home-ask.png` })
  // 断っても、すねない。しばらくは、さそわない
  await no.click()
  await expect(said).toHaveText(loose(new RegExp(`^(${CHAT_LINES.askNo.join('|')})$`)))
  await expect(yes).toHaveCount(0)
  const rest = await page.evaluate(() => (JSON.parse(localStorage.getItem('lara.home.ask')!) as { rest: number }).rest - Date.now())
  expect(rest).toBeGreaterThan(50 * 60_000)
  await expect(page.getByTestId('fishing-panel')).toHaveCount(0)
  // のると、ひとこと言ってから、本当に外へ
  await laraAsks(page, 'outside')
  await yes.click()
  await expect(said).toHaveText(loose(new RegExp(`^(${CHAT_LINES.askYes.join('|')})$`)))
  await expect.poll(async () => (await talkState(page)).area, { timeout: 60_000 }).toBe('outside')
})

test('home ask: tapping LaRa while she invites opens the chat with the same question, and a typed うん is enough', async ({ page }) => {
  test.setTimeout(120_000)
  const sent: string[] = []
  await stubSupabase(page, { freshAsk: true })
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/functions/v1/lara-chat')) sent.push(r.url()) })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as TalkW).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  const { CHAT_LINES } = await import('../src/features/home/chat/chatVoice')
  const bubble = page.getByRole('status', { name: 'LaRa の返事' }), box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  await laraAsks(page, 'fish')
  await expect(page.getByRole('button', { name: 'いいよ！' })).toBeVisible()
  await tapLara(page)
  await expect(box).toBeVisible()
  expect(CHAT_LINES.ask_fish).toContain(plain(await bubble.locator('p').last().textContent()))
  await expect(bubble.getByRole('button', { name: 'いいよ！' })).toBeVisible()
  await box.fill('うん！'); await box.press('Enter')
  await expect(bubble.getByText('「うん！」')).toBeVisible()
  expect(CHAT_LINES.askYes).toContain(plain(await bubble.locator('p').last().textContent()))
  await expect(page.getByTestId('fishing-panel')).toBeVisible({ timeout: 40_000 })
  // 「うん」に答えるのに、Claude は使わない
  expect(sent).toEqual([])
})

test('home pet: stroking LaRa makes her happy without moving the view; a drag beside her still moves it', async ({ page }, info) => {
  test.setTimeout(120_000)
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 20_000 })
  const look = () => page.evaluate(() => { const s = (window as unknown as { __lara: { debugState(): { look: { yaw: number; home: number; pan: [number, number]; turned: boolean }; state: string; listening: boolean } } }).__lara.debugState(); return { off: Math.abs(s.look.yaw - s.look.home) + Math.hypot(...s.look.pan), turned: s.look.turned, state: s.state, listening: s.listening } })
  const lara = (hour: number) => page.evaluate(async (h) => {
    const l = (window as unknown as TalkW).__lara
    l.debugSetHour(h); l.debugGoto(h < 6 ? 'sleep' : 'counter')
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    const p = l.residentScreenPos()!
    return { x: p.x, y: p.y + 24 }
  }, hour)
  const { VOICE_LINES } = await import('../src/features/home/shop3d/voiceLines')
  const said = page.getByRole('status', { name: 'LaRa のひとこと' }).last()
  /** LaRa の上で指を左右にこする。ひとことは少しで消えるので、こすりながら待つ */
  const pet = async (p: { x: number; y: number }, words: string[][]) => {
    await page.mouse.move(p.x, p.y); await page.mouse.down()
    await Promise.all([
      expect(said).toHaveText(loose(new RegExp(words.map((l) => l[0]).join('|'))), { timeout: 20_000 }),
      (async () => { for (let i = 0; i < 12; i++) await page.mouse.move(p.x + (i % 2 ? 9 : -9), p.y) })(),
    ])
  }
  // 指が乗っている間は、LaRa は（郵便を取りに行く途中でも）立ち止まって待つ
  await pet(await lara(14), VOICE_LINES['pet.awake'])
  await page.screenshot({ path: `screenshots/${info.project.name}-home-pet.png` })
  await page.mouse.up()
  // なでても、見ている場所も向きも変わらず、会話も始まらない（タップとはちがう）
  expect(await look()).toMatchObject({ off: 0, turned: false, listening: false })
  await expect(page.getByRole('textbox', { name: 'LaRa に話しかける' })).toHaveCount(0)
  // 寝ているときは、起こさない（寝たまま、むにゃむにゃ言う）
  const bed = await lara(2)
  await pet(bed, VOICE_LINES['pet.asleep'])
  await page.mouse.up()
  expect((await look()).state).toBe('sleep')
  // LaRa から指が離れていくと、そこからは見ている場所が動く
  await page.mouse.move(bed.x, bed.y); await page.mouse.down(); await page.mouse.move(bed.x > 200 ? bed.x - 180 : bed.x + 180, bed.y + 20, { steps: 12 }); await page.mouse.up()
  expect((await look()).off).toBeGreaterThan(0.1)
})

test('home welcome: after a while away, LaRa runs up to you and waves', async ({ page }) => {
  test.setTimeout(180_000)
  const at = new Date(2026, 11, 10, 14, 0)
  await page.clock.setFixedTime(at)
  await stubSupabase(page)
  await page.addInitScript((t) => { localStorage.setItem('lara.lastSeen', String(t)) }, at.getTime() - 3 * 3600_000)
  type W = { __lara?: { welcome(): boolean; debugGoto(a: string): void; debugState(): { figure: boolean; state: string; path: string[]; arrived: boolean; resident: number[]; counts: { inbox: number } } } }
  const now = () => page.evaluate(() => { const d = (window as unknown as W).__lara!.debugState(); return { state: d.state, to: d.path.at(-1), inbox: d.counts.inbox } })
  // 件数は、かけよってくる途中で届く（電波が弱いときなど）。歩きだしたのを見てから、ここで止めておいた返事をわたす
  let letGo = () => {}
  const walking = new Promise<void>((r) => { letGo = r })
  await page.route(`https://${REF}.supabase.co/rest/v1/ai_jobs**`, async (route) => { await walking; await route.fallback() })
  await page.goto('#/')
  // 開いて少しすると、お店のいちばん手前の広い所（テーブルの陰にならない所）へ向かう
  await expect.poll(async () => { const d = await page.evaluate(() => (window as unknown as W).__lara?.debugState()); return d && `${d.state} ${d.path.at(-1)}` }, { timeout: 40_000 }).toBe('wander roll')
  // 届いている郵便に気づいても、先に手をふりに来る
  letGo()
  await expect.poll(async () => (await now()).inbox, { timeout: 60_000 }).toBeGreaterThan(0)
  expect(await now()).toMatchObject({ state: 'wander', to: 'roll' })
  // 着くところまで（この確認の機械では歩くのがとてもゆっくりなので、近くから、もう一度）
  await page.evaluate(() => { const l = (window as unknown as W).__lara!; l.debugGoto('dance'); l.welcome() })
  await expect.poll(() => page.evaluate(() => { const d = (window as unknown as W).__lara!.debugState(); return d.arrived && Math.hypot(d.resident[0] + 0.9, d.resident[2] - 3.4) < 0.1 && d.state }), { timeout: 100_000 }).toBe('wander')
})

type BallState = { phase: string; at: number[]; shown: boolean; rally: number }
type BallW = { __lara?: { debugState(): { figure: boolean; state: string; arrived: boolean; ball: BallState }; debugGoto(a: string): void; debugSetHour(h: number): void; debugHotspotScreenPos(h: string): { x: number; y: number } | null } }
/** ボール遊びのテストの支度: お店が出て、LaRa がボールから離れた所にいる。1 コマが 0.25 秒より重い機械では、お店の中の時間がゆっくり進む（renderBudget.ts の MAX_FRAME_DT）ので、待つ時間は長めに */
async function ballReady(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 11, 10, 14, 0))
  await stubSupabase(page)
  await page.goto('#/')
  type W = BallW
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  const now = () => page.evaluate(() => { const { state, arrived, ball } = (window as unknown as W).__lara!.debugState(); return { state, arrived, ...ball } })
  const goto = (a: string) => page.evaluate((x) => (window as unknown as W).__lara!.debugGoto(x), a)
  const poke = async () => {
    const at = await page.evaluate(() => (window as unknown as W).__lara!.debugHotspotScreenPos('ball'))
    expect(at, 'the ball is on screen').not.toBeNull()
    await page.mouse.click(at!.x, at!.y)
  }
  await goto('waterBanana')
  return { now, goto, poke, home: (await now()).at }
}

test('home ball: poke the balance ball, LaRa runs over and kicks it to you, and it goes on as a rally', async ({ page }) => {
  test.setTimeout(180_000)
  const { now, poke, home } = await ballReady(page)
  // つつく: 家具のページは開かずに、LaRa がやってきて、こっち（画面の手前）へけってくれる
  await poke()
  expect(await now()).toMatchObject({ state: 'ballCatch', shown: true })
  await expect.poll(async () => (await now()).rally, { timeout: 80_000 }).toBe(1)
  await expect.poll(async () => (await now()).phase, { timeout: 40_000 }).toBe('you')
  expect((await now()).at[2]).toBeGreaterThan(home[2] + 3)
  await expect(page).toHaveURL(/#\/$/)
  // 手前のボールをつつくと、LaRa に返って、2 回目
  await poke()
  await expect.poll(async () => (await now()).rally, { timeout: 80_000 }).toBe(2)
})

test('home ball: mail that is counted just after the poke waits until she has kicked it', async ({ page }) => {
  test.setTimeout(180_000)
  const { now, poke } = await ballReady(page)
  // つついてすぐ、未読の数が届く（電波が遅いと、数えおわるのがあとになる）。郵便受けへは行かずに、先にける
  await poke()
  const state = await page.evaluate(() => {
    const l = (window as unknown as { __lara: { setCounts(c: { inbox: number }): void; debugState(): { state: string; counts: { inbox: number } } } }).__lara
    l.setCounts({ inbox: l.debugState().counts.inbox + 3 })
    return l.debugState().state
  })
  expect(state).toBe('ballCatch')
  await expect.poll(async () => { const { state, phase, rally } = await now(); return rally ? 'kicked' : `${state} / ball ${phase}` }, { timeout: 100_000 }).toBe('kicked')
})

test('home ball: when LaRa goes off to something else the ball rolls home, and it never wakes her', async ({ page }) => {
  test.setTimeout(180_000)
  const { now, goto, poke, home } = await ballReady(page)
  // LaRa がほかの用事に行ったら、ころがりだしたボールは、ひとりでに元の場所へ戻る
  await poke()
  await expect.poll(async () => (await now()).phase, { timeout: 80_000 }).toMatch(/^(come|foot|go|you)$/)
  await goto('dance')
  await expect.poll(async () => (await now()).phase, { timeout: 80_000 }).toBe('rest')
  expect(await now()).toMatchObject({ state: 'dance', at: home })
  // 寝ている間は、ボールがその場ではずむだけ。LaRa は起こさない
  await page.evaluate(() => { const l = (window as unknown as BallW).__lara!; l.debugSetHour(2); l.debugGoto('sleep') })
  await poke()
  await expect.poll(async () => (await now()).phase, { timeout: 60_000 }).toBe('rest')
  expect(await now()).toMatchObject({ state: 'sleep', at: home })
})

test('home talk: the easygoing voice still says the facts (counts, names, buttons)', async ({ page }) => {
  await stubSupabase(page, { noKey: true })
  await page.goto('#/')
  type W = { __lara?: { debugState(): { figure: boolean; counts: { inbox: number } } } }
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  // アプリが数えた確認待ちの件数（読み込みを待つ）
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__lara!.debugState().counts.inbox)).toBeGreaterThan(0)
  const inbox = await page.evaluate(() => (window as unknown as W).__lara!.debugState().counts.inbox)
  await startTalk(page)
  const bubble = page.getByRole('status', { name: 'LaRa の返事' })
  const box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  // 話しかけて、返事が出るのを待つ。どの返事にも {変数} が埋まらずに残っていない
  const ask = async (q: string) => {
    await box.fill(q); await box.press('Enter'); await expect(bubble.getByText(`「${q}」`)).toBeVisible()
    await expect(bubble.getByText(/\{(n|title|shop|q|streak|time)\}/)).toHaveCount(0)
  }
  // 確認待ち: その件数が、のんきな口調の中にもそのまま入る
  await ask('確認待ちある？')
  await expect(bubble.getByText(loose(new RegExp(`確認待ち.*${inbox} 件`)))).toBeVisible()
  await expect(bubble.getByRole('button', { name: 'トレイを開く →' })).toBeVisible()
  // おすすめ: ★がいちばん高いお店のメニューの名前と、そのボタン
  await ask('おすすめ教えて')
  await expect.poll(async () => {
    const top = (await bubble.getByRole('button').first().textContent())?.replace(/ →$/, '')
    return !!top && top !== 'トレイを開く' && !!plain(await bubble.locator('p').last().textContent()).includes(`「${top}」`)
  }).toBe(true)
  // 探す: 見つからないときも、探した言葉を言う
  await ask('ドリアンある？')
  await expect(bubble.getByText(loose(/「ドリアン」.*見つからなかった/))).toBeVisible()
  // 記録: 連続日数か「まだ」のどちらか
  await ask('記録どう？')
  await expect(bubble.getByText(loose(/\d+ 日連続|記録.*まだ/))).toBeVisible()
  // ネタ: ネタ帳から 1 つ、名前とボタン
  await ask('ネタちょうだい')
  await expect(bubble.locator('p').last()).toContainText(loose(/「.+」/))
  await expect(bubble.getByRole('button', { name: 'ネタを開く →' })).toBeVisible()
})

test('home talk: finished consult answers are told first, one by one', async ({ page }, info) => {
  test.setTimeout(120_000)
  await stubSupabase(page)
  const job = (n: number, question: string, answer: string) => ({ id: `e1000000-0000-4000-8000-0000000000c${n}`, user_id: USER_ID, kind: 'consult', status: 'done', payload: { question, recipe_id: null, compare_with_id: null }, result: { answer }, error: null, attempts: 1, started_at: ts(0), finished_at: ts(0), created_at: ts(0) })
  const jobs = [job(1, 'BLT の味をもっと良くしたい', 'ベーコンを厚切りにして、黒胡椒を効かせてみて！'), job(2, '秋の新メニューどうしよう', 'かぼちゃのサンドはどう？')]
  await page.route(`https://${REF}.supabase.co/rest/v1/ai_jobs**`, (route) => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-1/2', 'access-control-expose-headers': 'content-range' }, body: JSON.stringify(jobs) })
    : route.fallback())
  await page.goto('#/')
  // 答えが届いていると、LaRa の頭の上に「答えがきたよ」が出る（LaRa がしゃべっている間は引っこむ）。押すと、教えてくれる
  const mark = page.getByTestId('answer-mark')
  await expect(mark).toBeVisible({ timeout: 60_000 })
  // 「おかえり」などを言っている間は引っこむ。画面のはしへ歩いて、ちょうど隠れているときもある
  await expect.poll(async () => (await mark.boundingBox())?.height ?? 0, { timeout: 40_000 }).toBeGreaterThanOrEqual(44)
  await page.screenshot({ path: `screenshots/${info.project.name}-home-answer-mark.png` })
  // 歩く LaRa についていくので、いまいるところを押す
  await mark.dispatchEvent('click')
  const bubble = page.getByRole('status', { name: 'LaRa の返事' })
  await expect(bubble.getByText('黒胡椒を効かせてみて')).toBeVisible()
  await expect(bubble.getByText('「BLT の味をもっと良くしたい」の相談')).toBeVisible()
  await bubble.getByRole('button', { name: /次の答え/ }).click()
  await expect(bubble.getByText('かぼちゃのサンド')).toBeVisible()
  // 一度伝えたら、しるしは消えて、次に話しかけたときはもう言わない
  await page.getByRole('button', { name: '話すのをやめる' }).click()
  await expect(mark).toHaveCount(0)
  await startTalk(page)
  await expect(bubble.getByText('」の相談')).toHaveCount(0)
})

test('home talk: a finished answer is announced at night too — LaRa sleeps at the edge of a phone, and the mark stays whole on the screen', async ({ page }, info) => {
  test.setTimeout(120_000)
  await stubSupabase(page)
  const job = { id: 'e1000000-0000-4000-8000-0000000000c1', user_id: USER_ID, kind: 'consult', status: 'done', payload: { question: 'BLT の味をもっと良くしたい', recipe_id: null, compare_with_id: null }, result: { answer: 'ベーコンを厚切りにして、黒胡椒を効かせてみて！' }, error: null, attempts: 1, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', finished_at: '2026-12-01T00:00:00Z' }
  await page.route(`https://${REF}.supabase.co/rest/v1/ai_jobs**`, (route) => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-0/1', 'access-control-expose-headers': 'content-range' }, body: JSON.stringify([job]) })
    : route.fallback())
  await page.goto('#/')
  type W = { __lara?: { debugState(): { figure: boolean }; debugSetHour(h: number): void; residentStatus(): { sleeping: boolean } } }
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as W).__lara!.debugSetHour(2))
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__lara!.residentStatus().sleeping), { timeout: 60_000 }).toBe(true)
  const mark = page.getByTestId('answer-mark'), width = page.viewportSize()!.width
  // 前は、寝ている間ずっと出なかった（寝る場所が、スマホでは画面の右のはしぎりぎり）。寝言の間だけは引っこむ
  await expect.poll(async () => { const b = await mark.boundingBox(); return !!b && b.x >= 0 && b.x + b.width <= width }, { timeout: 20_000 }).toBe(true)
  await page.screenshot({ path: `screenshots/${info.project.name}-home-answer-mark-night.png` })
})

// LaRa は夜 23〜6 時は寝ていて予定を言わない。CI がいつ走っても昼になるよう、ブラウザの時刻帯をずらす（ブラウザで 13 時ごろ）
// 13 − UTC の時（-10〜+13）だけずらすと、ブラウザはいつも同じ日付の 13 時ごろになる（日付がずれない）
const PLANNER_SHIFT = 13 - new Date().getUTCHours()
const PLANNER_TODAY = new Date(Date.now() + PLANNER_SHIFT * 3600_000).toISOString().slice(0, 10)
test.describe('planner (daytime)', () => {
  test.use({ timezoneId: PLANNER_SHIFT >= 0 ? `Etc/GMT-${PLANNER_SHIFT}` : `Etc/GMT+${-PLANNER_SHIFT}` })
  test('planner: LaRa tells today\'s schedule on the home and answers 今日の予定は？', async ({ page }, info) => {
    const todayIso = PLANNER_TODAY
    const authz: string[] = []
    page.on('request', (r) => { if (r.url().includes('/api/v1/agenda')) authz.push(r.headers()['authorization'] ?? '') })
    await stubSupabase(page, { agenda: (date) => date === todayIso
      ? { ...emptyAgenda(date), today: todayIso, events: [{ title: 'N89 ルーター回収', all_day: false, start: '23:58', end: '23:59', location: null, calendar: 'Googleカレンダー' }], tasks: [{ title: '廃業届出', due_date: null, due_time: null, overdue: false, starred: false, list: '四谷旅館業', planned_for: date }, { title: 'ゴミシール購入', due_date: null, due_time: null, overdue: false, starred: false, list: 'マイタスク', planned_for: new Date(Date.parse(todayIso) - 86_400_000).toISOString().slice(0, 10) }, { title: '見積もり送る', due_date: date, due_time: null, overdue: false, starred: true, list: 'マイタスク' }, { title: '牛乳', due_date: date, due_time: null, overdue: false, starred: false, list: 'マイタスク' }] }
      : { ...emptyAgenda(date), today: todayIso } })
    await page.goto('#/')
    // 予定は下のカードではなく、開いたときに LaRa が吹き出しで 1 回言う
    await expect(page.getByText('N89 ルーター回収').first()).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('button', { name: 'Planner で今日の予定を開く' })).toHaveCount(0)
    // ログイン中の本人のトークンで読む
    expect(authz.some((a) => a.startsWith('Bearer '))).toBe(true)
    await page.screenshot({ path: `screenshots/${info.project.name}-home-planner.png` })
    await page.waitForFunction(() => (window as unknown as LaraW).__lara?.debugState().figure, null, { timeout: 20_000 })
    await startTalk(page)
    await page.getByRole('button', { name: '今日の予定は？' }).click()
    const bubble = page.getByRole('status', { name: 'LaRa の返事' })
    await expect(bubble.getByText('今日の予定は 1 件')).toBeVisible()
    await expect(bubble.getByText('23:58 N89 ルーター回収')).toBeVisible()
    await expect(bubble.getByText('見積もり送る（進行中）')).toBeVisible()
    // Planner の「明日」ボタンで入れたもの
    await expect(bubble.getByText('廃業届出（今日やる）')).toBeVisible()
    await expect(bubble.getByText('ゴミシール購入（持ち越し）')).toBeVisible()
    await expect(bubble.getByRole('button', { name: 'Planner を開く →' })).toBeVisible()
    const box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
    await box.fill('明日の予定は？')
    await box.press('Enter')
    await expect(bubble.getByText('明日の予定は入ってない')).toBeVisible()
    await page.screenshot({ path: `screenshots/${info.project.name}-home-planner-talk.png` })
  })
})

type FriendW = { __lara?: { debugState(): { figure: boolean; area: string; arrived: boolean; resident: number[]; out: { spot: string | null }; friend: { kind: string; phase: string; area: string; pos: number[]; walking: boolean; pose: string | null; doing: string | null; invited: boolean } | null }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: 'inside' | 'outside'): void; debugOutGoto(a: string, stay?: number): void; friendScreenPos(): { x: number; y: number } | null; sendFriendHome(): void }; __laraVisit?: (id: string) => void }
const friendState = (page: Page) => page.evaluate(() => (window as unknown as FriendW).__lara?.debugState().friend ?? null)

test('layout: on an iPad and on a phone held sideways, pages keep a gap from the left menu, and トレイ / 設定 can always be reached', async ({ page }, info) => {
  await stubSupabase(page)
  for (const [name, width, height] of [['ipad', 810, 1080], ['ipad-wide', 1080, 810], ['sideways', 844, 390]] as const) {
    await page.setViewportSize({ width, height })
    const rail = page.locator('nav[aria-label="メイン"]').first()
    for (const [path, title] of [['#/clips', 'ネタ帳'], ['#/menu', 'きろく'], ['#/recipes', 'レシピ']] as const) {
      await page.goto(path)
      const h = page.getByRole('heading', { name: title, exact: true, level: 1 })
      await expect(h).toBeVisible()
      const r = (await rail.boundingBox())!, b = (await h.boundingBox())!
      expect(b.x - (r.x + r.width), `${name} ${path}: 左のメニューとのすき間`).toBeGreaterThanOrEqual(24)
      // 右にもはみ出さない（横にすべるページにしない）
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    }
    await page.screenshot({ path: `screenshots/${info.project.name}-layout-${name}.png` })
    // 低い画面では入りきらないので、メニューをスクロールして押せる。ボタンはつぶれない
    const add = (await rail.getByRole('link', { name: '足す' }).boundingBox())!
    expect(Math.min(add.width, add.height)).toBeGreaterThanOrEqual(44)
    await rail.getByRole('link', { name: '設定' }).click()
    await expect(page).toHaveURL(/#\/settings$/)
    await rail.getByRole('link', { name: 'トレイ' }).click()
    await expect(page).toHaveURL(/#\/inbox/)
  }
})

test('friends: LuRu visits, surprises LaRa, talks in 宮崎弁 and goes home', async ({ page }, info) => {
  // LuRu が玄関から LaRa のそばまで歩いて、遊んで、帰るまでを見る。描画の遅いテスト環境でも足りるよう、長めに待つ
  test.setTimeout(240_000)
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as FriendW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => (window as unknown as FriendW).__laraVisit?.('luru'))
  expect(await friendState(page)).toMatchObject({ kind: 'luru' })
  const luruSays = page.getByRole('status', { name: 'LuRu のセリフ' })
  await expect(luruSays).toBeVisible()
  // LaRa のそばまで忍び寄って「わっ！」→ 遊びはじめる
  // お店が広くなって玄関から LaRa のところまで遠いので、長めに待つ
  await expect.poll(async () => (await friendState(page))?.phase, { timeout: 110_000 }).toBe('play')
  await page.screenshot({ path: `screenshots/${info.project.name}-home-luru.png` })
  // タップすると宮崎弁でひとこと。遊んでいる間も動き回るので、外れたら今の場所を取り直して押し直す
  await page.waitForTimeout(6000)
  await expect(async () => {
    const pos = await page.evaluate(() => (window as unknown as FriendW).__lara!.friendScreenPos())
    await page.mouse.click(pos!.x, pos!.y + 40)
    await expect(luruSays).toBeVisible({ timeout: 2000 })
  }).toPass({ timeout: 30_000 })
  // 帰ってもらうと、郵便受けまで歩いていなくなる
  await page.evaluate(() => (window as unknown as FriendW).__lara!.sendFriendHome())
  await expect.poll(() => friendState(page), { timeout: 100_000 }).toBeNull()
})

test('friends: LuRu asks LaRa out to play, does what she does beside her, and comes back in with her', async ({ page }, info) => {
  test.setTimeout(240_000)
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as FriendW).__lara?.debugState().figure, null, { timeout: 20_000 })
  // 届いているものは先に見ておく（郵便があるうちは、LaRa は出かけない）。晴れた昼に
  await page.evaluate(() => { const l = (window as unknown as FriendW).__lara!; l.debugSetHour(14); l.debugGoto('mailbox') })
  await page.evaluate(() => (window as unknown as FriendW).__laraVisit?.('luru'))
  expect(await friendState(page)).toMatchObject({ area: 'inside' })
  // しばらく中で遊んだら「外で遊ぼう」とさそって、LaRa のあとから出てくる
  await expect.poll(async () => { const f = await friendState(page); return f && f.invited && f.area }, { timeout: 120_000 }).toBe('outside')
  expect(await page.evaluate(() => (window as unknown as FriendW).__lara!.debugState().area)).toBe('outside')
  // LaRa が海を見に行くと、となりに来て、いっしょに見る（何をするかの抽選は、テストでは「いっしょに」にする）
  // 遅い機械では、LuRu が歩いて来るあいだに LaRa が見おわって行ってしまうので、LaRa には長めにいてもらう
  await page.evaluate(() => { Math.random = () => 0.5; (window as unknown as FriendW).__lara!.debugOutGoto('sea', 120) })
  // LuRu のほうが先に着くこともあるので、2 人とも着いたところで、間のきょりを見る（同じコマの様子でくらべる）
  await expect.poll(() => page.evaluate(() => {
    const { friend: f, out, arrived, resident: r } = (window as unknown as FriendW).__lara!.debugState()
    if (!f || f.walking || f.doing !== 'sea' || out.spot !== 'sea' || !arrived) return `LaRa ${out.spot} ${arrived ? 'here' : 'walking'} / LuRu ${f?.doing} ${f?.walking ? 'walking' : f?.pose}`
    return `${f.pose}, ${Math.hypot(r[0] - f.pos[0], r[2] - f.pos[2]) < 1.5 ? 'side by side' : 'far apart'}`
  }), { timeout: 90_000 }).toBe('gaze, side by side')
  await page.screenshot({ path: `screenshots/${info.project.name}-home-luru-outside.png` })
  // LaRa がお店に帰ると、いっしょに中へ
  await page.getByRole('button', { name: 'お店にもどる' }).click()
  await expect.poll(async () => (await friendState(page))?.area, { timeout: 90_000 }).toBe('inside')
})

test('friends: when LaRa is already outside, LuRu comes to her there and goes home from there', async ({ page }) => {
  test.setTimeout(180_000)
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as FriendW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as FriendW).__lara!; l.debugSetHour(14); l.debugGoto('mailbox') })
  await page.waitForTimeout(1500)
  await page.evaluate(() => { const l = (window as unknown as FriendW).__lara!; l.debugArea('outside'); (window as unknown as FriendW).__laraVisit?.('luru') })
  // 前は、LaRa がお店に帰るまで来なかった
  expect(await friendState(page)).toMatchObject({ kind: 'luru', area: 'outside', phase: 'enter' })
  await expect(page.getByRole('status', { name: 'LuRu のセリフ' })).toBeVisible()
  await expect.poll(async () => (await friendState(page))?.phase, { timeout: 60_000 }).toBe('play')
  expect(await page.evaluate(() => (window as unknown as FriendW).__lara!.debugState().area)).toBe('outside')
  await page.evaluate(() => (window as unknown as FriendW).__lara!.sendFriendHome())
  await expect.poll(() => friendState(page), { timeout: 60_000 }).toBeNull()
})

test('friends: settings lists LuRu and 今すぐ呼ぶ brings him to the shop', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/settings')
  await page.getByRole('link', { name: /LaRa の友達/ }).click()
  await expect(page).toHaveURL(/#\/settings\/friends$/)
  await expect(page.getByText('LaRa の幼なじみ')).toBeVisible()
  await page.getByRole('group', { name: 'LuRu が遊びに来る頻度' }).getByRole('button', { name: 'よく来る' }).click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lara.settings') ?? '{}').friends)).toEqual({ luru: 'often' })
  await page.getByRole('button', { name: '4コマを見る ›' }).click()
  await page.screenshot({ path: `screenshots/${info.project.name}-luru-comic.png` })
  await page.getByRole('button', { name: '閉じる' }).click()
  await page.screenshot({ path: `screenshots/${info.project.name}-settings-friends.png`, fullPage: true })
  await page.getByRole('button', { name: '今すぐ呼ぶ' }).click()
  await expect(page).toHaveURL(/#\/$/)
  await expect.poll(() => friendState(page), { timeout: 20_000 }).toMatchObject({ kind: 'luru' })
})

test('lists: clips and recipes can switch between cards and a list, and remember it', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/clips')
  await inFilters(page, async (sheet) => {
    await expect(sheet.getByRole('radio', { name: 'カード表示' })).toHaveAttribute('aria-checked', 'true')
    await sheet.getByRole('radio', { name: 'リスト表示' }).click()
  })
  await expect(page.getByTestId('clip-list').first()).toBeVisible()
  // 「すべて」ではジャンルごとの見出しで区切る（レシピと同じジャンル）
  await expect(page.getByRole('heading', { name: /アメリカンサンド/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /ジャンルなし/ })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-clips-list.png`, fullPage: true })
  await page.goto('#/shop-menu')
  await inFilters(page, (sheet) => sheet.getByRole('radio', { name: 'リスト表示' }).click())
  await expect(page.getByTestId('recipe-list').first()).toBeVisible()
  await expect(page.getByTestId('recipe-list').first().getByText('BLT サンド').first()).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-recipes-list.png`, fullPage: true })
  // 開き直しても覚えている
  await page.reload()
  await expect(page.getByTestId('recipe-list').first()).toBeVisible()
})

test('navigation: switching screens starts at the top', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/menu/stats')
  await expect(page.getByRole('heading', { name: '分析' })).toBeVisible()
  await page.getByRole('tab', { name: '4週間' }).click()
  await expect(page.getByText('曜日ごとの売れ方')).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
  const nav = info.project.name === 'phone' ? page.getByRole('navigation', { name: 'メイン' }).last() : page.getByRole('navigation', { name: 'メイン' }).first()
  await nav.getByRole('link', { name: 'きろく' }).click()
  await expect(page).toHaveURL(/#\/menu$/)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

// ---- スプリント 1「壊れない」: 入力やデータが消えない・失敗に気づける ----

test('safe: the Enter that confirms Japanese input does not save, a real Enter does', async ({ page }) => {
  await stubSupabase(page)
  const posts: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/genres')) posts.push(r.postDataJSON()) })
  await page.goto('#/clips')
  await openGenreManager(page)
  await page.getByRole('dialog', { name: 'ジャンルの追加・編集' }).getByRole('button', { name: 'ジャンルを追加' }).click()
  const name = page.getByRole('dialog', { name: 'ジャンルを追加' }).getByLabel('ジャンル名')
  await name.fill('すい')
  // 変換を確定する Enter（isComposing）では保存しない
  await name.evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })))
  await page.waitForTimeout(300)
  expect(posts).toHaveLength(0)
  await name.fill('スイーツ')
  await name.press('Enter')
  await expect.poll(() => posts.length).toBe(1)
  expect(posts[0]).toMatchObject({ name: 'スイーツ' })
})

test('safe: a failed load shows a retry, not an empty editor or "not found"', async ({ page }) => {
  await stubSupabase(page)
  let fail = true
  const boom = (route: Route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' })
  await page.route(`https://${REF}.supabase.co/rest/v1/menu_logs**`, (route) => (fail && route.request().method() === 'GET' ? boom(route) : route.fallback()))
  await page.route(`https://${REF}.supabase.co/rest/v1/clips**`, (route) => (fail && route.request().method() === 'GET' ? boom(route) : route.fallback()))
  await page.goto(`#/menu/${iso(daysAgo(0))}`)
  await expect(page.getByText('読み込めませんでした')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: /記録する|記録ずみ/ })).toHaveCount(0)
  fail = false
  await page.getByRole('button', { name: 'もう一度' }).click()
  await expect(page.getByRole('button', { name: /記録する|記録ずみ/ })).toBeVisible()
  fail = true
  await page.goto('#/clips/c1000000-0000-4000-8000-000000000001')
  await expect(page.getByText('読み込めませんでした')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('見つかりませんでした')).toHaveCount(0)
  // 一覧も、わけの英語をそのまま出さない
  await page.goto('#/clips')
  await expect(page.getByText('つながりが悪いのかも')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('boom')).toHaveCount(0)
})

test('safe: a failed save is announced and the star goes back', async ({ page }) => {
  await stubSupabase(page)
  await page.route(`https://${REF}.supabase.co/rest/v1/recipes**`, (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }) : route.fallback()))
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000002')
  const fav = page.getByRole('button', { name: 'お気に入り' })
  await expect(fav).not.toHaveClass(/text-mustard-400/)
  await fav.click()
  await expect(page.getByText('保存できませんでした')).toBeVisible()
  await expect(fav).not.toHaveClass(/text-mustard-400/)
})

test('safe: closing the clip editor with typed text asks first, and Esc closes only the top sheet', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/clips')
  await page.getByRole('button', { name: '追加', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'ネタ帳に追加' })
  await editor.getByLabel('タイトル').fill('書きかけ')
  await editor.getByRole('button', { name: 'ジャンルを編集' }).click()
  const manager = page.getByRole('dialog', { name: 'ジャンルの追加・編集' })
  await expect(manager).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(manager).toBeHidden()
  await expect(editor).toBeVisible()
  await expect(editor.getByLabel('タイトル')).toHaveValue('書きかけ')
  await page.keyboard.press('Escape')
  const ask = page.getByRole('alertdialog', { name: '書きかけを捨てる？' })
  await expect(ask).toBeVisible()
  await ask.getByRole('button', { name: 'やめる' }).click()
  await expect(ask).toBeHidden()
  await expect(editor.getByLabel('タイトル')).toHaveValue('書きかけ')
  await editor.getByRole('button', { name: 'やめる' }).click()
  await expect(ask).toBeVisible()
  await ask.getByRole('button', { name: '捨てる' }).click()
  await expect(editor).toBeHidden()
})

test('safe: leaving a half-typed menu record asks first', async ({ page }) => {
  await stubSupabase(page)
  await page.goto(`#/menu/${iso(daysAgo(0))}`)
  await page.getByRole('button', { name: 'エッグサラダ' }).click()
  await page.getByRole('button', { name: '前の日' }).click()
  const ask = page.getByRole('alertdialog', { name: '書きかけを捨てる？' })
  await expect(ask).toBeVisible()
  await ask.getByRole('button', { name: 'やめる' }).click()
  await expect(page).toHaveURL(new RegExp(`#/menu/${iso(daysAgo(0))}$`))
  await page.getByRole('button', { name: '前の日' }).click()
  await ask.getByRole('button', { name: '捨てる' }).click()
  await expect(page).toHaveURL(new RegExp(`#/menu/${iso(daysAgo(1))}$`))
})

test('safe: retrying a failed job resets attempts, and a stuck job can be retried', async ({ page }) => {
  await stubSupabase(page)
  const patches: { url: string; body: unknown }[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/ai_jobs')) patches.push({ url: r.url(), body: r.postDataJSON() }) })
  const stuck = { id: 'e1000000-0000-4000-8000-000000000003', user_id: USER_ID, kind: 'auto_from_image', status: 'processing', payload: { image_paths: ['x/c.jpg'] }, result: null, error: null, attempts: 1, started_at: new Date(Date.now() - 40 * 60_000).toISOString(), finished_at: null, created_at: ts(0) }
  await page.route(`https://${REF}.supabase.co/rest/v1/ai_jobs**`, (route) => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-2/3', 'access-control-expose-headers': 'content-range' }, body: JSON.stringify([...fixtures.ai_jobs, stuck]) })
    : route.fallback())
  await page.goto('#/inbox')
  await expect(page.getByText('止まってるみたい')).toBeVisible()
  const retries = page.getByRole('button', { name: 'もう一度' })
  await expect(retries).toHaveCount(2)
  await retries.first().click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0].body).toMatchObject({ status: 'pending', attempts: 0 })
  expect(patches[0].url).toContain('status=in.')
})

test('safe: deleting a recipe keeps a photo that another recipe still uses', async ({ page }) => {
  await stubSupabase(page)
  const hero = { path: `${USER_ID}/shared.jpg`, thumb_path: `${USER_ID}/shared_t.jpg`, w: 10, h: 10, bytes: 1 }
  const rows = (fixtures.recipes as { id: string }[]).map((r) => (r.id.endsWith('02') || r.id.endsWith('03') ? { ...r, hero_image: hero } : r))
  const storage: string[] = []
  const deletes: string[] = []
  const checks: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/storage/v1/')) storage.push(`${r.method()} ${r.url()}`)
    if ((r.method() === 'DELETE' && r.url().includes('/rest/v1/recipes')) || (r.method() === 'POST' && r.url().includes('/rest/v1/rpc/delete_recipe'))) deletes.push(r.url())
    if (r.url().includes('hero_image-%3E%3Epath') || r.url().includes('hero_image->>path')) checks.push(r.url())
  })
  await page.route(`https://${REF}.supabase.co/rest/v1/recipes**`, (route) => {
    const req = route.request()
    if (req.method() === 'DELETE') return route.fulfill({ status: 204, body: '' })
    if (req.method() !== 'GET' && req.method() !== 'HEAD') return route.fallback()
    const url = new URL(req.url())
    const id = url.searchParams.get('id')
    const heroPath = url.searchParams.get('hero_image->>path')
    const out = heroPath ? rows.filter((r) => (r as { hero_image?: { path: string } }).hero_image?.path === heroPath.slice(3)) : id ? rows.filter((r) => r.id === id.slice(3)) : rows
    const single = (req.headers()['accept'] ?? '').includes('object')
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': `0-${Math.max(out.length - 1, 0)}/${out.length}`, 'access-control-expose-headers': 'content-range' }, body: req.method() === 'HEAD' ? '' : JSON.stringify(single ? out[0] ?? null : out) })
  })
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000002')
  await page.getByRole('button', { name: '削除' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '削除する' }).click()
  // お店のメニューのレシピなので、消したあとはノートの「メニュー」に戻る
  await expect(page).toHaveURL(/#\/shop-menu$/)
  // 「元に戻す」の猶予（5 秒）が過ぎてから本当に消える
  await expect.poll(() => deletes.length, { timeout: 12_000 }).toBe(1)
  // 消す前に「他にこの写真を使っている行があるか」を見に行く。残りのレシピ（…03）が使っているので Storage からは消さない
  await expect.poll(() => checks.length, { timeout: 10_000 }).toBeGreaterThan(0)
  await page.waitForTimeout(500)
  expect(storage.filter((s) => s.startsWith('DELETE'))).toHaveLength(0)
})

test.describe('safe: dates follow Japan time', () => {
  test.use({ timezoneId: 'Asia/Tokyo' })
  test('a clip saved at 23:30 UTC shows the next day', async ({ page }) => {
    await stubSupabase(page)
    const at = new Date(); at.setUTCDate(at.getUTCDate() - 10); at.setUTCHours(23, 30, 0, 0)
    const clip = { ...fixtures.clips[0], id: 'c1000000-0000-4000-8000-000000000009', created_at: at.toISOString() }
    await page.route(`https://${REF}.supabase.co/rest/v1/clips**`, (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-0/1', 'access-control-expose-headers': 'content-range' }, body: JSON.stringify((route.request().headers()['accept'] ?? '').includes('object') ? clip : [clip]) }))
    await page.goto('#/clips/c1000000-0000-4000-8000-000000000009')
    const jst = new Date(at.getTime() + 9 * 3600_000)
    await expect(page.getByText(`${jst.getUTCMonth() + 1}/${jst.getUTCDate()}（`)).toBeVisible()
  })
})

// ---- スプリント 2「スマホで気持ちいい」: 拡大しない・押しやすい・戻ったら同じ場所 ----

test('comfy: inputs are 16px so iOS does not zoom, and tap targets are 40px or more', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/clips')
  const fontSize = (loc: ReturnType<Page['getByRole']>) => loc.evaluate((el) => getComputedStyle(el).fontSize)
  expect(await fontSize(page.getByRole('textbox', { name: '検索' }))).toBe('16px')
  const fav = page.getByRole('button', { name: /お気に入り/ }).first()
  expect((await fav.boundingBox())!.height).toBeGreaterThanOrEqual(40)
  expect((await page.getByTestId('genre-bar').boundingBox())!.height).toBeGreaterThanOrEqual(40)
  await page.goto('#/recipes/new')
  expect(await fontSize(page.getByRole('textbox', { name: '材料 1' }))).toBe('16px')
  expect(await fontSize(page.getByRole('textbox', { name: '手順 1' }))).toBe('16px')
})

test('comfy: small buttons and text links can be pressed on a full 44px, and the version pickers have names', async ({ page }) => {
  await stubSupabase(page)
  // 押せる高さ: 見た目の四角に、上下へ広げたぶん（.hit）を足す
  const tall = (loc: Locator) => loc.evaluate((el) => { const h = el.getBoundingClientRect().height, a = getComputedStyle(el, '::after'); return h + (a.position === 'absolute' ? -parseFloat(a.top) - parseFloat(a.bottom) : 0) })
  await page.goto('#/clips')
  expect(await tall(page.getByRole('button', { name: '追加', exact: true }))).toBeGreaterThanOrEqual(44)
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000005')
  await expect(page.getByRole('link', { name: '比べる →' })).toBeVisible()
  expect(await tall(page.getByRole('link', { name: '比べる →' }))).toBeGreaterThanOrEqual(44)
  expect(await tall(page.getByRole('button', { name: /採用中/ }))).toBeGreaterThanOrEqual(44)
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000005/compare')
  await expect(page.getByRole('combobox', { name: 'A（比べる元）の版' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'B（比べる先）の版' })).toBeVisible()
})

test('comfy: on a 320px phone long names wrap inside their place, and the settings button stays on the screen', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone')
  await page.setViewportSize({ width: 320, height: 640 })
  await stubSupabase(page)
  // 料理名・材料を長くして返す（あとから足した route が先に使われる）
  const long = 'と日向夏マーマレードのホットサンド'
  await page.route(/\/rest\/v1\/recipes\?/, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const rows = structuredClone(fixtures.recipes) as { id: string; title: string; ingredients: { name: string; amount: string }[] }[]
    for (const r of rows) { r.title += long; for (const i of r.ingredients) { i.name += long; i.amount += '（たっぷりめ、お好みで調整）' } }
    const id = /[?&]id=eq\.([\w-]+)/.exec(route.request().url())?.[1]
    const one = (route.request().headers()['accept'] ?? '').includes('object')
    const body = id ? rows.filter((r) => r.id === id) : rows
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(one ? body[0] : body) })
  })
  // 字が入れ物からはみ出していないか（見えている分だけ）
  const spills = () => page.evaluate(() => {
    const bad: string[] = []
    if (document.documentElement.scrollWidth > innerWidth) bad.push(`page ${document.documentElement.scrollWidth}`)
    for (const el of document.querySelectorAll<HTMLElement>('main button, main a, main li, main h1, main h2')) {
      const r = el.getBoundingClientRect()
      if (r.width && (r.right > innerWidth + 1 || el.scrollHeight > el.clientHeight + 4 && getComputedStyle(el).display !== 'inline' && !/line-clamp|truncate/.test(el.className))) bad.push(`${el.tagName} ${(el.textContent ?? '').slice(0, 16)}`)
    }
    return bad
  })
  await page.goto('#/')
  // 3D のお店の上の段（読み込み中の 2D と入れかわってから見る）
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 })
  const gear = (await page.getByRole('link', { name: '設定' }).boundingBox())!
  expect(gear.x + gear.width).toBeLessThanOrEqual(320)
  await page.goto(`#/menu/${iso(daysAgo(0))}`)
  const dish = page.getByRole('button', { name: `BLT サンド${long}` })
  await expect(dish).toBeVisible()
  expect(await spills()).toEqual([])
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000001')
  const name = page.getByRole('listitem').filter({ hasText: '食パン' }).first().locator('span').first()
  await expect(name).toBeVisible()
  // 材料の名前が、1 文字ずつの縦の列につぶれない
  expect((await name.boundingBox())!.width).toBeGreaterThan(80)
  expect(await spills()).toEqual([])
})

test('comfy: going back returns to where you were, opening a tab starts at the top', async ({ page }) => {
  await stubSupabase(page)
  await page.setViewportSize({ width: 390, height: 520 })
  await page.goto('#/clips')
  await expect(page.getByText('クロックムッシュ ¥980')).toBeVisible()
  // Web フォントが後から届くと行の折り返しが変わってページが縮む（CI では届く）ので、測る前に待つ
  await page.evaluate(() => document.fonts.ready)
  // 押すネタを画面に入れてから位置を測る（Playwright は押す前に要素が見えるところまで自分でスクロールするので、
  // 先に測ると「押す直前に動いた位置」とずれて、アプリは正しく戻しているのにテストが落ちる）
  const target = page.getByText('ヴィーニョ・ヴェルデ 2024')
  await page.evaluate(() => window.scrollTo(0, 260))
  await target.scrollIntoViewIfNeeded()
  await page.waitForTimeout(200)
  const y = await page.evaluate(() => window.scrollY)
  expect(y).toBeGreaterThan(100)
  await target.click()
  await expect(page).toHaveURL(/#\/clips\//)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page).toHaveURL(/#\/clips$/)
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 10_000 }).toBeGreaterThanOrEqual(y - 20)
  await page.getByRole('navigation', { name: 'メイン' }).last().getByRole('link', { name: 'きろく' }).click()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

test('comfy: back from 話す goes to the recipe it was opened from', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/shop-menu')
  await page.getByText('エッグサラダ').click()
  await expect(page).toHaveURL(/#\/recipes\/d1000000-0000-4000-8000-000000000002$/)
  await page.getByRole('button', { name: 'LaRa に相談' }).click()
  await expect(page).toHaveURL(/#\/ask\?/)
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page).toHaveURL(/#\/recipes\/d1000000-0000-4000-8000-000000000002$/)
})

test('comfy: the calendar keeps its month after visiting a past day, and the tab shows this month', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/menu')
  const thisMonth = iso(daysAgo(0)).slice(0, 7)
  await page.getByRole('button', { name: '前の月' }).click()
  await expect(page).toHaveURL(/#\/menu\?m=\d{4}-\d{2}$/)
  const lastMonth = new URL(page.url()).hash.split('m=')[1]
  expect(lastMonth).not.toBe(thisMonth)
  await page.getByRole('button', { name: '15', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`#/menu/${lastMonth}-15$`))
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page).toHaveURL(new RegExp(`#/menu\\?m=${lastMonth}$`))
  const nav = page.getByRole('navigation', { name: 'メイン' })
  await (await nav.count() > 1 ? nav.last() : nav.first()).getByRole('link', { name: 'きろく' }).click()
  await expect(page).toHaveURL(/#\/menu$/)
})

test('comfy: when the signal drops, screens not read yet say so instead of "empty", and the band does not cover the title', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/settings')
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible()
  // 圏外になる（画面の部品は読めるままにして、データだけ止まるのをまねる）
  const signal = (on: boolean) => page.evaluate((v) => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v })
    window.dispatchEvent(new Event(v ? 'online' : 'offline'))
  }, on)
  const to = (hash: string) => page.evaluate((h) => { location.hash = h }, hash)
  await signal(false)
  const band = page.getByTestId('offline')
  await expect(band).toHaveText('圏外だよ。保存は、つながってからね')

  await to('/recipes')
  const title = page.getByRole('heading', { name: 'レシピ', exact: true })
  await expect(title).toBeVisible()
  await expect(band).toHaveText('圏外だよ。ここは、つながったら見られるよ')
  await expect(page.getByText('レシピはまだ空っぽ')).toHaveCount(0)
  await expect(page.getByTestId('genre-bar')).not.toContainText('0 品')
  // 帯が題名に重ならない
  await expect.poll(async () => (await title.boundingBox())!.y).toBeGreaterThanOrEqual(36)
  await page.screenshot({ path: `screenshots/${info.project.name}-offline-recipes.png` })

  await to('/recipes/d1000000-0000-4000-8000-000000000001')
  await expect(page.getByRole('button', { name: '戻る' })).toBeVisible()
  await expect(page.getByText('見つからなかったよ')).toHaveCount(0)

  // きろく: 読めていないのに「何を出した？」と聞かない。その日の画面も、空の記録を書かせない（本物を上書きしてしまう）
  await to('/menu')
  await expect(page.getByText('いま、きろくを読めないみたい。つながったら見せるね。')).toBeVisible()
  await expect(page.getByRole('button', { name: '今日を記録する' })).toHaveCount(0)
  await to(`/menu/${iso(daysAgo(0))}`)
  await expect(band).toHaveText('圏外だよ。ここは、つながったら見られるよ')
  await expect(page.getByRole('button', { name: /記録する|記録ずみ/ })).toHaveCount(0)

  // つながったら、そのまま読める
  await signal(true)
  await expect(page.getByRole('button', { name: /記録ずみ/ })).toBeVisible()
  await expect(band).toHaveCount(0)
})

test('comfy: unticking 売れた数 saves the counts as empty', async ({ page }) => {
  await stubSupabase(page)
  const posts: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/rpc/save_menu_log')) posts.push(r.postDataJSON()) })
  await page.goto(`#/menu/${iso(daysAgo(0))}`)
  const tick = page.getByRole('checkbox', { name: /売れた数も記録する/ })
  await expect(tick).toBeChecked()
  await tick.click()
  await page.getByRole('button', { name: '記録する' }).click()
  await expect.poll(() => posts.length).toBe(1)
  const rows = (posts[0] as { p_items: { sold_count: number | null }[] }).p_items
  expect(rows.length).toBeGreaterThan(0)
  expect(rows.every((r) => r.sold_count === null)).toBe(true)
})

test('comfy: a finished job whose clip is already reviewed opens that clip', async ({ page }) => {
  await stubSupabase(page)
  const done = { id: 'e1000000-0000-4000-8000-000000000004', user_id: USER_ID, kind: 'auto_from_image', status: 'done', payload: { image_paths: ['x/d.jpg'] }, result: { decided: 'clip', clip_id: 'c1000000-0000-4000-8000-000000000001', summary: 'クロックムッシュ' }, error: null, attempts: 1, started_at: ts(0), finished_at: ts(0), created_at: ts(0) }
  await page.route(`https://${REF}.supabase.co/rest/v1/ai_jobs**`, (route) => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-0/1', 'access-control-expose-headers': 'content-range' }, body: JSON.stringify([done]) })
    : route.fallback())
  await page.goto('#/inbox')
  await page.getByRole('link', { name: /ネタ帳に保存/ }).click()
  await expect(page).toHaveURL(/#\/clips\/c1000000-0000-4000-8000-000000000001$/)
})

// ---- 送ったらすぐ LaRa が起きる ----

/** 裏方をすぐ起こせる状態にする（一次だけ・精読だけ、も選べる） */
async function canWake(page: Page, ok: { first: boolean; deep: boolean }) {
  await page.route(`https://${REF}.supabase.co/rest/v1/ai_worker_wakes**`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ worker: 'first', ok: ok.first }, { worker: 'deep', ok: ok.deep }]) }))
}
/** 預けた仕事を差し替える（返した関数で、途中から中身を変えられる） */
async function withJobs(page: Page, first: unknown[]) {
  let rows = first
  await page.route(`https://${REF}.supabase.co/rest/v1/ai_jobs**`, (route) => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': `0-0/${rows.length}`, 'access-control-expose-headers': 'content-range' }, body: JSON.stringify(rows) })
    : route.fallback())
  return (next: unknown[]) => { rows = next }
}
/** 確認待ちがひとつも無いトレイ（あると、LaRa は「○件読んでおいたよ」のほうを言う） */
async function nothingToReview(page: Page) {
  for (const t of ['clips', 'recipes']) await page.route(`https://${REF}.supabase.co/rest/v1/${t}**`, (route) => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '*/0', 'access-control-expose-headers': 'content-range' }, body: '[]' })
    : route.fallback())
}
const waitingJob = (minutesAgo: number, payload: object = { image_paths: ['x/w.jpg'] }) => ({ id: 'e1000000-0000-4000-8000-0000000000aa', user_id: USER_ID, kind: 'auto_from_image', status: 'pending', payload, result: null, error: null, attempts: 0, started_at: null, finished_at: null, created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString() })

test('wake: the tray says "in a few minutes" only while LaRa can really be woken', async ({ page }, info) => {
  await stubSupabase(page)
  await nothingToReview(page)
  await canWake(page, { first: true, deep: false })
  const setJobs = await withJobs(page, [waitingJob(1)])
  await page.goto('#/inbox')
  await expect(page.getByText('数分くらいで読みに来るね。届いたらここに並ぶよ。')).toBeVisible()
  await expect(page.getByText('送ってくれたら、LaRa がすぐ読みに行くよ')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-wake-tray.png` })
  // 精読のほうはまだ起こせないので、決まった時刻を言う
  setJobs([waitingJob(1, { image_paths: ['x/w.jpg'], escalate: 'opus' })])
  await page.reload()
  await expect(page.getByText(loose(/\d+:20 ごろ読みに来るね/))).toBeVisible()
  // 20 分たっても読まれないときは、「数分で」とは言わない
  setJobs([waitingJob(25)])
  await page.reload()
  await expect(page.getByText(loose(/\d+:00 ごろ読みに来るね/))).toBeVisible()
  await expect(page.getByText('数分くらいで')).toHaveCount(0)
})

test('wake: what LaRa read appears in the open tray without a reload', async ({ page }) => {
  test.setTimeout(90_000)
  await stubSupabase(page)
  await nothingToReview(page)
  await canWake(page, { first: true, deep: true })
  const setJobs = await withJobs(page, [waitingJob(1)])
  let arrived = false
  const card = { ...fixtures.clips[0], id: 'c1000000-0000-4000-8000-0000000000aa', title: 'いま届いたタルト', needs_review: true }
  await page.route(`https://${REF}.supabase.co/rest/v1/clips**`, (route) => arrived && route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-0/1', 'access-control-expose-headers': 'content-range' }, body: JSON.stringify([card]) })
    : route.fallback())
  await page.goto('#/inbox')
  await expect(page.getByText('数分くらいで読みに来るね。届いたらここに並ぶよ。')).toBeVisible()
  await expect(page.getByText('いま届いたタルト')).toHaveCount(0)
  // 裏方が読み終わった。画面はさわらない（15 秒ごとに見に行く）
  arrived = true
  setJobs([{ ...waitingJob(2), status: 'done', result: { decided: 'clip', clip_id: card.id, summary: 'タルト' }, finished_at: new Date().toISOString() }])
  await expect(page.getByText('いま届いたタルト')).toBeVisible({ timeout: 40_000 })
})

test('comfy: on a slow line the opening screen is there at once, a stuck line is explained, and the app takes its place', async ({ page }, info) => {
  await stubSupabase(page)
  let go = () => {}
  const wait = new Promise<void>((r) => { go = r })
  await page.route(/\/assets\/index-[^/]*\.js$/, async (r) => { await wait; await r.continue() })
  // 電波が遅い間は、外の字（Google Fonts）も来ない: スマホの字のままで出る
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (r) => r.abort())
  await page.goto('#/clips', { waitUntil: 'commit' })
  await expect(page.getByRole('img', { name: 'LaRa' })).toBeVisible()
  await expect(page.getByText('いま、お店をあけてるよ')).toBeVisible()
  // つながらないときのひとことは、しばらく待ってから（はじめは見えない）
  const slow = page.locator('.boot .slow'), again = page.getByRole('button', { name: 'もう一度ひらく' })
  await expect(slow).toBeHidden()
  await expect(again).toHaveCount(0)   // 見えないあいだは、読み上げにも出さない
  await slow.evaluate((el) => el.getAnimations().forEach((a) => a.finish()))
  await expect(slow).toContainText('うまくひらけないみたい')
  expect((await again.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  // 画面のふちまで、同じ色（白いふちを出さない）
  expect(await page.locator('.boot').evaluate((el) => [el.getBoundingClientRect().x, el.getBoundingClientRect().y])).toEqual([0, 0])
  // page.screenshot は字がそろうのを待つ。字の知らせは読み込みが終わるまで来ないことがあり、このテストは撮るまで読み込みを止めているので、
  // いつまでも待ち合ってしまう。待たない撮り方で撮る
  const { data } = await (await page.context().newCDPSession(page)).send('Page.captureScreenshot', { format: 'png' })
  mkdirSync('screenshots', { recursive: true })
  writeFileSync(`screenshots/${info.project.name}-opening.png`, Buffer.from(data, 'base64'))
  go()
  await expect(page.getByRole('heading', { name: 'ネタ帳' })).toBeVisible()
  await expect(page.locator('.boot')).toHaveCount(0)
})

test('comfy: when the app could not be read, the button on the opening screen opens it again', async ({ page }) => {
  await stubSupabase(page)
  let broken = true
  await page.route(/\/assets\/index-[^/]*\.js$/, (r) => (broken ? r.fulfill({ status: 404, body: '' }) : r.continue()))
  await page.goto('#/clips')
  const again = page.getByRole('button', { name: 'もう一度ひらく' })
  await page.locator('.boot .slow').evaluate((el) => el.getAnimations().forEach((a) => a.finish()))
  broken = false
  await again.click()
  await expect(page.getByRole('heading', { name: 'ネタ帳' })).toBeVisible({ timeout: 15_000 })
})

test('comfy: a sheet takes focus and gives it back when closed', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/clips')
  const add = page.getByRole('button', { name: '追加', exact: true })
  await add.click()
  const editor = page.getByRole('dialog', { name: 'ネタ帳に追加' })
  await expect(editor.getByLabel('タイトル')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(editor).toBeHidden()
  await expect(add).toBeFocused()
})

// ---- スプリント 3「電池にやさしいホーム」 ----

test('battery: when WebGL is taken away and not given back, the home falls back to the tile version', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/')
  await expect.poll(() => page.evaluate(() => !!(window as unknown as { __lara?: unknown }).__lara), { timeout: 40_000 }).toBe(true)   // 全件実行中は 3D の立ち上がりが遅い
  await page.evaluate(() => (window as unknown as { __lara: { debugLoseContext: () => void } }).__lara.debugLoseContext())
  // 2 秒待っても戻らなければタイル版（レシピのタイルが出る）
  await expect(page.getByRole('link', { name: /レシピ/ }).first()).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => page.evaluate(() => !!(window as unknown as { __lara?: unknown }).__lara)).toBe(false)
})

test('battery: rebuilding the scene for reduced motion keeps the books and leaves', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/')
  type Dbg = { debugState: () => { counts: { books: number; leaves: number }; lively: boolean } }
  const state = () => page.evaluate(() => (window as unknown as { __lara: Dbg }).__lara.debugState())
  await expect.poll(() => page.evaluate(() => !!(window as unknown as { __lara?: unknown }).__lara), { timeout: 40_000 }).toBe(true)   // 全件実行中は 3D の立ち上がりが遅い
  await expect.poll(async () => (await state()).counts.books, { timeout: 15_000 }).toBeGreaterThan(0)
  // 本と葉っぱは別々の読み込みで届くので、数が落ち着くまで待ってから
  let last = ''
  await expect.poll(async () => { const now = JSON.stringify((await state()).counts); const same = now === last; last = now; return same }, { timeout: 15_000, intervals: [1_000] }).toBe(true)
  const before = await state()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(500)
  const after = await state()
  expect(after.counts.books).toBe(before.counts.books)
  expect(after.counts.leaves).toBe(before.counts.leaves)
  expect(typeof after.lively).toBe('boolean')
  // 動きを減らす設定で開いたとき（開き直す）も、指で見まわせる（自分で動かす分は止めない）。
  // 壁の出し入れと「向きを戻す」は、すっと動かさずにすぐ切り替わる
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!(window as unknown as { __lara?: unknown }).__lara), { timeout: 40_000 }).toBe(true)
  const { step, turn, state: look } = await lookTools(page)
  await turn(-step, 0)
  const back = page.getByRole('button', { name: '向きを戻す' })
  await expect(back).toBeVisible()
  const turned = (await look()).look
  expect(Math.abs(wrapAngle(turned.yaw - turned.home)), 'a quarter turn').toBeGreaterThan(1.2)
  await expect.poll(async () => (await look()).walls, { timeout: 5_000, message: 'from the right-back: the right and back walls are down' }).toEqual({ front: 1, right: 0, back: 0, left: 1 })
  await back.click()
  const l = (await look()).look
  expect(l.back, 'no easing back: it is already there').toBe(false)
  expect(Math.abs(wrapAngle(l.yaw - l.home))).toBeLessThan(0.001)
  await expect(back).toHaveCount(0)
  await expect.poll(async () => (await look()).walls, { timeout: 5_000 }).toEqual({ front: 0, right: 0, back: 1, left: 1 })
})

// ---- スプリント 5「データの穴と安全」: 多段の書き込みは DB 関数 1 本、無ければ今まで通り ----

test('atomic: setting the main version is one RPC call, and a reorder sends the ids in order', async ({ page }) => {
  await stubSupabase(page)
  const calls: { name: string; body: unknown }[] = []
  page.on('request', (r) => { const m = r.url().match(/\/rest\/v1\/rpc\/([a-z_]+)/); if (m && r.method() === 'POST') calls.push({ name: m[1], body: r.postDataJSON() }) })
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000001')
  await page.getByRole('button', { name: /採用中にする/ }).click()
  await expect.poll(() => calls.length).toBe(1)
  expect(calls[0].name).toBe('set_main_recipe')
  expect(calls[0].body).toMatchObject({ p_main: 'd1000000-0000-4000-8000-000000000001' })
  expect((calls[0].body as { p_ids: string[] }).p_ids.sort()).toEqual(['d1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000005'])

  await page.goto('#/recipes')
  await openGenreManager(page)
  const manager = page.getByRole('dialog', { name: 'ジャンルの追加・編集' })
  await manager.getByRole('button', { name: '下へ' }).first().click()
  await expect.poll(() => calls.length).toBe(2)
  expect(calls[1].name).toBe('reorder_genres')
  expect((calls[1].body as { p_ids: string[] }).p_ids.slice(0, 2)).toEqual(['aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001'])
})

test('atomic: when the DB functions are not there yet, saving falls back to the old writes', async ({ page }) => {
  await stubSupabase(page, { noRpc: true })
  const posts: string[] = []
  // 天気（day_weather）と LaRa の島（shop_play）の書き込みは、記録の保存とは別なので、数えない
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/') && !/\/rest\/v1\/(day_weather|shop_play)/.test(r.url())) posts.push(r.url().replace(/^.*\/rest\/v1\//, '').replace(/\?.*$/, '')) })
  await page.goto(`#/menu/${iso(daysAgo(0))}`)
  await page.getByRole('button', { name: 'エッグサラダ' }).click()
  await page.getByRole('button', { name: '記録する' }).click()
  // 関数が無い（PGRST202）→ 今までの 3 段階（menu_logs の upsert → items）に戻る
  await expect.poll(() => posts.includes('menu_log_items')).toBe(true)
  expect(posts[0]).toBe('rpc/save_menu_log')
  expect(posts.indexOf('menu_logs')).toBeGreaterThan(0)
  expect(posts.indexOf('menu_log_items')).toBeGreaterThan(posts.indexOf('menu_logs'))
})

// ---- スプリント 6「機能の穴」: 元に戻す・バックアップ・記録の検索・並び順・圏外で見る ----

test('gaps: a deleted clip can be brought back for a few seconds, otherwise it is really deleted', async ({ page }) => {
  await stubSupabase(page)
  const deletes: string[] = []
  page.on('request', (r) => { if ((r.method() === 'DELETE' && r.url().includes('/rest/v1/clips')) || (r.method() === 'POST' && r.url().includes('/rest/v1/rpc/delete_'))) deletes.push(r.url()) })
  await page.goto('#/clips/c1000000-0000-4000-8000-000000000004')
  await page.getByRole('button', { name: '削除' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '削除する' }).click()
  await expect(page).toHaveURL(/#\/clips$/)
  await expect(page.getByText('ヴィーニョ・ヴェルデ 2024')).toHaveCount(0)
  await page.getByRole('button', { name: '元に戻す' }).click()
  await expect(page.getByText('ヴィーニョ・ヴェルデ 2024')).toBeVisible()
  await page.waitForTimeout(5500)
  expect(deletes).toHaveLength(0)
  // 戻さなければ、少し待ってから本当に消える
  await page.goto('#/clips/c1000000-0000-4000-8000-000000000004')
  await page.getByRole('button', { name: '削除' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '削除する' }).click()
  await expect(page).toHaveURL(/#\/clips$/)
  await expect.poll(() => deletes.length, { timeout: 10_000 }).toBe(1)
})

// 新しい版の案内。ブラウザまかせだと、3D のお店を描いている間は新しい版の確認が後回しになって、案内が出なかった（src/app/updateCheck.ts）
test('update: a newer published version is noticed without waiting for the browser, and 更新 takes the app away and reopens it', async ({ page }, info) => {
  test.setTimeout(180_000)
  await stubSupabase(page)
  // 公開されている index.html が、開いているものとちがう（= 新しい版が出た）ことにする。ほんとうの新しい版は無いので、入れかえは「無かった」で終わる
  let published = false
  await page.route(/index\.html\?fresh=/, async (route) => {
    const res = await route.fetch()
    await route.fulfill({ response: res, body: (await res.text()) + (published ? '<!-- next -->' : '') })
  })
  // はじめて開いたとき（しまってある版から開いていない）は、くらべない。開きなおすと、しまってある版から開く
  await page.goto('#/settings')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const notice = page.getByText(loose(/新しいバージョンがあります/)), row = page.getByRole('button', { name: /アプリを/ })
  // 同じなら、案内は出ない。設定には「いちばん新しい」
  await expect(row).toContainText(loose(/いまの版が、いちばん新しいです/), { timeout: 30_000 })
  await expect(notice).toHaveCount(0)

  // 新しい版が出た → お店（3D）を開く → ブラウザの用意を待たずに、案内が出る
  published = true
  await page.goto('./')
  await expect(notice).toBeVisible({ timeout: 45_000 })
  await page.waitForFunction(() => (window as unknown as { __lara?: { debugState(): { figure: unknown } } }).__lara?.debugState().figure, undefined, { timeout: 60_000 })
  expect(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting), 'the notice does not wait for the browser to fetch the new version').toBe(false)
  await page.screenshot({ path: `screenshots/${info.project.name}-update-notice.png` })
  // 「あとで」は、次に戻ってくるまで
  await page.getByRole('button', { name: 'あとで' }).click()
  await expect(notice).toHaveCount(0)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(notice).toBeVisible()

  // 「更新」: アプリをまるごとはずして（3D も止まる）、待つ画面に。新しい版を受け取りに行って、開きなおす
  await page.evaluate(() => { (window as unknown as { zzBefore?: boolean }).zzBefore = true })
  await page.getByRole('button', { name: '更新', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '新しい版に、入れかえてるよ' })).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-update-swapping.png` })
  // 開きなおした（前の画面に置いた印が消える）
  await page.waitForFunction(() => !(window as unknown as { zzBefore?: boolean }).zzBefore && !!(window as unknown as { __lara?: { debugState(): { figure: unknown } } }).__lara?.debugState().figure, undefined, { timeout: 100_000 })
  // ほんとうの新しい版は無かった。設定は「新しい版があります」のまま。でも、同じ案内を、すぐにはくり返さない
  await page.goto('#/settings')
  await expect(row).toContainText(loose(/新しい版があります/), { timeout: 30_000 })
  await expect(notice).toHaveCount(0)
})

test('gaps: settings can export a backup file with everything in it', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/settings')
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: '保存する' }).click()
  const file = await dl
  expect(file.suggestedFilename()).toMatch(/^lara-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const text = await (await import('node:fs/promises')).readFile((await file.path())!, 'utf8')
  const data = JSON.parse(text) as { clips: unknown[]; recipes: unknown[]; menu_logs: unknown[]; genres: unknown[]; photo_base_url: string }
  expect(data.clips).toHaveLength(5)
  expect(data.recipes).toHaveLength(6)
  expect(data.genres).toHaveLength(4)
  expect(data.menu_logs.length).toBeGreaterThan(0)
  expect(data.photo_base_url).toContain('/storage/v1/object/public/photos/')
  // お客さんのメニュー・仕入れ値・天気・ふりかえりも
  for (const t of ['menu_items', 'ingredient_prices', 'day_weather', 'ai_insights'] as const) expect((data as unknown as Record<string, unknown[]>)[t], t).toHaveLength(fixtures[t].length)
})

test('gaps: closing the phone\'s share sheet does not count as a backup', async ({ page }) => {
  // スマホの「共有」のかわり: 1 回目はやめる、2 回目は置き場所をえらぶ
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 })
    const w = window as unknown as { __shared: string[] }
    w.__shared = []
    let n = 0
    navigator.canShare = () => true
    navigator.share = async (d) => { if (!n++) throw new DOMException('cancel', 'AbortError'); for (const f of d?.files ?? []) w.__shared.push(`${f.name.replace(/\d/g, '0')} ${f.type} ${f.size > 1000}`) }
  })
  await stubSupabase(page)
  await page.goto('#/settings')
  const save = page.getByRole('button', { name: '保存する' })
  await save.click()
  await expect(save).toBeEnabled()
  await expect(page.getByText('まだ保存したことがないよ')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'データを保存したよ' })).toHaveCount(0)
  await save.click()
  await expect(page.getByRole('status').filter({ hasText: 'データを保存したよ' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('前に保存したのは 今日')).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __shared: string[] }).__shared)).toEqual(['lara-backup-0000-00-00.json application/json true'])
})

test('gaps: a backup that could not read everything is not saved as if it were complete', async ({ page }) => {
  await stubSupabase(page)
  // 会話でおぼえたことだけ、読めない（電波が切れたなど）。表がまだ無いだけなら、空のまま保存する
  let code = '57014'
  await page.route('**/rest/v1/lara_memories?*', (route) => route.fulfill({ status: code === '57014' ? 500 : 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code, message: 'x' }) }))
  await page.goto('#/settings')
  const files: string[] = []
  page.on('download', (d) => files.push(d.suggestedFilename()))
  const save = page.getByRole('button', { name: '保存する' })
  await save.click()
  await expect(page.getByRole('alert').filter({ hasText: '保存できませんでした' })).toBeVisible({ timeout: 15_000 })
  expect(files).toEqual([])
  await expect(page.getByText('まだ保存したことがないよ')).toBeVisible()
  code = 'PGRST205'
  await save.click()
  await expect(page.getByRole('status').filter({ hasText: 'データを保存したよ' })).toBeVisible({ timeout: 15_000 })
  await expect.poll(() => files.length).toBe(1)
  // いつ保存したかが残る（自動のバックアップは無いので、ときどき押してもらう）
  await expect(page.getByText('前に保存したのは 今日')).toBeVisible()
  await page.reload()
  await expect(page.getByText('前に保存したのは 今日')).toBeVisible()
})

test('gaps: menu records can be searched by note or menu name', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/menu')
  await page.getByRole('textbox', { name: '記録を探す' }).fill('売り切れ')
  const hits = page.getByTestId('log-search-hits')
  await expect(hits.getByRole('button')).toHaveCount(1)
  await expect(hits.getByText('雨。BLT 早めに売り切れ')).toBeVisible()
  await page.getByRole('textbox', { name: '記録を探す' }).fill('エッグ')
  await expect.poll(() => hits.getByRole('button').count()).toBeGreaterThan(1)
  await hits.getByRole('button').first().click()
  await expect(page).toHaveURL(/#\/menu\/\d{4}-\d{2}-\d{2}$/)
})

test('gaps: the clip list can be sorted by name or rating, and remembers it', async ({ page }) => {
  await stubSupabase(page)
  const mk = (id: string, title: string, rating: number, n: number) => ({ ...base, id: `c2000000-0000-4000-8000-00000000000${id}`, purpose: 'reference', type: 'note', title, note: '', url: null, images: [], preview: null, category: 'wine', genre_id: null, tags: [], shop_name: null, favorite: false, rating, needs_review: false, created_at: ts(n), updated_at: ts(n) })
  const rows = [mk('1', 'ぶどう', 1, 0), mk('2', 'あか', 5, 1), mk('3', 'しろ', 3, 2)]
  await page.route(`https://${REF}.supabase.co/rest/v1/clips**`, (route) => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-2/3', 'access-control-expose-headers': 'content-range' }, body: JSON.stringify(rows) })
    : route.fallback())
  await page.goto('#/clips')
  const names = async () => (await page.locator('main a[href*="#/clips/"] p').allTextContents()).filter((t) => ['ぶどう', 'あか', 'しろ'].includes(t))
  await expect.poll(names).toEqual(['ぶどう', 'あか', 'しろ'])
  await inFilters(page, (sheet) => sheet.getByRole('combobox', { name: '並び順' }).selectOption('name'))
  await expect.poll(names).toEqual(['あか', 'しろ', 'ぶどう'])
  await inFilters(page, (sheet) => sheet.getByRole('combobox', { name: '並び順' }).selectOption('rating'))
  await expect.poll(names).toEqual(['あか', 'しろ', 'ぶどう'])
  await inFilters(page, (sheet) => sheet.getByRole('combobox', { name: '並び順' }).selectOption('name'))
  await page.goto('#/recipes')
  await page.goto('#/clips')
  await inFilters(page, (sheet) => expect(sheet.getByRole('combobox', { name: '並び順' })).toHaveValue('name'))
})

test('gaps: when the network is gone, the last-read lists still open from the device', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/clips')
  await expect(page.getByText('クロックムッシュ ¥980')).toBeVisible()
  await page.goto('#/shop-menu')
  await expect(page.getByText('エッグサラダ')).toBeVisible()
  await page.waitForTimeout(2500)   // 端末への書き出しは 2 秒おき
  await page.route(`https://${REF}.supabase.co/rest/v1/**`, (route) => route.abort('internetdisconnected'))
  await page.reload()
  await expect(page.getByText('エッグサラダ')).toBeVisible()
  await page.getByRole('tablist', { name: 'ノート' }).getByRole('tab', { name: /ネタ帳/ }).click()
  await expect(page.getByText('クロックムッシュ ¥980')).toBeVisible()
})

/** 1 時間で切れるログインの鍵が、もう切れている端末（このあとの読みこみから） */
async function expireLogin(page: Page) {
  await page.addInitScript((key) => {
    const s = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (s) localStorage.setItem(key, JSON.stringify({ ...s, expires_at: Math.floor(Date.now() / 1000) - 3600 }))
  }, `sb-${REF}-auth-token`)
}

test('gaps: opened without a signal after the login key ran out, the shop still opens with what was read before', async ({ page }) => {
  test.setTimeout(120_000)
  await stubSupabase(page)
  await page.goto('#/shop-menu')
  await expect(page.getByText('エッグサラダ')).toBeVisible()
  await page.waitForTimeout(2500)   // 端末への書き出しは 2 秒おき
  await expireLogin(page)
  await page.route(`https://${REF}.supabase.co/auth/v1/token**`, (route) => route.abort('internetdisconnected'))
  // 鍵を新しくできないまま、「ログインしていない人」として読みにいかない（空っぽが返ってきて、残した中身を上書きしてしまう）
  const asGuest: string[] = []
  page.on('request', (r) => { if (r.url().includes('/rest/v1/') && !(r.headers().authorization ?? '').startsWith('Bearer ey')) asGuest.push(r.url()) })
  await page.reload()
  await expect(page.getByText('エッグサラダ')).toBeVisible()
  await expect(page).toHaveURL(/#\/shop-menu$/)
  // 確かめるのをあきらめたあとも（30 秒近くためす）、ログイン画面に戻さない
  await page.waitForTimeout(32_000)
  await expect(page.getByText('エッグサラダ')).toBeVisible()
  expect(asGuest).toEqual([])
})

test('gaps: when the login really ended, the shop asks to log in again and forgets what it had kept', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/shop-menu')
  await expect(page.getByText('エッグサラダ')).toBeVisible()
  await page.waitForTimeout(2500)
  expect(await page.evaluate(() => { localStorage.setItem('lara.smoke.out', '1'); return localStorage.getItem('lara.query-cache') })).toContain('エッグサラダ')
  await expireLogin(page)
  await page.route(`https://${REF}.supabase.co/auth/v1/token**`, (route) => route.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token: Refresh Token Not Found' }) }))
  await page.reload()
  await expect(page).toHaveURL(/#\/login$/)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lara.query-cache') ?? '')).not.toContain('エッグサラダ')
})

test('gaps: logging out without a signal finishes in a few seconds and leaves nothing on the phone', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/shop-menu')
  await expect(page.getByText('エッグサラダ')).toBeVisible()
  await page.waitForTimeout(2500)
  await expireLogin(page)
  await page.route(`https://${REF}.supabase.co/**`, (route) => route.abort('internetdisconnected'))
  await page.reload()
  await page.goto('#/settings')
  await page.evaluate(() => localStorage.setItem('lara.smoke.out', '1'))
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await untilReopened(page, () => page.getByRole('alertdialog', { name: 'ログアウトしますか？' }).getByRole('button', { name: 'ログアウト' }).click())
  await expect(page).toHaveURL(/#\/login$/, { timeout: 15_000 })
  await expect(page.getByRole('button', { name: 'ログイン', exact: true })).toBeVisible()
  expect(await page.evaluate((key) => [localStorage.getItem(key), (localStorage.getItem('lara.query-cache') ?? '').includes('エッグサラダ')], `sb-${REF}-auth-token`)).toEqual([null, false])
})

test('gaps: a day whose record could not be read again is not opened for writing from an old copy', async ({ page }) => {
  await stubSupabase(page)
  const day = iso(daysAgo(40)), save = page.getByRole('button', { name: '記録する', exact: true }), failed = page.getByRole('button', { name: 'もう一度' })
  await page.goto(`#/menu/${day}`)
  await expect(save).toBeVisible()
  await page.waitForTimeout(2500)
  // 前に読んだとき（「まだ無い」）から時間がたっていて、読み直しに失敗する
  await page.addInitScript(() => {
    const c = JSON.parse(localStorage.getItem('lara.query-cache') ?? 'null')
    for (const q of c?.clientState.queries ?? []) q.state.dataUpdatedAt = Date.now() - 3600_000
    if (c) localStorage.setItem('lara.query-cache', JSON.stringify(c))
  })
  let down = true
  await page.route('**/rest/v1/menu_logs?*', (route) => (down ? route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"x"}' }) : route.fallback()))
  await page.reload()
  await expect(failed).toBeVisible({ timeout: 15_000 })
  await expect(save).toHaveCount(0)
  down = false
  await failed.click()
  await expect(save).toBeVisible()
})

test('gaps: a recipe borrowed from the list is not opened for editing until it is read again', async ({ page }) => {
  await stubSupabase(page)
  let down = true
  await page.route('**/rest/v1/recipes?*', (route) => (down && route.request().url().includes('id=eq.') ? route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"x"}' }) : route.fallback()))
  // 一覧は読めている（中身はある）けれど、その 1 件をいま読めない
  await page.goto('#/shop-menu')
  const row = page.locator('main a[href*="#/recipes/"]').filter({ hasText: 'エッグサラダ' }).first()
  await expect(row).toBeVisible()
  await page.goto(`${await row.getAttribute('href')}/edit`)
  const again = page.getByRole('button', { name: 'もう一度' }), name = page.getByRole('textbox', { name: 'レシピ名' })
  await expect(again).toBeVisible({ timeout: 15_000 })
  await expect(name).toHaveCount(0)
  down = false
  await again.click()
  await expect(name).toHaveValue(/エッグサラダ/, { timeout: 15_000 })
})

// ---- タブバー: ノート（ネタ帳＋レシピ）と Planner、ホームの下は「話す」「今日を記録」だけ ----

test('tabs: ノート opens the side you saw last, switches between clips and recipes, and Planner is an outside link', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/')
  const nav = info.project.name === 'phone' ? page.getByRole('navigation', { name: 'メイン' }).last() : page.getByRole('navigation', { name: 'メイン' }).first()
  await expect(nav.getByRole('link', { name: 'ネタ帳' })).toHaveCount(0)
  await nav.getByRole('link', { name: 'ノート' }).click()
  await expect(page).toHaveURL(/#\/clips$/)
  const sw = page.getByRole('tablist', { name: 'ノート' })
  await expect(sw.getByRole('tab', { name: /ネタ帳/ })).toHaveAttribute('aria-selected', 'true')
  await sw.getByRole('tab', { name: /レシピ/ }).click()
  await expect(page).toHaveURL(/#\/recipes$/)
  await expect(page.getByRole('heading', { name: 'レシピ', exact: true })).toBeVisible()
  await nav.getByRole('link', { name: 'ホーム' }).click()
  await nav.getByRole('link', { name: 'ノート' }).click()
  await expect(page).toHaveURL(/#\/recipes$/)
  const planner = nav.getByRole('link', { name: /Planner/ })
  await expect(planner).toHaveAttribute('href', 'https://planner-mu-lovat.vercel.app/')
  await expect(planner).toHaveAttribute('target', '_blank')
})

test('home: the card reader is one tap away — above 今日を記録 on the 3D home, and on the 2D home — and going back returns to the home', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page)
  await page.goto('#/')
  const scan = page.getByRole('button', { name: '会員証を読む' }), rec = page.getByRole('button', { name: '今日を記録' }), fish = page.getByRole('button', { name: 'つりをする' })
  await expect(scan).toBeVisible({ timeout: 20_000 })
  // 「今日を記録」のすぐ上・右にそろう。左の遊びのボタンとは重ならない。指で押せる大きさ
  const s = (await scan.boundingBox())!, r = (await rec.boundingBox())!, f = (await fish.boundingBox())!
  expect(s.y + s.height).toBeLessThanOrEqual(r.y)
  expect(Math.abs((s.x + s.width) - (r.x + r.width)), 'right edges line up').toBeLessThan(2)
  expect(s.height).toBeGreaterThanOrEqual(44)
  expect(f.x + f.width).toBeLessThanOrEqual(Math.min(s.x, r.x))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: `screenshots/${info.project.name}-home-scan.png` })
  // 1 回で開く。戻ると、ホーム
  await scan.click()
  await expect(page).toHaveURL(/#\/settings\/club$/)
  await expect(page.getByRole('heading', { name: '会員証を読む' })).toBeVisible()
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page).toHaveURL(/#\/$/)
  // 2D のホームにも、ある
  await page.getByRole('button', { name: '2D のホームにする' }).click()
  const link = page.getByRole('link', { name: '会員証を読む' })
  await expect(link).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-home-scan-2d.png`, fullPage: true })
  await link.click()
  await expect(page.getByRole('heading', { name: '会員証を読む' })).toBeVisible()
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page).toHaveURL(/#\/$/)
  // 設定から開いたときは、戻ると設定
  await page.goto('#/settings')
  await page.getByRole('link', { name: '会員証を読む' }).click()
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page).toHaveURL(/#\/settings$/)
  expect(errors).toEqual([])
})

test('sweets: tapping the glass case starts it — pick a shape and a cream, put things where you tap, LaRa eats it, the sweet goes in the case and a secret one in the book, and what you were making waits for you', async ({ page }, info) => {
  test.setTimeout(240_000)
  type T = { on: boolean; show: boolean; here: boolean; tops: number; eating: boolean; still: boolean }
  type W = { __lara: { debugState(): { figure: boolean }; debugSweets(): T; sweetScreenPos(u: number, v: number): { x: number; y: number } | null; debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshSweets: true })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  const sweets = () => page.evaluate(() => (window as unknown as W).__lara.debugSweets())
  type Kept = { sweets: { day?: string; n?: number; all?: number; list?: { day: string; s: string }[]; got?: Record<string, { n: number; first: string }> }; shells: number }
  const kept = () => page.evaluate(() => ({ sweets: JSON.parse(localStorage.getItem('lara.sweets') ?? '{}'), shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 })) as Promise<Kept>
  const settled = () => expect.poll(async () => { const s = await sweets(); return s.still && s.here }, { timeout: 30_000 }).toBe(true)
  const panel = page.getByTestId('sweets-panel'), done = page.getByTestId('sweets-done'), today = iso(daysAgo(0))

  await tapHot(page, 'sweets', 'the glass case comes into view')
  await expect(panel).toHaveAttribute('data-step', 'base')
  await expect(panel).toContainText(plain('どのおかしにする？'))
  // もう知っているので、「作ろ〜」のさそいは出さない。ほかのボタンは、作っている間は出さない
  expect(await page.evaluate(() => localStorage.getItem('lara.home.sweetsHint'))).toBe('1')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  await settled()
  await page.getByTestId('sweets-base-cookie').click()
  await expect(panel).toHaveAttribute('data-step', 'cream')
  // 戻ると、かたちから選びなおせる
  await panel.getByRole('button', { name: '戻る' }).click()
  await expect(panel).toHaveAttribute('data-step', 'base')
  await page.getByTestId('sweets-base-cake').click()
  await page.getByTestId('sweets-cream-umi').click()
  await expect(panel).toHaveAttribute('data-step', 'top')
  await expect(page.getByTestId('sweets-take')).toBeDisabled()

  // ボタンで 1 つ。おかしをタップすると、そこにも（えらんだ物が）のる。のせすぎたら、ひとつとる
  await page.getByTestId('sweets-top-shell').click()
  await expect(panel).toHaveAttribute('data-tops', '1')
  await settled()
  for (const [i, [u, v]] of ([[-0.55, 0.2], [0.55, 0.2], [0.1, 0.65], [-0.2, -0.5]] as const).entries()) {
    const at = (await page.evaluate(([u, v]) => (window as unknown as W).__lara.sweetScreenPos(u, v), [u, v] as const))!
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, at), `spot ${i} is not under the panel`).toBe('CANVAS')
    await page.mouse.click(at.x, at.y)
    await expect(panel).toHaveAttribute('data-tops', String(i + 2))
  }
  await page.getByTestId('sweets-take').click()
  await expect(panel).toHaveAttribute('data-tops', '4')
  await expect.poll(async () => (await sweets()).tops).toBe(4)
  // とちゅうでおわっても、つくりかけは のこっている
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  expect((await kept()).sweets).toEqual({})
  await page.getByRole('button', { name: 'おかしづくり', exact: true }).press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'top')
  await expect(panel).toHaveAttribute('data-tops', '4')
  await settled()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-sweets-top.png` })

  // できた！ → LaRa が食べて、ひとこと。ひみつのおかしは、貝がらも多い
  const hama = secretById('hama')!
  // 今日の記録の貝がらが届いてから、数える
  await expect.poll(async () => (await kept()).shells, { timeout: 20_000 }).toBeGreaterThan(0)
  const shells = (await kept()).shells
  // 食べているのは 2 秒ほど。描くのがおそい機械だと見のがすので、画面が変わったときに書きとめる
  await page.evaluate(() => {
    const w = window as unknown as W & { __ate: boolean[] }; w.__ate = []
    new MutationObserver(() => { if (document.querySelector('[data-testid="sweets-panel"]')?.getAttribute('data-step') === 'eating') w.__ate.push(w.__lara.debugSweets().eating) })
      .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-step'] })
  })
  await page.getByTestId('sweets-ready').click()
  await expect(done).toHaveAttribute('data-secret', 'hama', { timeout: 20_000 })
  await expect(done).toContainText(plain(hama.name))
  await expect(done).toContainText('ひみつのおかし、見つけた！')
  expect(await page.evaluate(() => (window as unknown as { __ate: boolean[] }).__ate[0])).toBe(true)
  await expect(done).toContainText(plain(hama.line))
  await expect(page.getByTestId('sweets-shells')).toHaveText(`貝がら +${BAKE_SHELLS + NEW_BONUS}`)
  await expect.poll(async () => (await sweets()).show && (await sweets()).still, { timeout: 30_000 }).toBe(true)
  const after = await kept()
  expect(after.sweets).toMatchObject({ day: today, n: 1, all: 1, got: { hama: { n: 1, first: today } } })
  expect(after.sweets.list!.map((r) => [r.day, decode(r.s)?.base, decode(r.s)?.cream, decode(r.s)?.tops.length])).toEqual([[today, 'cake', 'umi', 4]])
  expect(after.shells).toBe(shells + BAKE_SHELLS + NEW_BONUS)
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `screenshots/${info.project.name}-sweets-done.png` })

  // 図かん: まだのものは、名前を出さない（作り方の手がかりだけ）。お店のメニューではないことも書く
  await page.getByTestId('sweets-book-open').click()
  const book = page.getByTestId('sweets-book')
  await expect(book).toContainText(plain(`ひみつのおかし ${SECRETS.length} しゅるいのうち、1 しゅるい作ったよ`))
  await expect(book).toContainText(plain('お店のメニューとは、べつのもの。'))
  await expect(book.locator('button[data-secret]')).toHaveCount(SECRETS.length)
  await expect(book.locator('button[data-got]')).toHaveCount(1)
  await expect(book.locator('button[data-secret="yozora"]')).toContainText('？？？')
  await expect(book.locator('button[data-secret="yozora"]')).toContainText(plain(secretById('yozora')!.clue))
  await expect(page.getByTestId('sweets-made').getByRole('listitem')).toHaveCount(1)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-sweets-book.png` })
  await book.locator('button[data-secret="hama"]').click()
  await expect(page.getByTestId('sweets-detail')).toContainText(plain(hama.line))
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('sweets-detail')).toHaveCount(0, { timeout: 20_000 })   // 描くのがおそい機械では、閉じる動きもゆっくりになる
  await page.keyboard.press('Escape')
  await expect(book).toHaveCount(0, { timeout: 20_000 })

  // もうひとつ: また、かたちから。いっぱい（12 こ）のせたら、それいじょうは のらない
  await page.getByTestId('sweets-again').click()
  await expect(panel).toHaveAttribute('data-step', 'base')
  await page.getByTestId('sweets-base-pudding').click()
  await page.getByTestId('sweets-cream-tsuki').click()
  for (let i = 0; i < TOP_MAX; i++) await page.getByTestId('sweets-top-star').click()
  await expect(panel).toHaveAttribute('data-tops', String(TOP_MAX))
  await expect(panel).toContainText(plain('もう、いっぱいだよ〜'))
  await expect(page.getByTestId('sweets-top-star')).toBeDisabled()
  // 夜、LaRa が寝ていたら、起こさない（においだけ、とどく）。作ったおかしは、のこる
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(2))
  await page.getByTestId('sweets-ready').click()
  await expect(done).toHaveAttribute('data-secret', 'tenko', { timeout: 20_000 })
  await expect(done).toContainText(plain(ASLEEP.line))
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  expect((await kept()).sweets).toMatchObject({ n: 2, all: 2, got: { hama: { n: 1 }, tenko: { n: 1 } } })
  // 記録は、「できた！」を押したときにすむ。食べている途中で、ほかの画面へ行っても のこる
  await page.getByRole('button', { name: 'おかしづくり', exact: true }).press('Enter')
  await page.getByTestId('sweets-base-donut').click()
  await page.getByTestId('sweets-cream-sakura').click()
  const now = await page.getByTestId('sweets-ready').evaluate((b) => {
    (b as HTMLButtonElement).click()
    const all = (JSON.parse(localStorage.getItem('lara.sweets') ?? '{}') as { all?: number }).all
    location.hash = '#/settings'
    return all
  })
  expect(now).toBe(3)
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible({ timeout: 20_000 })
  expect((await kept()).sweets).toMatchObject({ all: 3, got: { mama: { n: 1, first: today } } })
  expect(errors).toEqual([])
})

test('sand castle: tapping the beach plot starts it — stack where you tap, dig and undo, it stays on the beach when you stop, LaRa comes to look, a secret one goes in the book, and an old castle can stand again', async ({ page }, info) => {
  test.setTimeout(280_000)
  type T = { on: boolean; show: boolean; here: boolean; count: number; still: boolean }
  type W = { __lara: { debugState(): { figure: boolean; area: string }; debugCastle(): T; castleScreenPos(cell: number): { x: number; y: number } | null; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: 'inside' | 'outside'): void; debugOutGoto(a: string, stay?: number): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshCastle: true })
  await page.goto('#/')
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  }
  await ready()
  const castle = () => page.evaluate(() => (window as unknown as W).__lara.debugCastle())
  type Row = { id: string; day: string; s: string; t: number }
  type Kept = { castle: { day?: string; n?: number; cur?: string | null; list?: Row[]; got?: Record<string, { n: number; first: string }> }; shells: number }
  const kept = () => page.evaluate(() => ({ castle: JSON.parse(localStorage.getItem('lara.castle') ?? '{}'), shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 })) as Promise<Kept>
  const settled = () => expect.poll(async () => { const s = await castle(); return s.still && s.here }, { timeout: 40_000 }).toBe(true)
  const panel = page.getByTestId('castle-panel'), done = page.getByTestId('castle-done'), today = iso(daysAgo(0))
  const press = (id: string) => page.getByTestId(`castle-${id}`).click()
  const count = (n: number) => expect(panel).toHaveAttribute('data-count', String(n))
  /** ますをタップする（A = 左の奥、T = 右の手前） */
  const tap = async (ch: string) => {
    const at = (await page.evaluate((i) => (window as unknown as W).__lara.castleScreenPos(i), ch.charCodeAt(0) - 65))!
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, at), `cell ${ch} is not under the panel`).toBe('CANVAS')
    await page.mouse.click(at.x, at.y)
  }

  // 浜辺へ散歩に出た LaRa のそばで、すなの台をタップすると、始まる
  await page.evaluate(() => (window as unknown as W).__lara.debugArea('outside'))
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__lara.debugState().area)).toBe('outside')
  await page.evaluate(() => (window as unknown as W).__lara.debugOutGoto('castle', 60))
  await tapHot(page, 'castle', 'the plot on the beach comes into view')
  await expect(panel).toHaveAttribute('data-step', 'sand')
  await expect(panel).toContainText(plain('すなで、お城つくろ〜'))
  // もう知っているので、「作ろ〜」のさそいは出さない。ほかのボタンは、作っている間は出さない
  expect(await page.evaluate(() => localStorage.getItem('lara.home.castleHint'))).toBe('1')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  await expect(page.getByTestId('castle-ready')).toBeDisabled()
  await expect(page.getByTestId('castle-undo')).toBeDisabled()
  await settled()

  // ボタンで 1 つ。すなをタップすると、そこにも（えらんだものが）のる。いちばん上まで来たら、LaRa が言う
  await press('tou'); await count(1)
  // 次の絵が描かれるより早く、つづけてタップしても、同じところにつめる（描きかえを止めて、たしかめる）
  await page.evaluate(() => {
    const w = window as unknown as { __hold: FrameRequestCallback[]; __raf: typeof requestAnimationFrame }
    w.__hold = []; w.__raf = window.requestAnimationFrame
    window.requestAnimationFrame = (f) => { w.__hold.push(f); return 0 }
  })
  for (let i = 1; i <= HIGH; i++) { await tap('H'); await count(1 + i) }
  await tap('H')
  await expect(panel).toContainText(plain('もう、てっぺんだよ〜'))
  await page.evaluate(() => {
    const w = window as unknown as { __hold: FrameRequestCallback[]; __raf: typeof requestAnimationFrame }
    window.requestAnimationFrame = w.__raf; for (const f of w.__hold) window.requestAnimationFrame(f)
  })
  await count(1 + HIGH)
  // シャベルで、上からひとつずつ。まちがえたら、もどす
  await press('shovel')
  await expect(panel).toContainText(plain('どこをほる〜？'))
  for (let i = HIGH - 1; i >= 0; i--) { await tap('H'); await count(1 + i) }
  await press('undo'); await count(2)
  await press('shovel'); await tap('H'); await count(1)
  // かざりは、とうの上に
  await press('turn')
  await expect(panel).toHaveAttribute('data-step', 'deco')
  await press('hata'); await count(2)
  // とちゅうでおわっても、お城は浜辺にのこっている（ひとつ置くたびに、覚えている）
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  expect(await castle()).toMatchObject({ on: false, count: 2 })
  expect((await kept()).castle.list!.map((r) => [r.day, r.s])).toEqual([[today, 'Kth']])
  await page.getByRole('button', { name: 'すなのお城づくり', exact: true }).press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'sand')
  await count(2)
  await settled()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-castle-sand.png` })

  // できた！ → LaRa が見にきて、ひとこと。ひみつのお城は、貝がらも多い
  const chibi = castleById('chibi')!
  // 今日の記録の貝がらが届いてから、数える
  await expect.poll(async () => (await kept()).shells, { timeout: 20_000 }).toBeGreaterThan(0)
  const shells = (await kept()).shells
  await press('ready')
  await expect(done).toHaveAttribute('data-secret', 'chibi', { timeout: 20_000 })
  await expect(done).toContainText(plain(chibi.name))
  await expect(done).toContainText('ひみつのお城、見つけた！')
  await expect(done).toContainText(plain(chibi.line))
  await expect(page.getByTestId('castle-shells')).toHaveText(`貝がら +${CASTLE_SHELLS + NEW_BONUS}`)
  await expect.poll(async () => { const s = await castle(); return s.show && s.still && s.here }, { timeout: 40_000 }).toBe(true)
  const after = await kept()
  expect(after.castle).toMatchObject({ day: today, n: 1, got: { chibi: { n: 1, first: today } } })
  expect(after.shells).toBe(shells + CASTLE_SHELLS + NEW_BONUS)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-castle-done.png` })

  // あたらしいお城: まっさらから。前のお城は、図かんにのこる。夜、LaRa が寝ていたら、起こさない
  await press('fresh')
  await expect(panel).toHaveAttribute('data-step', 'sand')
  await count(0)
  await expect.poll(async () => (await castle()).count).toBe(0)
  for (let i = 1; i <= 6; i++) { await press('yama'); await count(i) }
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(2))
  await press('ready')
  await expect(done).toHaveAttribute('data-secret', 'dango', { timeout: 20_000 })
  await expect(done).toContainText(plain(CASTLE_ASLEEP.line))
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(14))

  // 図かん: まだのものは、名前を出さない（作り方の手がかりだけ）。作ったお城は、タップすると、また立てられる
  await press('book-open')
  const book = page.getByTestId('castle-book'), made = page.getByTestId('castle-made').getByRole('button')
  await expect(book).toContainText(plain(`ひみつのお城 ${CASTLES.length} しゅるいのうち、2 しゅるい作ったよ`))
  await expect(book.locator('button[data-secret]')).toHaveCount(CASTLES.length)
  await expect(book.locator('button[data-got]')).toHaveCount(2)
  await expect(book.locator('button[data-secret="tunnel"]')).toContainText('？？？')
  await expect(book.locator('button[data-secret="tunnel"]')).toContainText(plain(castleById('tunnel')!.clue))
  await expect(made).toHaveCount(2)
  await expect(made.first()).toContainText('いま、浜べに')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-castle-book.png` })
  await made.nth(1).click()
  await press('stand')
  await expect(book).toHaveCount(0, { timeout: 20_000 })   // 描くのがおそい機械では、閉じる動きもゆっくりになる
  await expect(panel).toHaveAttribute('data-step', 'sand')
  await count(2)
  // 記録は、「できた！」を押したときにすむ。LaRa が見ている途中で、ほかの画面へ行っても のこる
  const now = await page.getByTestId('castle-ready').evaluate((b) => {
    (b as HTMLButtonElement).click()
    const got = (JSON.parse(localStorage.getItem('lara.castle') ?? '{}') as { got?: Record<string, { n: number }> }).got
    location.hash = '#/settings'
    return got?.chibi.n
  })
  expect(now).toBe(2)
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible({ timeout: 20_000 })
  // 同じお城では、その日にもう貝がらは増えない（はじめての、ひみつのお城 2 つぶんだけ）
  expect((await kept()).shells).toBe(shells + (CASTLE_SHELLS + NEW_BONUS) * 2)
  // 開きなおしても（次の日も）、お城は立っている
  await page.reload()
  await page.goto('#/')
  await ready()
  await expect.poll(async () => (await castle()).count, { timeout: 20_000 }).toBe(2)
  expect(errors).toEqual([])
})

test('joining stars: tapping the blue tent starts it — trace from star to star, tap to join, undo and start over, a secret one goes in the book, name it with words you pick, and it shines in the real night sky', async ({ page }, info) => {
  test.setTimeout(280_000)
  type T = { on: boolean; show: boolean; here: boolean; still: boolean; k: number; lines: string[]; pen: number | null; finger: boolean }
  type W = { __lara: { debugState(): { figure: boolean; area: string }; debugStars(): T; starScreenPos(i: number): { x: number; y: number } | null; debugSkyFigures(): number; resident: { position: { set(x: number, y: number, z: number): void } }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: 'inside' | 'outside'): void; debugOutGoto(a: string, stay?: number): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 晴れた夜（夜空が見える時刻）。遊んでいる間の昼と夜は、debugSetHour で変える
  await stopDate(page, new Date(2027, 4, 12, 20, 0))
  await stubSupabase(page, { freshStars: true })
  await page.goto('#/')
  const today = '2027-05-12'
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  }
  await ready()
  const tent = () => page.evaluate(() => (window as unknown as W).__lara.debugStars())
  type Kept = { stars: { day?: string; n?: number; list?: { id: string; day: string; k: number; s: string; w: string }[]; got?: Record<string, { n: number; first: string }> }; shells: number }
  const kept = () => page.evaluate(() => ({ stars: JSON.parse(localStorage.getItem('lara.stars') ?? '{}'), shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 })) as Promise<Kept>
  const settled = () => expect.poll(async () => { const s = await tent(); return s.still && s.here }, { timeout: 40_000 }).toBe(true)
  const panel = page.getByTestId('stars-panel'), done = page.getByTestId('stars-done')
  const press = (id: string) => page.getByTestId(`stars-${id}`).click()
  const count = (n: number) => expect(panel).toHaveAttribute('data-count', String(n))
  type P = { x: number; y: number }
  const spots = () => page.evaluate((n) => Array.from({ length: n }, (_, i) => (window as unknown as W).__lara.starScreenPos(i)!), STARS) as Promise<P[]>
  /** ほかの星のそばを通らずに、三角につなげる 3 つ（空は、日によって変わるので、その場で選ぶ） */
  const corner = (at: P[]): [number, number, number] => {
    const off = (p: P, a: P, b: P) => { const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / d / d)); return Math.hypot(p.x - a.x - (b.x - a.x) * u, p.y - a.y - (b.y - a.y) * u) }
    let best: [number, number, number] = [0, 1, 2], room = 0
    for (let a = 0; a < at.length; a++) for (let b = 0; b < at.length; b++) for (let c = a + 1; c < at.length; c++) {
      if (a === b || b === c) continue
      const r = Math.min(...at.flatMap((p, i) => (i === a || i === b || i === c ? [] : [off(p, at[a], at[b]), off(p, at[b], at[c])])), off(at[c], at[a], at[b]), off(at[a], at[b], at[c]))
      if (r > room) { room = r; best = [a, b, c] }
    }
    expect(room, 'a corner with nothing in the way').toBeGreaterThan(20)
    return best
  }

  // テラスへ散歩に出た LaRa のそばで、テントをタップすると、始まる
  // （夜は、開いたときに もう外にいて、店に入るとちゅうのことがある。入りおわるまで待って、また出てもらう）
  await expect.poll(() => page.evaluate(() => { const l = (window as unknown as W).__lara; if (l.debugState().area !== 'outside') l.debugArea('outside'); return l.debugState().area }), { timeout: 30_000 }).toBe('outside')
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.resident.position.set(10.2, 0, -1.4); l.debugOutGoto('stars', 60) })
  await tapHot(page, 'stars', 'the blue tent comes into view')
  await expect(panel).toHaveAttribute('data-step', 'draw')
  await expect(panel).toContainText(plain('星と星を、つないでみよ〜'))
  // もう知っているので、「星をつないで、あそぼ〜」のさそいは出さない。ほかのボタンは、作っている間は出さない
  expect(await page.evaluate(() => localStorage.getItem('lara.home.starsHint'))).toBe('1')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  await expect(page.getByTestId('stars-ready')).toBeDisabled()
  await expect(page.getByTestId('stars-undo')).toBeDisabled()
  await settled()
  expect((await tent()).k).toBe(skyFor(today, 0))
  // まだ線がないときは、ちがう空にできる
  await press('clear')
  await expect.poll(async () => (await tent()).k).toBe(skyFor(today, 1))
  await count(0)

  // 星から星へ、ゆびでなぞる → はなしても、線はのこる
  const at = await spots(), [a, b, c] = corner(at)
  for (const p of at) expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, p), 'every star is in the open').toBe('CANVAS')
  await page.mouse.move(at[a].x, at[a].y); await page.mouse.down()
  await page.mouse.move(at[b].x, at[b].y, { steps: 6 }); await count(1)
  await page.mouse.move(at[c].x, at[c].y, { steps: 6 }); await count(2)
  expect(await tent()).toMatchObject({ pen: c, finger: true })
  await expect(panel).toContainText(plain('つぎは、どの星〜？'))
  await page.screenshot({ path: `screenshots/${info.project.name}-stars-draw.png` })
  await page.mouse.up()
  await expect.poll(async () => { const s = await tent(); return [s.pen, s.finger, s.lines.length] }).toEqual([null, false, 2])
  await expect(panel).toContainText(plain('なにに見えるかなぁ'))
  // もどす・はじめから（はじめからも、もどせる）
  await press('undo'); await count(1)
  await press('clear'); await count(0)
  await press('undo'); await count(1)
  // とちゅうでおわっても、つなぎかけは、開いている間のこっている
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  expect(await tent()).toMatchObject({ on: false })
  await page.getByRole('button', { name: '星つなぎ', exact: true }).press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'draw')
  await count(1)
  await settled()
  // タップでも、つなげる。三つの星で三角 = ひみつの星座
  const again = await spots()
  for (const i of [b, c, a]) await page.mouse.click(again[i].x, again[i].y)
  await count(3)

  // できた！ → LaRa とながめて、名前がつく。はじめてのひみつは、貝がらも多い
  const boushi = starById('boushi')!
  await expect.poll(async () => (await kept()).shells, { timeout: 20_000 }).toBeGreaterThan(0)   // 今日の記録の貝がらが届いてから、数える
  const shells = (await kept()).shells
  await press('ready')
  await expect(done).toHaveAttribute('data-secret', 'boushi', { timeout: 20_000 })
  await expect(done).toContainText(plain(boushi.name))
  await expect(done).toContainText('ひみつの星座、見つけた！')
  await expect(done).toContainText(plain(boushi.line))
  await expect(page.getByTestId('stars-shells')).toHaveText(`貝がら +${STAR_SHELLS + NEW_BONUS}`)
  await expect.poll(async () => { const s = await tent(); return s.show && s.still && s.here }, { timeout: 40_000 }).toBe(true)
  const after = await kept()
  expect(after.stars).toMatchObject({ day: today, n: 1, got: { boushi: { n: 1, first: today } } })
  expect(after.stars.list!.map((r) => [r.day, r.k, r.s.length, r.w])).toEqual([[today, skyFor(today, 1), 6, `*${boushi.c}`]])
  expect(after.shells).toBe(shells + STAR_SHELLS + NEW_BONUS)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-stars-done.png` })

  // 名前は、言葉を選んでつける（自由には書かない）。LaRa が、その名前にひとこと
  const [how, thing] = [HOWS[3], STAR_THINGS[2]], mine = `${how.name}${thing.name}座`
  await press('name')
  const naming = page.getByTestId('star-name')
  await expect(page.getByTestId('star-name-now')).toHaveText(loose(new RegExp(boushi.name)))
  await expect(naming.getByRole('textbox')).toHaveCount(0)
  await expect(page.getByTestId('star-name-ok')).toBeDisabled()
  await page.getByTestId(`star-how-${how.id}`).click()
  await page.getByTestId(`star-thing-${thing.id}`).click()
  await expect(page.getByTestId('star-name-now')).toHaveText(loose(new RegExp(mine)))
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-stars-name.png` })
  await page.getByTestId('star-name-ok').click()
  await expect(naming).toHaveCount(0, { timeout: 20_000 })
  await expect(page.getByTestId('stars-done-name')).toHaveText(loose(new RegExp(mine)))
  await expect(done).toContainText(plain(thing.line))
  expect((await kept()).stars.list![0].w).toBe(how.c + thing.c)

  // もうひとつ: ちがう空で。夜、LaRa が寝ていたら、起こさない
  await press('again')
  await expect(panel).toHaveAttribute('data-step', 'draw')
  await count(0)
  await expect.poll(async () => (await tent()).k).toBe(skyFor(today, 1))
  await expect.poll(async () => { const s = await tent(); return s.still && !s.show }, { timeout: 40_000 }).toBe(true)
  const next = await spots()
  await page.mouse.click(next[0].x, next[0].y); await page.mouse.click(next[1].x, next[1].y)
  await count(1)
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(2))
  await press('ready')
  await expect(done).toBeVisible({ timeout: 20_000 })
  await expect(done).toContainText(plain(STARS_ASLEEP.line))
  await expect(page.getByTestId('stars-shells')).toHaveText(`貝がら +${STAR_SHELLS}`)
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(14))

  // 図かん: まだのものは、名前を出さない（作り方の手がかりだけ）。前に作った星座も、名前をつけなおせる
  await press('book-open')
  const book = page.getByTestId('stars-book'), made = page.getByTestId('stars-made').getByRole('button')
  await expect(book).toContainText(plain(`ひみつの星座 ${STAR_SECRETS.length} しゅるいのうち、1 しゅるい見つけたよ`))
  await expect(book.locator('button[data-secret]')).toHaveCount(STAR_SECRETS.length)
  await expect(book.locator('button[data-got]')).toHaveCount(1)
  await expect(book.locator('button[data-secret="megane"]')).toContainText('？？？')
  await expect(book.locator('button[data-secret="megane"]')).toContainText(plain(starById('megane')!.clue))
  await expect(made).toHaveCount(2)
  await expect(made.nth(1)).toContainText(plain(mine))
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-stars-book.png` })
  await made.nth(1).click()
  await page.getByTestId('stars-rename').click()
  await page.getByTestId('star-name-own').click()   // ひみつの星座の、もとの名前にもどす
  await expect(naming).toHaveCount(0, { timeout: 20_000 })
  await expect(made.nth(1)).toContainText(plain(boushi.name))
  expect((await kept()).stars.list![0].w).toBe(`*${boushi.c}`)
  await page.getByRole('dialog', { name: '星座図かん' }).getByRole('button', { name: '閉じる' }).click()
  await expect(book).toHaveCount(0, { timeout: 20_000 })

  // 記録は、「できた！」を押したときにすむ。ながめている途中で、ほかの画面へ行っても のこる
  await press('again')
  await expect.poll(async () => { const s = await tent(); return s.still && !s.show }, { timeout: 40_000 }).toBe(true)
  const last = await spots()
  await page.mouse.click(last[2].x, last[2].y); await page.mouse.click(last[3].x, last[3].y)
  await count(1)
  const n = await page.getByTestId('stars-ready').evaluate((x) => {
    (x as HTMLButtonElement).click()
    const v = JSON.parse(localStorage.getItem('lara.stars') ?? '{}') as { n?: number }
    location.hash = '#/settings'
    return v.n
  })
  expect(n).toBe(3)
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible({ timeout: 20_000 })

  // 開きなおすと、テントの板には、さいごに作った星座。はれた夜の空にも、あたらしい順に 3 つ
  const list = (await kept()).stars.list!
  await page.reload()
  await page.goto('#/')
  await ready()
  await expect.poll(async () => { const s = await tent(); return [s.k, s.lines.join('')] }, { timeout: 20_000 }).toEqual([list[2].k, list[2].s])
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(null))
  await page.getByTestId('sky-start').click()
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__lara.debugSkyFigures()), { timeout: 20_000 }).toBe(3)
  await expect(page.getByTestId('sky-panel')).toContainText('座」だ〜')
  expect(errors).toEqual([])
})

test('shell music: tapping the shells on the beach starts it — tap or slide to line up notes, undo, rest and start over, LaRa dances to it the way you pick, a secret song goes in the book, and she plays the newest one on her walks', async ({ page }, info) => {
  test.setTimeout(280_000)
  type T = { on: boolean; worried: boolean; stage: string; here: boolean; still: boolean; playing: string | null; dance: string | null; newest: string | null }
  type W = { __lara: { setResidentMood(m: string): void; debugState(): { figure: boolean; area: string }; debugTunes(): T; tuneScreenPos(i: number): { x: number; y: number } | null; resident: { position: { set(x: number, y: number, z: number): void } }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: 'inside' | 'outside'): void; debugOutGoto(a: string, stay?: number): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshTunes: true })
  await page.goto('#/')
  const today = iso(daysAgo(0))
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  }
  await ready()
  const stand = () => page.evaluate(() => (window as unknown as W).__lara.debugTunes())
  type Kept = { tunes: { day?: string; n?: number; list?: { id: string; day: string; s: string; d: string; v: number; w: string }[]; got?: Record<string, { n: number; first: string }> }; shells: number }
  const kept = () => page.evaluate(() => ({ tunes: JSON.parse(localStorage.getItem('lara.tunes') ?? '{}'), shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 })) as Promise<Kept>
  const settled = () => expect.poll(async () => { const s = await stand(); return s.still && s.here }, { timeout: 40_000 }).toBe(true)
  const panel = page.getByTestId('tunes-panel'), done = page.getByTestId('tunes-done')
  const press = (id: string) => page.getByTestId(`tunes-${id}`).click()
  const score = (s: string) => expect(panel).toHaveAttribute('data-score', s)
  type P = { x: number; y: number }
  const shellsAt = () => page.evaluate((n) => Array.from({ length: n }, (_, i) => (window as unknown as W).__lara.tuneScreenPos(i)!), TONES.length) as Promise<P[]>
  const play = async (at: P[], notes: string) => { for (const c of notes) await page.mouse.click(at[Number(c)].x, at[Number(c)].y) }

  // 浜べへ散歩に出た LaRa のそばで、台をタップすると、始まる
  await expect.poll(() => page.evaluate(() => { const l = (window as unknown as W).__lara; if (l.debugState().area === 'inside') l.debugArea('outside'); return l.debugState().area }), { timeout: 30_000 }).toBe('outside')
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.resident.position.set(12.4, 0, 8.6); l.debugOutGoto('tunes', 60) })
  await tapHot(page, 'tunes', 'the shells on the beach come into view')
  await expect(panel).toHaveAttribute('data-step', 'make')
  await expect(panel).toContainText(plain('貝がら、たたいてみよ〜'))
  // もう知っているので、さそいは出さない。ほかのボタンは、遊んでいる間は出さない
  expect(await page.evaluate(() => localStorage.getItem('lara.home.tunesHint'))).toBe('1')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  for (const id of ['undo', 'rest', 'dance']) await expect(page.getByTestId(`tunes-${id}`)).toBeDisabled()
  await settled()
  // 記録がまだの日の困り顔も、遊んでいる間は、にっこりに
  expect(await page.evaluate(() => { const l = (window as unknown as W).__lara; l.setResidentMood('worried'); return l.debugTunes().worried })).toBe(false)

  // 貝がらは 8 つとも、指でさわれるところに見えていて、となりと まちがえないだけ はなれている
  const at = await shellsAt()
  for (const p of at) expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, p), 'every shell is in the open').toBe('CANVAS')
  for (let i = 1; i < at.length; i++) expect(Math.hypot(at[i].x - at[i - 1].x, at[i].y - at[i - 1].y), `shell ${i}`).toBeGreaterThan(36)
  // なぞると、とちゅうの貝も、じゅんばんに鳴る（すばやくて、指の場所が はじめとおわりしか届かなくても）
  await page.mouse.move(at[0].x, at[0].y); await page.mouse.down()
  await page.mouse.move(at[3].x, at[3].y); await page.mouse.up()
  await score('0123')
  await expect(panel).toContainText(plain(`あと ${TONES_MAX - 4} こ、ならべられるよ`))
  await press('undo'); await score('012')
  await press('rest'); await score('012-')
  // いっぱいになると、鳴るけれど、ふえない。そのときだけ「はじめから」が出る（それも、もどせる）
  await play(at, '456765432106'); await score('012-456765432106')
  await play(at, '7'); await score('012-456765432106')
  await expect(panel).toContainText(plain('もう、いっぱい〜'))
  await press('clear'); await score('')
  await press('undo'); await score('012-456765432106')
  // とちゅうでおわっても、作りかけは、開いている間のこっている
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  expect(await stand()).toMatchObject({ on: false })
  await page.getByRole('button', { name: '貝がらの音あそび', exact: true }).press('Enter')
  await expect(panel).toHaveAttribute('data-step', 'make')
  await expect(page.getByTestId('tunes-kai-0')).toBeFocused()   // キーで始めたら、キーのまま続けられる
  await score('012-456765432106')
  await press('clear')
  await settled()

  // ドドソソ ララソ = ひみつの歌。「おどって！」で LaRa がおどる。おどりも、はやさも、えらぶたびに、その歌で見せる
  const hoshi = songById('hoshi')!
  await play(await shellsAt(), hoshi.art); await score(hoshi.art)
  await page.screenshot({ path: `screenshots/${info.project.name}-tunes-make.png` })
  await press('dance')
  await expect(panel).toHaveAttribute('data-step', 'dance')
  await expect.poll(async () => { const s = await stand(); return [s.stage, s.playing, s.dance] }).toEqual(['dance', hoshi.art, 'pyon'])
  await press('dance-kuru')
  await expect(page.getByTestId('tunes-dance-kuru')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await stand()).dance).toBe('kuru')
  await press('speed-0')
  await expect.poll(async () => { const s = await stand(); return [s.playing, s.dance] }).toEqual([hoshi.art, 'kuru'])
  // 音をたしに、もどれる
  await press('back')
  await expect(panel).toHaveAttribute('data-step', 'make')
  await settled()
  await play(await shellsAt(), '2'); await score(`${hoshi.art}2`)
  await press('undo'); await press('dance')
  await expect(page.getByTestId('tunes-dance-kuru')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('tunes-speed-0')).toHaveAttribute('aria-pressed', 'true')
  await settled()
  await page.screenshot({ path: `screenshots/${info.project.name}-tunes-dance.png` })

  // できた！ → 名前がつく。はじめてのひみつは、貝がらも多い
  await expect.poll(async () => (await kept()).shells, { timeout: 20_000 }).toBeGreaterThan(0)   // 今日の記録の貝がらが届いてから、数える
  const shells = (await kept()).shells
  await press('ready')
  await expect(done).toHaveAttribute('data-secret', 'hoshi', { timeout: 20_000 })
  await expect(page.getByTestId('tunes-done-name')).toHaveText(loose(new RegExp(hoshi.name)))
  await expect(done).toContainText('ひみつの歌、見つけた！')
  await expect(done).toContainText(plain(hoshi.line))
  await expect(page.getByTestId('tunes-shells')).toHaveText(`貝がら +${TUNE_SHELLS + NEW_BONUS}`)
  const after = await kept()
  expect(after.tunes).toMatchObject({ day: today, n: 1, got: { hoshi: { n: 1, first: today } } })
  expect(after.tunes.list!.map(({ day, s, d, v, w }) => [day, s, d, v, w])).toEqual([[today, hoshi.art, 'kuru', 0, `*${hoshi.c}`]])
  expect(after.shells).toBe(shells + TUNE_SHELLS + NEW_BONUS)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-tunes-done.png` })
  await press('replay')
  await expect.poll(async () => { const s = await stand(); return [s.playing, s.dance] }).toEqual([hoshi.art, 'kuru'])

  // もうひとつ: 夜、LaRa が寝ていたら、起こさない（おどらない。作って、聞くことはできる）
  await press('again')
  await expect(panel).toHaveAttribute('data-step', 'make')
  await score('')
  await expect.poll(async () => { const s = await stand(); return s.still && s.stage === 'make' }, { timeout: 40_000 }).toBe(true)
  await play(await shellsAt(), '35')
  await score('35')
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(2))
  await press('dance')
  await expect(page.getByTestId('tunes-dance-pyon')).toHaveAttribute('aria-pressed', 'true')   // えらんだものは、もとにもどっている
  await press('ready')
  await expect(done).toBeVisible({ timeout: 20_000 })
  await expect(done).toContainText(plain(TUNES_ASLEEP.line))
  await expect(page.getByTestId('tunes-shells')).toHaveText(`貝がら +${TUNE_SHELLS}`)
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(14))

  // 図かん: まだのものは、名前を出さない（作り方の手がかりだけ）。作った歌は、いつでも聞ける
  await press('book-open')
  const book = page.getByTestId('tunes-book'), made = page.getByTestId('tunes-made').getByRole('button'), second = (await kept()).tunes.list![1]
  await expect(book).toContainText(plain(`ひみつの歌 ${SONGS.length} しゅるいのうち、1 しゅるい見つけたよ`))
  await expect(book.locator('button[data-secret]')).toHaveCount(SONGS.length)
  await expect(book.locator('button[data-got]')).toHaveCount(1)
  await expect(book.locator('button[data-secret="taki"]')).toContainText('？？？')
  await expect(book.locator('button[data-secret="taki"]')).toContainText(plain(songById('taki')!.clue))
  await expect(made).toHaveCount(2)
  await expect(made.nth(0)).toContainText(plain(tuneName(second as Parameters<typeof tuneName>[0])))
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-tunes-book.png` })
  await book.locator('button[data-secret="taki"]').click()
  await expect(page.getByTestId('tunes-detail')).toContainText('まだ、見つけていないよ。')
  await expect(page.getByTestId('tunes-hear')).toHaveCount(0)
  await page.getByRole('dialog', { name: '？？？' }).getByRole('button', { name: '閉じる' }).click()
  await expect(page.getByTestId('tunes-detail')).toHaveCount(0, { timeout: 20_000 })
  await made.nth(1).click()
  await expect(page.getByTestId('tunes-mine')).toContainText(plain('くるくる・ゆっくり'))
  await page.getByTestId('tunes-hear').click()
  await page.getByRole('dialog', { name: hoshi.name }).getByRole('button', { name: '閉じる' }).click()
  await expect(page.getByTestId('tunes-mine')).toHaveCount(0, { timeout: 20_000 })
  await page.getByRole('dialog', { name: '歌図かん' }).getByRole('button', { name: '閉じる' }).click()
  await expect(book).toHaveCount(0, { timeout: 20_000 })

  // 記録は、「できた！」を押したときにすむ。じゃーん、の間に、ほかの画面へ行っても のこる
  await press('again')
  await expect.poll(async () => { const s = await stand(); return s.still && s.stage === 'make' }, { timeout: 40_000 }).toBe(true)
  await play(await shellsAt(), '13')
  await score('13')
  await press('dance')
  const n = await page.getByTestId('tunes-ready').evaluate((x) => {
    (x as HTMLButtonElement).click()
    const v = JSON.parse(localStorage.getItem('lara.tunes') ?? '{}') as { n?: number }
    location.hash = '#/settings'
    return v.n
  })
  expect(n).toBe(3)
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible({ timeout: 20_000 })

  // 開きなおすと、LaRa が散歩で鳴らすのは、いちばんあたらしい歌。台のところへ来ると、鳴らして、おどる
  await page.reload()
  await page.goto('#/')
  await ready()
  await expect.poll(async () => (await stand()).newest, { timeout: 20_000 }).toBe('13')
  await expect.poll(() => page.evaluate(() => { const l = (window as unknown as W).__lara; if (l.debugState().area === 'inside') l.debugArea('outside'); return l.debugState().area }), { timeout: 30_000 }).toBe('outside')
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.resident.position.set(12.4, 0, 8.6); l.debugOutGoto('tunes', 60) })
  await expect.poll(async () => (await stand()).playing, { timeout: 40_000, intervals: [200] }).toBe('13')
  expect(errors).toEqual([])
})

test('rolls: tapping the tall board on the beach starts it — tap a row to pick it, tap again to change it, roll the ball and add more while it runs, every course reaches the tray, a secret course goes in the book, and the board stays the way you left it', async ({ page }, info) => {
  test.setTimeout(240_000)
  type R = { on: boolean; stage: string; here: boolean; rolling: boolean; code: string; balls: number; done: number; kinds: string[]; row: number | null; still: boolean }
  type W = { __lara: { debugState(): { figure: boolean; area: string }; debugRolls(): R; debugRollSkip(sec: number): void; rollScreenPos(i: number): { x: number; y: number } | null; resident: { position: { set(x: number, y: number, z: number): void } }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: string): void; debugOutGoto(a: string, stay?: number): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshRolls: true })
  await page.goto('#/')
  const today = iso(daysAgo(0))
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  }
  await ready()
  const board = () => page.evaluate(() => (window as unknown as W).__lara.debugRolls())
  type Kept = { rolls: { day?: string; n?: number; list?: { id: string; day: string; c: string }[]; got?: Record<string, { n: number; first: string }> }; shells: number }
  const kept = () => page.evaluate(() => ({ rolls: JSON.parse(localStorage.getItem('lara.rolls') ?? '{}'), shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 })) as Promise<Kept>
  const panel = page.getByTestId('rolls-panel'), done = page.getByTestId('rolls-done')
  const press = (id: string) => page.getByTestId(`rolls-${id}`).click()
  const says = (c: Course) => [c.ball, ...c.rows].join('/')
  const build = async (c: Course) => { await press('tab-ball'); await press(`ball-${c.ball}`); for (const [i, p] of c.rows.entries()) { await press(`tab-${i}`); await press(`piece-${p}`) } await expect(panel).toHaveAttribute('data-course', says(c)) }
  const step = (s: string) => expect(panel).toHaveAttribute('data-step', s, { timeout: 30_000 })
  // ゴールまで待たないで、先へ進める（とちゅうのできごとは、ぜんぶ起きる）
  const skip = () => page.evaluate(() => (window as unknown as W).__lara.debugRollSkip(20))
  const tapRow = async (i: number) => { const p = await page.evaluate((n) => (window as unknown as W).__lara.rollScreenPos(n)!, i); await page.mouse.click(p.x, p.y) }

  // 浜べへ散歩に出た LaRa のそばで、板をタップすると、始まる
  await expect.poll(() => page.evaluate(() => { const l = (window as unknown as W).__lara; if (l.debugState().area === 'inside') l.debugArea('outside'); return l.debugState().area }), { timeout: 30_000 }).toBe('outside')
  expect((await board()).code).toBe(courseCode(FIRST_COURSE))
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.resident.position.set(15.9, 0, 9.4); l.debugOutGoto('roll', 60) })
  await tapHot(page, 'rolls', 'the tall board comes into view')
  await step('make')
  await expect(panel).toContainText(plain('どんなコースにする〜？'))
  // もう知っているので、さそいは出さない。ほかのボタンは、遊んでいる間は出さない
  expect(await page.evaluate(() => localStorage.getItem('lara.home.rollsHint'))).toBe('1')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  await expect.poll(async () => { const s = await board(); return s.still && s.here }, { timeout: 40_000 }).toBe(true)

  // 板の段をさわると、その段をえらぶ。もう一度さわると、つぎのしかけにかわる
  await expect(panel).toHaveAttribute('data-course', says(FIRST_COURSE))
  await tapRow(2)
  await expect(page.getByTestId('rolls-tab-2')).toHaveAttribute('aria-pressed', 'true')
  await expect(panel).toHaveAttribute('data-course', says(FIRST_COURSE))
  await tapRow(2)
  await expect(panel).toHaveAttribute('data-course', 'donguri/saka/kaidan/nami/jump/kane')
  expect((await board()).code).toBe('dsknjb')
  // おまかせは、いまとちがうコース。えらぶたびに、板もかわる
  await press('surprise')
  await expect(panel).not.toHaveAttribute('data-course', 'donguri/saka/kaidan/nami/jump/kane')
  const squirrel = courseById('risu')!
  await build(squirrel.sample)
  expect((await board()).code).toBe(courseCode(squirrel.sample))
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-rolls-make.png` })

  // ころがす！ 記録は、ころがしたときにすむ（ひみつのコースは、貝がらも多い）
  await expect.poll(async () => (await kept()).shells, { timeout: 20_000 }).toBeGreaterThan(0)   // 今日の記録の貝がらが届いてから、数える
  const shells = (await kept()).shells
  await press('go')
  await step('roll')
  const went = await kept()
  expect(went.rolls).toMatchObject({ day: today, n: 1, got: { risu: { n: 1, first: today } } })
  expect(went.rolls.list!.map(({ day, c }) => [day, c])).toEqual([[today, courseCode(squirrel.sample)]])
  expect(went.shells).toBe(shells + ROLL_SHELLS + NEW_BONUS)
  // ころがっている間に、もう 1 こ。ボタンでも、板をさわっても（貝がらや回数は、ふえない）
  await press('more')
  await expect(page.getByTestId('rolls-balls')).toContainText('いま 2 こ')
  await tapRow(3)
  await expect(page.getByTestId('rolls-balls')).toContainText('いま 3 こ')
  await expect.poll(async () => (await board()).row, { timeout: 20_000, message: 'the ball rolls down' }).toBeGreaterThan(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-rolls-roll.png` })
  await skip()
  await step('done')
  // どんぐりは、トンネルを 2 回通って、ビー玉になって出てくる
  expect(await board()).toMatchObject({ rolling: false, balls: 3, done: 3, kinds: ['garasu', 'garasu', 'garasu'] })
  await expect(done).toHaveAttribute('data-secret', 'risu')
  await expect(done).toContainText('ひみつのコース、見つけた！')
  await expect(page.getByTestId('rolls-done-name')).toHaveText(loose(new RegExp(squirrel.name)))
  await expect(done).toContainText(plain(squirrel.line))
  await expect(page.getByTestId('rolls-shells')).toHaveText(`貝がら +${ROLL_SHELLS + NEW_BONUS}`)
  expect(await kept()).toEqual(went)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-rolls-done.png` })

  // ならべかえる: いまのコースから。夜、LaRa が寝ていても、起こさないで、ころがせる
  await press('again')
  await step('make')
  await expect(panel).toHaveAttribute('data-course', says(squirrel.sample))
  const plainOne: Course = { ball: 'yuki', rows: ['suisha', 'saka', 'jump', 'suisha', 'kane'] }
  await build(plainOne)
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(2))
  await press('go')
  await step('roll')
  await skip()
  await step('done')
  await expect(done).toContainText(plain(ROLLS_ASLEEP.line))
  await expect(done).toContainText('ゴール！')
  await expect(page.getByTestId('rolls-shells')).toHaveText(`貝がら +${ROLL_SHELLS}`)
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(14))

  // 図かん: まだのものは、名前を出さない（作り方の手がかりだけ）
  await press('book-open')
  const book = page.getByTestId('rolls-book'), made = page.getByTestId('rolls-made').getByRole('listitem')
  await expect(book).toContainText(plain(`ひみつのコース ${ROLLS.length} しゅるいのうち、1 しゅるい見つけたよ`))
  await expect(book.locator('button[data-secret]')).toHaveCount(ROLLS.length)
  await expect(book.locator('button[data-secret][data-got]')).toHaveCount(1)
  await expect(book.locator('button[data-secret="umi"]')).toContainText('？？？')
  await expect(book.locator('button[data-secret="umi"]')).toContainText(plain(courseById('umi')!.hint))
  await expect(made).toHaveCount(2)
  await expect(made.nth(0)).toContainText(plain(courseName(courseCode(plainOne))))
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-rolls-book.png` })
  await book.locator('button[data-secret="umi"]').click()
  await expect(page.getByTestId('rolls-detail')).toContainText('まだ、見つけていないよ。')
  await page.getByRole('dialog', { name: '？？？' }).getByRole('button', { name: '閉じる' }).click()
  await expect(page.getByTestId('rolls-detail')).toHaveCount(0, { timeout: 20_000 })
  await page.getByRole('dialog', { name: 'ころころ図かん' }).getByRole('button', { name: '閉じる' }).click()
  await expect(book).toHaveCount(0, { timeout: 20_000 })

  // 記録は、「もう 1 回」を押したときにすむ。ころがっている間に、ほかの画面へ行っても のこる
  const n = await page.getByTestId('rolls-reroll').evaluate((x) => {
    (x as HTMLButtonElement).click()
    const v = JSON.parse(localStorage.getItem('lara.rolls') ?? '{}') as { n?: number }
    location.hash = '#/settings'
    return v.n
  })
  expect(n).toBe(3)
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible({ timeout: 20_000 })

  // 開きなおしても、浜べの板は、さいごに作ったコースのまま。またはじめると、そのつづきから
  await page.reload()
  await page.goto('#/')
  await ready()
  await expect.poll(async () => (await board()).code, { timeout: 20_000 }).toBe(courseCode(plainOne))
  expect((await kept()).rolls.list).toHaveLength(2)
  await page.getByRole('button', { name: 'ころころコース', exact: true }).press('Enter')
  await expect(panel).toHaveAttribute('data-course', says(plainOne))
  await expect(page.getByTestId('rolls-go')).toBeFocused()
  await panel.getByRole('button', { name: 'おわる' }).press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  expect((await board()).on).toBe(false)
  expect(errors).toEqual([])
})

test('latte: tapping the coffee machine starts it — pick a drink, draw on the foam with a finger, undo, let the pattern help, LaRa asks what it is and answers, the picture stays on the counter and can be saved, an empty cup is a secret one, and she is not woken at night', async ({ page }, info) => {
  test.setTimeout(240_000)
  type C = { on: boolean; stage: string; here: boolean; sipping: boolean; foam: boolean; pouring: boolean; still: boolean; mini: string }
  type W = { __lara: { debugState(): { figure: boolean; area: string }; debugLatte(): C; latteScreenPos(u: number, v: number): { x: number; y: number } | null; debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // スマホは「共有」で、パソコンはファイルで残す
  await page.addInitScript((touch) => {
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => touch })
    const w = window as unknown as { __shared: string[] }
    w.__shared = []
    navigator.canShare = () => true
    navigator.share = async (d) => { for (const f of d?.files ?? []) w.__shared.push(`${f.name} ${f.type} ${f.size > 20_000}`) }
  }, info.project.name === 'phone' ? 5 : 0)
  await stubSupabase(page, { freshLatte: true })
  await page.goto('#/')
  const today = iso(daysAgo(0))
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('window') })
  }
  await ready()
  const cup = () => page.evaluate(() => (window as unknown as W).__lara.debugLatte())
  type Kept = { lattes: { day?: string; n?: number; list?: { id: string; day: string; s: string; w?: string }[]; got?: Record<string, { n: number; first: string }> }; shells: number }
  const kept = () => page.evaluate(() => ({ lattes: JSON.parse(localStorage.getItem('lara.lattes') ?? '{}'), shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 })) as Promise<Kept>
  const panel = page.getByTestId('latte-panel'), served = page.getByTestId('latte-served'), book = page.getByTestId('latte-book')
  const press = (id: string) => page.getByTestId(`latte-${id}`).click()
  const step = (s: string) => expect(panel).toHaveAttribute('data-step', s, { timeout: 30_000 })
  const ops = (n: number) => expect(panel).toHaveAttribute('data-ops', String(n))
  const settled = () => expect.poll(async () => { const c = await cup(); return c.still && !c.pouring }, { timeout: 40_000 }).toBe(true)
  // 泡の上（まん中が 0、ふちが 1）を、ゆびでなぞる。1 点だけなら、ちょん
  const draw = async (...pts: [number, number][]) => {
    for (const [i, [u, v]] of pts.entries()) {
      const p = (await page.evaluate(([a, b]) => (window as unknown as W).__lara.latteScreenPos(a, b), [u, v]))!
      await page.mouse.move(p.x, p.y, { steps: i ? 4 : 1 })
      if (!i) await page.mouse.down()
    }
    await page.mouse.up()
  }

  // コーヒーのきかいをタップすると、始まる。LaRa も、カウンターのむこうに来る
  await tapHot(page, 'latte', 'the coffee machine comes into view')
  await step('drink')
  await expect(panel).toContainText(plain('なにを、のむ〜？'))
  // もう知っているので、さそいは出さない。ほかのボタンは、遊んでいる間は出さない
  expect(await page.evaluate(() => localStorage.getItem('lara.home.latteHint'))).toBe('1')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  await expect.poll(async () => (await cup()).here, { timeout: 40_000 }).toBe(true)
  await press('drink-ichigo')
  await step('draw')
  await settled()

  // ゆびでかく。カップの外をなぞっても、線にはならないし、カップも動かない
  await draw([-0.4, -0.3], [-0.45, 0.2], [0, 0.55], [0.45, 0.2], [0.4, -0.3])
  await ops(1)
  await press('sauce-ichigo')
  await expect(page.getByTestId('latte-sauce-ichigo')).toHaveAttribute('aria-pressed', 'true')
  await draw([-0.2, -0.1])
  await ops(2)
  await draw([-1.42, 0.5], [-1.42, -0.2])
  await ops(2)
  await page.waitForTimeout(300)
  expect((await cup()).still).toBe(true)
  // こな: ちょんとさわると、ひとつ。くるくるで、6 つにふえる
  await press('tool-stamp'); await press('stamp-star')
  await press('mode'); await press('mode')
  await expect(page.getByTestId('latte-mode')).toHaveAttribute('data-mode', '2')
  await draw([0, -0.75])
  await ops(3)
  await press('mode')
  await expect(page.getByTestId('latte-mode')).toHaveAttribute('data-mode', '0')
  // のばす: かいたソースを、つ〜っと
  await press('tool-pull')
  await draw([0, 0.2], [0, 0.8])
  await ops(4)
  // もどす: ひとつずつ
  await press('undo')
  await ops(3)
  // おまかせ: 自分でかいた絵は、そのまま。まわりに、かざり。もどすと、まとめてきえる
  await press('surprise')
  await expect.poll(async () => Number(await panel.getAttribute('data-ops'))).toBeGreaterThan(3)
  await press('undo')
  await ops(3)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-latte-draw.png` })

  // できあがり！ 記録は、ここですむ。LaRa が「これ、な〜に？」
  await expect.poll(async () => (await kept()).shells, { timeout: 20_000 }).toBeGreaterThan(0)   // 今日の記録の貝がらが届いてから、数える
  const shells = (await kept()).shells, miniWas = (await cup()).mini
  await press('done')
  await step('ask')
  await expect(panel).toContainText(plain('これ、な〜に？'))
  const made = await kept(), first = made.lattes.list![0]
  expect(made.lattes).toMatchObject({ day: today, n: 1 })
  expect(first.w).toBeUndefined()
  const art = latteDecode(first.s)!
  expect(art).toMatchObject({ drink: 'ichigo', ops: [{ k: 'line', c: 0, m: 0 }, { k: 'line', c: 1, m: 0 }, { k: 'stamp', s: 1, m: 2 }] })
  // なぞった場所に、ちゃんと線がある（さいごは、右上）
  const lineEnd = (art.ops[0] as { p: readonly number[] }).p.slice(-2).map(fromGrid)
  expect(lineEnd[0]).toBeCloseTo(0.4, 1); expect(lineEnd[1]).toBeCloseTo(-0.3, 1)
  expect(made.shells).toBe(shells + LATTE_SHELLS)
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-latte-ask.png` })
  // 答えると、ラテの名前になる。カウンターの小さなカップも、この絵に
  await press('what-doubutsu')
  await step('done')
  await expect(page.getByTestId('latte-name')).toHaveText(loose(/どうぶつのラテ/))
  await expect(served).toHaveAttribute('data-what', 'f')
  await expect(served).toContainText(whatOf('f')!.line)
  await expect(page.getByTestId('latte-shells')).toHaveText(`貝がら +${LATTE_SHELLS}`)
  expect((await kept()).lattes.list![0]).toEqual({ ...first, w: 'f' })
  await expect.poll(async () => (await cup()).mini).toBe(first.s)
  expect(miniWas).not.toBe(first.s)
  // LaRa がひとくちのんで、口に泡のひげ
  await expect.poll(async () => (await cup()).foam, { timeout: 30_000, message: 'LaRa takes a sip and gets a foam moustache' }).toBe(true)
  await page.waitForTimeout(300)
  await page.screenshot({ path: `screenshots/${info.project.name}-latte-done.png` })
  // 絵をのこす
  const file = `lara-latte-${today.replaceAll('-', '')}.png`, download = info.project.name === 'desktop' ? page.waitForEvent('download') : null
  await press('save')
  if (download) expect((await download).suggestedFilename()).toBe(file)
  else await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: string[] }).__shared), { timeout: 20_000 }).toEqual([`${file} image/png true`])
  await expect(page.getByTestId('latte-save')).toHaveText('のこしたよ')

  // もう 1 ぱい: なにもかかないで、できあがり → 聞かないで、そのまま。ひみつのラテ
  await press('again')
  await step('drink')
  expect((await cup()).foam).toBe(false)
  await press('drink-cocoa')
  await step('draw')
  await press('done')
  await step('done')
  await expect(served).toHaveAttribute('data-secret', 'suppin')
  await expect(served).toContainText(`見つけた！${latteById('suppin')!.name}`)
  await expect(served).toContainText(latteById('suppin')!.line)
  await expect(page.getByTestId('latte-shells')).toHaveText(`貝がら +${LATTE_SHELLS + NEW_BONUS}`)
  expect((await kept()).lattes).toMatchObject({ n: 2, got: { suppin: { n: 1, first: today } } })

  // 図かん: かいた絵は、あたらしい順。まだのひみつは、名前を出さない（手がかりだけ）
  await press('book-open')
  await expect(book).toContainText(plain(`${LATTES.length} しゅるいのうち、1 しゅるい見つけたよ`))
  await expect(book.locator('button[data-secret]')).toHaveCount(LATTES.length)
  await expect(book.locator('button[data-secret][data-got]')).toHaveCount(1)
  await expect(book.locator('button[data-secret="heart"]')).toContainText('？？？')
  await expect(book.locator('button[data-secret="heart"]')).toContainText(plain(latteById('heart')!.hint))
  const list = page.getByTestId('latte-made').getByRole('listitem')
  await expect(list).toHaveCount(2)
  await expect(list.nth(1)).toContainText(plain('どうぶつのラテ'))
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-latte-book.png` })
  await list.nth(1).getByRole('button').click()
  const big = page.getByRole('dialog', { name: 'どうぶつのラテ' })
  await expect(big.getByTestId('latte-big')).toContainText(plain(whatOf('f')!.line))
  await expect(big.getByTestId('latte-save')).toBeVisible()
  await big.getByRole('button', { name: '閉じる' }).click()
  await expect(page.getByTestId('latte-big')).toHaveCount(0, { timeout: 20_000 })
  await page.getByRole('dialog', { name: 'ラテ図かん' }).getByRole('button', { name: '閉じる' }).click()
  await expect(book).toHaveCount(0, { timeout: 20_000 })

  // かきかけは、おわっても、つぎに始めたときに、つづきから。夜、寝ている LaRa は、起こさない
  await press('again')
  await press('drink-milk')
  await step('draw')
  await settled()
  await press('tool-line')
  await draw([-0.3, 0], [0.3, 0])
  await ops(1)
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  expect((await cup()).on).toBe(false)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(2); l.debugGoto('sleep') })
  await page.getByRole('button', { name: 'お絵かきラテ', exact: true }).press('Enter')
  await step('draw')
  await ops(1)
  await press('done')
  await step('ask')
  await expect(panel).toContainText(plain('LaRa は、ねているよ'))
  // 記録は、もうすんでいる。答えないで、ほかの画面へ行っても のこる
  await page.evaluate(() => { location.hash = '#/settings' })
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible({ timeout: 20_000 })
  const last = (await kept()).lattes
  expect(last.list!.map((x) => [latteDecode(x.s)!.drink, x.w ?? null])).toEqual([['ichigo', 'f'], ['cocoa', null], ['milk', null]])

  // 開きなおしても、カウンターの小さなカップは、いちばんあたらしい絵。寝ているときに答えると、ねごと
  await page.reload()
  await page.goto('#/')
  await ready()
  await expect.poll(async () => (await cup()).mini, { timeout: 20_000 }).toBe(last.list![2].s)
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(2); l.debugGoto('sleep') })
  await page.getByRole('button', { name: 'お絵かきラテ', exact: true }).press('Enter')
  await step('drink')
  await press('drink-matcha')
  await step('draw')
  await press('surprise')
  await press('done')
  await press('what-moyou')
  await expect(served).toContainText(LATTE_ASLEEP.line)
  await page.waitForTimeout(2500)
  expect(await cup()).toMatchObject({ sipping: false, foam: false })
  expect(errors).toEqual([])
})

test('clothes: tapping the laundry line starts it — pick a shape and cloth, draw on the big clothes with a finger, LaRa puts them on and jumps out over the line, the place you choose names them and she really goes there, she stays in them, the book lets you dress her again, and she is not woken at night', async ({ page }, info) => {
  test.setTimeout(280_000)
  type C = { on: boolean; stage: string; here: boolean; up: boolean; putting: boolean; still: boolean; made: string | null; hung: string[] }
  type W = { __lara: { debugState(): { figure: boolean; area: string }; debugClothes(): C; clothesScreenPos(u: number, v: number): { x: number; y: number } | null; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: 'inside' | 'outside'): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // スマホは「共有」で、パソコンはファイルで残す
  await page.addInitScript((touch) => {
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => touch })
    const w = window as unknown as { __shared: string[] }
    w.__shared = []
    navigator.canShare = () => true
    navigator.share = async (d) => { for (const f of d?.files ?? []) w.__shared.push(`${f.name} ${f.type} ${f.size > 20_000}`) }
  }, info.project.name === 'phone' ? 5 : 0)
  await stubSupabase(page, { freshClothes: true })
  await page.goto('#/')
  const today = iso(daysAgo(0))
  const time = (h: number, at: string) => page.evaluate(([h, at]) => { const l = (window as unknown as W).__lara; l.debugSetHour(h as number); l.debugGoto(at as string) }, [h, at])
  const area = (to: 'inside' | 'outside') => expect.poll(() => page.evaluate((to) => { const l = (window as unknown as W).__lara; if (l.debugState().area !== to) l.debugArea(to); return l.debugState().area }, to), { timeout: 30_000 }).toBe(to)
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await time(14, 'mailbox')
  }
  await ready()
  const now = () => page.evaluate(() => (window as unknown as W).__lara.debugClothes())
  type Kept = { clothes: { day?: string; n?: number; list?: { id: string; day: string; s: string; w?: string }[]; got?: Record<string, { n: number; first: string }>; wear?: { id: string; day: string } }; shells: number }
  const kept = () => page.evaluate(() => ({ clothes: JSON.parse(localStorage.getItem('lara.clothes') ?? '{}'), shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 })) as Promise<Kept>
  const panel = page.getByTestId('clothes-panel'), card = page.getByTestId('clothes-made'), book = page.getByTestId('clothes-book')
  const press = (id: string) => page.getByTestId(`clothes-${id}`).click()
  const step = (s: string) => expect(panel).toHaveAttribute('data-step', s, { timeout: 30_000 })
  const ops = (n: number) => expect(panel).toHaveAttribute('data-ops', String(n))
  const settled = () => expect.poll(async () => (await now()).still, { timeout: 40_000 }).toBe(true)
  const worn = (s: string | null, message: string) => expect.poll(async () => { const c = await now(); return c.putting ? 'まだ' : c.made }, { timeout: 60_000, message }).toBe(s)
  // ふくの上（かくところのまん中が 0、はしが 1）を、ゆびでなぞる。1 点だけなら、ちょん
  const draw = async (...pts: [number, number][]) => {
    for (const [i, [u, v]] of pts.entries()) {
      const p = (await page.evaluate(([a, b]) => (window as unknown as W).__lara.clothesScreenPos(a, b), [u, v]))!
      await page.mouse.move(p.x, p.y, { steps: i ? 4 : 1 })
      if (!i) await page.mouse.down()
    }
    await page.mouse.up()
  }

  // まだ作ったことがないときも、ロープには 1 まい、ほしてある。外へ出た LaRa のそばで、物干しをタップすると、始まる
  await area('outside')
  expect((await now()).hung).toEqual(FIRST_CLOTHES.map(clothesCode))
  await worn(null, 'her usual clothes at first')
  await tapHot(page, 'clothes', 'the laundry line comes into view')
  await step('cut')
  await expect(panel).toContainText(plain('どんなふくを、つくる〜？'))
  // もう知っているので、さそいは出さない。ほかのボタンは、遊んでいる間は出さない
  expect(await page.evaluate(() => localStorage.getItem('lara.home.clothesHint'))).toBe('1')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  await press('cut-onepiece')
  await step('cloth')
  await expect(page.getByTestId('clothes-color-pink')).toHaveAttribute('aria-pressed', 'true')
  await press('color-mizuiro'); await press('print-check')
  await expect(page.getByTestId('clothes-print-check')).toHaveAttribute('aria-pressed', 'true')
  // LaRa が、ロープのむこうから見ている
  await expect.poll(async () => { const c = await now(); return c.here && c.up }, { timeout: 40_000, message: 'LaRa comes to the line' }).toBe(true)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-clothes-cloth.png` })
  // 形へもどっても、えらんだぬのは、そのまま
  await press('back'); await step('cut'); await press('cut-onepiece')
  await expect(page.getByTestId('clothes-color-mizuiro')).toHaveAttribute('aria-pressed', 'true')
  await press('next')
  await step('draw')
  await settled()

  // ゆびでかく。ふくの外をなぞっても、線にはならないし、けしきも動かない
  await draw([-0.5, 0.1], [-0.3, 0.4], [0, 0.5], [0.3, 0.4], [0.5, 0.1])
  await ops(1)
  await press('paint-ao')
  await expect(page.getByTestId('clothes-paint-ao')).toHaveAttribute('aria-pressed', 'true')
  await draw([-0.3, -0.3])
  await ops(2)
  await draw([-2.2, -0.6], [-2.2, 0.2])
  await ops(2)
  await page.waitForTimeout(300)
  expect((await now()).still).toBe(true)
  // ワッペン: ちょんとさわると、ひとつ。かがみで、2 つにふえる
  await press('tool-stamp'); await press('stamp-star'); await press('mode')
  await expect(page.getByTestId('clothes-mode')).toHaveAttribute('data-mode', '1')
  await draw([0.6, -0.6])
  await ops(3)
  // もどす: ひとつずつ。おまかせ: 自分でかいた絵は、そのまま。まわりに、かざり。もどすと、まとめてきえる
  await draw([0, 0]); await ops(4); await press('undo'); await ops(3)
  await press('surprise')
  await expect.poll(async () => Number(await panel.getAttribute('data-ops'))).toBeGreaterThan(3)
  await press('undo')
  await ops(3)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-clothes-draw.png` })

  // できあがり！ 記録は、ここですむ。LaRa がきて、ロープをとびこえて、出てくる
  await expect.poll(async () => (await kept()).shells, { timeout: 20_000 }).toBeGreaterThan(0)   // 今日の記録の貝がらが届いてから、数える
  const shells = (await kept()).shells
  await press('done')
  await step('go')
  await expect(panel).toContainText(plain('どこに、きていく〜？'))
  const made = await kept(), first = made.clothes.list![0]
  expect(made.clothes).toMatchObject({ day: today, n: 1, wear: { id: first.id, day: today } })
  expect(first.w).toBeUndefined()
  expect(clothesDecode(first.s)).toMatchObject({ cut: 1, color: 4, print: 3, ops: [{ k: 'line', c: 1, m: 0 }, { k: 'line', c: 4, m: 0 }, { k: 'stamp', s: 1, m: 1 }] })
  // なぞった場所に、ちゃんと線がある（さいごは、右）
  const lineEnd = (clothesDecode(first.s)!.ops[0] as { p: readonly number[] }).p.slice(-2).map(fromGrid)
  expect(lineEnd[0]).toBeCloseTo(0.5, 1); expect(lineEnd[1]).toBeCloseTo(0.1, 1)
  expect(made.shells).toBe(shells + CLOTHES_SHELLS)
  await worn(first.s, 'LaRa puts the clothes on')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `screenshots/${info.project.name}-clothes-go.png` })
  // 答えると、ふくの名前になる
  await press('where-umi')
  await step('done')
  await expect(page.getByTestId('clothes-name')).toHaveText(loose(/うみのワンピース/))
  await expect(card).toHaveAttribute('data-where', 'a')
  await expect(card).toContainText(whereOf('a')!.line)
  await expect(page.getByTestId('clothes-shells')).toHaveText(`貝がら +${CLOTHES_SHELLS}`)
  expect((await kept()).clothes.list![0]).toEqual({ ...first, w: 'a' })
  // 絵をのこす
  const file = `lara-clothes-${today.replaceAll('-', '')}.png`, download = info.project.name === 'desktop' ? page.waitForEvent('download') : null
  await press('save')
  if (download) expect((await download).suggestedFilename()).toBe(file)
  else await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: string[] }).__shared), { timeout: 20_000 }).toEqual([`${file} image/png true`])
  await expect(page.getByTestId('clothes-save')).toHaveText('のこしたよ')

  // もう 1 まい: しろいシャツを、しましまに。なにもかかないで、できあがり → ひみつのふく
  await press('again')
  await step('cut')
  await press('cut-shirt'); await press('color-shiro'); await press('print-shima'); await press('next')
  await step('draw')
  await press('done')
  await step('go')
  const sailor = clothesCode(clothesById('funanori')!.sample)
  await worn(sailor, 'LaRa changes into the new ones')
  await press('where-omise')
  await step('done')
  await expect(card).toHaveAttribute('data-secret', 'funanori')
  await expect(card).toContainText(`見つけた！${clothesById('funanori')!.name}`)
  await expect(card).toContainText(clothesById('funanori')!.line)
  await expect(page.getByTestId('clothes-name')).toHaveText(loose(/お店のシャツ/))
  await expect(page.getByTestId('clothes-shells')).toHaveText(`貝がら +${CLOTHES_SHELLS + NEW_BONUS}`)
  expect((await kept()).clothes).toMatchObject({ n: 2, got: { funanori: { n: 1, first: today } } })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-clothes-done.png` })

  // 図かん: 作ったふくは、あたらしい順。まだのひみつは、名前を出さない（手がかりだけ）
  await press('book-open')
  await expect(book).toContainText(plain(`${CLOTHES_SECRETS.length} しゅるいのうち、1 しゅるい見つけたよ`))
  await expect(book.locator('button[data-secret]')).toHaveCount(CLOTHES_SECRETS.length)
  await expect(book.locator('button[data-secret][data-got]')).toHaveCount(1)
  await expect(book.locator('button[data-secret="niji"]')).toContainText('？？？')
  await expect(book.locator('button[data-secret="niji"]')).toContainText(plain(clothesById('niji')!.hint))
  const list = page.getByTestId('clothes-made-list').getByRole('listitem')
  await expect(list).toHaveCount(2)
  await expect(list.nth(0)).toContainText('いま、きているよ')
  await expect(list.nth(1)).not.toContainText('いま、きているよ')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-clothes-book.png` })
  // 前のふくを、もう一度きてもらう。いつものふくにも、もどせる
  await list.nth(1).getByRole('button').click()
  const big = page.getByRole('dialog', { name: 'うみのワンピース' })
  await expect(big.getByTestId('clothes-big')).toContainText(plain(whereOf('a')!.line))
  await big.getByTestId('clothes-wear').click()
  await expect(big.getByTestId('clothes-big')).toContainText('いま、きているよ')
  await worn(first.s, 'dressed from the book')
  await big.getByTestId('clothes-usual').click()
  await worn(null, 'back to her usual clothes')
  await big.getByTestId('clothes-wear').click()
  await worn(first.s, 'and in the made ones again')
  await big.getByRole('button', { name: '閉じる' }).click()
  await expect(page.getByTestId('clothes-big')).toHaveCount(0, { timeout: 20_000 })
  await expect(list.nth(1)).toContainText('いま、きているよ')
  await page.getByRole('dialog', { name: 'ふくの図かん' }).getByRole('button', { name: '閉じる' }).click()
  await expect(book).toHaveCount(0, { timeout: 20_000 })

  // おわると、答えたところ（お店）へ、本当に歩いていく。ふくは、そのまま
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  expect((await now()).on).toBe(false)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__lara.debugState().area), { timeout: 60_000, message: 'LaRa goes into the shop in her new clothes' }).toBe('inside')
  await worn(first.s, 'still wearing them')
  // きていないほうは、ロープに
  await expect.poll(async () => (await now()).hung).toEqual([sailor])

  // かきかけは、おわっても、つぎに始めたときに、つづきから。夜、寝ている LaRa は、起こさない
  await page.getByRole('button', { name: 'おようふくづくり', exact: true }).press('Enter')
  await step('cut')
  await press('cut-apron'); await press('next')
  await step('draw')
  await settled()
  await press('tool-line')
  await draw([-0.3, 0], [0.3, 0])
  await ops(1)
  await panel.getByRole('button', { name: 'おわる' }).click()
  await expect(panel).toHaveCount(0)
  await area('inside')
  await time(2, 'sleep')
  await page.getByRole('button', { name: 'おようふくづくり', exact: true }).press('Enter')
  await step('draw')
  await ops(1)
  const late = await page.evaluate(() => new Date().getHours() >= 12)
  await press('done')
  await step('go')
  await expect(panel).toContainText(plain('いまは、ねているよ。おきたら、きるね'))
  // 記録は、もうすんでいる。答えないで、ほかの画面へ行っても のこる
  await page.evaluate(() => { location.hash = '#/settings' })
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible({ timeout: 20_000 })
  const last = (await kept()).clothes, apron = last.list![2]
  expect(last.list!.map((x) => [clothesDecode(x.s)!.cut, x.w ?? null])).toEqual([[1, 'a'], [0, 'c'], [2, null]])
  // 夜おそくに作ったふくは、つぎの日に
  expect(last.wear).toMatchObject({ id: apron.id, day: late ? iso(daysAgo(-1)) : today })

  // 開きなおしても、ロープには、作ったふく。寝ているときに答えると、ねごと
  await page.reload()
  await page.goto('#/')
  await ready()
  await expect.poll(async () => { const c = await now(); return [...c.hung, c.made].filter((s) => s && last.list!.some((x) => x.s === s)).length }, { timeout: 20_000 }).toBeGreaterThanOrEqual(2)
  await time(2, 'sleep')
  await page.getByRole('button', { name: 'おようふくづくり', exact: true }).press('Enter')
  await step('cut')
  await press('cut-overall'); await press('next')
  await step('draw')
  await press('surprise')
  await press('done')
  await press('where-hirune')
  await expect(card).toContainText(CLOTHES_ASLEEP.line)
  await expect(page.getByTestId('clothes-name')).toHaveText(loose(/おひるねのつなぎ/))
  expect(clothesDecode((await kept()).clothes.list!.at(-1)!.s)).toMatchObject({ cut: 3, color: startWith(3).color, print: startWith(3).print })
  await page.waitForTimeout(1500)
  expect(await now()).toMatchObject({ here: false, putting: false })
  expect(errors).toEqual([])
})

/** 遊びのパネルの中身が、右や左へはみ出していないか（幅 360 のスマホで、大きいボタンが少しだけ出ていた） */
test('plays: nothing sticks out of a play\'s panel at the usual phone widths', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'スマホの幅だけ')
  test.setTimeout(150_000)
  type W = { __lara: { debugState(): { figure: boolean }; debugSetHour(h: number): void; debugGoto(a: string): void } }
  await stubSupabase(page)
  await page.goto('./')
  await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, undefined, { timeout: 60_000 })
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('window') })
  const bad: string[] = []
  const look = async (name: string) => {
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 800 })
      const out = () => page.evaluate(() => {
        const p = document.querySelector<HTMLElement>('[data-testid$="-panel"]')
        if (!p) return ['パネルが無い']
        const b = p.getBoundingClientRect()
        return [...p.querySelectorAll('button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < b.left + 8 || r.right > b.right - 8) }).map((e) => e.textContent ?? '')
      })
      await expect.poll(out, { timeout: 3_000 }).toEqual([]).catch(async () => bad.push(`${name} ${width}: ${(await out()).join('、')}`))
    }
  }
  for (const name of ['おかしづくり', 'すなのお城づくり', '貝がらの音あそび', 'たこあげ', 'ころころコース', '星つなぎ', 'お絵かきラテ', 'おようふくづくり']) {
    await page.getByRole('button', { name, exact: true }).dispatchEvent('click')
    await expect(page.locator('[data-testid$="-panel"]')).toBeVisible({ timeout: 15_000 })
    await look(name)
    if (name === 'お絵かきラテ') { await page.getByTestId('latte-drink-milk').click(); await expect(page.getByTestId('latte-done')).toBeVisible({ timeout: 15_000 }); await look('ラテをかく') }
    if (name === 'おようふくづくり') {
      await page.getByTestId('clothes-cut-overall').click(); await expect(page.getByTestId('clothes-next')).toBeVisible(); await look('ぬのをえらぶ')
      await page.getByTestId('clothes-next').click(); await expect(page.getByTestId('clothes-done')).toBeVisible(); await look('ふくにかく')
      await page.getByTestId('clothes-tool-stamp').click(); await look('ワッペン')
      await page.getByTestId('clothes-done').click(); await expect(page.getByTestId('clothes-where-umi')).toBeVisible(); await look('どこに、きていく')
      await page.getByTestId('clothes-where-party').click(); await expect(page.getByTestId('clothes-again')).toBeVisible(); await look('できあがり')
    }
    await page.getByRole('button', { name: 'おわる', exact: true }).click()
    await expect(page.locator('[data-testid$="-panel"]')).toHaveCount(0)
  }
  expect(bad).toEqual([])
})

test('kites: tapping the stand on the beach starts it — pick shape, colour, print and tail, pull the kite up with a finger, meet things in the sky, see the whole island from up there, a secret kite goes in the book, and what you flew stays floating over the island', async ({ page }, info) => {
  test.setTimeout(280_000)
  type F = { on: boolean; go: number; climb: number; top: number; u: number; v: number; finger: boolean; stops: { id: string; met: boolean }[] }
  type K = { on: boolean; stage: string; here: boolean; still: boolean; flying: number; kite: Record<string, string> | null; flight: F }
  type W = { __lara: { debugState(): { figure: boolean; area: string }; debugKites(): K; kiteScreenPos(i?: number, float?: boolean): { x: number; y: number; z: number } | null; resident: { position: { set(x: number, y: number, z: number): void } }; debugSetHour(h: number | null): void; debugGoto(a: string | null): void; debugArea(a: 'inside' | 'outside'): void; debugOutGoto(a: string, stay?: number): void } }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page, { freshKites: true })
  await page.goto('#/')
  const today = iso(daysAgo(0))
  const ready = async () => {
    await page.waitForFunction(() => (window as unknown as Partial<W>).__lara?.debugState().figure, null, { timeout: 20_000 })
    await page.evaluate(() => { const l = (window as unknown as W).__lara; l.debugSetHour(14); l.debugGoto('mailbox') })
  }
  await ready()
  const stand = () => page.evaluate(() => (window as unknown as W).__lara.debugKites()), air = async () => (await stand()).flight
  type Kept = { kites: { day?: string; n?: number; list?: { id: string; day: string; k: string }[]; got?: Record<string, { n: number; first: string }>; met?: Record<string, { n: number; first: string }> }; shells: number }
  const kept = () => page.evaluate(() => ({ kites: JSON.parse(localStorage.getItem('lara.kites') ?? '{}'), shells: (JSON.parse(localStorage.getItem('lara.shells') ?? '{}') as { n?: number }).n ?? 0 })) as Promise<Kept>
  const panel = page.getByTestId('kites-panel'), done = page.getByTestId('kites-done')
  const press = (id: string) => page.getByTestId(`kites-${id}`).click()
  const build = async (k: Kite) => { for (const key of ['shape', 'color', 'print', 'tail'] as const) { await press(`tab-${key}`); await press(`${key}-${k[key]}`) } await expect(panel).toHaveAttribute('data-kite', [k.shape, k.color, k.print, k.tail].join('/')) }
  const flown = () => expect.poll(async () => (await air()).go, { timeout: 40_000 }).toBe(1)
  const step = (s: string) => expect(panel).toHaveAttribute('data-step', s, { timeout: 60_000 })

  // 浜べへ散歩に出た LaRa のそばで、台をタップすると、始まる
  await expect.poll(() => page.evaluate(() => { const l = (window as unknown as W).__lara; if (l.debugState().area === 'inside') l.debugArea('outside'); return l.debugState().area }), { timeout: 30_000 }).toBe('outside')
  await page.evaluate(() => { const l = (window as unknown as W).__lara; l.resident.position.set(19.4, 0, 9.2); l.debugOutGoto('kite', 60) })
  await tapHot(page, 'kites', 'the kite stand comes into view')
  await step('make')
  await expect(panel).toContainText(plain('どんなたこにする〜？'))
  // もう知っているので、さそいは出さない。ほかのボタンは、遊んでいる間は出さない
  expect(await page.evaluate(() => localStorage.getItem('lara.home.kitesHint'))).toBe('1')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  await expect.poll(async () => { const s = await stand(); return s.still && s.here }, { timeout: 40_000 }).toBe(true)
  expect((await stand()).flying).toBe(0)

  // おまかせは、いまとちがうたこ。えらぶたびに、台のたこも変わる
  const first = await panel.getAttribute('data-kite')
  await press('surprise')
  await expect(panel).not.toHaveAttribute('data-kite', first!)
  const rice = kiteById('onigiri')!
  await build(rice.art)
  expect((await stand()).kite).toEqual(rice.art)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-kites-make.png` })

  // あげる！ 記録は、あげたときにすむ（ひみつのたこは、貝がらも多い）
  await expect.poll(async () => (await kept()).shells, { timeout: 20_000 }).toBeGreaterThan(0)   // 今日の記録の貝がらが届いてから、数える
  const shells = (await kept()).shells
  await press('fly')
  await step('fly')
  const up = await kept()
  expect(up.kites).toMatchObject({ day: today, n: 1, got: { onigiri: { n: 1, first: today } } })
  expect(up.kites.list!.map(({ day, k }) => [day, k])).toEqual([[today, kiteCode(rice.art)]])
  expect(up.shells).toBe(shells + KITE_SHELLS + NEW_BONUS)
  await flown()
  // 指でなぞると、たこがついてくる。上へ引っぱっている間は、どんどん上がる。はなしても、おちない
  const at = () => page.evaluate(() => (window as unknown as W).__lara.kiteScreenPos()!), size = page.viewportSize()!
  const from = await at(), low = (await air()).climb
  const to = { x: Math.round(from.x + (from.x > size.width / 2 ? -90 : 90)), y: 150 }
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 6 })
  await expect.poll(async () => { const p = await at(); return Math.hypot(p.x - to.x, p.y - to.y) }, { timeout: 20_000, message: 'the kite comes to your finger' }).toBeLessThan(40)
  await expect.poll(async () => (await air()).climb, { timeout: 30_000 }).toBeGreaterThan(low + 0.12)
  await page.mouse.up()
  const held = (await air()).climb
  await page.waitForTimeout(900)
  expect((await air()).climb).toBeGreaterThan(held - 0.02)
  await page.screenshot({ path: `screenshots/${info.project.name}-kites-fly.png` })
  // 「もっと上へ」でも、つぎのものまで飛ぶ。会うたびに、絵が入って、貝がらがふえて、記録される
  const things = (await air()).stops.map((s) => s.id)
  expect(new Set(things).size).toBe(KITE_STOPS)
  for (let i = 0; i < KITE_STOPS && (await panel.getAttribute('data-step')) === 'fly'; i++) {
    const met = (await air()).stops.filter((s) => s.met).length
    if (met >= KITE_STOPS) break
    await press('up')
    await expect.poll(async () => (await air()).stops.filter((s) => s.met).length, { timeout: 40_000 }).toBeGreaterThan(met)
  }
  // ぜんぶに会うと、島ぜんたいが見えるところまで上がって、できあがり
  await step('done')
  await expect(done).toHaveAttribute('data-secret', 'onigiri')
  await expect(done).toContainText('ひみつのたこ、見つけた！')
  await expect(page.getByTestId('kites-done-name')).toHaveText(loose(new RegExp(rice.name)))
  await expect(done).toContainText(plain(rice.line))
  await expect(done.locator('li[data-met][data-new]')).toHaveCount(KITE_STOPS)
  await expect(page.getByTestId('kites-shells')).toHaveText(`貝がら +${KITE_SHELLS + NEW_BONUS + MEET_SHELLS * KITE_STOPS}`)
  const after = await kept()
  expect(Object.keys(after.kites.met!).sort()).toEqual([...things].sort())
  expect(after.shells).toBe(shells + KITE_SHELLS + NEW_BONUS + MEET_SHELLS * KITE_STOPS)
  // そのとき、たこは、パネルや見出しにかくれずに見えている
  const seen = await at(), card = (await panel.boundingBox())!
  expect(seen.y).toBeGreaterThan(60); expect(seen.y).toBeLessThan(card.y)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `screenshots/${info.project.name}-kites-done.png` })

  // もうひとつ: 夜、LaRa が寝ていても、起こさないで、あげられる。「ここまで」で、いつでもおりられる
  await press('again')
  await step('make')
  await expect.poll(async () => (await stand()).flying).toBe(1)   // さっきのたこは、もう島の空に
  const plainOne = { shape: 'hishi', color: 'ki', print: 'shima', tail: 'ribon' } as const
  await build(plainOne)
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(2))
  await press('fly')
  await step('fly')
  await press('enough')
  await step('done')
  await expect(done).toContainText(plain(KITES_ASLEEP.line))
  await expect(done).toContainText('空まで、とどいたよ！')
  await expect(done.locator('li[data-met]')).toHaveCount(0)
  await expect(page.getByTestId('kites-shells')).toHaveText(`貝がら +${KITE_SHELLS}`)
  await page.evaluate(() => (window as unknown as W).__lara.debugSetHour(14))

  // 図かん: まだのものは、名前を出さない（作り方・会えるときの手がかりだけ）
  await press('book-open')
  const book = page.getByTestId('kites-book'), made = page.getByTestId('kites-made').getByRole('listitem')
  await expect(book).toContainText(plain(`ひみつのたこ ${KITES.length} しゅるいのうち、1 しゅるい見つけたよ`))
  await expect(book).toContainText(plain(`${KITE_MEETS.length} しゅるいのうち、${KITE_STOPS} しゅるい会ったよ`))
  await expect(book.locator('button[data-secret]')).toHaveCount(KITES.length)
  await expect(book.locator('button[data-secret][data-got]')).toHaveCount(1)
  await expect(book.locator('button[data-meet][data-got]')).toHaveCount(KITE_STOPS)
  await expect(book.locator('button[data-secret="kujira"]')).toContainText('？？？')
  await expect(book.locator('button[data-secret="kujira"]')).toContainText(plain(kiteById('kujira')!.clue))
  await expect(made).toHaveCount(2)
  await expect(made.nth(0)).toContainText(plain(kiteName(kiteCode(plainOne))))
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-kites-book.png` })
  await book.locator('button[data-secret="kujira"]').click()
  await expect(page.getByTestId('kites-detail')).toContainText('まだ、見つけていないよ。')
  await page.getByRole('dialog', { name: '？？？' }).getByRole('button', { name: '閉じる' }).click()
  await expect(page.getByTestId('kites-detail')).toHaveCount(0, { timeout: 20_000 })
  await page.getByRole('dialog', { name: 'たこ図かん' }).getByRole('button', { name: '閉じる' }).click()
  await expect(book).toHaveCount(0, { timeout: 20_000 })

  // 記録は、「もう 1 回」を押したときにすむ。とんでいる間に、ほかの画面へ行っても のこる
  const n = await page.getByTestId('kites-refly').evaluate((x) => {
    (x as HTMLButtonElement).click()
    const v = JSON.parse(localStorage.getItem('lara.kites') ?? '{}') as { n?: number }
    location.hash = '#/settings'
    return v.n
  })
  expect(n).toBe(3)
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible({ timeout: 20_000 })

  // 開きなおしても、あげたたこは、島の空に（同じたこを 2 回あげても、1 つ）。「ぜんたい」で見わたすと、画面の中に見える
  await page.reload()
  await page.goto('#/')
  await ready()
  await expect.poll(async () => (await stand()).flying, { timeout: 20_000 }).toBe(2)
  await page.getByRole('button', { name: 'ぜんたい' }).click()
  await expect.poll(() => page.evaluate(() => [0, 1].every((i) => { const p = (window as unknown as W).__lara.kiteScreenPos(i, true); return !!p && p.z < 1 && p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight })), { timeout: 20_000 }).toBe(true)
  // またはじめると、この前のたこから
  await page.getByRole('button', { name: 'たこあげ', exact: true }).press('Enter')
  await expect(panel).toHaveAttribute('data-kite', Object.values(plainOne).join('/'))
  await expect(page.getByTestId('kites-fly')).toBeFocused()
  await panel.getByRole('button', { name: 'おわる' }).press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  expect((await stand()).on).toBe(false)
  expect(errors).toEqual([])
})

test('home: the bottom has only things to do — no 話す or そと button, because you tap LaRa and the ground', async ({ page }, info) => {
  test.setTimeout(120_000)
  await stubSupabase(page)
  await page.goto('#/')
  const fish = page.getByRole('button', { name: 'つりをする' }), rec = page.getByRole('button', { name: '今日を記録' })
  await expect(fish).toBeVisible({ timeout: 20_000 })
  // LaRa はお店の中に（見ている間に自分で外へ出ると、「そと」のかわりに「お店にもどる」になる）
  await page.waitForFunction(() => (window as unknown as { __lara?: { debugState(): { figure: boolean } } }).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as { __lara: { debugSetHour(h: number | null): void; debugGoto(a: string | null): void } }).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  await expect(rec).toBeVisible()
  await expect(page.getByText('小物をタップすると')).toHaveCount(0)
  const a = (await fish.boundingBox())!, r = (await rec.boundingBox())!
  expect(r.x).toBeGreaterThan(a.x + a.width)   // 別々のボタンで、つりが左・記録が右
  expect(Math.abs(r.y - a.y), 'one row').toBeLessThan(2)
  // 「話す」「そと」は、見せない（キーボードと読み上げのためにだけ残す）。キーボードで選ぶと見える。
  // 遊びがふえると長くなるので、画面には 1 回ずつだけ聞く（3D を描いている間は、1 回聞くのにも時間がかかる）
  const PLAYS = ['ガチャ', 'はたけ', '見はらし台', '小島のたからさがし', 'かくれんぼ', 'おかしづくり', 'すなのお城づくり', '星つなぎ', '貝がらの音あそび', 'たこあげ', 'ころころコース', 'お絵かきラテ', 'おようふくづくり']
  const widths = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('button')].map((b) => [b.getAttribute('aria-label') ?? b.textContent?.trim(), b.getBoundingClientRect().width])))
  for (const name of ['LaRa と話す', 'そと（お店の外へ）', ...PLAYS]) expect(widths[name], `${name} is not shown`).toBeLessThanOrEqual(1)
  await expect(page.getByRole('button', { name: 'お店にもどる' })).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-home-bottom.png` })
  await fish.focus()
  // ひとつ前へもどるたびに、あたらしい遊びから順に → お店の外へ、と見える（どれも、ふだんは絵をタップする）
  for (const name of [...PLAYS].reverse().concat('そと（お店の外へ）')) {
    await page.keyboard.press('Shift+Tab')
    await expect.poll(() => page.evaluate(() => { const b = document.activeElement!; return [b.getAttribute('aria-label') ?? b.textContent?.trim(), b.getBoundingClientRect().height >= 44] })).toEqual([name, true])
  }
})

test('home hints: LaRa tells you once that you can tap her to talk, and tap outside to go for a walk — not both at once', async ({ page }) => {
  test.setTimeout(180_000)
  await stubSupabase(page, { freshTaps: true })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await page.evaluate(() => { const l = (window as unknown as TalkW).__lara; l.debugSetHour(14); l.debugGoto('counter') })
  const { VOICE_LINES } = await import('../src/features/home/shop3d/voiceLines')
  const said = page.getByRole('status', { name: 'LaRa のひとこと' }).last(), any = (key: string) => new RegExp(VOICE_LINES[key].flat().join('|'))
  const kept = (key: string) => page.evaluate((k) => localStorage.getItem(k), key)
  await expect(said).toHaveText(any('talk.hint'), { timeout: 60_000 })
  expect(await kept('lara.home.talkHint')).toBe('1')
  expect(await kept('lara.home.outHint')).toBeNull()
  // 続けては教えない: 次の案内まで、間をあける。教えた数は、その日の分として数える（features/home/talkPace.ts）
  const lessons = async () => (JSON.parse((await kept('lara.lessons')) ?? '{}') as { n?: number }).n
  expect(await lessons()).toBe(1)
  const from = Date.now()
  await expect(said).toHaveText(any('out.hint'), { timeout: 100_000 })
  expect(Date.now() - from, 'a pause between the two').toBeGreaterThan(30_000)
  expect(await kept('lara.home.outHint')).toBe('1')
  expect(await lessons()).toBe(2)
})

// ---- 段階 0: すぐ効く改善（言葉・押しやすさ・LaRa の反応・手紙） ----

test('step0: the screens talk without developer words, and the record tab is called きろく', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/inbox')
  await expect(page.getByRole('heading', { name: 'トレイ', level: 1 })).toBeVisible()
  await expect(page.getByText(loose(/Claude|Opus|Sonnet|Routine|API 料金/))).toHaveCount(0)
  await page.goto('#/add')
  await expect(page.getByText(/Claude|Opus|Routine/)).toHaveCount(0)
  const nav = page.getByRole('navigation', { name: 'メイン' })
  await nav.getByRole('link', { name: 'きろく' }).filter({ visible: true }).first().click()
  await expect(page).toHaveURL(/#\/menu$/)
  await expect(page.getByRole('heading', { name: 'きろく', level: 1 })).toBeVisible()
})

test('step0: sold counts are on for a new day, the ＋/− are big enough, and LaRa says thanks back home', async ({ page }) => {
  await stubSupabase(page)
  await page.addInitScript(() => localStorage.setItem('lara.settings', JSON.stringify({ home3d: false })))
  // 記録のない日: 売れた数は最初からオン
  await page.goto(`#/menu/${iso(daysAgo(5))}`)
  await expect(page.getByRole('checkbox', { name: /売れた数も記録する/ })).toBeChecked()
  await page.getByRole('button', { name: 'エッグサラダ' }).click()
  const plus = page.getByRole('button', { name: '増やす' }).first()
  const box = (await plus.boundingBox())!
  expect(box.height).toBeGreaterThanOrEqual(44)
  // 保存して戻ると LaRa がお礼を言う（テスト用の DB は新しい日を覚えないので、記録のある今日を更新する）
  await page.goto(`#/menu/${iso(daysAgo(0))}`)
  await page.getByRole('button', { name: '増やす' }).first().click()
  await page.getByRole('button', { name: '記録する' }).click()
  await expect(page).toHaveURL(/#\/menu\?m=/)
  await page.goto('#/')
  await expect(page.getByText(loose(/記録ありがとう|しっかり覚えた|えらいえらい/))).toBeVisible()
})

test('step0: LaRa writes a letter at the start of the week, and it can be read again', async ({ page }, info) => {
  await stubSupabase(page)
  await page.addInitScript(() => localStorage.setItem('lara.settings', JSON.stringify({ home3d: false })))
  await page.goto('#/')
  const chip = page.getByRole('button', { name: 'LaRa のアルバム（新しい手紙）' })
  await expect(chip).toBeVisible()
  await chip.click()
  const sheet = page.getByRole('dialog', { name: 'LaRa のアルバム' })
  await expect(sheet.getByText('LaRa より')).toBeVisible()
  await expect(sheet.getByText(loose(/先週（\d+\/\d+〜\d+\/\d+）/))).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-letter.png` })
  await page.keyboard.press('Escape')
  // 読んだら赤い点は消える。開き直しても同じ手紙（書き直さない）
  await expect(page.getByRole('button', { name: 'LaRa のアルバム', exact: true })).toBeVisible()
  const first = await page.evaluate(() => localStorage.getItem('lara.letters'))
  await page.reload()
  await expect(page.getByRole('button', { name: 'LaRa のアルバム', exact: true })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('lara.letters'))).toBe(first)
})

// ---- 段階 1: 予定の連携・価格と売上・しぼりこみ・設定の整理・はじめての案内 ----

test('stage1: 📅 opens today\'s and tomorrow\'s schedule and ToDo, tucked away until tapped', async ({ page }, info) => {
  const todayIso = iso(daysAgo(0))
  await stubSupabase(page, { agenda: (date) => date === todayIso
    ? { ...emptyAgenda(date), events: [{ title: '仕入れ（パン）', all_day: false, start: '09:30', end: '10:00', location: '市場', calendar: 'Googleカレンダー' }], tasks: [{ title: '見積もり送る', due_date: date, due_time: null, overdue: false, starred: true, list: 'マイタスク' }] }
    : { ...emptyAgenda(date), events: [{ title: '貸切', all_day: true, start: null, end: null, location: null, calendar: 'Googleカレンダー' }] } })
  await page.addInitScript(() => localStorage.setItem('lara.settings', JSON.stringify({ home3d: false })))
  await page.goto('#/')
  const chip = page.getByRole('button', { name: /今日の予定と ToDo（2 件）/ })
  await expect(chip).toBeVisible()
  await chip.click()
  const sheet = page.getByRole('dialog', { name: '予定と ToDo' })
  await expect(sheet.getByText('仕入れ（パン）')).toBeVisible()
  await expect(sheet.getByText('9:30')).toBeVisible()
  await expect(sheet.getByText('⭐ 見積もり送る')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-agenda-sheet.png` })
  await sheet.getByRole('tab', { name: '明日' }).click()
  await expect(sheet.getByText('貸切')).toBeVisible()
  await expect(sheet.getByRole('button', { name: /Planner で開く/ })).toBeVisible()
})

test('stage1: a menu dish has a price, and analysis shows sales, weekdays and tomorrow\'s prep', async ({ page }, info) => {
  await stubSupabase(page)
  const patches: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/recipes')) patches.push(r.postDataJSON()) })
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000002/edit')
  const price = page.getByLabel('価格（税込・円）')
  await price.fill('６５０円')
  await expect(price).toHaveValue('')
  await price.fill('650')
  await page.getByRole('button', { name: '保存する' }).click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0]).toMatchObject({ price: 650 })
  // 保存すると、そのレシピのページへ移る。移り終わるのを待ってから次へ（遅い環境で、あとの移動を追い越して戻されないように）
  await expect(page).toHaveURL(/#\/recipes\/[0-9a-f-]+$/)
  // 「お手本」では価格の欄は出ない
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000003/edit')
  await expect(page.getByLabel('価格（税込・円）')).toHaveCount(0)

  await page.goto('#/menu/stats')
  await page.getByRole('tab', { name: '4週間' }).click()
  await expect(page.getByText(/^¥[\d,]+$/).first()).toBeVisible()
  await expect(page.getByText('価格が入っていない品:')).toBeVisible()
  await expect(page.getByText('曜日ごとの売れ方')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-stats-sales.png`, fullPage: true })
})

test('stage1: list filters live in one しぼりこみ sheet with a badge', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/clips')
  await expect(page.getByRole('combobox', { name: '並び順' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'しぼりこみ', exact: true })).toBeVisible()
  await inFilters(page, (sheet) => sheet.getByRole('button', { name: 'お気に入り' }).click())
  await expect(page.getByRole('button', { name: 'しぼりこみ（1 件）' })).toBeVisible()
  await expect(page.getByText('クロックムッシュ ¥980')).toBeVisible()
  await expect(page.getByText('ヴィーニョ・ヴェルデ 2024')).toHaveCount(0)
  await inFilters(page, (sheet) => sheet.getByRole('button', { name: '元に戻す' }).click())
  await expect(page.getByText('ヴィーニョ・ヴェルデ 2024')).toBeVisible()
})

test('theme3: ＋ asks what to add (ネタ・お店・今日を記録), and the other ways sit below', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/add')
  await expect(page.getByRole('heading', { name: '足す' })).toBeVisible()
  const neta = page.getByRole('region', { name: 'ネタ' })
  await expect(neta.getByRole('button', { name: /^撮る/ })).toBeVisible()
  await expect(neta.getByRole('button', { name: /^書く/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^お店/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^今日を記録/ })).toBeVisible()
  const others = page.getByRole('region', { name: 'ほかの方法' })
  for (const n of ['写真から選ぶ', 'クリップボードから', 'レシピを作る']) await expect(others.getByRole('button', { name: new RegExp(n) })).toBeVisible()
  await expect(page.getByRole('button', { name: /ひらめき/ })).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-add.png`, fullPage: true })
  // お店 → お店の追加の画面がすぐ開く。今日を記録 → 今日の記録
  await page.getByRole('button', { name: /^お店/ }).click()
  await expect(page.getByRole('dialog', { name: '気に入ったお店を追加' })).toBeVisible()
  await page.getByRole('button', { name: 'やめる' }).click()
  await expect(page).toHaveURL(/#\/places$/)
  await page.goto('#/add')
  await page.getByRole('button', { name: /^今日を記録/ }).click()
  await expect(page).toHaveURL(new RegExp(`#/menu/${iso(daysAgo(0))}$`))
})

test('theme3: closing the tray sheet after editing keeps the edit as あとで, and the tray words are LaRa\'s', async ({ page }) => {
  await stubSupabase(page)
  const patches: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/clips')) patches.push(r.postDataJSON()) })
  await page.goto('#/inbox')
  await expect(page.getByText(loose(/順番待ち|処理中|再試行|取消/))).toHaveCount(0)
  await page.getByText('ピスタチオラテ ¥720').click()
  const dialog = page.getByRole('dialog', { name: /これでいい/ })
  await dialog.getByLabel('名前').fill('ピスタチオラテ ¥720（直した）')
  await dialog.getByRole('button', { name: '閉じる' }).click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0]).toMatchObject({ title: 'ピスタチオラテ ¥720（直した）' })
  expect(patches[0]).not.toHaveProperty('needs_review')
})

test('settings: grouped rows like iPhone, sub-pages for each, profile on top, and logout asks first', async ({ page }, info) => {
  await stubSupabase(page)
  const patches: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/shop_members')) patches.push(r.postDataJSON()) })
  await page.goto('#/settings')
  for (const g of ['LaRa', 'ネタ帳・レシピ', 'データ', 'ヘルプ']) await expect(page.getByRole('heading', { name: g, exact: true })).toBeVisible()
  // 今の値が右に出る
  await expect(page.getByRole('link', { name: /LaRa の服/ })).toContainText('おまかせ')
  await expect(page.getByRole('link', { name: /ジャンル/ })).toContainText('4 個')
  await expect(page.getByRole('link', { name: /LaRa の友達/ })).toContainText('LuRu: ときどき')
  // 一番上は自分（呼び名・お店）
  const profile = page.getByRole('link', { name: 'プロフィール' })
  await expect(profile).toContainText('侑磨')
  await expect(profile).toContainText('🏠 LaRa ・ オーナー')
  await page.screenshot({ path: `screenshots/${info.project.name}-settings-groups.png`, fullPage: true })
  // PC でも広がりすぎない
  expect((await profile.boundingBox())!.width).toBeLessThanOrEqual(640)

  await profile.click()
  await expect(page.getByText('彩加')).toBeVisible()
  const name = page.getByLabel('自分の呼び名')
  await expect(name).toHaveValue('侑磨')
  await name.fill('ゆうま')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0]).toEqual({ display_name: 'ゆうま' })
  await page.getByRole('button', { name: '戻る' }).first().click()
  await expect(page).toHaveURL(/#\/settings$/)

  // 服: 選ぶと保存されて、トップの値も変わる
  await page.getByRole('link', { name: /LaRa の服/ }).click()
  await page.getByRole('radio', { name: /ガラスのくつ/ }).click()
  await expect(page.getByRole('radio', { name: /ガラスのくつ/ })).toHaveAttribute('aria-checked', 'true')
  await page.screenshot({ path: `screenshots/${info.project.name}-settings-outfit.png`, fullPage: true })
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lara.settings') ?? '{}').outfit)).toBe('glass')
  await page.getByRole('button', { name: '戻る' }).first().click()
  await expect(page.getByRole('link', { name: /LaRa の服/ })).toContainText('ガラスのくつ')

  // ジャンル・ホーム画面に追加
  await page.getByRole('link', { name: /ジャンル/ }).click()
  await expect(page.getByRole('button', { name: 'ジャンルを追加' })).toBeVisible()
  await page.goto('#/settings')
  await page.getByRole('link', { name: /ホーム画面に追加するには/ }).click()
  await expect(page.getByText('📱 iPhone')).toBeVisible()

  // ログアウトは確認が出る（やめるで戻る）
  await page.goto('#/settings')
  await page.getByRole('button', { name: 'ログアウト' }).click()
  const ask = page.getByRole('alertdialog', { name: 'ログアウトしますか？' })
  await expect(ask).toBeVisible()
  await ask.getByRole('button', { name: 'やめる' }).click()
  await expect(ask).toBeHidden()
  await expect(page).toHaveURL(/#\/settings$/)

  // 案内をもう一度
  await page.evaluate(() => sessionStorage.setItem('lara.smoke.keepOnboarding', '1'))
  await page.getByRole('button', { name: /LaRa の案内をもう一度見る/ }).click()
  const guide = page.getByRole('dialog', { name: 'LaRa の使い方' })
  await expect(guide.getByText('はじめまして、LaRa だよ')).toBeVisible()
  for (let i = 0; i < 3; i++) await guide.getByRole('button', { name: 'つぎへ' }).click()
  await expect(guide.getByText('「きろく」で今日を記録')).toBeVisible()
  await guide.getByRole('button', { name: 'はじめる' }).click()
  await expect(guide).toBeHidden()
  await page.reload()
  await expect(page.getByRole('dialog', { name: 'LaRa の使い方' })).toHaveCount(0)
})

test('ask: every 話す opens the same LaRa talk as the home, and くわしく探す goes to the ask page', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/clips')
  const button = info.project.name === 'phone' ? page.getByRole('button', { name: 'LaRa と話す' }).last() : page.getByRole('navigation', { name: 'メイン' }).first().getByRole('button', { name: '話す' })
  await button.click()
  const sheet = page.getByRole('dialog', { name: 'LaRa と話す' })
  await expect(sheet.getByRole('status', { name: 'LaRa の返事' })).toBeVisible()
  await sheet.getByRole('button', { name: '今日の予定は？' }).click()
  await expect(sheet.getByRole('status', { name: 'LaRa の返事' })).toContainText(loose(/予定/))
  await expect(page).toHaveURL(/#\/clips$/)
  await page.screenshot({ path: `screenshots/${info.project.name}-ask-sheet.png` })
  await sheet.getByRole('link', { name: /くわしく探す/ }).click()
  await expect(page).toHaveURL(/#\/ask/)
  await expect(page.getByRole('dialog', { name: 'LaRa と話す' })).toHaveCount(0)
  // 分析には「今すぐ分析してもらう」は無い（週 1 の自動のふりかえりだけ）
  await page.goto('#/menu/stats')
  await expect(page.getByRole('heading', { name: '分析' })).toBeVisible()
  await expect(page.getByRole('button', { name: /今すぐ分析/ })).toHaveCount(0)
})

// ---- 段階 3（お店側）: LaRa のアルバム（服の図鑑・語録・たからもの） ----

test('stage3: pick today\'s treasure on the home, and the album shows treasures, outfits and sayings', async ({ page }, info) => {
  await stubSupabase(page, { shopPlay: alone() })
  // 最初の 1 回だけアルバムを空に（スタブが「拾ったこと」にしているのを消す。開き直したときは残す）
  await page.addInitScript(() => { if (!sessionStorage.getItem('lara.smoke.keepTreasure')) { sessionStorage.setItem('lara.smoke.keepTreasure', '1'); localStorage.removeItem('lara.album') } localStorage.setItem('lara.settings', JSON.stringify({ home3d: false, outfit: 'moon' })) })
  await page.goto('#/')
  const spot = page.getByRole('button', { name: '何か落ちてる' })
  await expect(spot).toBeVisible()
  await spot.click()
  await expect(page.getByText('を拾った！アルバムに入れたよ')).toBeVisible()
  await expect(spot).toHaveCount(0)
  // 1 日 1 つ: 開き直しても、もう落ちていない
  await page.reload()
  await expect(page.getByRole('button', { name: '何か落ちてる' })).toHaveCount(0)

  await page.getByRole('button', { name: /^LaRa のアルバム/ }).click()
  const sheet = page.getByRole('dialog', { name: 'LaRa のアルバム' })
  await sheet.getByRole('tab', { name: /たから/ }).click()
  await expect(sheet.getByText(loose(/× 1/))).toBeVisible()
  await expect(sheet.getByText(loose(/1 \/ \d+ しゅるい/))).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-album-treasures.png` })
  // 島であつめたもの: つり・はたけ・ぼうえんきょう。そこまで行かなくても、図かんが見られる
  await page.evaluate(() => {
    localStorage.setItem('lara.farm', JSON.stringify({ beds: {}, got: { tomato: { n: 3, first: '2027-04-01' } }, odd: {} }))
    window.dispatchEvent(new Event('lara-farm'))
  })
  const books = sheet.getByTestId('island-books')
  await expect(books.getByRole('button')).toHaveCount(13)
  await expect(books.getByRole('button', { name: /ひみつのふく/ })).toContainText('テラスの前のロープで、作れるよ')
  await expect(books.getByRole('button', { name: /ひみつのラテ/ })).toContainText('お店のコーヒーのきかいで、かけるよ')
  await expect(books.getByRole('button', { name: /たこと、空のもの/ })).toContainText('東の浜べの、たこの台からあげられるよ')
  await expect(books.getByRole('button', { name: /ころころコース/ })).toContainText('浜べの、たて長の板からころがせるよ')
  await expect(books.getByRole('button', { name: /ひみつの歌/ })).toContainText('浜べの貝がらを、たたくと作れるよ')
  await expect(books.getByRole('button', { name: /ひみつの星座/ })).toContainText('テラスのおくの青いテントで、作れるよ')
  await expect(books.getByRole('button', { name: /ひみつのお城/ })).toContainText('浜べの赤いバケツで、作れるよ')
  await expect(books.getByRole('button', { name: /ひみつのおかし/ })).toContainText('お店のガラスのケースで、作れるよ')
  await expect(books.getByRole('button', { name: /かくれんぼ/ })).toContainText('お店の前の切りかぶで、できるよ')
  await expect(books.getByRole('button', { name: /島のたから/ })).toContainText('小島の砂に、うまっているよ')
  await expect(books.getByRole('button', { name: /やさい図かん/ })).toContainText('1 / 8')
  await expect(books.getByRole('button', { name: /ぼうえんきょう/ })).toContainText('おかの上から、のぞけるよ')
  await books.getByRole('button', { name: /やさい図かん/ }).click()
  await expect(page.getByTestId('farm-book')).toContainText('8 しゅるいのうち、1 しゅるい とれたよ')
  await page.getByRole('dialog', { name: 'やさい図かん' }).getByRole('button', { name: '閉じる' }).click()
  await expect(page.getByTestId('farm-book')).toHaveCount(0)
  await sheet.getByRole('tab', { name: /服/ }).click()
  await expect(sheet.getByText('三日月')).toBeVisible()
  await expect(sheet.getByText('？？？').first()).toBeVisible()
  await sheet.getByRole('tab', { name: /語録/ }).click()
  await expect(sheet.getByRole('listitem').first()).toBeVisible()
})

// ---- 段階 4（お店側）: 原価・粗利 ----

test('stage4: a recipe shows its cost and margin, and a missing price can be added right there', async ({ page }, info) => {
  await stubSupabase(page)
  const posts: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/ingredient_prices')) posts.push(r.postDataJSON()) })
  // エッグサラダ: 卵 2個（¥60）＋ マヨ（仕入れ値なし）
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000002')
  // 原価は「くわしく」の中。押したときだけ出る
  await expect(page.getByRole('heading', { name: '原価' })).toHaveCount(0)
  await page.getByRole('button', { name: /原価を見る/ }).click()
  await expect(page.getByRole('heading', { name: '原価' })).toBeVisible()
  await expect(page.getByText('¥60', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('わかった材料 1 / 2')).toBeVisible()
  await page.getByRole('button', { name: '仕入れ値を入れる' }).click()
  const sheet = page.getByRole('dialog', { name: '仕入れ値を入れる' })
  await expect(sheet.getByLabel('材料の名前')).toHaveValue('マヨ')
  await sheet.getByLabel('仕入れの量').fill('450')
  await sheet.getByLabel('単位').selectOption('g')
  await sheet.getByLabel('値段（円）').fill('350')
  await expect(sheet.getByText(loose(/1g あたり ¥0\.78/))).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-cost-sheet.png` })
  await sheet.getByRole('button', { name: '保存する' }).click()
  await expect.poll(() => posts.length).toBe(1)
  expect(posts[0]).toMatchObject({ name: 'マヨ', buy_amount: 450, buy_unit: 'g', buy_price: 350 })
  await expect(sheet).toBeHidden()

  // 価格のある BLT（試作2・¥980）は原価率と粗利も出る
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000005')
  await page.getByRole('button', { name: /原価を見る/ }).click()
  await expect(page.getByText('原価率')).toBeVisible()
  await expect(page.getByText('粗利')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-cost-card.png`, fullPage: true })

  // 設定の「材料と仕入れ値」に一覧
  await page.goto('#/settings')
  await expect(page.getByRole('link', { name: /材料の仕入れ値/ })).toContainText('3 品')
  await page.getByRole('link', { name: /材料の仕入れ値/ }).click()
  await expect(page.getByText('1g あたり ¥1.8')).toBeVisible()
  await page.getByLabel('材料を探す').fill('パン')
  await expect(page.getByText('1g あたり ¥1.8')).toHaveCount(0)
  await expect(page.getByText('食パン')).toBeVisible()
  await page.getByLabel('材料を探す').fill('')
  await expect(page.getByRole('button', { name: '＋ 材料を足す' })).toBeVisible()
})

test('stage4: the prep sheet totals ingredients for tomorrow, can be adjusted, checked off and copied', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await stubSupabase(page)
  await page.goto('#/menu')
  await page.getByRole('link', { name: /分析・仕込み/ }).click()
  await page.getByRole('button', { name: /仕込み表・買い物リスト/ }).click()
  const sheet = page.getByRole('dialog', { name: /の仕込み表$/ })
  // 品を足して数を決める（エッグサラダ: 卵 2個・マヨ 大さじ2）
  await sheet.getByLabel('品を足す').selectOption({ label: 'エッグサラダ' })
  await sheet.getByRole('button', { name: 'エッグサラダ を増やす' }).click()
  await sheet.getByRole('button', { name: 'エッグサラダ を増やす' }).click()
  await expect(sheet.getByLabel('エッグサラダ の数')).toHaveText('3')
  const egg = sheet.getByRole('listitem').filter({ hasText: '卵' })
  await expect(egg).toContainText('6個')
  await expect(sheet.getByRole('listitem').filter({ hasText: 'マヨ' })).toContainText('90ml')
  await egg.getByRole('checkbox').check()
  await page.screenshot({ path: `screenshots/${info.project.name}-prep-sheet.png` })
  await sheet.getByRole('button', { name: '文字にしてコピー' }).click()
  await expect(page.getByText('コピーしたよ', { exact: false })).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain('の仕込み】')
  expect(text).toContain('・エッグサラダ 3')
  expect(text).toContain('□ 卵 6個')
})

// ---- 段階 3（お店側）: 季節の飾りと改装 ----

test('stage3: the 3D shop has this month\'s decoration and grows decorations with what you have recorded', async ({ page }, info) => {
  type W = { __lara?: { debugState(): { figure: boolean; season: string | null; decor: number } } }
  await stubSupabase(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as W).__lara?.debugState().figure, null, { timeout: 20_000 })
  const st = await page.evaluate(() => (window as unknown as W).__lara!.debugState())
  const m = new Date().getMonth() + 1
  const want = m === 10 ? 'halloween' : m === 12 ? 'christmas' : m === 1 ? 'newyear' : m === 3 || m === 4 ? 'sakura' : m === 7 || m === 8 ? 'summer' : null
  expect(st.season).toBe(want)
  // テストのデータは記録 9・ネタ 5・レシピ 数品 → 累計 10 以上で 1 つ目（窓の上の電球）
  await expect.poll(async () => (await page.evaluate(() => (window as unknown as W).__lara!.debugState())).decor).toBeGreaterThanOrEqual(1)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `screenshots/${info.project.name}-home-season.png` })
})

test('settings: a member without a name is easy to spot, and the guide asks for your name', async ({ page }) => {
  await stubSupabase(page)
  const patches: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/shop_members')) patches.push(r.postDataJSON()) })
  // 自分の呼び名がまだ（彩加さんが登録したばかりのとき）
  const rows = [
    { shop_id: 's1000000-0000-4000-8000-000000000001', user_id: USER_ID, role: 'owner', display_name: '', created_at: ts(30), shops: { name: 'LaRa' } },
    { shop_id: 's1000000-0000-4000-8000-000000000001', user_id: 'u2000000-0000-4000-8000-000000000002', role: 'owner', display_name: '侑磨', created_at: ts(20), shops: { name: 'LaRa' } },
  ]
  await page.route(`https://${REF}.supabase.co/rest/v1/shop_members**`, (route) => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) })
    : route.fulfill({ status: 204, body: '' }))
  await page.goto('#/settings')
  await expect(page.getByRole('link', { name: 'プロフィール' })).toContainText('呼び名を入れてね')
  await page.getByRole('link', { name: 'プロフィール' }).click()
  await expect(page.getByText('わたし（名前がまだ）')).toBeVisible()
  await expect(page.getByText('呼び名を入れると、ここに名前が出るよ')).toBeVisible()
  await expect(page.getByLabel('自分の呼び名')).toBeFocused()

  // はじめての案内: 2 枚目で呼び名を聞いて、保存する
  await page.evaluate(() => sessionStorage.setItem('lara.smoke.keepOnboarding', '1'))
  await page.evaluate(() => localStorage.removeItem('lara.onboarded'))
  await page.goto('#/')
  const guide = page.getByRole('dialog', { name: 'LaRa の使い方' })
  await guide.getByRole('button', { name: 'つぎへ' }).click()
  await expect(guide.getByText('なんて呼んだらいい？')).toBeVisible()
  await guide.getByLabel('呼び名').fill('彩加')
  await guide.getByRole('button', { name: 'つぎへ' }).click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0]).toEqual({ display_name: '彩加' })
  await expect(guide.getByText('彩加 さん、よろしくね！')).toBeVisible()
  await expect(guide.getByLabel('2 / 5')).toHaveCount(0)
  await expect(guide.getByLabel('3 / 5')).toBeVisible()
})

// ---- ノートの「📍 お店」: 行って気に入ったお店（Google マップのリンク・リスト・マップ・傾向） ----

test('places: お店 is the 4th notes tab, and pasting a Google Maps link fills the name and the spot', async ({ page }, info) => {
  await stubSupabase(page)
  const posts: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/places')) posts.push(r.postDataJSON()) })
  await page.goto('#/clips')
  const notes = page.getByRole('tablist', { name: 'ノート' })
  await expect(notes.getByRole('tab')).toHaveText(['📌 ネタ帳', '📖 レシピ', '🍽️ メニュー', '📍 お店'])
  await notes.getByRole('tab', { name: /お店/ }).click()
  await expect(page).toHaveURL(/#\/places$/)
  await expect(page.getByRole('heading', { name: 'お店', level: 1 })).toBeVisible()
  const list = page.getByTestId('place-list')
  await expect(list.getByRole('link')).toHaveCount(3)
  await expect(list.getByRole('link').first()).toContainText('コーヒースタンド Y')
  await expect(list.getByRole('link').first()).toContainText('また行きたい')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: `screenshots/${info.project.name}-places-list.png`, fullPage: true })
  // ジャンルのチップでしぼる
  const chips = page.getByRole('group', { name: 'ジャンル' })
  await chips.getByRole('button', { name: /イタリアン/ }).click()
  await expect(list.getByRole('link')).toHaveCount(1)
  await chips.getByRole('button', { name: /すべて/ }).click()
  await expect(list.getByRole('link')).toHaveCount(3)

  // リンクを貼ると、店名・場所・住所・エリアが入る
  await page.getByRole('button', { name: '追加', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '気に入ったお店を追加' })
  await sheet.getByLabel('Google マップのリンク').fill('https://maps.app.goo.gl/smokeA')
  await expect(sheet.getByLabel('お店の名前')).toHaveValue('パン屋 A')
  await expect(sheet.getByText('店名と場所を入れたよ')).toBeVisible()
  // 場所・エリア・ジャンルは「くわしく」の中（読めたときは閉じたまま）
  await expect(sheet.getByLabel('エリア')).toHaveCount(0)
  await sheet.getByRole('button', { name: /くわしく/ }).click()
  await expect(sheet.getByLabel('エリア')).toHaveValue('渋谷区')
  await expect(sheet.locator('.lara-pin')).toHaveCount(1)
  await sheet.getByRole('group', { name: 'ジャンル' }).getByRole('button', { name: /ベーカリー/ }).click()
  await sheet.getByRole('group', { name: '価格帯' }).getByRole('button', { name: '〜¥1,000' }).click()
  await sheet.getByRole('radio', { name: '3 つ星' }).click()   // 3 段階の「また食べたい」= DB では 5
  await sheet.getByRole('switch', { name: 'また行きたい' }).check({ force: true })
  await page.screenshot({ path: `screenshots/${info.project.name}-place-add.png` })
  await sheet.getByRole('button', { name: '保存する' }).click()
  await expect.poll(() => posts.length).toBe(1)
  expect(posts[0]).toMatchObject({ name: 'パン屋 A', url: 'https://maps.app.goo.gl/smokeA', lat: 35.6612, lng: 139.7012, address: '〒150-0001 東京都渋谷区神宮前4-5-6', area: '渋谷区', cuisine: 'ベーカリー', price_band: 1, rating: 5, revisit: true })
  await expect(list.getByRole('link')).toHaveCount(4)
})

test('places: a link that cannot be read says so honestly, and still saves after you tap the map to drop a pin', async ({ page }) => {
  await stubSupabase(page)
  // 短縮リンクが中継ページのままだった（たどれなかった）ときの返事
  await page.route(`https://${REF}.supabase.co/functions/v1/link-preview`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ title: 'Google マップ', final_url: 'https://maps.app.goo.gl/zj1ttgX' }) }))
  const posts: { lat: number | null; name: string }[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/places')) posts.push(r.postDataJSON()) })
  await page.goto('#/places')
  await page.getByRole('button', { name: '追加', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '気に入ったお店を追加' })
  await sheet.getByLabel('Google マップのリンク').fill('https://maps.app.goo.gl/zj1ttgX')
  await expect(sheet.getByText('リンクから読み取れなかった')).toBeVisible()
  await expect(sheet.getByText('店名は分かったけど')).toHaveCount(0)
  await expect(sheet.getByText('読み取った先: https://maps.app.goo.gl/zj1ttgX')).toBeVisible()
  await expect(sheet.getByLabel('お店の名前')).toHaveValue('')
  await sheet.getByLabel('お店の名前').fill('食堂 S')
  // 「地図を押してピンを置いてね」と言ったときは、くわしく が自動で開いて地図が見える
  await expect(sheet.getByRole('button', { name: /くわしく/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(sheet.locator('.lara-pin')).toHaveCount(0)
  await sheet.getByTestId('place-map').click({ position: { x: 120, y: 90 } })
  await expect(sheet.locator('.lara-pin')).toHaveCount(1)
  await expect(sheet.getByRole('button', { name: 'ピンを外す' })).toBeVisible()
  await sheet.getByRole('button', { name: '保存する' }).click()
  await expect.poll(() => posts.length).toBe(1)
  expect(posts[0].name).toBe('食堂 S')
  expect(typeof posts[0].lat).toBe('number')
})

test('places: an iPhone share link (address first, no spot) fills the name and address, and the pin comes from the address', async ({ page }, info) => {
  await stubSupabase(page)
  const posts: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/places')) posts.push(r.postDataJSON()) })
  await page.goto('#/places')
  await page.getByRole('button', { name: '追加', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '気に入ったお店を追加' })
  await sheet.getByLabel('Google マップのリンク').fill('https://maps.app.goo.gl/iphone123?g_st=ic')
  await expect(sheet.getByText('住所から場所を入れたよ')).toBeVisible()
  await expect(sheet.getByLabel('お店の名前')).toHaveValue('GRAB and GO GOODIES Sandwich & Brunch')
  await sheet.getByRole('button', { name: /くわしく/ }).click()
  await expect(sheet.getByLabel('住所（任意）')).toHaveValue('〒131-0033 東京都墨田区向島３丁目２６−７')
  await expect(sheet.getByLabel('エリア')).toHaveValue('墨田区')
  await expect(sheet.locator('.lara-pin')).toHaveCount(1)
  await expect(sheet.getByText('読み取った先:')).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-place-add-iphone.png` })
  await sheet.getByRole('button', { name: '保存する' }).click()
  await expect.poll(() => posts.length).toBe(1)
  expect(posts[0]).toMatchObject({ name: 'GRAB and GO GOODIES Sandwich & Brunch', area: '墨田区', lat: 35.7155, lng: 139.8155 })
})

test('places: 住所から場所を探す drops the pin from a typed address, and says so when nothing is found', async ({ page }) => {
  await stubSupabase(page)
  await page.goto('#/places')
  await page.getByRole('button', { name: '追加', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '気に入ったお店を追加' })
  await sheet.getByRole('button', { name: /くわしく/ }).click()
  await expect(sheet.getByRole('button', { name: /住所から場所を探す/ })).toHaveCount(0)
  await sheet.getByLabel('住所（任意）').fill('北海道どこか')
  await sheet.getByRole('button', { name: /住所から場所を探す/ }).click()
  await expect(page.getByText('住所から場所が見つからなかった')).toBeVisible()
  await expect(sheet.locator('.lara-pin')).toHaveCount(0)
  await sheet.getByLabel('住所（任意）').fill('東京都墨田区向島3-26-7')
  await expect(sheet.getByLabel('エリア')).toHaveValue('墨田区')
  await sheet.getByRole('button', { name: /住所から場所を探す/ }).click()
  await expect(sheet.locator('.lara-pin')).toHaveCount(1)
})

test('places: the map shows a pin per place, 傾向 sums up the taste, and a place links to Google Maps and its clips', async ({ page }, info) => {
  await stubSupabase(page)
  await page.context().route('https://maps.app.goo.gl/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>maps</p>' }))
  await page.goto('#/places')
  await page.getByRole('tab', { name: /マップ/ }).click()
  await expect(page.locator('.lara-pin')).toHaveCount(2)
  await expect(page.getByText('場所が入っていないお店が 1 軒')).toBeVisible()
  await page.locator('.leaflet-marker-icon[title="トラットリア K"]').click()
  await expect(page.getByRole('link', { name: /トラットリア K/ })).toBeVisible()
  await expect(page.getByText('地理院タイル')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-places-map.png`, fullPage: true })

  await page.getByRole('tab', { name: /傾向/ }).click()
  const trends = page.getByTestId('place-trends')
  await expect(trends).toContainText('渋谷区が多め')
  await expect(trends).toContainText('また行きたいお店がたくさん')
  await expect(trends.getByRole('img', { name: /ジャンル構成比/ })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-places-trends.png`, fullPage: true })
  // 見方は覚えておく
  await page.reload()
  await expect(page.getByRole('tab', { name: /傾向/ })).toHaveAttribute('aria-selected', 'true')

  await page.getByRole('tab', { name: /リスト/ }).click()
  await page.getByRole('link', { name: /コーヒースタンド Y/ }).click()
  await expect(page).toHaveURL(/#\/places\/f1000000-0000-4000-8000-000000000001$/)
  await expect(page.getByRole('heading', { name: 'コーヒースタンド Y' })).toBeVisible()
  await expect(page.getByText('浅煎りのエチオピアが絶品')).toBeVisible()
  await expect(page.getByText('このお店のネタ')).toBeVisible()
  await expect(page.getByText('クロックムッシュ ¥980')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-place-detail.png`, fullPage: true })
  // 開いた直後の画面は、まだ URL が空のことがある（読み込みが始まるまで）。Google には行かせず、こちらで返して、着いた先を見る
  await page.context().route('https://maps.app.goo.gl/**', (r) => r.fulfill({ contentType: 'text/html', body: '<title>map</title>' }))
  const popup = page.waitForEvent('popup')
  await page.getByRole('button', { name: /Google マップで開く/ }).click()
  await expect(await popup).toHaveURL('https://maps.app.goo.gl/smokeY')
})

test('places: before the SQL is run, the page says so instead of breaking', async ({ page }) => {
  await stubSupabase(page)
  await page.route(`https://${REF}.supabase.co/rest/v1/places**`, (route) => route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST205', message: "Could not find the table 'public.places' in the schema cache", details: null, hint: null }) }))
  await page.goto('#/places')
  await expect(page.getByText('お店リストの準備がまだだよ')).toBeVisible()
  await expect(page.getByRole('button', { name: '追加', exact: true })).toHaveCount(0)
  // ほかのノートはそのまま使える
  await page.getByRole('tablist', { name: 'ノート' }).getByRole('tab', { name: /ネタ帳/ }).click()
  await expect(page.getByText('クロックムッシュ ¥980')).toBeVisible()
})

// ---- UI の型 テーマ2: お知らせは下に LaRa の顔つき、変更なしは「記録ずみ」、外した数は覚えておく ----

test('theme2: the record page says 記録ずみ when nothing changed, keeps a count you un-tick, and the toast sits at the bottom', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto(`#/menu/${iso(daysAgo(0))}`)
  const done = page.getByRole('button', { name: /記録ずみ/ })
  await expect(done).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-menu-day-done.png`, fullPage: true })
  // 数を入れてから品名を押して外し、もう一度押すと数が戻る
  const blt = page.getByRole('button', { name: 'BLT サンド' }).first()
  await page.getByRole('button', { name: '増やす' }).first().click()
  const before = await page.getByLabel(/の売数/).first().inputValue()
  await blt.click()
  await blt.click()
  await expect(page.getByLabel(/の売数/).first()).toHaveValue(before)
  await page.getByRole('button', { name: '記録する' }).click()
  const toast = page.getByRole('status').filter({ hasText: '記録したよ' })
  await expect(toast).toBeVisible()
  const box = (await toast.boundingBox())!
  const vh = page.viewportSize()!.height
  expect(box.y).toBeGreaterThan(vh / 2)   // 画面の下半分にある
  await expect(toast.locator('img[alt="LaRa"]')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-toast.png` })
  // 押すと消える
  await toast.click()
  await expect(toast).toBeHidden()
})

test('theme2: a failure toast stays until you tap it', async ({ page }) => {
  await stubSupabase(page)
  await page.route(`https://${REF}.supabase.co/rest/v1/clips**`, (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }) : route.fallback()))
  await page.goto('#/clips/c1000000-0000-4000-8000-000000000001')
  await page.getByRole('button', { name: 'お気に入り' }).click()
  const alert = page.getByRole('alert')
  await expect(alert).toBeVisible()
  await page.waitForTimeout(5000)
  await expect(alert).toBeVisible()
  await alert.click()
  await expect(alert).toBeHidden()
})

// ---- UI の型 テーマ4: ホームの入口と話す ----

test('theme4: the home chips have words, the furniture card closes and keeps 今日を記録, and the home badge opens the tray', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/')
  // 3D のお店が出るまで待つ（それまでは 2D の画面が代わりに出ていて、「2Dへ」がまだ無い）
  await page.waitForFunction(() => (window as unknown as { __lara?: { debugState(): { figure: boolean } } }).__lara?.debugState().figure, null, { timeout: 20_000 })
  // 右上の 4 つに文字（予定は Planner がつながっていないと出ない）
  // 手紙が先に届くと、名前は「LaRa のアルバム（新しい手紙）」になる。どちらでもよい
  await expect(page.getByRole('button', { name: /^LaRa のアルバム/ })).toContainText('アルバム')
  await expect(page.getByRole('button', { name: '2D のホームにする' })).toContainText('2Dへ')
  if (info.project.name === 'phone') await expect(page.getByRole('link', { name: '設定' })).toContainText('設定')
  await page.evaluate(() => (window as unknown as { __lara: { setResident(v: boolean): void } }).__lara.setResident(false))
  const pos = await page.evaluate(() => (window as unknown as { __lara: { debugHotspotScreenPos(h: string): { x: number; y: number } | null } }).__lara.debugHotspotScreenPos('clips'))
  await page.mouse.click(pos!.x, pos!.y)
  const card = page.getByRole('group', { name: 'ネタ帳' })
  await expect(card).toBeVisible()
  // カードが出ていても、下のボタンは消えない
  await expect(page.getByRole('button', { name: '今日を記録' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-home-card.png` })
  await card.getByRole('button', { name: '閉じる' }).click()
  await expect(card).toBeHidden()
  // ホームにいるとき、タブの数字を押したらトレイ
  if (info.project.name === 'phone') {
    await page.getByRole('navigation', { name: 'メイン' }).last().getByRole('link', { name: /ホーム/ }).click()
    await expect(page).toHaveURL(/#\/inbox$/)
  }
})

test('theme4: the ask sheet has one ×, and the talk survives closing and reopening', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/clips')
  const askButton = () => (info.project.name === 'phone' ? page.getByRole('button', { name: 'LaRa と話す' }).last() : page.getByRole('navigation', { name: 'メイン' }).first().getByRole('button', { name: /話す/ }))
  await askButton().click()
  const sheet = page.getByRole('dialog', { name: 'LaRa と話す' })
  await expect(sheet.getByRole('button', { name: '話すのをやめる' })).toHaveCount(0)
  await sheet.getByRole('textbox', { name: 'LaRa に話しかける' }).fill('BLT ある？')
  await sheet.getByRole('button', { name: '送る' }).click()
  await expect(sheet.getByRole('status', { name: 'LaRa の返事' })).toContainText(loose(/「BLT」/))
  await sheet.getByRole('button', { name: '閉じる' }).click()
  await expect(sheet).toBeHidden()
  await askButton().click()
  await expect(page.getByRole('dialog', { name: 'LaRa と話す' }).getByRole('status', { name: 'LaRa の返事' })).toContainText(loose(/「BLT」/))
})

// ---- UI の型 テーマ5: きろくは版を 1 つだけ・前の日と同じ、レシピ詳細は材料と作り方が先・作るモード ----

test('theme5: the record page shows one BLT, can show the other versions, and a new day can copy the previous one', async ({ page }, info) => {
  await stubSupabase(page)
  // 今日: 記録ずみ（最初の版が記録されている）→ その版だけ 1 つ
  await page.goto(`#/menu/${iso(daysAgo(0))}`)
  await expect(page.getByRole('button', { name: /^BLT サンド/ })).toHaveCount(1)
  await page.getByRole('checkbox', { name: 'ほかの版も出す' }).check()
  await expect(page.getByRole('button', { name: /^BLT サンド/ })).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'BLT サンド（試作2）' })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-menu-day-versions.png`, fullPage: true })
  // 記録の無い日: 採用中の版（試作2）だけ。「前の日と同じにする」で選び直さなくていい
  const posts: { p_items: { recipe_id: string; sold_count: number | null }[] }[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/rpc/save_menu_log')) posts.push(r.postDataJSON()) })
  await page.goto(`#/menu/${iso(daysAgo(20))}`)
  await expect(page.getByRole('button', { name: /^BLT サンド/ })).toHaveCount(1)
  await expect(page.getByRole('button', { name: /BLT サンド（試作2）/ })).toHaveCount(0)
  // 日付の前後を選んで、記録の無い日に前の記録があるか（テスト用の DB は 20 日前の前に記録が無い）
  await page.goto(`#/menu/${iso(daysAgo(3))}`)
  if (await page.getByRole('button', { name: /と同じにする/ }).count()) {
    await page.getByRole('button', { name: /と同じにする/ }).click()
    await expect(page.getByText(loose(/と同じにしたよ/))).toBeVisible()
    await page.getByRole('button', { name: '記録する' }).click()
    await expect.poll(() => posts.length).toBe(1)
    expect(posts[0].p_items.length).toBeGreaterThan(0)
  }
})

test('theme5: the recipe page puts ingredients and steps first, cost behind a button, and 作るモード scales the amounts', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000001')
  const ing = page.getByRole('heading', { name: '材料' })
  const kind = page.getByRole('radiogroup', { name: 'レシピの種類' })
  await expect(ing).toBeVisible()
  expect((await ing.boundingBox())!.y).toBeLessThan((await kind.boundingBox())!.y)
  await expect(page.getByRole('heading', { name: '原価' })).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-recipes-detail.png`, fullPage: true })
  await page.getByRole('button', { name: /作るモード/ }).click()
  const cook = page.getByRole('dialog', { name: /作るモード/ })
  await expect(cook.getByText('3枚')).toBeVisible()
  await cook.getByRole('radio', { name: '2 倍' }).click()
  await expect(cook.getByText('6枚')).toBeVisible()
  await expect(cook.getByText('1個')).toBeVisible()   // 1/2個 × 2
  await cook.getByRole('button', { name: /ベーコンをカリカリに焼く/ }).click()
  await expect(cook.getByRole('button', { name: /ベーコンをカリカリに焼く/ })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: `screenshots/${info.project.name}-cook-mode.png` })
  await cook.getByRole('button', { name: '作るモードを閉じる' }).click()
  await expect(cook).toBeHidden()
})

// ---- UI の型 テーマ6: お店の追加は 5 つだけ（残りは くわしく）、売上は正直に、今日は N 個 ----

test('theme6: adding a place shows only 5 fields, and the spot read from the link is saved even with くわしく closed', async ({ page }, info) => {
  await stubSupabase(page)
  const posts: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/places')) posts.push(r.postDataJSON()) })
  await page.goto('#/places')
  await page.getByRole('button', { name: '追加', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '気に入ったお店を追加' })
  // 最初に見えるのは リンク・名前・★・また行きたい・メモ。場所や住所やジャンルは「くわしく」の中
  for (const n of ['Google マップのリンク', 'お店の名前', 'メモ（食べたもの・感想）']) await expect(sheet.getByLabel(n)).toBeVisible()
  await expect(sheet.getByRole('radio', { name: '3 つ星' })).toBeVisible()
  await expect(sheet.getByRole('switch', { name: 'また行きたい' })).toBeVisible()
  await expect(sheet.getByLabel('住所（任意）')).toHaveCount(0)
  await expect(sheet.getByLabel('行った日')).toHaveCount(0)
  await expect(sheet.getByRole('group', { name: 'ジャンル' })).toHaveCount(0)
  await expect(sheet.getByTestId('place-map')).toHaveCount(0)
  const more = sheet.getByRole('button', { name: /くわしく/ })
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await sheet.getByLabel('Google マップのリンク').fill('https://maps.app.goo.gl/smokeA')
  await expect(sheet.getByText('店名と場所を入れたよ')).toBeVisible()
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await page.screenshot({ path: `screenshots/${info.project.name}-place-add-short.png` })
  // 開いて閉じても、同じ中身
  await more.click()
  await expect(sheet.getByLabel('エリア')).toHaveValue('渋谷区')
  await more.click()
  await expect(sheet.getByLabel('エリア')).toHaveCount(0)
  await sheet.getByRole('button', { name: '保存する' }).click()
  await expect.poll(() => posts.length).toBe(1)
  expect(posts[0]).toMatchObject({ name: 'パン屋 A', lat: 35.6612, lng: 139.7012, address: '〒150-0001 東京都渋谷区神宮前4-5-6', area: '渋谷区', visited_on: iso(daysAgo(0)) })
})

test('theme6: the stats say how many of the sold items have a price, and compare with the same weekday last week', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/menu/stats')
  await page.getByRole('tab', { name: '4週間' }).click()
  // 4 週間: BLT（旧版も 試作2 の ¥980 で数える）に価格あり、エッグサラダとドリップは価格なし
  await expect(page.getByTestId('sales-honest')).toHaveText(loose(/^売れた \d+ 個のうち、価格が入ってる \d+ 個ぶんで$/))
  const [all, priced] = (await page.getByTestId('sales-honest').innerText()).match(/\d+/g)!.map(Number)
  expect(all).toBeGreaterThan(priced)
  await expect(page.getByText(/^¥[\d,]+$/).first()).toBeVisible()
  // 今日 32 個（BLT 8 + ドリップ 20 + エッグ 4）、先週の同じ曜日は 33 個（BLT 13 + ドリップ 20）
  await expect(page.getByTestId('last-week')).toContainText('は 32 個。先週の同じ曜日（33 個）より')
  await expect(page.getByTestId('last-week')).toContainText('−1 個')
  await page.screenshot({ path: `screenshots/${info.project.name}-stats-honest.png`, fullPage: true })
})

test('theme6: the record pages say 今日は N 個 in one line', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/menu')
  await expect(page.getByText('今日の記録、ばっちり。3 品で 32 個売れたよ。')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-menu-today-line.png` })
  await page.goto(`#/menu/${iso(daysAgo(0))}`)
  await expect(page.getByText('3 品 ・ 32 個売れた')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-menu-day-sold.png` })
  // 数を変えると、その場で変わる
  await page.getByRole('button', { name: '増やす' }).first().click()
  await expect(page.getByText('3 品 ・ 33 個売れた')).toBeVisible()
  // 売れた数を記録しない日は、品数だけ
  await page.getByRole('checkbox', { name: /売れた数も記録する/ }).uncheck()
  await expect(page.getByText(loose(/^今日 ・ 3 品$/))).toBeVisible()
})

// ---- ジャンルはボタン 1 つ → 下のシート。まとめて動かす。← は親の画面へ ----

test('genres: the bar shows the pick and count, 0-count genres stay out of the sheet, and the sheet has the two actions', async ({ page }, info) => {
  await stubSupabase(page)
  await page.goto('#/clips')
  const bar = page.getByTestId('genre-bar')
  await expect(bar).toContainText('すべて')
  await expect(bar).toContainText('5 件')
  // 横スクロールの行は無い（ジャンルのチップがページに並ばない）
  await expect(page.getByRole('button', { name: /^☕ コーヒー/ })).toHaveCount(0)
  await bar.click()
  const sheet = page.getByRole('dialog', { name: 'ジャンルをえらぶ' })
  await expect(sheet.getByRole('radio', { name: /すべて/ })).toHaveAttribute('aria-checked', 'true')
  // ネタ帳で 0 件の「クロワッサンサンド」は出ない。入っているジャンルは件数つきで出る
  await expect(sheet.getByRole('radio', { name: /クロワッサンサンド/ })).toHaveCount(0)
  await expect(sheet.getByRole('radio', { name: /アメリカンサンド/ })).toContainText('2')
  await expect(sheet.getByRole('radio', { name: /ジャンルなし/ })).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'ジャンルを追加・編集' })).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'まとめて動かす' })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-genre-sheet.png` })
  await sheet.getByRole('radio', { name: /アメリカンサンド/ }).click()
  await expect(sheet).toBeHidden()
  await expect(bar).toContainText('アメリカンサンド')
  await expect(bar).toContainText('2 件')
  // レシピでは「クロワッサンサンド」も 0 件なので出ない。「お店のメニュー」側でも同じ
  await page.goto('#/shop-menu')
  await page.getByTestId('genre-bar').click()
  await expect(page.getByRole('dialog', { name: 'ジャンルをえらぶ' }).getByRole('radio', { name: /クロワッサンサンド/ })).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: 'ジャンルをえらぶ' }).getByRole('radio', { name: /アメリカンサンド/ })).toContainText('2')
})

test('genres: まとめて動かす picks several clips, moves them in one write, and 元に戻す puts them back', async ({ page }, info) => {
  await stubSupabase(page)
  const patches: { url: string; body: { genre_id?: string | null } }[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/clips')) patches.push({ url: decodeURIComponent(r.url()), body: r.postDataJSON() }) })
  await page.goto('#/clips')
  await page.getByTestId('genre-bar').click()
  await page.getByRole('dialog', { name: 'ジャンルをえらぶ' }).getByRole('button', { name: 'まとめて動かす' }).click()
  // えらぶモード: 上に帯、カードは押すとえらばれる、♥ は出ない、下に「ジャンルを変える」
  await expect(page.getByText('動かすものを押してえらんでね')).toBeVisible()
  await expect(page.getByRole('button', { name: /お気に入りに/ })).toHaveCount(0)
  const move = page.getByRole('button', { name: /ジャンルを変える/ })
  await expect(move).toBeDisabled()
  await page.getByRole('button', { name: /ヴィーニョ・ヴェルデ 2024/ }).click()
  await page.getByRole('button', { name: /秋メニュー案/ }).click()
  await expect(page.getByRole('button', { name: /ヴィーニョ・ヴェルデ 2024/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(move).toContainText('2 件')
  await page.screenshot({ path: `screenshots/${info.project.name}-genre-bulk.png`, fullPage: true })
  await move.click()
  const target = page.getByRole('dialog', { name: 'どのジャンルに入れる？' })
  // 行き先には 0 件のジャンルも全部出る
  await expect(target.getByRole('radio', { name: /クロワッサンサンド/ })).toBeVisible()
  await target.getByRole('radio', { name: /コーヒー/ }).click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0].body).toEqual({ genre_id: G.coffee })
  expect(patches[0].url).toContain('id=in.(')
  expect(patches[0].url).toContain('c1000000-0000-4000-8000-000000000003')
  // 一覧はすぐ変わる（コーヒーの見出しに 2 件）。えらぶモードは終わる
  await expect(page.getByRole('heading', { name: /コーヒー/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /ジャンルなし/ })).toHaveCount(0)
  await expect(page.getByText('動かすものを押してえらんでね')).toHaveCount(0)
  await expect(page.getByText('2 件を ☕ コーヒー に入れたよ')).toBeVisible()
  await page.getByRole('button', { name: '元に戻す' }).click()
  await expect.poll(() => patches.length).toBe(2)
  expect(patches[1].body).toEqual({ genre_id: null })
  await expect(page.getByRole('heading', { name: /ジャンルなし/ })).toBeVisible()
  await expect(page.getByText('元に戻したよ')).toBeVisible()
})

test('genres: まとめて動かす works for recipes too, and やめる leaves the mode without writing', async ({ page }) => {
  await stubSupabase(page)
  const patches: { body: { genre_id?: string | null } }[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/recipes')) patches.push({ body: r.postDataJSON() }) })
  await page.goto('#/shop-menu')
  await page.getByTestId('genre-bar').click()
  await page.getByRole('dialog', { name: 'ジャンルをえらぶ' }).getByRole('button', { name: 'まとめて動かす' }).click()
  await page.getByRole('button', { name: /エッグサラダ/ }).click()
  await page.getByRole('button', { name: 'やめる' }).click()
  await expect(page.getByText('動かすものを押してえらんでね')).toHaveCount(0)
  await expect(page.getByTestId('genre-bar')).toBeVisible()
  expect(patches).toHaveLength(0)
  // もう一度: エッグサラダをコーヒーへ
  await page.getByTestId('genre-bar').click()
  await page.getByRole('dialog', { name: 'ジャンルをえらぶ' }).getByRole('button', { name: 'まとめて動かす' }).click()
  await page.getByRole('button', { name: /エッグサラダ/ }).click()
  await page.getByRole('button', { name: /ジャンルを変える/ }).click()
  await page.getByRole('dialog', { name: 'どのジャンルに入れる？' }).getByRole('radio', { name: /コーヒー/ }).click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0].body).toEqual({ genre_id: G.coffee })
  await expect(page.getByText('1 品を ☕ コーヒー に入れたよ')).toBeVisible()
})

// ---- LaRa Club（お店側）: 会員証を読んで、来店のスタンプを押す ----
/** QR のマス目（1 行 = '0101…'）。会員証と同じ作り方（誤り訂正 M） */
function qrRows(text: string): string[] {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount()
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (qr.isDark(r, c) ? '1' : '0')).join(''))
}
/** カメラのかわり: QR を描いたキャンバスを、カメラの映像として渡す。window.__showQr で映すものを変えられる */
async function fakeCamera(page: Page, text: string) {
  await page.addInitScript((rows: string[]) => {
    let current = rows
    const canvas = document.createElement('canvas')
    canvas.width = 640; canvas.height = 480
    const ctx = canvas.getContext('2d')!
    let tick = 0
    const draw = () => {
      ctx.fillStyle = '#f4f4f4'; ctx.fillRect(0, 0, 640, 480)
      const n = current.length, px = Math.floor(300 / (n + 8)), side = (n + 8) * px, x0 = (640 - side) / 2, y0 = (480 - side) / 2
      ctx.fillStyle = '#fff'; ctx.fillRect(x0, y0, side, side)
      ctx.fillStyle = '#000'
      current.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '1') ctx.fillRect(x0 + (c + 4) * px, y0 + (r + 4) * px, px, px) }))
      // 1 こまごとにどこか 1 点を変える（映像が止まっているとみなされないように）
      ctx.fillStyle = tick++ % 2 ? '#f4f4f4' : '#f0f0f0'; ctx.fillRect(0, 0, 2, 2)
    }
    draw()
    setInterval(draw, 100)
    ;(window as unknown as { __showQr: (r: string[]) => void }).__showQr = (r) => { current = r }
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => canvas.captureStream(10) } })
  }, qrRows(text))
}
const showQr = (page: Page, text: string) => page.evaluate((rows) => (window as unknown as { __showQr: (r: string[]) => void }).__showQr(rows), qrRows(text))

test('club scan: typing the numbers from a member card stamps it, once a day', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const calls: unknown[] = []
  const stamped = new Set<number>()
  const undone: unknown[] = []
  let stamps = 2
  await stubSupabase(page, { rpc: { club_checkin_undo: (a) => {
    undone.push(a)
    const removed = stamped.delete((a as { p_member_no: number }).p_member_no)
    if (removed) stamps--
    return { ok: true, removed, member_no: 1001, name: 'はな', stamps }
  }, club_checkin: (a) => {
    calls.push(a)
    const { p_member_no: no, p_code: code } = a as { p_member_no: number; p_code: string }
    if (no !== 1001) return { ok: false, reason: 'no_member' }
    if (code !== '123456') return { ok: false, reason: 'expired' }
    const already = stamped.has(no)
    if (!already) { stamped.add(no); stamps++ }
    return { ok: true, already, member_no: no, name: 'はな', stamps }
  } } })
  await page.goto('#/settings')
  await page.getByRole('link', { name: '会員証を読む' }).click()
  await expect(page.getByRole('heading', { name: '会員証を読む' })).toBeVisible()
  // カメラが無い端末（このテストの環境）: わけを話して、数字でも押せると言う
  await expect(page.getByTestId('scan-camera-note')).toHaveText('この端末では、カメラが見つからなかったよ。')
  await expect(page.getByTestId('scan-says')).toHaveText('カメラが使えないみたい。下に数字を入れても押せるよ。')
  await expect(page.getByTestId('scan-today')).toHaveText('今日押したスタンプ: 2 個')
  const result = page.getByTestId('scan-result')
  const press = page.getByRole('button', { name: 'スタンプを押す' })

  // 何も入れずに押す: データベースには聞かず、何を入れるかを言う
  await press.click()
  await expect(result).toHaveAttribute('data-kind', 'bad_code')
  await expect(result).toContainText('会員番号と 6 けたの数字を入れてね')
  expect(calls).toEqual([])
  await result.getByRole('button', { name: 'もう一度読む' }).click()
  await expect(result).toHaveCount(0)

  // 会員証の数字（1001-123 456）を入れて押す
  await page.getByLabel('会員番号').fill('1001')
  await page.getByLabel('6 けたの数字').fill('123 456')
  await press.click()
  await expect(result).toHaveAttribute('data-kind', 'stamped')
  await expect(result).toContainText('はな さんに、スタンプを押したよ')
  await expect(result).toContainText('これで 3 個だよ。')
  expect(calls).toEqual([{ p_member_no: 1001, p_code: '123456' }])
  await expect(page.getByLabel('会員番号')).toHaveValue('')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-scan-stamped.png`, fullPage: true })
  await result.getByRole('button', { name: 'つぎの人を読む' }).click()
  await expect(result).toHaveCount(0)

  // 同じ日にもう一度: 押さずに、もう押してあると言う
  await page.getByLabel('会員番号').fill('1001')
  await page.getByLabel('6 けたの数字').fill('123456')
  await press.click()
  await expect(result).toHaveAttribute('data-kind', 'already')
  await expect(result).toContainText('はな さんは、今日はもう押してあるよ')
  await expect(result).toContainText('いま 3 個だよ。')

  // 押しまちがいを取り消そうとしたら、電波が切れた: 取り消せなかったと言って、ボタンはそのまま残る
  await page.route('**/rest/v1/rpc/club_checkin_undo', (route) => route.abort('internetdisconnected'))
  await result.getByRole('button', { name: '今日のスタンプを取り消す' }).click()
  await expect(result.getByRole('alert')).toHaveText('取り消せなかったよ。電波のいいところで、もう一度ためしてね。', { timeout: 15_000 })
  await page.screenshot({ path: `screenshots/${info.project.name}-club-scan-undo-failed.png`, fullPage: true })
  await expect(result).toHaveAttribute('data-kind', 'already')
  expect(undone).toEqual([])
  await page.unroute('**/rest/v1/rpc/club_checkin_undo')

  // 押しまちがい: 今日の 1 個を取り消して、もう一度押せる
  await result.getByRole('button', { name: '今日のスタンプを取り消す' }).click()
  await expect(result).toHaveAttribute('data-kind', 'undone')
  await expect(result).toContainText('今日のスタンプを取り消したよ')
  await expect(result.getByRole('alert')).toHaveCount(0)
  await expect(result).toContainText('はな さんは、いま 2 個だよ。')
  expect(undone).toEqual([{ p_member_no: 1001 }])
  await expect(result.getByRole('button', { name: '今日のスタンプを取り消す' })).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-scan-undone.png`, fullPage: true })
  await result.getByRole('button', { name: 'つぎの人を読む' }).click()
  await press.click()
  await expect(result).toHaveAttribute('data-kind', 'stamped')
  await expect(result).toContainText('これで 3 個だよ。')
  await result.getByRole('button', { name: 'つぎの人を読む' }).click()
  await page.getByLabel('会員番号').fill('1001')

  // 古い数字・知らない会員番号
  await page.getByLabel('6 けたの数字').fill('000000')
  await press.click()
  await expect(result).toHaveAttribute('data-kind', 'expired')
  await expect(result).toContainText('30 秒ごとに変わるよ')
  await result.getByRole('button', { name: 'もう一度読む' }).click()
  await page.getByLabel('会員番号').fill('9999')
  await press.click()
  await expect(result).toHaveAttribute('data-kind', 'no_member')
  await expect(result).toContainText('この会員番号は見つからなかったよ')
  expect(calls).toHaveLength(5)
  expect(errors, errors.join('\n')).toEqual([])
})

test('club scan: a full card brings a reward, handed over once, and the mark can be taken back', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 2 枚たまっている会員（1 枚目も、まだ受け取っていない）
  let given = 0
  const state = () => ({ member_no: 1001, name: 'はな', stamps: 20, rewards: 2 - given, reward_card: given < 2 ? given + 1 : null })
  const calls: unknown[] = []
  await stubSupabase(page, { rpc: {
    club_checkin: () => ({ ok: true, already: false, ...state() }),
    club_reward_give: (a) => { calls.push(a); given = (a as { p_card_no: number }).p_card_no; return { ok: true, changed: true, ...state() } },
    club_reward_undo: (a) => { calls.push(a); given--; return { ok: true, changed: true, ...state() } },
  } })
  await page.goto('#/settings/club')
  await page.getByLabel('会員番号').fill('1001')
  await page.getByLabel('6 けたの数字').fill('123456')
  await page.getByRole('button', { name: 'スタンプを押す' }).click()
  const result = page.getByTestId('scan-result')
  const reward = page.getByTestId('scan-reward')
  await expect(result).toHaveAttribute('data-kind', 'stamped')
  await expect(reward).toContainText('ごほうびが 2 つあるよ')
  // 結果が枠からはみ出さない（小さいスマホでも、下のボタンまで見える）
  const [box, stage] = await Promise.all([result.boundingBox(), page.getByTestId('scan-stage').boundingBox()])
  expect(box!.height).toBeLessThanOrEqual(stage!.height)
  expect(await result.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-scan-reward.png`, fullPage: true })

  // 電波が切れた: つけられなかったと言って、ボタンは残る
  await page.route('**/rest/v1/rpc/club_reward_give', (route) => route.abort('internetdisconnected'))
  await reward.getByRole('button', { name: 'ごほうびを渡した' }).click()
  await expect(result.getByRole('alert')).toHaveText('印をつけられなかったよ。電波のいいところで、もう一度ためしてね。', { timeout: 15_000 })
  await page.unroute('**/rest/v1/rpc/club_reward_give')

  // 渡した: 1 枚目の分に印。のこりの数を言う。続けて押せるボタンは出さない（うっかり 2 つ渡さないように）
  await reward.getByRole('button', { name: 'ごほうびを渡した' }).click()
  await expect(result).toHaveAttribute('data-kind', 'given')
  await expect(result).toContainText('はな さんに、ごほうびを渡したよ')
  await expect(result).toContainText('あと 1 つ、残ってるよ。')
  await expect(reward).toHaveCount(0)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-scan-given.png`, fullPage: true })

  // 押しまちがい: 印を取り消すと、また 2 つにもどって、もう一度渡せる
  await result.getByRole('button', { name: '渡した印を取り消す' }).click()
  await expect(result).toHaveAttribute('data-kind', 'taken_back')
  await expect(reward).toContainText('ごほうびが 2 つあるよ')
  expect(calls).toEqual([{ p_member_no: 1001, p_card_no: 1 }, { p_member_no: 1001, p_card_no: 1 }])
  await result.getByRole('button', { name: 'つぎの人を読む' }).click()
  await expect(result).toHaveCount(0)
  expect(errors, errors.join('\n')).toEqual([])
})

test('club scan: a family shares one card — the second card of the day is told so, kindly', async ({ page }, info) => {
  let stamps = 5, stampedToday = false
  const names: Record<number, string> = { 1001: 'はな', 1002: 'けん' }
  await stubSupabase(page, { rpc: { club_checkin: (a) => {
    const no = (a as { p_member_no: number }).p_member_no, already = stampedToday
    if (!already) { stampedToday = true; stamps++ }
    return { ok: true, already, member_no: no, name: names[no], stamps, family: true, rewards: 0, reward_card: null }
  } } })
  await page.goto('#/settings/club')
  const result = page.getByTestId('scan-result')
  const read = async (no: string) => {
    await page.getByLabel('会員番号').fill(no)
    await page.getByLabel('6 けたの数字').fill('123456')
    await page.getByRole('button', { name: 'スタンプを押す' }).click()
  }
  await read('1001')
  await expect(result).toHaveAttribute('data-kind', 'stamped')
  await expect(result).toContainText('家族のカードだよ。これで 6 個だよ。')
  await result.getByRole('button', { name: 'つぎの人を読む' }).click()
  await read('1002')
  await expect(result).toHaveAttribute('data-kind', 'already')
  await expect(result).toContainText('けん さんの家族のカードは、今日はもう押してあるよ')
  await expect(result).toContainText('スタンプは、家族で 1 日 1 個。いま 6 個だよ。')
  // 結果が枠からはみ出さない
  expect(await result.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-scan-family.png`, fullPage: true })
})

test('club scan: what a member likes shows only for those who chose to tell the shop — three names at most, no dates, and it goes away with the next card', async ({ page }, info) => {
  const asked: number[] = []
  await stubSupabase(page, { rpc: {
    club_checkin: (a) => ({ ok: true, already: false, member_no: (a as { p_member_no: number }).p_member_no, name: (a as { p_member_no: number }).p_member_no === 1001 ? 'はな' : 'けん', stamps: 3, rewards: 0, reward_card: null }),
    club_checkin_undo: (a) => ({ ok: true, removed: true, member_no: (a as { p_member_no: number }).p_member_no, name: 'はな', stamps: 2, rewards: 0, reward_card: null }),
    club_taste: (a) => {
      const no = (a as { p_member_no: number }).p_member_no
      asked.push(no)
      // 1001: 本人と、子どもひとりが選んでいる。1002: だれも選んでいない
      return no === 1001 ? { ok: true, me: ['宮崎マンゴーのパフェ', '日向夏レモネード', 'BLT サンド'], kids: [{ name: 'そらちゃん', top: ['プリン'] }] } : { ok: true, me: null, kids: [] }
    },
  } })
  await page.goto('#/settings/club')
  const result = page.getByTestId('scan-result'), taste = page.getByTestId('scan-taste')
  const read = async (no: string) => {
    await page.getByLabel('会員番号').fill(no)
    await page.getByLabel('6 けたの数字').fill('123456')
    await page.getByRole('button', { name: 'スタンプを押す' }).click()
  }
  // 読む前は、何も出ない（番号を知っているだけでは、聞きにも行かない）
  await expect(taste).toHaveCount(0)
  expect(asked).toEqual([])
  await read('1001')
  await expect(result).toHaveAttribute('data-kind', 'stamped')
  await expect(taste).toBeVisible()
  await expect(page.getByRole('region', { name: 'よく食べるもの' })).toBeVisible()
  await expect(taste.locator('dt')).toHaveText(['はな さん', 'そらちゃん'])
  await expect(taste.locator('dd')).toHaveText(['宮崎マンゴーのパフェ・日向夏レモネード・BLT サンド', 'プリン'])
  await expect(taste).toContainText('「お店の人に教える」をオンにしてくれた人の分だけ、出ているよ。')
  // 日付や回数は、出ない
  await expect(taste).not.toContainText(loose(/\d{4}-\d{2}|\d+ ?回|\d+ ?日/))
  // せまい画面でも、はみ出さない
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await taste.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.screenshot({ path: `screenshots/${info.project.name}-club-scan-taste.png` })

  // つぎの人へ進むと、前の人の分は消える。選んでいない人では、何も出ない
  await result.getByRole('button', { name: 'つぎの人を読む' }).click()
  await expect(taste).toHaveCount(0)
  await read('1002')
  await expect(result).toHaveAttribute('data-kind', 'stamped')
  await expect(result).toContainText('けん')
  await expect.poll(() => asked).toEqual([1001, 1002])
  await expect(taste).toHaveCount(0)

  // 今日のスタンプを取り消したら、もう見せない
  await result.getByRole('button', { name: 'つぎの人を読む' }).click()
  await read('1001')
  await expect(taste).toBeVisible()
  await result.getByRole('button', { name: '今日のスタンプを取り消す' }).click()
  await expect(result).toHaveAttribute('data-kind', 'undone')
  await expect(taste).toHaveCount(0)
})

test('club scan: before the database knows about tastes, stamping works as before and nothing more is shown', async ({ page }) => {
  await stubSupabase(page, { rpc: { club_checkin: () => ({ ok: true, already: false, member_no: 1001, name: 'はな', stamps: 3, rewards: 0, reward_card: null }) } })
  // 関数がまだ無い（データベースの更新の前）
  await page.route('**/rest/v1/rpc/club_taste', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.club_taste', details: null, hint: null }) }))
  await page.goto('#/settings/club')
  await page.getByLabel('会員番号').fill('1001')
  await page.getByLabel('6 けたの数字').fill('123456')
  await page.getByRole('button', { name: 'スタンプを押す' }).click()
  await expect(page.getByTestId('scan-result')).toHaveAttribute('data-kind', 'stamped')
  await expect(page.getByTestId('scan-says')).toHaveText('ありがとう。また来てくれるといいな。')
  await expect(page.getByTestId('scan-taste')).toHaveCount(0)
})

test('club scan: before the database is ready, it says so instead of pretending to stamp', async ({ page }) => {
  await stubSupabase(page, { noRpc: true })
  await page.goto('#/settings/club')
  await page.getByLabel('会員番号').fill('1001')
  await page.getByLabel('6 けたの数字').fill('123456')
  await page.getByRole('button', { name: 'スタンプを押す' }).click()
  await expect(page.getByTestId('scan-result')).toHaveAttribute('data-kind', 'not_ready')
  await expect(page.getByTestId('scan-result')).toContainText('まだ準備中だよ')
})

test('club scan: the camera reads a member card, and does not stamp the same card twice', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const calls: { p_member_no: number; p_code: string }[] = []
  await fakeCamera(page, 'LARACLUB:1001:654321')
  await stubSupabase(page, { rpc: { club_checkin: (a) => {
    const args = a as { p_member_no: number; p_code: string }
    calls.push(args)
    return { ok: true, already: false, member_no: args.p_member_no, name: args.p_member_no === 1001 ? 'はな' : '', stamps: args.p_member_no === 1001 ? 10 : 1 }
  } } })
  await page.goto('#/settings/club')
  const result = page.getByTestId('scan-result')
  // 映った会員証を読んで、そのまま押す（何も押さなくていい）
  await expect(result).toHaveAttribute('data-kind', 'stamped', { timeout: 20_000 })
  await expect(result).toContainText('はな さんに、スタンプを押したよ')
  await expect(result).toContainText('これで 10 個。カードがいっぱいになったよ！')
  expect(calls).toEqual([{ p_member_no: 1001, p_code: '654321' }])
  await expect(page.getByTestId('scan-stage')).toHaveAttribute('data-camera', 'on')

  // 同じ会員証が映ったまま「つぎの人を読む」: もう一度は押さない
  await result.getByRole('button', { name: 'つぎの人を読む' }).click()
  await expect(page.getByTestId('scan-says')).toHaveText('お客さんの会員証の QR を、カメラに映してね。')
  await page.screenshot({ path: `screenshots/${info.project.name}-club-scan-camera.png` })
  await page.waitForTimeout(1500)
  await expect(result).toHaveCount(0)
  expect(calls).toHaveLength(1)

  // 会員証ではない QR（お店のメニューの QR など）: 押さずに、ちがうと言う
  await showQr(page, 'https://example.com/menu')
  await expect(result).toHaveAttribute('data-kind', 'not_card', { timeout: 20_000 })
  expect(calls).toHaveLength(1)

  // つぎのお客さん（呼び名を入れていない人は、会員番号で呼ぶ）
  await showQr(page, 'LARACLUB:1002:111111')
  // 映像が入れ替わるのを待ってから（前の QR のこまが残っている間に押すと、また「ちがう」になる）
  await page.waitForTimeout(800)
  await result.getByRole('button', { name: 'もう一度読む' }).click()
  await expect(result).toHaveAttribute('data-kind', 'stamped', { timeout: 20_000 })
  await expect(result).toContainText('No. 1002 の会員さんに、スタンプを押したよ')
  expect(calls).toEqual([{ p_member_no: 1001, p_code: '654321' }, { p_member_no: 1002, p_code: '111111' }])
  expect(errors, errors.join('\n')).toEqual([])
})

test('back: ← goes to the parent page, not the previous one, even after hopping between a recipe and its clip', async ({ page }) => {
  await stubSupabase(page)
  // レシピ → 元ネタのネタ → ←: ネタ帳へ（レシピには戻らない）
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000001')
  await page.getByRole('link', { name: /クロックムッシュ ¥980/ }).click()
  await expect(page).toHaveURL(/#\/clips\/c1000000-0000-4000-8000-000000000001$/)
  // アドレスが先に変わるので、前の画面が消えるまで待ってから押す（混んだ機械だと、前の画面の「戻る」を押してしまう）
  await expect(page.getByRole('link', { name: /クロックムッシュ ¥980/ })).toHaveCount(0)
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page).toHaveURL(/#\/clips$/)
  // お店のメニュー → レシピ → 版を比べる → ←: そのレシピ → ←: お店のメニュー
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000005')
  await page.getByRole('link', { name: /比べる/ }).click()
  await expect(page).toHaveURL(/\/compare$/)
  await expect(page.getByRole('link', { name: /比べる/ })).toHaveCount(0)
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page).toHaveURL(/#\/recipes\/d1000000-0000-4000-8000-000000000005$/)
  await expect(page.getByRole('link', { name: /比べる/ })).toBeVisible()
  await page.getByRole('button', { name: '戻る' }).first().click()
  await expect(page).toHaveURL(/#\/shop-menu$/)
})

// ---------- 季節と行事（features/home/events.ts・useSeasons.ts） ----------
type SeasonsW = { __lara?: {
  debugState(): { figure: boolean; area: string; dayEvent: string | null; drift: string[]; sky: { watch: boolean; show: { moon: number | null; meteors: string | null } | null } }
  debugMeteor(): void; debugArea(a: 'inside' | 'outside'): void; debugDriftScreenPos(id: string): { x: number; y: number } | null
  debugLook(to: { yaw?: number; pitch?: number; zoom?: number }): void
} }
const seasonState = (page: Page) => page.evaluate(() => (window as unknown as SeasonsW).__lara!.debugState())
/** LaRa のひとことと、知らせ（トースト）と、夜空のパネルの「ねがいごと」の結果を、出た順に覚えておく（ページの中で動く）。
 *  3D が重い機械では、家具や飾りを出す間に画面が止まって、すぐ消えるもの（4 秒のトースト・つづけて言うひとこと・7 秒の札）を見のがすので */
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
/** いまから覚える */
async function recordSays(page: Page) {
  await page.evaluate(sayRecorder)
}
/** ページを開く前から覚える（開いて読み直すたびに、はじめから） */
async function watchSays(page: Page) {
  await page.addInitScript(sayRecorder)
}
const saidSoFar = (page: Page) => page.evaluate(() => (window as unknown as { __said?: string[] }).__said ?? [])
/** recordSays のあと、そのことばが（いまは消えていても）一度は出たか */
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

test('seasons: on a clear full-moon night, you look up at the sky with LaRa, and a shooting star takes a wish', async ({ page }, info) => {
  test.setTimeout(150_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 2026-12-24 21 時（満月のころ）。時計の針は進めない（LaRa の案内は出ない）
  await page.clock.setFixedTime(new Date(2026, 11, 24, 21, 0))
  await stubSupabase(page, { freshSeasons: true })
  await watchSays(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as SeasonsW).__lara?.debugState().figure, null, { timeout: 20_000 })
  // 晴れた満月の夜は「満月を見る」
  const start = page.getByTestId('sky-start')
  await expect(start).toHaveText('満月を見る', { timeout: 10_000 })
  await expect.poll(async () => (await seasonState(page)).sky.show?.moon ?? 0, { timeout: 15_000 }).toBeGreaterThan(0.97)
  await start.click()
  // 下のボタンの代わりに、LaRa のことばのパネル。カメラは桟橋から空を見上げる
  const panel = page.getByTestId('sky-panel')
  await expect(panel).toContainText('まんまるの月！')
  await expect(page.getByRole('button', { name: 'つりをする' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'お店の外へ' })).toHaveCount(0)
  await expect.poll(async () => (await seasonState(page)).sky.watch, { timeout: 15_000 }).toBe(true)
  // はじめて見た満月: アルバムにスタンプ（貝がら）。パネルの中に少しの間だけ札が出る（重い機械では見のがすので、出たことを覚えておいて確かめる）
  await expectSkyStamp(page, 'lara.events', 'fullmoon', '2026-12-24')
  await expectSaid(page, 'アルバムに「満月」のスタンプ。貝がら +10')
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `screenshots/${info.project.name}-sky-fullmoon.png` })
  // 流れ星が通ったら、ねがいごと（1 晩に 1 回、貝がら）
  await wishOnMeteor(page)
  await expectSaid(page, 'note:ok')
  await expectSaid(page, 'とどいたかな。なにをねがったの？')
  await expectSaid(page, 'アルバムに「流れ星」のスタンプ。貝がら +13')
  // 同じ夜の 2 回目のねがいごとは、貝がらは無し（ねがうことはできる）
  await wishOnMeteor(page)
  await expectSaid(page, 'note:again')
  // もどる: いつもの画面へ
  await panel.getByRole('button', { name: 'もどる' }).click()
  await expect(panel).toHaveCount(0)
  await expect(start).toBeVisible()
  await expect.poll(async () => (await seasonState(page)).sky.watch, { timeout: 15_000 }).toBe(false)
  // アルバムの「行事」に、満月と流れ星のスタンプ。まだのものは、いつ会えるかが書いてある
  await page.getByRole('button', { name: /LaRa のアルバム/ }).click()
  await page.getByRole('tab', { name: /行事/ }).click()
  const stamps = page.getByTestId('event-stamps')
  await expect(stamps.getByTestId('event-stamps-count')).toHaveText('2')
  await expect(stamps.locator('[data-stamp="fullmoon"]')).toHaveAttribute('data-on', 'true')
  await expect(stamps.locator('[data-stamp="fullmoon"]')).toContainText('12/24 に見た')
  await expect(stamps.locator('[data-stamp="meteor"]')).toHaveAttribute('data-on', 'true')
  await expect(stamps.locator('[data-stamp="christmas"]')).toContainText('12 月 24 日・25 日')
  await page.screenshot({ path: `screenshots/${info.project.name}-sky-album.png` })
  const book = await page.evaluate(() => JSON.parse(localStorage.getItem('lara.events') ?? '{}') as { wishes: number; wishNight: string })
  expect(book).toMatchObject({ wishes: 2, wishNight: '2026-12-24' })
  expect(errors, errors.join('\n')).toEqual([])
})

test('seasons: the light follows the real sunset in Miyazaki — 6 pm is night in December and still day in June', async ({ page }, info) => {
  const light = () => page.waitForFunction(() => (window as unknown as { __lara?: { debugState(): { figure: boolean; mode: string } } }).__lara?.debugState().figure, null, { timeout: 20_000 })
    .then(() => page.evaluate(() => (window as unknown as { __lara: { debugState(): { mode: string } } }).__lara.debugState().mode))
  await stubSupabase(page, { freshSeasons: true })
  await page.clock.setFixedTime(new Date(2026, 11, 24, 18, 0))
  await page.goto('#/')
  expect(await light()).toBe('night')
  await page.screenshot({ path: `screenshots/${info.project.name}-light-december-18.png` })
  await page.clock.setFixedTime(new Date(2026, 5, 21, 18, 0))
  await page.reload()
  expect(await light()).toBe('day')
})

test('seasons: daytime and cloudy nights have no sky button', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 24, 14, 0))
  await stubSupabase(page, { freshSeasons: true })
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as SeasonsW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'つりをする' })).toBeVisible()
  await expect(page.getByTestId('sky-start')).toHaveCount(0)
  expect((await seasonState(page)).sky.show).toBeNull()
})

test('seasons: on Christmas there are presents in the corner, and LaRa hands over a gift once a year', async ({ page }, info) => {
  test.setTimeout(200_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const t0 = new Date(2026, 11, 25, 11, 0).getTime()
  await page.clock.setFixedTime(t0)
  await stubSupabase(page, { freshSeasons: true })
  await watchSays(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as SeasonsW).__lara?.debugState().figure, null, { timeout: 20_000 })
  expect((await seasonState(page)).dayEvent).toBe('christmas')
  // あいさつのあとで（開いて 9 秒より後に、手があいたら）: ひとことと、おくりもの
  // 知らせは 4 秒で消えるので、出たことを覚えておいて確かめる（重い機械では見のがすので）
  const giftText = 'クリスマスのプレゼント！ 貝がら +20'
  const heard = async (t: string) => (await saidSoFar(page)).some((x) => x.includes(t))
  for (let i = 1; i <= 160 && !(await heard(giftText)); i++) { await page.clock.setFixedTime(t0 + i * 1000); await page.waitForTimeout(400) }
  await expectSaid(page, giftText)
  await expectSaid(page, 'アルバムに「クリスマス」のスタンプ。貝がら +10')
  await page.screenshot({ path: `screenshots/${info.project.name}-season-christmas.png` })
  const book = await page.evaluate(() => JSON.parse(localStorage.getItem('lara.events') ?? '{}') as { gifts: Record<string, string>; said: Record<string, string> })
  expect(book.said.christmas).toBe('2026-12-25')
  expect(book.gifts['christmas-2026']).toBe('2026-12-25')
  expect(errors, errors.join('\n')).toEqual([])
})

test('seasons: after a stormy day, three things wash up on the beach and can each be picked once', async ({ page }, info) => {
  test.setTimeout(150_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.setFixedTime(new Date(2026, 11, 21, 11, 0))
  // きのうは大雨と強い風
  await page.addInitScript(() => { if (!localStorage.getItem('lara.stormlog')) localStorage.setItem('lara.stormlog', JSON.stringify({ '2026-12-20': { rain: 64, wind: 12 } })) })
  await stubSupabase(page, { freshSeasons: true })
  await watchSays(page)
  await page.goto('#/')
  await page.waitForFunction(() => (window as unknown as SeasonsW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await expect.poll(async () => (await seasonState(page)).drift.length, { timeout: 20_000 }).toBe(3)
  // 外へ出て、波打ちぎわを見る（LaRa は郵便受けを見に、すぐ戻ってくることもある。どちらからでも、見えていれば押せる）
  await page.evaluate(() => (window as unknown as SeasonsW).__lara!.debugArea('outside'))
  const vp = page.viewportSize()!
  const onScreen = async (d: string) => {
    const p = await page.evaluate((d) => (window as unknown as SeasonsW).__lara!.debugDriftScreenPos(d), d)
    const ok = p && p.x > 30 && p.x < vp.width - 30 && p.y > 120 && p.y < vp.height - 160 && await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [p.x, p.y]) === 'CANVAS'
    return ok ? p : null
  }
  // 見えているものを押す。カメラは LaRa について動くので、押す直前に場所を測り直す。外れたら（カメラが動いた）、もう一度さがす
  let id = '', shot = false
  for (let k = 0; k < 40 && !id; k++) {
    const before = (await seasonState(page)).drift
    for (const d of before) {
      if (!(await onScreen(d))) continue
      if (!shot) { await page.screenshot({ path: `screenshots/${info.project.name}-season-drift.png` }); shot = true }
      const at = await onScreen(d)
      if (!at) break
      await page.mouse.click(at.x, at.y)
      // 押したら、すぐ消える（指を離したときに拾う）。重い機械では返事がおそいので、外れたと決める前に、急がずもう一度だけ見る（2 つ拾ってしまわないように）
      const picked = async () => { const after = (await seasonState(page)).drift; return before.find((x) => !after.includes(x)) ?? '' }
      try { await expect.poll(picked, { timeout: 3_000 }).not.toBe('') } catch { /* まだ見えない */ }
      id = await picked()   // '' なら、カメラが動いて外れた: もう一度
      break
    }
    // 見えていなければ、向きを変えて見まわす（LaRa についてカメラが動くので、少し待ってから）
    if (!id) { await page.evaluate((yaw) => (window as unknown as SeasonsW).__lara!.debugLook({ yaw }), [0, Math.PI / 2, Math.PI, -Math.PI / 2][k % 4]); await page.waitForTimeout(500) }
  }
  expect(id, 'one of the washed-up things was picked').not.toBe('')
  // 知らせは 4 秒で消えるので、出たことを覚えておいて確かめる
  await expectSaid(page, /を拾った！ 貝がら \+3/)
  await expectSaid(page, 'アルバムに「あらしのあとの浜辺」のスタンプ。貝がら +10')
  // 重い機械では、画面の様子を聞いても返事がおそい（5 秒では足りないことがある）
  await expect.poll(async () => (await seasonState(page)).drift, { timeout: 20_000 }).not.toContain(id)
  expect((await seasonState(page)).drift).toHaveLength(2)
  // 開き直しても、拾ったものは戻ってこない
  await page.reload()
  await page.waitForFunction(() => (window as unknown as SeasonsW).__lara?.debugState().figure, null, { timeout: 20_000 })
  await expect.poll(async () => (await seasonState(page)).drift.length, { timeout: 20_000 }).toBe(2)
  expect((await seasonState(page)).drift).not.toContain(id)
  const book = await page.evaluate(() => JSON.parse(localStorage.getItem('lara.events') ?? '{}') as { drift: Record<string, number> })
  expect(book.drift[id]).toBe(1)
  expect(errors, errors.join('\n')).toEqual([])
})

test('settings: the shop can open the customer app (LaRa Club) with a sample card, look around, and come back', async ({ page }, info) => {
  test.setTimeout(150_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 見本は、データベースの会員・来店には聞きに行かない
  const club: string[] = []
  // （設定の「お客さんが LaRa と話した分」と「お客さんのようす」は、お店の合計を読むだけなので、数えない）
  page.on('request', (r) => { if (/\/rest\/v1\/(club_|rpc\/club_(?!talk_month|stats))/.test(r.url())) club.push(r.url()) })
  await stubSupabase(page)
  await page.goto('#/settings')
  const row = page.getByRole('button', { name: /お客さんの画面を見る/ })
  await expect(row).toBeVisible()
  await row.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `screenshots/${info.project.name}-settings-club-preview.png` })
  await row.click()
  // 同じ画面のまま、お客さんのアプリ（/club/）へ。いちばん上に「見本」と「お店にもどる」
  await expect(page).toHaveURL(/\/github\.io\/club\/#\/$/)
  const bar = page.getByTestId('club-staff-bar')
  await expect(bar).toContainText('見本の会員証だよ')
  await expect(page.getByTestId('club-name')).toHaveText('侑磨 さん')
  await expect(page.getByTestId('club-no')).toHaveText('No. 1000')
  await expect(page.getByTestId('club-code')).toHaveText(loose(/^1000-\d{3} \d{3}$/))
  await expect(page.getByTestId('club-total')).toHaveText('13 個（2 枚目）')
  await expect(page.getByTestId('club-stamps').locator('[data-on="true"]')).toHaveCount(3)
  await expect(page.getByLabel('会員証の QR コード')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-club-preview.png` })
  // 設定: 見本なので変えられない（押すと、わけを言う）
  await page.getByRole('link', { name: '設定' }).click()
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await expect(page.getByRole('status').filter({ hasText: '見本の会員証なので、ここは変えられないよ' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // お店の友だち: 見本でも、どんな画面かは見られる。合言葉は作れない（だれともつながない）
  await page.getByRole('link', { name: /お店の友だち/ }).click()
  await expect(page.getByTestId('friends-empty')).toHaveText('友だちは、まだいないよ')
  await page.getByRole('button', { name: '合言葉を作る' }).click()
  await expect(page.getByRole('status').filter({ hasText: '見本の会員証なので、ここは変えられないよ' }).last()).toBeVisible()
  await expect(page.getByTestId('friend-code-panel')).toHaveCount(0)
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page.getByRole('button', { name: 'ログアウト' })).toBeVisible()
  await page.getByRole('button', { name: '戻る' }).click()
  // 3D のお店も、見本のスタンプのぶん、にぎやか（画面いっぱいなので、帯は出さない）
  await page.getByTestId('club-world-link').click()
  await page.waitForFunction(() => (window as unknown as { __lara?: { debugState(): { figure: boolean } } }).__lara?.debugState().figure, null, { timeout: 30_000 })
  await expect(bar).toHaveCount(0)
  // はじめてのお店では、見本でも「どっちと、なかよくなる？」を聞く。LuRu を選ぶと、LuRu がお店にいる（この端末だけに覚える。サーバーには送らない）
  const ask = page.getByRole('dialog', { name: 'どっちと、なかよくなる？' })
  await expect(ask).toBeVisible({ timeout: 30_000 })
  await ask.getByTestId('club-buddy-luru').click()
  await expect(ask).toBeHidden({ timeout: 30_000 })
  await expect.poll(() => page.evaluate(() => (window as unknown as { __lara?: { debugState(): { residentKind?: string } } }).__lara?.debugState().residentKind), { timeout: 30_000 }).toBe('luru')
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `screenshots/${info.project.name}-club-preview-world.png` })
  await page.getByRole('link', { name: '会員証にもどる' }).click()
  // お店にもどる: お店のアプリの設定へ。見本の印は消える（もう一度 Club を開いても、見本にはならない）
  await bar.getByRole('button', { name: 'お店にもどる' }).click()
  await expect(page).toHaveURL(/\/github\.io\/#\/settings$/)
  await expect(row).toBeVisible()
  await page.goto('club/#/')
  await expect(page.getByTestId('club-says')).toBeVisible()
  await expect(page.getByTestId('club-staff-bar')).toHaveCount(0)
  expect(club).toEqual([])
  expect(errors, errors.join('\n')).toEqual([])
})

test("settings: with the sample card the shop can try the customer talk before it opens — LaRa in the customer's shop answers through the shop's own LaRa, and no customer table or customer endpoint is used", async ({ page }, info) => {
  test.setTimeout(150_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const club: string[] = [], sent: { messages: { role: string; content: string }[]; light?: boolean; can?: string[]; who?: string }[] = []
  page.on('request', (r) => {
    if (/\/rest\/v1\/(club_|rpc\/club_(?!talk_month|stats))|\/functions\/v1\/club-/.test(r.url())) club.push(r.url())
    if (r.method() === 'POST' && r.url().includes('/functions/v1/lara-chat')) sent.push(r.postDataJSON())
  })
  await stubSupabase(page)
  // 「どっちと、なかよくなる？」と、はじめての知らせは、もう済んだことにしておく（見本の会員は No. 1000）
  await page.addInitScript(() => { localStorage.setItem('lara.club.buddyAsked:1000', '1'); localStorage.setItem('lara.club.talkIntro', '1') })
  await page.goto('#/settings')
  await page.getByRole('button', { name: /お客さんの画面を見る/ }).click()
  await page.getByTestId('club-world-link').click()
  await page.waitForFunction(() => (window as unknown as TalkW).__lara?.debugState().figure, null, { timeout: 30_000 })
  await page.evaluate(() => (window as unknown as TalkW).__lara.debugSetHour(14))
  const reply = page.getByRole('status', { name: 'LaRa の返事' }), box = page.getByRole('textbox', { name: 'LaRa に話しかける' })
  // お客さんの画面では、まだ切ってある会話が、見本の会員証では試せる
  await expect(async () => { await tapLara(page); await expect(box).toBeVisible({ timeout: 3000 }) }).toPass({ timeout: 40_000 })
  await box.fill('きょうは何してたの？'); await box.press('Enter')
  await expect(reply.getByText('「きょうは何してたの？」')).toBeVisible()
  await expect(reply.getByText(loose(/BLT サンド/)).first()).toBeVisible()
  // お店の LaRa の受け口へ、ホームで話しかけたときと同じ形で届く（お客さんの受け口・表は使わない）
  expect(sent).toHaveLength(1)
  expect(sent[0].light).toBe(true)
  expect(sent[0].messages.at(-1)).toEqual({ role: 'user', content: 'きょうは何してたの？' })
  expect(sent[0].who).toBeUndefined()
  // ノートの記号（[[R2]]）は、お客さんの画面では開けないので、名前だけにする
  await expect(reply).toContainText('さっぱりなら「BLT サンド（試作2）」がおすすめ')
  await expect(reply).not.toContainText('[[')
  await expect(page.getByRole('button', { name: 'こまったとき' })).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-club-preview-talk.png` })
  expect(club).toEqual([])
  expect(errors, errors.join('\n')).toEqual([])
})

test('club stats: the shop sees how customers come and what they mark, as numbers only — tiles, bars by weekday and hour, what LaRa noticed — and nothing about who', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const hours = Array.from({ length: 24 }, (_, h) => ({ 10: 2, 12: 3, 14: 6, 15: 5, 18: 4 } as Record<number, number>)[h] ?? 0)
  // 準備がまだ（関数が何も返さない）: 設定に行を出さない
  let stats: object | null = null
  await stubSupabase(page, { rpc: { club_stats: () => stats } })
  await page.goto('#/settings')
  await expect(page.getByText('お客さんの画面を見る')).toBeVisible()
  await expect(page.getByText('お客さんのようす', { exact: true })).toHaveCount(0)
  // じかに開いても、うその数は出さない
  await page.goto('#/settings/club/stats')
  await expect(page.getByTestId('stats-says')).toHaveText('まだ準備中だよ。データベースの用意ができたら、ここに出るよ。')
  await expect(page.getByTestId('stats-tile')).toHaveCount(0)

  stats = { min: 5, days: { recent: 30, week: 84, again: 90, ate: 90 }, families: 12, joined: 3, recent: { visits: 20, families: 9 }, before: { visits: 14, families: 8 },
    weekday: [1, 0, 2, 1, 3, 9, 4], hours, again: { families: 10, twice: 6 }, ate_families: 8, sections: [{ section: 'sweets', families: 7 }, { section: 'drink', families: 5 }] }
  await page.goto('#/settings')
  await page.reload()
  await page.getByRole('link', { name: /お客さんのようす/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'お客さんのようす' })).toBeVisible()
  await expect(page.getByTestId('stats-says')).toHaveText('ここに出るのは、数だけだよ。だれが来たか・だれが食べたかは、出ないよ。')
  // 大きい数 4 つ
  await expect(page.getByTestId('stats-tile')).toHaveText([
    /会員の家族12 家族さいきん 30 日に 3 家族ふえたよ/, /さいきん 30 日の来店20 回その前の 30 日は 14 回/, /さいきん 30 日に来た家族9 家族その前の 30 日は 8 家族/, /また来てくれた家族6 家族さいきん 90 日に来た 10 家族のうち/])
  // LaRa が気づいたこと
  await expect(page.getByTestId('stats-findings').getByRole('listitem')).toHaveText([
    'さいきん 30 日の来店は、20 回。その前の 30 日より、6 回多いよ。', 'いちばん多いのは、土曜日だよ。', '時間は、午後（14〜17 時）が多いよ。',
    'さいきん 90 日に来た 10 家族のうち、6 家族が、また来てくれたよ。', '「食べたよ」は、スイーツを押した家族が多いよ。'])
  // 棒: 数は、文字でも出ている（長さだけに、たよらない）。いちばん多い曜日の棒が、いちばん長い
  const week = page.getByRole('list', { name: '曜日ごとの来店の数' }).getByTestId('stats-bar')
  await expect(week).toHaveText(['月曜日1 回', '火曜日0 回', '水曜日2 回', '木曜日1 回', '金曜日3 回', '土曜日9 回', '日曜日4 回'])
  const widths = await week.evaluateAll((els) => els.map((el) => el.querySelector('[aria-hidden] > span')?.getBoundingClientRect().width ?? 0))
  expect(widths[1]).toBe(0)
  expect(Math.max(...widths)).toBe(widths[5])
  expect(widths[6] / widths[5]).toBeCloseTo(4 / 9, 1)
  await expect(page.getByRole('list', { name: '時間ごとの来店の数' }).getByTestId('stats-bar')).toHaveText(['朝11 時まで2 回', '昼11〜14 時3 回', '午後14〜17 時11 回', '夕方17 時から4 回'])
  await expect(page.getByRole('list', { name: '分け方ごとの家族の数' }).getByTestId('stats-bar')).toHaveText(['スイーツ7 家族', 'ドリンク5 家族'])
  await expect(page.getByRole('region', { name: '「食べたよ」の分け方' })).toContainText('5 家族より少ない分け方は、出さないよ。')
  // 人のことは、どこにも出ない。せまい画面でも、はみ出さない
  await expect(page.getByTestId('club-stats')).not.toContainText(loose(/さん|No\.|\d{4}-\d{2}/))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: `screenshots/${info.project.name}-club-stats.png` })
  await page.getByRole('region', { name: '曜日ごとの来店' }).evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await page.screenshot({ path: `screenshots/${info.project.name}-club-stats-bars.png` })

  // まだ少ないお店: たまたまを決まりのように言わない。「食べたよ」は、5 家族あつまるまで出さない
  stats = { min: 5, days: { recent: 30, week: 84, again: 90, ate: 90 }, families: 3, joined: 3, recent: { visits: 2, families: 2 }, before: { visits: 0, families: 0 },
    weekday: [0, 0, 0, 0, 0, 2, 0], hours: hours.map((_, h) => (h === 14 ? 2 : 0)), again: { families: 2, twice: 0 }, ate_families: 0, sections: [] }
  await page.reload()
  await expect(page.getByTestId('stats-findings').getByRole('listitem')).toHaveText(['さいきん 30 日の来店は、2 回だよ。'])
  await expect(page.getByTestId('stats-ate-empty')).toHaveText('同じ分け方に 5 家族あつまったら、ここに出るよ。')
  // 設定へ行って戻っても、開くたびに数え直す（前の数を、いまの数のように出さない）
  stats = { ...stats, recent: { visits: 3, families: 2 } }
  await page.getByRole('button', { name: '戻る' }).click()
  await page.getByRole('link', { name: /お客さんのようす/ }).click()
  await expect(page.getByTestId('stats-findings').getByRole('listitem')).toHaveText(['さいきん 30 日の来店は、3 回だよ。'])
  // 数は、端末に残さない
  await page.waitForTimeout(2500)
  expect(await page.evaluate(() => Object.values({ ...localStorage }).some((v) => v.includes('club-stats')))).toBe(false)
  // 戻ると、設定
  await page.getByRole('button', { name: '戻る' }).click()
  await expect(page).toHaveURL(/#\/settings$/)
  expect(errors).toEqual([])
})

test("settings: once customers can talk with LaRa, the shop sees this month's total — money, people and replies only — and is told when the monthly cap is near or passed", async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 準備がまだ（関数が何も返さない）: 行は出さない
  let month: { usd: number; replies: number; people: number } | null = null
  await stubSupabase(page, { rpc: { club_talk_month: () => month } })
  await page.goto('#/settings')
  await expect(page.getByText('お客さんの画面を見る')).toBeVisible()
  await expect(page.getByText('お客さんの会話', { exact: true })).toHaveCount(0)
  // ふつうの月
  month = { usd: 2.4, replies: 310, people: 18 }
  await page.reload()
  const row = page.getByText('お客さんの会話', { exact: true }).locator('xpath=ancestor::*[self::div or self::a or self::button][1]')
  await expect(row).toContainText('約 360 円')
  await expect(row).toContainText('今月は 18 人と、310 回。上限は 5,000 円')
  // 上限の 8 割をこえた
  month = { usd: 28, replies: 2900, people: 61 }
  await page.reload()
  await expect(row).toContainText('約 4,200 円')
  await expect(row).toContainText('もうすぐ今月の上限（5,000 円）だよ。こえると、ふだんの会話は、ためた返事だけになるよ')
  await row.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `screenshots/${info.project.name}-settings-club-talk-month.png` })
  // 合計は、端末に残さない（残すと、開き直したときに、前の金額をいまの金額のように出してしまう）
  await page.waitForTimeout(2500)
  expect(await page.evaluate(() => Object.values({ ...localStorage }).some((v) => v.includes('club-talk-month')))).toBe(false)
  // こえた: 止めていないものも言う
  month = { usd: 34, replies: 3400, people: 70 }
  await page.reload()
  await expect(row).toContainText('約 5,100 円')
  await expect(row).toContainText('今月の上限（5,000 円）をこえたよ。ふだんの会話は、ためた返事だけ。こまった話への返事は、止めていないよ')
  expect(errors, errors.join('\n')).toEqual([])
})

test('public menu: a menu recipe goes on the customer menu with its own name, price and checked allergens', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const writes: { method: string; url: string; body: Record<string, unknown> }[] = []
  page.on('request', (r) => { if (['POST', 'PATCH'].includes(r.method()) && /\/rest\/v1\/(menu_items|recipes)/.test(r.url())) writes.push({ method: r.method(), url: r.url(), body: r.postDataJSON() as Record<string, unknown> }) })
  await stubSupabase(page)
  // エッグサラダ（お店のメニュー・まだ出していない。材料は卵とマヨ、値段なし）
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000002')
  const card = page.getByTestId('recipe-menu-card')
  await expect(card.getByTestId('recipe-menu-state')).toHaveText('LaRa Club のメニューには、まだ出していないよ')
  await card.getByRole('button', { name: 'お客さんのメニューに出す' }).click()
  const sheet = page.getByRole('dialog', { name: 'お客さんのメニューに出す' })
  // はじめから: レシピの名前、ジャンル（アメリカンサンド）からサンドイッチ、材料から卵に印。まだ確かめていないので「お店の人に聞いてね」
  await expect(sheet.getByLabel('名前（お客さんに見える名前）')).toHaveValue('エッグサラダ')
  await expect(sheet.getByRole('button', { name: 'サンドイッチ' })).toHaveAttribute('aria-pressed', 'true')
  await expect(sheet.getByRole('button', { name: '卵', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(sheet.getByRole('button', { name: '小麦' })).toHaveAttribute('aria-pressed', 'false')
  await expect(sheet.getByText('材料から、入っていそうなものに印をつけたよ。かならず確かめてね。')).toBeVisible()
  await expect(sheet.getByTestId('menu-item-allergy')).toHaveText('アレルギーは、お店の人に聞いてね')
  // お客さんに見える名前・値段・ひとこと。パンに挟むので小麦にも印をつけて、確かめた
  await sheet.getByLabel('名前（お客さんに見える名前）').fill('たまごサラダサンド')
  await sheet.getByLabel('値段（税込・円）').fill('620')
  await sheet.getByLabel('ひとこと').fill('ふわふわの卵サラダを、たっぷり')
  await sheet.getByRole('button', { name: '小麦' }).click()
  await sheet.getByRole('switch', { name: '9 品目を確かめた' }).check({ force: true })
  // 下の「お客さんには、こう見えるよ」が、その場で変わる
  await expect(sheet.getByTestId('menu-item-name')).toHaveText('たまごサラダサンド')
  await expect(sheet.getByTestId('menu-item-price')).toHaveText('¥620')
  await expect(sheet.getByTestId('menu-item-allergy')).toHaveText('小麦・卵 を使っているよ')
  await page.waitForTimeout(400) // 押した印とスイッチの色が変わり終わってから写す
  await page.screenshot({ path: `screenshots/${info.project.name}-public-menu-sheet.png` })
  await sheet.getByRole('button', { name: '保存する' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'お客さんのメニューに出したよ' })).toBeVisible()
  await expect(sheet).toHaveCount(0)
  // 自分のレシピなので、レシピの値段も同じに。メニューには、お客さんに見せるものだけを書く（材料・作り方は送らない）
  await expect.poll(() => writes.length).toBe(2)
  expect(writes[0]).toMatchObject({ method: 'PATCH', body: { price: 620 } })
  expect(writes[0].url).toContain('/rest/v1/recipes?id=eq.d1000000-0000-4000-8000-000000000002')
  expect(writes[1].method).toBe('POST')
  expect(writes[1].url).toContain('/rest/v1/menu_items')
  expect(writes[1].body).toEqual({
    shop_id: 's1000000-0000-4000-8000-000000000001', recipe_id: 'd1000000-0000-4000-8000-000000000002', name: 'たまごサラダサンド', blurb: 'ふわふわの卵サラダを、たっぷり',
    price: 620, section: 'sandwich', allergens: ['wheat', 'egg'], photo: null, visible: true, sort: 1,
  })
  expect(errors, errors.join('\n')).toEqual([])
})

test('public menu: an item already on the menu can be left as is, or taken off with undo', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const deletes: string[] = []
  page.on('request', (r) => { if (r.method() === 'DELETE' && r.url().includes('/rest/v1/menu_items')) deletes.push(r.url()) })
  await stubSupabase(page)
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000005')
  const card = page.getByTestId('recipe-menu-card')
  await expect(card.getByTestId('recipe-menu-state')).toHaveText('LaRa Club のメニューに出しているよ')
  await expect(card.getByTestId('menu-item-allergy')).toHaveText('小麦・卵 を使っているよ')
  await card.getByRole('button', { name: '直す' }).click()
  const sheet = page.getByRole('dialog', { name: 'お客さんのメニューを直す' })
  // 何も変えていないときは「変更なし」（灰色の押せないボタンにしない）
  await expect(sheet.getByRole('button', { name: '変更なし' })).toBeVisible()
  await sheet.getByLabel('ひとこと').fill('カリカリのベーコン')
  await expect(sheet.getByRole('button', { name: '保存する' })).toBeEnabled()
  await sheet.getByLabel('ひとこと').fill('カリカリのベーコンと、たっぷりのレタス')
  await expect(sheet.getByRole('button', { name: '変更なし' })).toBeVisible()
  // お客さんのメニューから外す: すぐ見えなくなって、数秒は元に戻せる。そのあと本当に消える（レシピは残る）
  await sheet.getByRole('button', { name: 'お客さんのメニューから削除する' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'メニューの品を削除したよ' })).toBeVisible()
  await expect(card.getByTestId('recipe-menu-state')).toHaveText('LaRa Club のメニューには、まだ出していないよ')
  await expect.poll(() => deletes, { timeout: 15_000 }).toEqual(['https://lara-smoke.supabase.co/rest/v1/menu_items?id=eq.m1000000-0000-4000-8000-000000000001'])
  expect(errors, errors.join('\n')).toEqual([])
})

test('public menu: a new ingredient takes back the allergy check until the shop looks again', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await stubSupabase(page)
  // データベースのかわり: 材料がふえたら「確かめた」をはずして前の印を残す・確かめ直したら前の印を消す（20261227010000）
  const blt: Record<string, unknown> = { ...fixtures.menu_items[0], allergens_before: null }
  const known = ['食パン', 'ベーコン', 'レタス', 'アボカド']
  const saved: unknown[] = []
  await page.route('**/rest/v1/recipes?*', (route) => {
    const body = route.request().method() === 'PATCH' ? route.request().postDataJSON() as { ingredients?: { name: string }[] } : {}
    if (body.ingredients?.some((i) => i.name && !known.includes(i.name)) && blt.allergens) Object.assign(blt, { allergens: null, allergens_before: blt.allergens })
    return route.fallback()
  })
  await page.route('**/rest/v1/menu_items?*', (route) => {
    const req = route.request()
    if (req.method() === 'PATCH') {
      saved.push((req.postDataJSON() as { allergens: unknown }).allergens)
      Object.assign(blt, req.postDataJSON())
      if (blt.allergens) blt.allergens_before = null
    } else if (req.method() !== 'GET') return route.fallback()
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([blt, ...fixtures.menu_items.slice(1)]) })
  })
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000005')
  const card = page.getByTestId('recipe-menu-card')
  await expect(card.getByTestId('menu-item-allergy')).toHaveText('小麦・卵 を使っているよ')
  await expect(card.getByTestId('recipe-menu-recheck')).toHaveCount(0)
  // レシピにチーズを足して保存すると、お客さんには「お店の人に聞いてね」になって、見直してと言う
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000005/edit')
  await page.getByRole('textbox', { name: '材料 4' }).fill('クリームチーズ')
  await page.getByRole('button', { name: '保存する' }).click()
  // 保存が終わると、アプリが自分でレシピの画面へ移る（作りものの Supabase は別の id を返す）。それを待ってから、このレシピを開く
  await expect(page).not.toHaveURL(/\/edit$/)
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000005')
  await expect(card.getByTestId('recipe-menu-recheck')).toBeVisible()
  await expect(card.getByTestId('menu-item-allergy')).toHaveText('アレルギーは、お店の人に聞いてね')
  await card.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `screenshots/${info.project.name}-recipe-menu-recheck.png` })
  // 一覧でも分かる
  await page.goto('#/shop-menu/public')
  await expect(page.getByText('アレルギーを見直す')).toBeVisible()
  await expect(page.getByText('材料が変わった品が 1 品あるよ。アレルギーを、もう一度確かめてね。')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-public-menu-recheck.png` })
  // 前の印が残っていて、チーズの乳に印が足してある。確かめて保存すると、もとどおり
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000005')
  await card.getByRole('button', { name: 'アレルギーを確かめる' }).click()
  const sheet = page.getByRole('dialog', { name: 'お客さんのメニューを直す' })
  await expect(sheet.getByTestId('allergen-hint')).toHaveText('レシピに新しい材料が入ったよ。乳 がふえたみたい（印をつけたよ）。もう一度、かならず確かめてね。')
  for (const [name, on] of [['小麦', 'true'], ['卵', 'true'], ['乳', 'true'], ['えび', 'false']]) await expect(sheet.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', on)
  // 開いたらすぐ、アレルギーの欄が見えている（名前の欄にキーボードを出さない）
  await expect(sheet.getByTestId('allergen-hint')).toBeInViewport()
  await expect(sheet.getByText('9 品目を確かめた', { exact: true })).toBeInViewport()
  await expect(sheet.getByLabel('名前（お客さんに見える名前）')).not.toBeFocused()
  await expect(page.getByRole('status').filter({ hasText: '保存したよ' })).toHaveCount(0, { timeout: 10_000 })
  await page.screenshot({ path: `screenshots/${info.project.name}-public-menu-sheet-recheck.png` })
  await sheet.getByRole('switch', { name: '9 品目を確かめた' }).check({ force: true })
  await sheet.getByRole('button', { name: '保存する' }).click()
  await expect(card.getByTestId('menu-item-allergy')).toHaveText('小麦・卵・乳 を使っているよ')
  await expect(card.getByTestId('recipe-menu-recheck')).toHaveCount(0)
  expect(saved).toEqual([['wheat', 'egg', 'milk']])
  expect(errors, errors.join('\n')).toEqual([])
})

test('public menu: fixing the price leaves the allergy marks alone, and a dish can be moved to another version after checking them again', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const patches: { id: string; body: Record<string, unknown> }[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/menu_items')) patches.push({ id: r.url().replace(/^.*id=eq\./, ''), body: r.postDataJSON() as Record<string, unknown> }) })
  await stubSupabase(page)
  // ひとことだけ直す: アレルギーは送らない（開いているあいだに材料がふえて「確かめた」がはずれていても、古い印で確かめ直したことにしない）
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000005')
  const card = page.getByTestId('recipe-menu-card')
  await card.getByRole('button', { name: '直す' }).click()
  const fix = page.getByRole('dialog', { name: 'お客さんのメニューを直す' })
  await fix.getByLabel('ひとこと').fill('カリカリのベーコン')
  await fix.getByRole('button', { name: '保存する' }).click()
  await expect(fix).toHaveCount(0)
  expect(patches).toHaveLength(1)
  expect(patches[0].body).toMatchObject({ blurb: 'カリカリのベーコン' })
  expect(patches[0].body).not.toHaveProperty('allergens')

  // 同じ料理のべつの版: 2 つめの品を足すのではなく、いま出している品を、この版に替える
  await page.goto('#/recipes/d1000000-0000-4000-8000-000000000001')
  await expect(card.getByTestId('recipe-menu-state')).toContainText('この版で作るようになったら、替えてね。')
  await expect(card.getByRole('button', { name: 'お客さんのメニューに出す' })).toHaveCount(0)
  await card.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `screenshots/${info.project.name}-recipe-menu-version.png` })
  await card.getByRole('button', { name: 'この版に替える' }).click()
  const sheet = page.getByRole('dialog', { name: 'この版に替える' })
  // 名前やひとことはそのまま。アレルギーは、前の印を残して、確かめ直すところから
  await expect(sheet.getByLabel('名前（お客さんに見える名前）')).toHaveValue('BLT サンド')
  await expect(sheet.getByTestId('allergen-hint')).toContainText('版が変わると、材料も変わっているかも。')
  await expect(sheet.getByRole('button', { name: '小麦', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const check = sheet.getByRole('switch', { name: '9 品目を確かめた' })
  await expect(check).not.toBeChecked()
  await expect(sheet.getByTestId('menu-item-allergy')).toHaveText('アレルギーは、お店の人に聞いてね')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `screenshots/${info.project.name}-public-menu-sheet-version.png` })
  await check.check({ force: true })
  await sheet.getByRole('button', { name: '保存する' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'お客さんのメニューを、この版に替えたよ' })).toBeVisible()
  expect(patches[1]).toMatchObject({ id: 'm1000000-0000-4000-8000-000000000001', body: { recipe_id: 'd1000000-0000-4000-8000-000000000001', name: 'BLT サンド', allergens: ['wheat', 'egg'] } })
  await expect(card.getByTestId('recipe-menu-state')).toHaveText('LaRa Club のメニューに出しているよ')
  expect(errors, errors.join('\n')).toEqual([])
})

test('public menu: the shop sees the whole customer menu, reorders it, and checks it on the customer screen', async ({ page }, info) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const patches: { url: string; body: unknown }[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/menu_items')) patches.push({ url: r.url(), body: r.postDataJSON() }) })
  await stubSupabase(page)
  await page.goto('#/shop-menu')
  const link = page.getByTestId('public-menu-link')
  await expect(link).toContainText('LaRa Club に 2品 出しているよ')
  await link.click()
  await expect(page).toHaveURL(/#\/shop-menu\/public$/)
  await expect(page.getByText('3品（お客さんに見せている 2品）')).toBeVisible()
  await expect(page.getByRole('region', { name: 'サンドイッチ' }).getByTestId('public-menu-row')).toHaveText(['BLT サンド'])
  const drinks = page.getByRole('region', { name: 'ドリンク' })
  await expect(drinks.getByTestId('public-menu-row')).toHaveText(['LaRa ブレンド', '栗のカフェラテ'])
  await expect(drinks.getByText('いまは休み')).toBeVisible()
  await expect(drinks.getByText('アレルギーまだ')).toBeVisible()
  await page.screenshot({ path: `screenshots/${info.project.name}-public-menu.png`, fullPage: true })
  // 並べ替え: LaRa ブレンドを下へ（変わった 2 品だけ書く）。押してすぐ並びが変わる
  await drinks.getByRole('button', { name: '下へ' }).first().click()
  await expect(drinks.getByTestId('public-menu-row')).toHaveText(['栗のカフェラテ', 'LaRa ブレンド'])
  await expect.poll(() => patches.map((p) => `${p.url.replace(/^.*id=eq\./, '')} ${JSON.stringify(p.body)}`).sort()).toEqual([
    'm1000000-0000-4000-8000-000000000002 {"sort":1}', 'm1000000-0000-4000-8000-000000000003 {"sort":0}',
  ])
  // お客さんの画面で見る: LaRa Club のメニューを、見本の帯つきで。休みの品は出ない
  await page.getByTestId('public-menu-open-club').click()
  await expect(page).toHaveURL(/\/github\.io\/club\/#\/menu$/)
  const bar = page.getByTestId('club-staff-bar')
  await expect(bar).toContainText('お客さんに見えているメニューだよ')
  await expect(page.getByTestId('menu-item-name')).toHaveText(['LaRa ブレンド', 'BLT サンド'])
  await expect(page.getByTestId('menu-item-price')).toHaveText(['¥500', '¥980'])
  await expect(page.getByTestId('menu-item-allergy')).toHaveText(['特定原材料（9 品目）は使っていないよ', '小麦・卵 を使っているよ'])
  await page.screenshot({ path: `screenshots/${info.project.name}-club-preview-menu.png`, fullPage: true })
  // お店にもどる: 来たところ（お客さんのメニュー）へ
  await bar.getByRole('button', { name: 'お店にもどる' }).click()
  await expect(page).toHaveURL(/\/github\.io\/#\/shop-menu\/public$/)
  expect(errors, errors.join('\n')).toEqual([])
})

test('public menu: the shop sees what families eat most — the number of families only, and nothing while too few', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 準備がまだ（関数が何も返さない）: 何も出さない
  let popular: object | null = null
  await stubSupabase(page, { rpc: { club_menu_popular: () => popular } })
  await page.goto('#/shop-menu/public')
  await expect(page.getByText('3品（お客さんに見せている 2品）')).toBeVisible()
  const box = page.getByRole('region', { name: 'みんなの人気' })
  await expect(box).toHaveCount(0)
  // まだ少ない: いつ出るかだけを言う。数は出さない
  popular = { families: 0, min: 5, days: 90, items: [], pairs: [] }
  await page.reload()
  await expect(box).toContainText('「食べたよ」を押してくれた家族が、同じ品に 5 つ集まったら、ここに出るよ。')
  await expect(box.getByRole('listitem')).toHaveCount(0)
  await expect(box).not.toContainText(loose(/\d+家族/))
  // 集まった: 品の名前と、家族の数だけ。多い順。いっしょに食べる 2 つも
  popular = { families: 14, min: 5, days: 90,
    items: [{ id: 'm1', name: 'BLT サンド', section: 'sandwich', families: 11 }, { id: 'm2', name: 'LaRa ブレンド', section: 'drink', families: 8 }, { id: 'm3', name: '少なすぎる品', section: 'other', families: 2 }],
    pairs: [{ a: 'BLT サンド', b: 'LaRa ブレンド', families: 6 }] }
  await page.reload()
  await expect(box).toContainText('さいきん 90 日に、「食べたよ」を押してくれた家族の数だよ。だれが食べたかは、ララにも見えないよ。')
  await expect(box.getByRole('list').first().getByRole('listitem')).toHaveText([/^1BLT サンド11家族$/, /^2LaRa ブレンド8家族$/])
  await expect(box).toContainText('14家族')
  await expect(box).toContainText('いっしょに食べる家族が多いよ')
  await expect(box).toContainText('BLT サンド と LaRa ブレンド（6家族）')
  // サーバーがまちがえて少ない行を返しても、出さない
  await expect(box).not.toContainText('少なすぎる品')
  // 横にはみ出さない
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await box.evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await page.screenshot({ path: `screenshots/${info.project.name}-public-menu-popular.png` })
  expect(errors, errors.join('\n')).toEqual([])
})

test('public menu: the card for the tables is saved as a picture whose QR opens the customer menu', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // スマホの「共有」のかわり: 渡されたファイルの名前と形を覚える
  await page.addInitScript((touch) => {
    // ページ全体の写真を撮ると、Chromium が「指でさわれる画面」のまねをやめてしまうことがあるので、ここで決めておく
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => touch })
    const w = window as unknown as { __shared: string[] }
    w.__shared = []
    navigator.canShare = () => true
    navigator.share = async (d) => { for (const f of d?.files ?? []) w.__shared.push(`${f.name} ${f.type} ${f.size > 20_000}`) }
    // 角丸を描く命令が無い端末（iOS 15）でも描けること。大きい画面のほうで、ついでに確かめる
    if (!touch) delete (CanvasRenderingContext2D.prototype as { roundRect?: unknown }).roundRect
  }, info.project.name === 'phone' ? 5 : 0)
  await stubSupabase(page)
  await page.goto('#/shop-menu/public')
  await page.getByRole('button', { name: 'お店に置くカード（QR）を作る' }).click()
  await expect(page).toHaveURL(/#\/shop-menu\/public\/card$/)
  const card = page.getByTestId('shop-card')
  /** 出来た絵の大きさと、（x, y）から 1 枚ぶんの所にある QR の中身 */
  const read = async (x: number, y: number) => {
    const r = await card.evaluate(async (el, [x, y]) => {
      const img = el as HTMLImageElement
      await img.decode()
      const c = document.createElement('canvas')
      c.width = 620; c.height = 874
      const g = c.getContext('2d')!
      g.drawImage(img, x * 1240, y * 1748, 1240, 1748, 0, 0, 620, 874)
      const d = g.getImageData(0, 0, 620, 874).data
      let s = ''
      for (let i = 0; i < d.length; i += 4) s += d[i] > 127 ? '1' : '0'
      return { w: img.naturalWidth, h: img.naturalHeight, s }
    }, [x, y])
    const px = new Uint8ClampedArray(r.s.length * 4)
    for (let i = 0; i < r.s.length; i++) px.fill(r.s[i] === '1' ? 255 : 0, i * 4, i * 4 + 4)
    return { size: `${r.w}x${r.h}`, text: jsQR(px, 620, 874)?.data }
  }
  const menuUrl = new URL('club/#/menu', page.url().replace(/#.*$/, '')).href
  await expect(card).toBeVisible()
  expect(await read(0, 0)).toEqual({ size: '1240x1748', text: menuUrl })
  await page.screenshot({ path: `screenshots/${info.project.name}-shop-card.png`, fullPage: true })
  // 会員証のカード（LINE ログインの準備ができているビルドだけ選べる。テストのビルドは準備ずみ）
  await page.getByRole('group', { name: '開くもの' }).getByRole('button', { name: '会員証' }).click()
  await expect(card).toHaveAttribute('alt', 'カードの見本。会員証は、ここだよ')
  expect(await read(0, 0)).toEqual({ size: '1240x1748', text: menuUrl.replace('#/menu', '') })
  await page.screenshot({ path: `screenshots/${info.project.name}-shop-card-club.png`, fullPage: true })
  await page.getByRole('group', { name: '開くもの' }).getByRole('button', { name: 'メニュー' }).click()
  // A4 に 4 枚: 4 つとも読める
  await page.getByRole('button', { name: 'A4 に 4 枚' }).click()
  await expect(card).toHaveAttribute('width', '2480')
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) expect(await read(x, y)).toEqual({ size: '2480x3496', text: menuUrl })
  // 保存する: スマホは共有、パソコンはファイルに
  const download = info.project.name === 'desktop' ? page.waitForEvent('download') : null
  await page.getByRole('button', { name: '画像を保存する' }).click()
  if (download) {
    expect((await download).suggestedFilename()).toBe('lara-menu-card-a4.png')
    await expect(page.getByRole('status').filter({ hasText: '画像を保存したよ' })).toBeVisible()
  } else await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: string[] }).__shared)).toEqual(['lara-menu-card-a4.png image/png true'])
  expect(errors, errors.join('\n')).toEqual([])
})

/** お店のカレンダーで、その日のマスを押す（来月なら、月を送ってから） */
async function tapDay(page: Page, day: string) {
  const cell = page.locator(`[data-testid="shop-month"] [data-day="${day}"]`)
  if (!(await cell.count())) await page.getByRole('button', { name: '次の月' }).click()
  await cell.click()
}

test('shop calendar: the usual hours come first, then a day off, a day with other hours and an event — all by tapping a day, and a deleted one can be brought back', async ({ page }, info) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const shopCal: ShopCal = { hours: null, days: [], writes: [] }
  await stubSupabase(page, { shopCal })
  await page.goto('#/settings')
  await page.getByRole('link', { name: loose(/お店のカレンダー/) }).click()
  await expect(page.getByRole('heading', { name: 'お店のカレンダー' })).toBeVisible()
  // はじめは、いつもの時間から。月の表は、まだ出さない
  await expect(page.getByTestId('shop-month')).toHaveCount(0)
  await page.getByRole('button', { name: 'いつもの時間を入れる' }).click()
  const week = page.getByRole('dialog', { name: 'いつもの時間' })
  await expect(week.getByTestId('shop-week-row')).toHaveCount(7)
  // 火曜は定休日。月曜の時間を変えると、ほかの日にも 1 回でそろえられる
  await week.locator('label').filter({ has: page.getByRole('switch', { name: '火曜にあける' }) }).click()
  await expect(week.getByLabel('火曜のあける時間')).toHaveCount(0)
  await week.getByLabel('月曜のあける時間').fill('09:30')
  await week.getByRole('button', { name: loose(/月曜と同じ時間にする/) }).click()
  await expect(week.getByLabel('日曜のあける時間')).toHaveValue('09:30')
  // しめる時間が先だと、保存できない
  await week.getByLabel('水曜のしめる時間').fill('09:00')
  await expect(week.getByRole('alert')).toHaveText('水曜の時間を、たしかめてね')
  await expect(week.getByRole('button', { name: '保存する' })).toBeDisabled()
  await week.getByLabel('水曜のしめる時間').fill('18:00')
  await week.getByLabel('オープンの日').fill(iso(daysAgo(20)))
  await page.screenshot({ path: `screenshots/${info.project.name}-shop-calendar-hours.png` })
  await week.getByRole('button', { name: '保存する' }).click()
  await expect(week).toHaveCount(0)
  const day = { o: '09:30', c: '18:00' }
  expect(shopCal.writes).toEqual([{ what: 'POST hours', body: { shop_id: (fixtures.shop_members[0] as { shop_id: string }).shop_id, week: [day, day, null, day, day, day, day], since: iso(daysAgo(20)), note: '' } }])
  await expect(page.getByTestId('shop-usual')).toHaveText(loose(/月・水・木・金・土・日.*09:30〜18:00.*火.*お休み/))

  // お休み: 2 日間。火曜でない日から
  const at = [9, 10, 11].map((n) => iso(daysAgo(-n))).find((d) => ![1, 2].includes(new Date(`${d}T00:00:00`).getDay()))!
  const next = iso(new Date(new Date(`${at}T00:00:00`).getTime() + 30 * 3_600_000))
  await tapDay(page, at)
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByTestId('shop-day-time')).toContainText('09:30〜18:00')
  await sheet.getByRole('button', { name: 'お休み' }).click()
  await sheet.getByLabel('何日まで').fill(next)
  await sheet.getByLabel('わけ').fill('連休のお休み')
  await sheet.getByRole('button', { name: '保存する' }).click()
  await expect(sheet).toHaveCount(0)
  expect(shopCal.writes.at(-1)).toMatchObject({ what: 'POST days', body: { kind: 'closed', day: at, last_day: next, opens: null, closes: null, title: '連休のお休み', note: '' } })
  await expect(page.locator(`[data-day="${at}"]`)).toHaveAttribute('data-state', 'closed')
  await expect(page.getByTestId('shop-day-row')).toHaveText(loose(/お休み（連休のお休み）/))

  // 同じ日に、イベントも。名前を入れるまでは保存できない
  await tapDay(page, at)
  await sheet.getByRole('button', { name: 'この日に、ほかのことも入れる' }).click()
  await sheet.getByRole('button', { name: 'イベント・お知らせ' }).click()
  await expect(sheet).toContainText('お店の時間は変わらないよ')
  await expect(sheet.getByRole('button', { name: '保存する' })).toBeDisabled()
  await sheet.getByLabel('名前').fill('クッキーづくり')
  await sheet.getByLabel('はじまる時間').fill('14:00')
  await sheet.getByLabel('くわしく').fill('材料がなくなったら、おしまい')
  await page.screenshot({ path: `screenshots/${info.project.name}-shop-calendar-event.png` })
  await sheet.getByRole('button', { name: '保存する' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTestId('shop-day-row')).toHaveCount(2)
  await expect(page.getByTestId('shop-day-row').filter({ hasText: 'クッキーづくり' })).toContainText('14:00 から')
  expect(await mismatchedLabels(page)).toEqual([])
  await page.screenshot({ path: `screenshots/${info.project.name}-shop-calendar.png`, fullPage: true })

  // 直す: 一覧の「直す」から。変えなければ「変更なし」
  await page.getByRole('button', { name: '直す: クッキーづくり' }).click()
  await expect(sheet.getByRole('button', { name: '変更なし' })).toBeVisible()
  await sheet.getByLabel('おわる時間').fill('16:00')
  await sheet.getByRole('button', { name: '保存する' }).click()
  await expect(page.getByTestId('shop-day-row').filter({ hasText: 'クッキーづくり' })).toContainText('14:00〜16:00')

  // 削除: すぐ消えて、6 秒は元に戻せる
  await page.getByRole('button', { name: '直す: クッキーづくり' }).click()
  await sheet.getByRole('button', { name: 'カレンダーから削除する' }).click()
  await expect(page.getByTestId('shop-day-row')).toHaveCount(1)
  await page.getByRole('button', { name: '元に戻す' }).click()
  await expect(page.getByTestId('shop-day-row')).toHaveCount(2)
  expect(shopCal.writes.some((w) => w.what === 'DELETE days')).toBe(false)
  await page.getByRole('button', { name: '直す: 連休のお休み' }).click()
  await sheet.getByRole('button', { name: 'カレンダーから削除する' }).click()
  await expect.poll(() => shopCal.writes.at(-1)?.what, { timeout: 12_000 }).toBe('DELETE days')
  await expect(page.locator(`[data-day="${at}"]`)).toHaveAttribute('data-state', 'open')

  // お客さんの画面で見る: 見本の会員証で、同じカレンダーが開く。「お店にもどる」で帰ってくる
  await page.getByTestId('shop-calendar-open-club').click()
  await expect(page.getByTestId('club-staff-bar')).toContainText('お客さんに見えているカレンダーだよ')
  await expect(page.getByTestId('shop-day-row')).toContainText(['クッキーづくり'])
  await page.getByRole('button', { name: 'お店にもどる' }).click()
  await expect(page).toHaveURL(/#\/settings\/calendar$/)
  await expect(page.getByTestId('shop-usual')).toBeVisible()
  expect(errors, errors.join('\n')).toEqual([])
})

test('shop calendar: before the database has the tables, the page says it is coming', async ({ page }) => {
  await stubSupabase(page, { shopCal: { missing: true, hours: null, days: [], writes: [] } })
  await page.goto('#/settings/calendar')
  await expect(page.getByText('もうすぐ使えるようになるよ')).toBeVisible()
  await expect(page.getByRole('button', { name: 'いつもの時間を入れる' })).toHaveCount(0)
})
