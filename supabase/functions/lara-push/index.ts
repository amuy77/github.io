// LaRa からのお知らせ（プッシュ通知）を送る。
//  - 定期（15 分ごと。pg_cron → pg_net が x-lara-cron 付きで呼ぶ）: 朝の時刻になった端末に、今日の宮崎の天気とひとことを送る。
//    月曜は「手紙が届いたよ」も。同じ日に 2 回は送らない（push_log）。
//    同じ定期の中で、お客さんとの会話が今月の上限に近づいた・こえたお店の人にも知らせる（月に 1 回ずつ。日本時間 7〜21 時だけ）。
//  - アプリから（ログインした人が呼ぶ）: { action: 'test' } でその人の端末にためしの 1 通を送る。
// 秘密（Edge Function Secrets）: LARA_VAPID_PUBLIC_KEY / LARA_VAPID_PRIVATE_KEY / LARA_PUSH_CRON_SECRET。任意で LARA_VAPID_SUBJECT。
// 定期の呼び出しはユーザーの JWT を持たないので、この関数は verify_jwt = false。入口で自分で確かめる。
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.117.2'
import { cors, json, jsonError } from '../_shared/cors.ts'
import { requireStaff } from '../_shared/auth.ts'
import { admin, sameSecret } from '../_shared/server.ts'
import { SHOP_PLACE, forecastUrl, parseDay, type WeatherDay } from '../_shared/jma.ts'
import { CAP_USD, TEST_MESSAGE, capHours, capMessage, jstParts, morningDue, morningMessage, type CapLevel, type PushMessage } from '../_shared/pushText.ts'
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

/**
 * お客さんとの会話の、今月の上限の知らせ。8 割をこえた・上限をこえたお店の人の端末に、月に 1 回ずつ送る。
 * データベースが「いま知らせるお店」を返すときに、しるしも付ける（同時に 2 回動いても、送るのは 1 回）。
 * お客さんの会話の準備（SQL）がまだのときは、関数が無いので、何もしない。ここで何が起きても、朝のお知らせは止めない
 */
async function runClubCap(db: SupabaseClient, v: Vapid): Promise<{ shops: number; sent: number }> {
  if (!capHours(jstParts(Date.now()))) return { shops: 0, sent: 0 }
  const due = await db.rpc('club_talk_alert_claim', { p_near_usd: CAP_USD.near, p_over_usd: CAP_USD.over })
  if (due.error) {
    // PGRST202 = 関数がまだ無い（準備がまだ）。それ以外は、記録だけ残す
    if (due.error.code !== 'PGRST202') console.error('lara-push cap', due.error.message)
    return { shops: 0, sent: 0 }
  }
  const rows = ((due.data ?? []) as { shop_id: string; level: string }[]).filter((r) => r.level === 'near' || r.level === 'over')
  let sent = 0
  for (const r of rows) {
    const members = await db.from('shop_members').select('user_id').eq('shop_id', r.shop_id)
    const ids = ((members.data ?? []) as { user_id: string }[]).map((m) => m.user_id)
    if (members.error || !ids.length) continue
    const subs = await db.from('push_subscriptions').select(SUB_COLS).lt('fail_count', MAX_FAILS).in('user_id', ids)
    if (subs.error) continue
    for (const s of (subs.data ?? []) as Sub[]) if (await deliver(db, s, capMessage(r.level as CapLevel), v) === 'ok') sent++
  }
  return { shops: rows.length, sent }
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
    // 上限の知らせは、朝のお知らせとは別に試す（こちらが失敗しても、朝のお知らせは送る）
    let cap = { shops: 0, sent: 0 }
    try { cap = await runClubCap(db, v) } catch (e) { console.error('lara-push cap', e instanceof Error ? e.message : e) }
    try { return json(req, 200, { ...(await runMorning(db, v)), cap }) } catch (e) { console.error('lara-push', e instanceof Error ? e.message : e); return jsonError(req, 500, 'FAILED', 'failed') }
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
