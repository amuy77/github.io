import { describe, expect, it } from 'vitest'
import { onlineManager, QueryClient, QueryObserver } from '@tanstack/react-query'
import { isFailed, isUnreadable, isWaiting } from './query'

const observe = (qc: QueryClient, key: string, fn: () => Promise<unknown>, enabled = true) => {
  const o = new QueryObserver(qc, { queryKey: [key], queryFn: fn, retry: false, enabled })
  const stop = o.subscribe(() => {})
  return { get: () => o.getCurrentResult(), refetch: () => o.refetch(), stop }
}

describe('query states', () => {
  it('waits (not "empty") while there is no signal, then shows what it read', async () => {
    const qc = new QueryClient()
    qc.mount() // つながったら読み直す、を動かす（アプリでは QueryClientProvider がする）
    onlineManager.setOnline(false)
    const q = observe(qc, 'a', async () => [1])
    expect(q.get().isLoading).toBe(false) // これで分けると「空っぽ」に見える
    expect(isWaiting(q.get())).toBe(true)
    expect(isUnreadable(q.get())).toBe(true)
    onlineManager.setOnline(true)
    await expect.poll(() => q.get().data).toEqual([1])
    expect(isWaiting(q.get())).toBe(false)
    expect(isUnreadable(q.get())).toBe(false)
    q.stop(); qc.unmount()
  })
  it('keeps showing what was read before when reading again fails', async () => {
    const qc = new QueryClient()
    let ok = true
    const q = observe(qc, 'b', async () => { if (!ok) throw new Error('down'); return [1] })
    await expect.poll(() => q.get().data).toEqual([1])
    ok = false
    await q.refetch()
    expect(q.get().isError).toBe(true)
    expect(isFailed(q.get())).toBe(false)
    q.stop()
  })
  it('fails when nothing was ever read, and a switched-off query is not waiting', async () => {
    const qc = new QueryClient()
    const q = observe(qc, 'c', async () => { throw new Error('down') })
    await expect.poll(() => isFailed(q.get())).toBe(true)
    const off = observe(qc, 'd', async () => 1, false)
    expect(isWaiting(off.get())).toBe(false)
    q.stop(); off.stop()
  })
})
