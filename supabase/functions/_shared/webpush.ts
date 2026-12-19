// Web Push（RFC 8030）を送る: VAPID の署名（RFC 8292）と、本文の暗号化（RFC 8291・aes128gcm）。
// WebCrypto だけで書いてあるので、Edge Function（Deno）でもテスト（Node）でも同じに動く。外のライブラリは使わない。

/** 端末 1 台ぶんの宛先（ブラウザの PushSubscription から取った値。どれも base64url） */
export interface PushTarget { endpoint: string; p256dh: string; auth: string }
/** サーバーの鍵。publicKey = 点の生の形（65 バイト）、privateKey = d（32 バイト）。どちらも base64url */
export interface Vapid { publicKey: string; privateKey: string; subject: string }
export interface PushResult { ok: boolean; status: number; /** 宛先がもう無い（購読が切れた）。行を消してよい */ gone: boolean }

type Bytes = Uint8Array<ArrayBuffer>
const enc = new TextEncoder()
const bytes = (n: number): Bytes => new Uint8Array(new ArrayBuffer(n))

export function b64u(b: ArrayBuffer | Uint8Array): string {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b)
  let s = ''
  for (const x of u) s += String.fromCharCode(x)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export function unb64u(s: string): Bytes {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='))
  const out = bytes(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
function concat(...parts: Uint8Array[]): Bytes {
  const out = bytes(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
const text = (s: string): Bytes => concat(enc.encode(s))

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, len: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8))
}

/** 本文は 1 レコードに収める（プッシュのサービスは 4096 バイトまで）。これより長い本文は送らない */
export const MAX_PAYLOAD = 3000
const RECORD_SIZE = 4096

/**
 * 本文を暗号化する（aes128gcm）。返すのは、そのまま POST する本体（ヘッダ 86 バイト + 暗号文）。
 * salt と使い捨ての鍵は、ふだんは毎回新しく作る（外から渡すのはテストのときだけ）
 */
export async function encryptPayload(target: Pick<PushTarget, 'p256dh' | 'auth'>, plaintext: Uint8Array, fixed: { salt?: Uint8Array; localKey?: CryptoKeyPair } = {}): Promise<Bytes> {
  if (plaintext.length > MAX_PAYLOAD) throw new Error('push payload too long')
  const uaPublic = unb64u(target.p256dh), authSecret = unb64u(target.auth)
  if (uaPublic.length !== 65 || uaPublic[0] !== 4 || authSecret.length !== 16) throw new Error('bad push subscription keys')
  const local = fixed.localKey ?? await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256))
  // RFC 8291 3.4: 端末の秘密（auth）と ECDH の結果から、この 1 通ぶんの元の鍵を作る
  const ikm = await hkdf(authSecret, ecdh, concat(text('WebPush: info\0'), uaPublic, asPublic), 32)
  const salt = fixed.salt ? concat(fixed.salt) : crypto.getRandomValues(bytes(16))
  // RFC 8188 2.2–2.3: 暗号の鍵と nonce
  const cek = await hkdf(salt, ikm, text('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, text('Content-Encoding: nonce\0'), 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  // 最後のレコードのしるし 0x02 を付けて、1 レコードで暗号化する
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(plaintext, new Uint8Array([2]))))
  const header = bytes(16 + 4 + 1 + asPublic.length)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, RECORD_SIZE)
  header[20] = asPublic.length
  header.set(asPublic, 21)
  return concat(header, sealed)
}

function vapidKey(v: Vapid): Promise<CryptoKey> {
  const pub = unb64u(v.publicKey)
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('bad VAPID public key')
  return crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: v.privateKey, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)) }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
}

/** Authorization ヘッダ（vapid t=…, k=…）。宛先のサービスごとに署名する。期限は 12 時間 */
export async function vapidAuth(endpoint: string, v: Vapid, now = Date.now()): Promise<string> {
  const part = (o: object) => b64u(enc.encode(JSON.stringify(o)))
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: v.subject })}`
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await vapidKey(v), text(unsigned))
  return `vapid t=${unsigned}.${b64u(sig)}, k=${v.publicKey}`
}

/** 送ってよい宛先か。プッシュのサービス（Apple・Google・Mozilla・Microsoft）だけ。ほかの URL には送らない */
export function isPushEndpoint(endpoint: string): boolean {
  let u: URL
  try { u = new URL(endpoint) } catch { return false }
  if (u.protocol !== 'https:' || u.port !== '' || u.username || u.password) return false
  const h = u.hostname
  return h === 'fcm.googleapis.com' || h === 'updates.push.services.mozilla.com' || h.endsWith('.push.apple.com') || h.endsWith('.notify.windows.com')
}

/** 1 台に 1 通送る。本文は JSON（title・body・url・tag）。届け先が消えていたら gone */
export async function sendPush(target: PushTarget, payload: object, v: Vapid, opts: { ttl?: number; urgency?: 'very-low' | 'low' | 'normal' | 'high'; fetch?: typeof fetch } = {}): Promise<PushResult> {
  if (!isPushEndpoint(target.endpoint)) return { ok: false, status: 0, gone: true }
  const body = await encryptPayload(target, enc.encode(JSON.stringify(payload)))
  const res = await (opts.fetch ?? fetch)(target.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidAuth(target.endpoint, v), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(opts.ttl ?? 6 * 3600), Urgency: opts.urgency ?? 'normal' },
    body,
  })
  return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410 }
}

/** 新しい鍵の組を作る（最初の準備で 1 回だけ使う） */
export async function generateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return { publicKey: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)), privateKey: jwk.d! }
}
