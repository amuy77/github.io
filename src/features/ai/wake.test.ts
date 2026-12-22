import { describe, expect, it } from 'vitest'
import { fireStatus, fireTarget, isFireUrl, isWorker, WAKE_ENV } from '../../../supabase/functions/_shared/wake'

const url = 'https://api.anthropic.com/v1/claude_code/routines/trig_01ABCdef/fire'
const env = (e: Record<string, string>) => (k: string) => e[k]

describe('裏方を起こす宛先', () => {
  it('Anthropic の「定期処理を動かす」URL だけを通す', () => {
    expect(isFireUrl(url)).toBe(true)
    for (const bad of ['', url.replace('https', 'http'), url.replace('api.anthropic.com', 'api.anthropic.com.example.com'), url.replace('/fire', ''), `${url}?x=1`, 'https://api.anthropic.com/v1/messages']) expect(isFireUrl(bad)).toBe(false)
  })
  it('宛先と合言葉がそろったときだけ。貼り付けの空白や改行は落とす', () => {
    const ok = fireTarget('first', env({ [WAKE_ENV.first.url]: ` ${url}\n`, [WAKE_ENV.first.token]: ' tok\n' }))
    expect(ok?.url).toBe(url)
    expect(ok?.headers.Authorization).toBe('Bearer tok')
    expect(fireTarget('first', env({ [WAKE_ENV.first.url]: url }))).toBeNull()
    expect(fireTarget('first', env({ [WAKE_ENV.first.url]: 'https://example.com/', [WAKE_ENV.first.token]: 'tok' }))).toBeNull()
  })
  it('一次の合言葉を精読に使わない', () => {
    expect(fireTarget('deep', env({ [WAKE_ENV.first.url]: url, [WAKE_ENV.first.token]: 'tok' }))).toBeNull()
  })
  it('裏方は 2 人だけ', () => {
    expect(isWorker('first') && isWorker('deep')).toBe(true)
    for (const x of ['third', '', undefined, null, 1, {}]) expect(isWorker(x)).toBe(false)
  })
  it('返ってきた番号を言葉にする', () => {
    expect([200, 401, 403, 404, 400, 429, 503].map(fireStatus)).toEqual(['OK', 'BAD_TOKEN', 'BAD_TOKEN', 'NOT_FOUND', 'REFUSED', 'TOO_MANY', 'HTTP_503'])
  })
})
