// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { CHECK_GAP_MS, checkOnReturn } from './updateCheck'

const back = () => document.dispatchEvent(new Event('visibilitychange'))
const seen = (v: DocumentVisibilityState) => vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(v)

describe('新しい版がないか、戻ってきたときに確かめる', () => {
  it('開いてすぐは確かめない。しばらくして戻ってきたら 1 回だけ確かめる', () => {
    let t = 1_000_000
    const update = vi.fn(async () => undefined as never)
    checkOnReturn({ update }, () => t)
    seen('visible')
    back(); expect(update).toHaveBeenCalledTimes(0)
    t += CHECK_GAP_MS
    seen('hidden'); back(); expect(update).toHaveBeenCalledTimes(0)
    seen('visible'); back(); back(); expect(update).toHaveBeenCalledTimes(1)
    t += CHECK_GAP_MS; window.dispatchEvent(new Event('online')); expect(update).toHaveBeenCalledTimes(2)
  })
  it('確かめられなかったら、次に戻ってきたときに、また確かめる', async () => {
    let t = 5_000_000
    const update = vi.fn(async () => { throw new Error('offline') })
    checkOnReturn({ update }, () => t)
    seen('visible'); t += CHECK_GAP_MS
    back(); await Promise.resolve(); await Promise.resolve()
    t += 1000; back(); expect(update).toHaveBeenCalledTimes(2)
  })
  it('同じものを 2 回わたしても、見張りは 1 つ', () => {
    let t = 9_000_000
    const reg = { update: vi.fn(async () => undefined as never) }
    checkOnReturn(reg, () => t); checkOnReturn(reg, () => t)
    seen('visible'); t += CHECK_GAP_MS; back()
    expect(reg.update).toHaveBeenCalledTimes(1)
  })
})
