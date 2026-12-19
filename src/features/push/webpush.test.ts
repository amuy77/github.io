import { describe, expect, it } from 'vitest'
import { b64u, encryptPayload, generateVapidKeys, isPushEndpoint, sendPush, unb64u, vapidAuth } from '../../../supabase/functions/_shared/webpush.ts'

const enc = new TextEncoder(), dec = new TextDecoder()
const ecdh = { name: 'ECDH', namedCurve: 'P-256' } as const

/** 端末の側: 届いた本体を、端末の秘密鍵と auth でほどく（RFC 8291 の受け取り方） */
async function decrypt(body: Uint8Array<ArrayBuffer>, ua: { publicKey: string; privateKey: string; auth: string }): Promise<string> {
  const salt = body.slice(0, 16), idlen = body[20], asPublic = body.slice(21, 21 + idlen), sealed = body.slice(21 + idlen)
  const uaPublic = unb64u(ua.publicKey)
  const priv = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: ua.privateKey, x: b64u(uaPublic.slice(1, 33)), y: b64u(uaPublic.slice(33)) }, ecdh, false, ['deriveBits'])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', asPublic, ecdh, false, []) }, priv, 256))
  const hk = async (s: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, n: number) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8))
  const cat = (...p: Uint8Array[]) => { const o = new Uint8Array(new ArrayBuffer(p.reduce((n, x) => n + x.length, 0))); let at = 0; for (const x of p) { o.set(x, at); at += x.length } return o }
  const ikm = await hk(unb64u(ua.auth), shared, cat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32)
  const cek = await hk(salt, ikm, cat(enc.encode('Content-Encoding: aes128gcm\0')), 16)
  const nonce = await hk(salt, ikm, cat(enc.encode('Content-Encoding: nonce\0')), 12)
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), sealed))
  expect(plain[plain.length - 1], 'last-record delimiter').toBe(2)
  return dec.decode(plain.slice(0, -1))
}

// RFC 8291 の付録の例（"When I grow up, I want to be a watermelon"）
const RFC = {
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
}

async function newDevice() {
  const pair = await crypto.subtle.generateKey(ecdh, true, ['deriveBits'])
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return { publicKey: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)), privateKey: jwk.d!, auth: b64u(crypto.getRandomValues(new Uint8Array(16))) }
}

