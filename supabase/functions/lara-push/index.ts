// LaRa からのお知らせ（プッシュ通知）を送る。
//  - 定期（15 分ごと。pg_cron → pg_net が x-lara-cron 付きで呼ぶ）: 朝の時刻になった端末に、今日の宮崎の天気とひとことを送る。
//    月曜は「手紙が届いたよ」も。同じ日に 2 回は送らない（push_log）。
//  - アプリから（ログインした人が呼ぶ）: { action: 'test' } でその人の端末にためしの 1 通を送る。
// 秘密（Edge Function Secrets）: LARA_VAPID_PUBLIC_KEY / LARA_VAPID_PRIVATE_KEY / LARA_PUSH_CRON_SECRET。任意で LARA_VAPID_SUBJECT。
// 定期の呼び出しはユーザーの JWT を持たないので、この関数は verify_jwt = false。入口で自分で確かめる。
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.117.2'
import { cors, json, jsonError } from '../_shared/cors.ts'
import { requireStaff } from '../_shared/auth.ts'
import { SHOP_PLACE, forecastUrl, parseDay, type WeatherDay } from '../_shared/jma.ts'
import { TEST_MESSAGE, jstParts, morningDue, morningMessage, type PushMessage } from '../_shared/pushText.ts'
import { rainEffect, weatherAverages, type RainEffect, type SkyKind, type SoldDay } from '../_shared/weatherSales.ts'
import { sendPush, type Vapid } from '../_shared/webpush.ts'

interface Sub { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; morning: boolean; morning_time: string; weekly: boolean; fail_count: number }
const SUB_COLS = 'id,user_id,endpoint,p256dh,auth,morning,morning_time,weekly,fail_count'
/** 続けてこれだけ届かなかった端末には、もう送らない（アプリでもう一度オンにすると 0 に戻る） */
const MAX_FAILS = 5

function vapid(): Vapid | null {
  const publicKey = Deno.env.get('LARA_VAPID_PUBLIC_KEY'), privateKey = Deno.env.get('LARA_VAPID_PRIVATE_KEY')
  if (!publicKey || !privateKey) return null
  return { publicKey, privateKey, subject: Deno.env.get('LARA_VAPID_SUBJECT') || 'https://amuy77.github.io/github.io/' }
}

/** RLS を越えて読むクライアント（全員の端末を見るのは定期の実行だけ） */
function admin(): SupabaseClient | null {
  let key = ''
  try { const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>; key = keys.default ?? Object.values(keys)[0] ?? '' } catch { /* 下の古い名前へ */ }
  key ||= Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  return key ? createClient(Deno.env.get('SUPABASE_URL')!, key, { auth: { persistSession: false } }) : null
}

/** 長さをそろえてから比べる（合言葉の長さや中身を、かかる時間から読まれないように） */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
  const [x, y] = await Promise.all([h(a), h(b)])
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}

/** 1 台に送って、結果を行に残す。宛先が消えていたら行ごと消す */
async function deliver(db: SupabaseClient, s: Sub, msg: PushMessage, v: Vapid): Promise<'ok' | 'gone' | 'failed'> {
  let r: { ok: boolean; gone: boolean }
  try { r = await sendPush(s, msg, v) } catch { r = { ok: false, gone: false } }
  if (r.ok) { await db.from('push_subscriptions').update({ fail_count: 0, last_ok_at: new Date().toISOString() }).eq('id', s.id); return 'ok' }
  if (r.gone) { await db.from('push_subscriptions').delete().eq('id', s.id); return 'gone' }
  await db.from('push_subscriptions').update({ fail_count: s.fail_count + 1 }).eq('id', s.id)
  return 'failed'
}

/** 今日の予報（宮崎）。読めなければ null（天気のことは言わないだけ） */
async function todayForecast(date: string, nowIso: string): Promise<WeatherDay | null> {
  try {
    const res = await fetch(forecastUrl(SHOP_PLACE), { signal: AbortSignal.timeout(8000) })
    return res.ok ? parseDay(await res.json(), SHOP_PLACE, date, nowIso) : null
  } catch { return null }
}

/** その人の「雨の日の売れ方」（直近 90 日）。記録が足りなければ null */
async function rainEffectOf(db: SupabaseClient, userId: string, today: string): Promise<RainEffect | null> {
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - 90 * 86_400_000).toISOString().slice(0, 10)
  const [logs, skies] = await Promise.all([
    db.from('menu_logs').select('log_date, menu_log_items(sold_count)').eq('user_id', userId).gte('log_date', since).lt('log_date', today),
    db.from('day_weather').select('day, sky').eq('user_id', userId).gte('day', since).lt('day', today),
  ])
  if (logs.error || skies.error) return null
  const skyOf = new Map(((skies.data ?? []) as { day: string; sky: SkyKind }[]).map((r) => [r.day, r.sky]))
  return rainEffect(weatherAverages((logs.data ?? []) as SoldDay[], (d) => skyOf.get(d)))
}

