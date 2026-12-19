/**
 * 会員証の 6 けた（30 秒ごとに変わる）。RFC 6238 の TOTP と同じ計算（HMAC-SHA-256）。
 * データベース側（public.club_code）と同じ答えになること。合言葉のもと（qr_secret・16 進 64 文字）は会員の端末にだけある
 */
export const CLUB_STEP_SEC = 30
export const clubStep = (nowMs: number): number => Math.floor(nowMs / 1000 / CLUB_STEP_SEC)
/** この 6 けたが変わるまでの残り秒（1〜30） */
export const clubSecondsLeft = (nowMs: number): number => CLUB_STEP_SEC - (Math.floor(nowMs / 1000) % CLUB_STEP_SEC)

function hexBytes(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2))
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

export async function clubCode(secretHex: string, step: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', hexBytes(secretHex), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const msg = new Uint8Array(new ArrayBuffer(8))
  new DataView(msg.buffer).setBigUint64(0, BigInt(step))
  const d = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg))
  const off = d[31] & 15
  const n = ((d[off] & 127) * 2 ** 24 + d[off + 1] * 2 ** 16 + d[off + 2] * 2 ** 8 + d[off + 3]) % 1_000_000
  return String(n).padStart(6, '0')
}

/** 会員証の QR に入れる文字 */
export const clubQrText = (memberNo: number, code: string): string => `LARACLUB:${memberNo}:${code}`

/**
 * 読んだ QR、または手で打った文字から、会員番号と 6 けたを取り出す。
 * QR は「LARACLUB:1001:123456」。手で打つときは「1001-123456」「1001 123456」でもよい（全角の数字も受け付ける）
 */
export function parseClubCode(text: string): { memberNo: number; code: string } | null {
  const t = text.normalize('NFKC').trim()
  const m = /^LARACLUB:(\d{1,9}):(\d{6})$/.exec(t) ?? /^(\d{1,9})[\s\-ー‐:]+(\d{6})$/.exec(t)
  if (!m) return null
  const memberNo = Number(m[1])
  return memberNo > 0 ? { memberNo, code: m[2] } : null
}

/** 会員番号の見せ方（例: No. 1001） */
export const memberNoLabel = (n: number): string => `No. ${n}`
