import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import type { PushSubscriptionRow } from '@/lib/supabase/database.types'

/**
 * LaRa からのお知らせ（プッシュ通知）の、端末の側。
 * ブラウザに「この端末へ送ってよい」という宛先（購読）を作ってもらい、それを push_subscriptions に 1 行で残す。
 * 送るのはサーバー（Edge Function lara-push）。ここでは受け取る準備と、設定の読み書きだけ
 */
const VAPID_PUBLIC_KEY: string = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? ''
/** お知らせの準備ができているビルドか（公開鍵が入っているときだけ、設定に「お知らせ」を出す） */
export const pushConfigured = isSupabaseConfigured && VAPID_PUBLIC_KEY.length > 80

/** この端末にお知らせを出せるか。needs-install = iPhone・iPad で、まだホーム画面に追加していない */
export type PushSupport = 'ok' | 'needs-install' | 'unsupported'
export function pushSupport(): PushSupport {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'unsupported'
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'ok'
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  return ios && !standalone ? 'needs-install' : 'unsupported'
}

/** うまくいかなかった理由（画面で LaRa の言葉にする） */
export type PushProblem = 'denied' | 'not-ready' | 'no-table'
export class PushError extends Error {
  constructor(public problem: PushProblem) { super(problem) }
}
export const pushProblemText: Record<PushProblem, string> = {
  denied: 'お知らせが「許可しない」になってるみたい',
  'not-ready': 'アプリの準備がまだみたい。開き直して、もう一度ためしてね',
  'no-table': 'お知らせの準備がまだみたい（データベースの更新待ち）',
}

/** 表がまだ無いときのエラー（マイグレーション前） */
const tableMissing = (e: unknown) => { const c = (e as { code?: string } | null)?.code; return c === 'PGRST205' || c === '42P01' }

function keyBytes(b64u: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64u.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64u.length / 4) * 4, '='))
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
const sameBytes = (a: ArrayBuffer | null | undefined, b: Uint8Array) => { if (!a) return false; const x = new Uint8Array(a); return x.length === b.length && x.every((v, i) => v === b[i]) }

/** 動いているサービスワーカー。入れた直後でまだ動き出していないときは、少しだけ待つ */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg) return null
  if (reg.active) return reg
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 4000))])
}

/** 一覧で見分けるための、端末のざっくりした名前 */
export function deviceName(ua = navigator.userAgent): string {
  if (/iPhone|iPod/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)) return 'iPad'
  if (/Android/.test(ua)) return 'Android'
  if (/Macintosh/.test(ua)) return 'Mac'
  if (/Windows/.test(ua)) return 'Windows'
  return 'ブラウザ'
}

export interface PushDevice {
  /** この端末の宛先（ブラウザが持っている購読）。無ければ null */
  endpoint: string | null
  /** その宛先の、自分の行（お知らせがオンなら在る） */
  row: PushSubscriptionRow | null
  /** 表がまだ無い（データベースの準備前） */
  noTable: boolean
}

/** この端末の今の様子: 購読があるか、それが自分の行として残っているか */
export async function readPushDevice(): Promise<PushDevice> {
  const none: PushDevice = { endpoint: null, row: null, noTable: false }
  if (pushSupport() !== 'ok') return none
  const sub = await (await registration())?.pushManager.getSubscription()
  if (!sub) return none
  const { data, error } = await getSupabase().from('push_subscriptions').select('*').eq('endpoint', sub.endpoint).maybeSingle()
  if (error) { if (tableMissing(error)) return { endpoint: sub.endpoint, row: null, noTable: true }; throw error }
  return { endpoint: sub.endpoint, row: (data as PushSubscriptionRow | null) ?? null, noTable: false }
}

/** 許可を聞く。押した操作の中で、待たずにすぐ呼ぶこと（iPhone は、押した直後でないと聞けない） */
export function askPushPermission(): Promise<NotificationPermission> {
  try { return Promise.resolve(Notification.requestPermission()) } catch { return Promise.resolve('denied') }
}

/** お知らせをオンにする: もらった許可（askPushPermission の結果）を確かめ、宛先を作って、行に残す */
export async function enablePush(permission: Promise<NotificationPermission>): Promise<PushSubscriptionRow> {
  if ((await permission) !== 'granted') throw new PushError('denied')
  const reg = await registration()
  if (!reg) throw new PushError('not-ready')
  const key = keyBytes(VAPID_PUBLIC_KEY)
  let sub = await reg.pushManager.getSubscription()
  // 前の鍵で作った宛先が残っていたら、作り直す（鍵がちがうと届かない）
  if (sub && !sameBytes(sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const keys = sub.toJSON().keys
  if (!keys?.p256dh || !keys.auth) throw new PushError('not-ready')
  // 設定（朝・手紙・時刻）は書かない: はじめては表の初期値、2 回目からは前の設定のまま
  const { data, error } = await getSupabase().from('push_subscriptions')
    .upsert({ endpoint: sub.endpoint, p256dh: keys.p256dh, auth: keys.auth, device: deviceName(), fail_count: 0 }, { onConflict: 'user_id,endpoint' })
    .select('*').single()
  if (error) { if (tableMissing(error)) throw new PushError('no-table'); throw error }
  return data as PushSubscriptionRow
}

/** お知らせをオフにする: 行を消して、宛先も手放す */
export async function disablePush(): Promise<void> {
  if (!pushConfigured || pushSupport() !== 'ok') return
  const sub = await (await registration())?.pushManager.getSubscription()
  if (!sub) return
  const { error } = await getSupabase().from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  if (error && !tableMissing(error)) throw error
  await sub.unsubscribe()
}

/** ログアウトするとき: 宛先を手放すのを、行を消すのと同時に始める（圏外で行を消せなくても、この端末にはもう届かない。残った行は、届かないと分かったときに消える） */
export async function forgetPush(): Promise<void> {
  if (!pushConfigured || pushSupport() !== 'ok') return
  const sub = await (await registration())?.pushManager.getSubscription()
  if (!sub) return
  const { endpoint } = sub
  await Promise.allSettled([sub.unsubscribe(), getSupabase().from('push_subscriptions').delete().eq('endpoint', endpoint)])
}

/** 端末ごとの設定を変える */
export async function updatePushPrefs(id: string, patch: Partial<Pick<PushSubscriptionRow, 'morning' | 'weekly' | 'morning_time'>>): Promise<PushSubscriptionRow> {
  const { data, error } = await getSupabase().from('push_subscriptions').update(patch).eq('id', id).select('*').single()
  if (error) throw error
  return data as PushSubscriptionRow
}

/** この端末に、ためしの 1 通を送ってもらう。届いたら true */
export async function sendTestPush(endpoint: string): Promise<boolean> {
  const { data, error } = await getSupabase().functions.invoke<{ sent?: number }>('lara-push', { body: { action: 'test', endpoint } })
  if (error) throw error
  return (data?.sent ?? 0) > 0
}