/** 定期の実行: 朝の時刻になった端末に送る */
async function runMorning(db: SupabaseClient, v: Vapid) {
  const now = jstParts(Date.now())
  const { data, error } = await db.from('push_subscriptions').select(SUB_COLS).lt('fail_count', MAX_FAILS).or('morning.eq.true,weekly.eq.true')
  if (error) throw new Error(error.message)
  const due = ((data ?? []) as Sub[]).flatMap((s) => { const want = morningDue(s, now); return want ? [{ s, want }] : [] })
  if (!due.length) return { due: 0, sent: 0 }
  const done = await db.from('push_log').select('subscription_id').eq('kind', 'morning').eq('key', now.date).in('subscription_id', due.map((d) => d.s.id))
  if (done.error) throw new Error(done.error.message)
  const sentTo = new Set(((done.data ?? []) as { subscription_id: string }[]).map((r) => r.subscription_id))
  const todo = due.filter((d) => !sentTo.has(d.s.id))
  if (!todo.length) return { due: due.length, sent: 0 }

  const day = todo.some((d) => d.want.weather) ? await todayForecast(now.date, now.iso) : null
  const wet = day?.sky === 'rain' || day?.sky === 'snow'
  const rainOf = new Map<string, RainEffect | null>()
  let sent = 0, skipped = 0
  for (const { s, want } of todo) {
    if (want.weather && wet && !rainOf.has(s.user_id)) rainOf.set(s.user_id, await rainEffectOf(db, s.user_id, now.date))
    const msg = morningMessage({ place: SHOP_PLACE.name, day, rain: rainOf.get(s.user_id), ...want })
    // 言うことが無い（天気が読めず、手紙の日でもない）ときは、しるしを付けずに次の回でもう一度ためす
    if (!msg) { skipped++; continue }
    // 先にしるしを付ける（同時に 2 回動いても、送るのは先に付けられたほうだけ）
    const mark = await db.from('push_log').insert({ subscription_id: s.id, kind: 'morning', key: now.date })
    if (mark.error) continue
    if (await deliver(db, s, msg, v) === 'ok') sent++
  }
  // 古いしるしは片づける（40 日より前）
  await db.from('push_log').delete().lt('sent_at', new Date(Date.now() - 40 * 86_400_000).toISOString())
  return { due: due.length, sent, skipped }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) })
  if (req.method !== 'POST') return jsonError(req, 405, 'METHOD_NOT_ALLOWED', 'POST only')
  const v = vapid()
  if (!v) return jsonError(req, 503, 'NOT_READY', 'お知らせの準備がまだです')

  // 定期の実行（合言葉つき）
  const cron = req.headers.get('x-lara-cron')
  if (cron !== null) {
    const secret = Deno.env.get('LARA_PUSH_CRON_SECRET') ?? ''
    if (!secret || !(await sameSecret(cron, secret))) return jsonError(req, 401, 'UNAUTHORIZED', 'not allowed')
    const db = admin()
    if (!db) return jsonError(req, 503, 'NOT_READY', 'no server key')
    try { return json(req, 200, await runMorning(db, v)) } catch (e) { console.error('lara-push', e instanceof Error ? e.message : e); return jsonError(req, 500, 'FAILED', 'failed') }
  }

  // アプリから: ためしに送る（自分の端末だけ。RLS が効いたクライアントで読む）
  const user = await requireStaff(req)
  if (!user) return jsonError(req, 401, 'UNAUTHORIZED', 'ログインが必要です')
  let body: { action?: string; endpoint?: string }
  try { body = await req.json() } catch { return jsonError(req, 400, 'BAD_REQUEST', 'JSON が読めません') }
  if (body.action !== 'test') return jsonError(req, 400, 'BAD_REQUEST', 'unknown action')
  let q = user.supabase.from('push_subscriptions').select(SUB_COLS).eq('user_id', user.userId)
  if (typeof body.endpoint === 'string') q = q.eq('endpoint', body.endpoint)
  const { data, error } = await q.limit(10)
  if (error) return jsonError(req, 500, 'DB_ERROR', 'データを読めませんでした')
  const subs = (data ?? []) as Sub[]
  if (!subs.length) return jsonError(req, 404, 'NO_DEVICE', 'お知らせを受け取る端末がありません')
  const results = await Promise.all(subs.map((s) => deliver(user.supabase, s, TEST_MESSAGE, v)))
  return json(req, 200, { sent: results.filter((r) => r === 'ok').length, failed: results.filter((r) => r !== 'ok').length })
})
