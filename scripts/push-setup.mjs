// LaRa からのお知らせ（プッシュ通知）の鍵と合言葉を、本番の Supabase に入れる（最初の 1 回。鍵を作り直したいときにも使える）。
//   使い方: SUPABASE_ACCESS_TOKEN=… node scripts/push-setup.mjs
// やること:
//   1. 鍵の組（VAPID）と、定期実行の合言葉を、その場で新しく作る
//   2. 秘密の値（LARA_VAPID_PRIVATE_KEY・LARA_PUSH_CRON_SECRET）は Edge Function Secrets と Vault にだけ入れる。画面にもファイルにも出さない
//   3. 公開してよい鍵（VAPID の公開鍵）だけを表示する → .env の VITE_VAPID_PUBLIC_KEY に書く
// 鍵を作り直すと、前の鍵でオンにした端末には届かなくなる（アプリでもう一度オンにすれば直る）。
import { webcrypto as crypto } from 'node:crypto'

const REF = process.env.SUPABASE_PROJECT_REF || 'bzwwprtctvwinkesdfks'
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN
if (!TOKEN) { console.error('SUPABASE_ACCESS_TOKEN がありません'); process.exit(1) }

const b64u = (buf) => Buffer.from(buf).toString('base64url')
async function api(path, body) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  // 失敗しても、送った中身（秘密）は出さない。状態だけ
  if (!res.ok) throw new Error(`${path} → ${res.status}`)
  return res.json().catch(() => null)
}

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const publicKey = b64u(await crypto.subtle.exportKey('raw', pair.publicKey))
const privateKey = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d
const cronSecret = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex')

await api('/secrets', [
  { name: 'LARA_VAPID_PUBLIC_KEY', value: publicKey },
  { name: 'LARA_VAPID_PRIVATE_KEY', value: privateKey },
  { name: 'LARA_PUSH_CRON_SECRET', value: cronSecret },
])
// 合言葉は 16 進の文字だけなので、そのまま SQL の文字として書ける
await api('/database/query', { query: `
  do $$ declare sid uuid; begin
    select id into sid from vault.secrets where name = 'lara_push_cron';
    if sid is null then perform vault.create_secret('${cronSecret}', 'lara_push_cron', 'lara-push の定期実行の合言葉');
    else perform vault.update_secret(sid, '${cronSecret}'); end if;
  end $$;` })

console.log('入れたよ: Edge Function Secrets（LARA_VAPID_PUBLIC_KEY / LARA_VAPID_PRIVATE_KEY / LARA_PUSH_CRON_SECRET）と Vault（lara_push_cron）')
console.log('公開鍵（.env の VITE_VAPID_PUBLIC_KEY に書く。公開してよい値）:')
console.log(publicKey)