describe('web push', () => {
  it('encrypts exactly like the worked example in RFC 8291', async () => {
    const pub = unb64u(RFC.asPublic)
    const jwk = { kty: 'EC', crv: 'P-256', d: RFC.asPrivate, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33)) }
    const localKey = { privateKey: await crypto.subtle.importKey('jwk', jwk, ecdh, true, ['deriveBits']), publicKey: await crypto.subtle.importKey('raw', pub, ecdh, true, []) }
    const body = await encryptPayload({ p256dh: RFC.uaPublic, auth: RFC.auth }, enc.encode('When I grow up, I want to be a watermelon'), { salt: unb64u(RFC.salt), localKey })
    expect(b64u(body)).toBe(RFC.body)
  })

  it('a device can read what was sent to it (fresh keys and salt every time), Japanese included', async () => {
    const ua = await newDevice()
    const msg = JSON.stringify({ title: 'おはよう、LaRa だよ', body: '今日の宮崎は「くもり 夜 雨」。傘、あるといいよ ☂' })
    const a = await encryptPayload({ p256dh: ua.publicKey, auth: ua.auth }, enc.encode(msg))
    const b = await encryptPayload({ p256dh: ua.publicKey, auth: ua.auth }, enc.encode(msg))
    expect(await decrypt(a, ua)).toBe(msg)
    expect(b64u(a)).not.toBe(b64u(b))
    expect(new DataView(a.buffer).getUint32(16)).toBe(4096)
    // ほかの端末には読めない
    await expect(decrypt(a, await newDevice())).rejects.toThrow()
  })

  it('refuses broken keys and messages that would not fit one record', async () => {
    const ua = await newDevice()
    await expect(encryptPayload({ p256dh: 'AAAA', auth: ua.auth }, enc.encode('x'))).rejects.toThrow(/keys/)
    await expect(encryptPayload({ p256dh: ua.publicKey, auth: 'AAAA' }, enc.encode('x'))).rejects.toThrow(/keys/)
    await expect(encryptPayload({ p256dh: ua.publicKey, auth: ua.auth }, new Uint8Array(3001))).rejects.toThrow(/too long/)
  })

  it('signs a VAPID token the push service can verify with the public key', async () => {
    const keys = await generateVapidKeys()
    const now = Date.UTC(2026, 11, 19, 22, 30)
    const header = await vapidAuth('https://web.push.apple.com/QGk3abc', { ...keys, subject: 'https://example.com/' }, now)
    const m = header.match(/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/)!
    expect(m, header).toBeTruthy()
    expect(m[4]).toBe(keys.publicKey)
    expect(JSON.parse(dec.decode(unb64u(m[1])))).toEqual({ typ: 'JWT', alg: 'ES256' })
    expect(JSON.parse(dec.decode(unb64u(m[2])))).toEqual({ aud: 'https://web.push.apple.com', exp: now / 1000 + 12 * 3600, sub: 'https://example.com/' })
    const sig = unb64u(m[3])
    expect(sig.length, 'raw r||s').toBe(64)
    const pub = await crypto.subtle.importKey('raw', unb64u(keys.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, sig, enc.encode(`${m[1]}.${m[2]}`))).toBe(true)
  })

  it('only sends to real push services', () => {
    for (const ok of ['https://web.push.apple.com/QGk3', 'https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) expect(isPushEndpoint(ok), ok).toBe(true)
    for (const bad of ['http://web.push.apple.com/x', 'https://evil.example/x', 'https://push.apple.com.evil.example/x', 'https://fcm.googleapis.com:8443/x', 'https://user@fcm.googleapis.com/x', 'https://169.254.169.254/latest', 'not a url']) expect(isPushEndpoint(bad), bad).toBe(false)
  })

  it('posts the encrypted body with the headers a push service needs, and reports a dead subscription', async () => {
    const ua = await newDevice(), keys = await generateVapidKeys()
    const target = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: ua.publicKey, auth: ua.auth }
    const calls: { url: string; init: RequestInit }[] = []
    const fake = (status: number) => (async (url: RequestInfo | URL, init?: RequestInit) => { calls.push({ url: String(url), init: init! }); return new Response(null, { status }) }) as typeof fetch
    const ok = await sendPush(target, { title: 'LaRa', body: 'やっほー' }, { ...keys, subject: 'https://example.com/' }, { fetch: fake(201) })
    expect(ok).toEqual({ ok: true, status: 201, gone: false })
    const h = calls[0].init.headers as Record<string, string>
    expect(calls[0].url).toBe(target.endpoint)
    expect(calls[0].init.method).toBe('POST')
    expect(h).toMatchObject({ 'Content-Encoding': 'aes128gcm', TTL: '21600', Urgency: 'normal' })
    expect(h.Authorization).toMatch(/^vapid t=.+, k=/)
    expect(JSON.parse(await decrypt(calls[0].init.body as Uint8Array<ArrayBuffer>, ua))).toEqual({ title: 'LaRa', body: 'やっほー' })
    expect(await sendPush(target, {}, { ...keys, subject: 'https://example.com/' }, { fetch: fake(410) })).toEqual({ ok: false, status: 410, gone: true })
    // 送ってはいけない宛先には、何も送らない
    expect(await sendPush({ ...target, endpoint: 'https://evil.example/x' }, {}, { ...keys, subject: 'https://example.com/' }, { fetch: fake(201) })).toEqual({ ok: false, status: 0, gone: true })
    expect(calls.length).toBe(2)
  })
})
