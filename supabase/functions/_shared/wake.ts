// 裏方（Claude の定期処理）を「いま 1 回動かして」と起こすときの決まり。通信はしない（wake-worker が使う。vitest からも読む）。
// 使うのは定期処理の API トリガー: https://platform.claude.com/docs/en/api/claude-code/routines-fire （試験中の機能）

export type Worker = 'first' | 'deep'
export const isWorker = (x: unknown): x is Worker => x === 'first' || x === 'deep'

/** 裏方ごとの、宛先と合言葉の置き場所（Edge Function Secrets の名前） */
export const WAKE_ENV: Record<Worker, { url: string; token: string }> = {
  first: { url: 'LARA_WORKER_FIRST_URL', token: 'LARA_WORKER_FIRST_TOKEN' },
  deep: { url: 'LARA_WORKER_DEEP_URL', token: 'LARA_WORKER_DEEP_TOKEN' },
}

/** 宛先は Anthropic の「定期処理を動かす」URL だけ。それ以外には合言葉を送らない */
export function isFireUrl(url: string): boolean {
  return /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/trig_[A-Za-z0-9]+\/fire$/.test(url)
}

export interface FireTarget { url: string; headers: Record<string, string> }

/** 起こすための宛先。まだ用意していなければ null（貼り付けたときの前後の空白や改行は落とす） */
export function fireTarget(worker: Worker, env: (name: string) => string | undefined): FireTarget | null {
  const url = (env(WAKE_ENV[worker].url) ?? '').trim(), token = (env(WAKE_ENV[worker].token) ?? '').trim()
  if (!token || !isFireUrl(url)) return null
  return { url, headers: { Authorization: `Bearer ${token}`, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01' } }
}

/** 返ってきた番号を、あとで見て分かる言葉にする（表 ai_worker_wakes.status に残す） */
export function fireStatus(http: number): string {
  if (http >= 200 && http < 300) return 'OK'
  if (http === 401 || http === 403) return 'BAD_TOKEN'
  if (http === 404) return 'NOT_FOUND'
  if (http === 400) return 'REFUSED'
  if (http === 429) return 'TOO_MANY'
  return `HTTP_${http}`
}
