// 裏方（Claude の定期処理「LaRa AI ワーカー」）を、いま 1 回動かす。
//  - 呼ぶのはデータベースだけ（pg_cron → public.wake_ai_workers() → pg_net。x-lara-cron 付き）。待っている仕事があるときだけ呼ばれる。
//  - アプリからは呼べない（起こしすぎると、Claude のプランの使用量が減るため）。
// 秘密（Edge Function Secrets）: LARA_PUSH_CRON_SECRET（lara-push と同じ合言葉）と、
//   LARA_WORKER_FIRST_URL / LARA_WORKER_FIRST_TOKEN（一次）、LARA_WORKER_DEEP_URL / LARA_WORKER_DEEP_TOKEN（精読）。
// データベースはユーザーの JWT を持たないので、この関数は verify_jwt = false。入口で自分で確かめる。
import { json, jsonError } from '../_shared/cors.ts'
import { admin, sameSecret } from '../_shared/server.ts'
import { fireStatus, fireTarget, isWorker, type Worker } from '../_shared/wake.ts'

async function fire(worker: Worker): Promise<string> {
  const to = fireTarget(worker, (name) => Deno.env.get(name))
  if (!to) return 'NO_TOKEN'
  try {
    const res = await fetch(to.url, { method: 'POST', headers: to.headers, signal: AbortSignal.timeout(15_000) })
    // 中身（セッションの URL）は使わないし、記録にも残さない
    try { await res.body?.cancel() } catch { /* noop */ }
    return fireStatus(res.status)
  } catch { return 'NO_ANSWER' }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return jsonError(req, 405, 'METHOD_NOT_ALLOWED', 'POST only')
  const secret = Deno.env.get('LARA_PUSH_CRON_SECRET') ?? ''
  if (!secret || !(await sameSecret(req.headers.get('x-lara-cron') ?? '', secret))) return jsonError(req, 401, 'UNAUTHORIZED', 'not allowed')
  let body: { worker?: unknown }
  try { body = await req.json() } catch { return jsonError(req, 400, 'BAD_REQUEST', 'JSON が読めません') }
  const worker = body?.worker
  if (!isWorker(worker)) return jsonError(req, 400, 'BAD_REQUEST', 'unknown worker')
  const db = admin()
  if (!db) return jsonError(req, 503, 'NOT_READY', 'no server key')

  const status = await fire(worker)
  const { error } = await db.from('ai_worker_wakes').update({ ok: status === 'OK', status }).eq('worker', worker)
  if (error) console.error('wake-worker', worker, 'could not save the result', error.code)
  if (status !== 'OK') console.error('wake-worker', worker, status)
  return json(req, 200, { worker, status })
})
