// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHECK_GAP_MS, FIRST_CHECK_MS, OPEN_CHECK_MS, SWAP_WAIT_MS, TRIED_QUIET_MS, newerPublished, resetUpdateForTest, startUpdate, triedLately, updateStore, watchForUpdate } from './updateCheck'

const back = () => document.dispatchEvent(new Event('visibilitychange'))
const seen = (v: DocumentVisibilityState) => vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(v)
const stops: (() => void)[] = []
const watch = (...a: Parameters<typeof watchForUpdate>) => { const s = watchForUpdate(...a); stops.push(s); return s }

beforeEach(() => { vi.useFakeTimers(); seen('visible'); resetUpdateForTest() })
afterEach(() => { for (const s of stops.splice(0)) s(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('新しい版がないか、アプリのほうから確かめる', () => {
  const same = () => vi.fn(async (): Promise<boolean | null> => false)
  it('開いたら、少しして自分で確かめる（ブラウザまかせにしない）', () => {
    const newer = same()
    watch({ newer })
    expect(newer).toHaveBeenCalledTimes(0)
    vi.advanceTimersByTime(FIRST_CHECK_MS)
    expect(newer).toHaveBeenCalledTimes(1)
  })
  it('開いたまま見ている間も、ときどき確かめる。見ていない間は、確かめない', () => {
    const newer = same()
    watch({ newer })
    vi.advanceTimersByTime(FIRST_CHECK_MS + OPEN_CHECK_MS * 2)
    expect(newer).toHaveBeenCalledTimes(3)
    seen('hidden'); vi.advanceTimersByTime(OPEN_CHECK_MS * 3)
    expect(newer).toHaveBeenCalledTimes(3)
  })
  it('戻ってきたら確かめる。行ったり来たりしても、続けては確かめない', async () => {
    const newer = same()
    watch({ newer })
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS)
    back(); back(); expect(newer).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(CHECK_GAP_MS)
    seen('hidden'); back(); expect(newer).toHaveBeenCalledTimes(1)
    seen('visible'); back(); back(); expect(newer).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(CHECK_GAP_MS); window.dispatchEvent(new Event('online')); expect(newer).toHaveBeenCalledTimes(3)
  })
  it('かくれたまま開いたとき（うしろで開いた）は、見えたときに確かめる', () => {
    const newer = same()
    seen('hidden'); watch({ newer })
    vi.advanceTimersByTime(FIRST_CHECK_MS + 1000); expect(newer).toHaveBeenCalledTimes(0)
    seen('visible'); back(); expect(newer).toHaveBeenCalledTimes(1)
  })
  it('確かめられなかったら（圏外など）、次の機会に、すぐまた確かめる。前に分かったことは、そのまま', async () => {
    let live: boolean | null = true
    const newer = vi.fn(async () => live)
    watch({ newer })
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS)
    expect(updateStore.state()).toBe('newer')
    live = null
    await vi.advanceTimersByTimeAsync(CHECK_GAP_MS); back(); await vi.advanceTimersByTimeAsync(0)
    expect(newer).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(1000); back()
    expect(newer).toHaveBeenCalledTimes(3)
    expect(updateStore.state()).toBe('newer')
  })
  it('やめたら、もう確かめない', () => {
    const newer = same()
    const stop = watch({ newer })
    stop()
    vi.advanceTimersByTime(FIRST_CHECK_MS + OPEN_CHECK_MS); back()
    expect(newer).toHaveBeenCalledTimes(0)
  })
  it('公開されているのを見つけたら「新しい版がある」、同じなら「いちばん新しい」', async () => {
    let live = false
    watch({ newer: async () => live })
    expect(updateStore.state()).toBe('unknown')
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS)
    expect(updateStore.state()).toBe('latest')
    live = true
    await vi.advanceTimersByTimeAsync(OPEN_CHECK_MS)
    expect(updateStore.state()).toBe('newer')
  })
})

describe('公開されている版と、開いている版を見くらべる', () => {
  const page = (mark: string) => `<html><script>function laraReopen() {}</script><script src="/assets/index-${mark}.js"></script></html>`
  const controlled = (on: boolean) => vi.stubGlobal('navigator', { serviceWorker: { controller: on ? {} : null }, onLine: true })
  const answers = (mine: string, live: string, okLive = true) => vi.fn(async (u: RequestInfo | URL) => (String(u).includes('?fresh=') ? new Response(live, { status: okLive ? 200 : 404 }) : new Response(mine))) as unknown as typeof fetch

  it('同じなら、いちばん新しい。ちがえば、新しい版がある', async () => {
    controlled(true)
    expect(await newerPublished('/x/', answers(page('a'), page('a')))).toBe(false)
    expect(await newerPublished('/x/', answers(page('a'), page('b')))).toBe(true)
  })
  it('ネットのほうは、しまってある版を通らない形（? つき）で、ためずに読む', async () => {
    controlled(true)
    const get = answers(page('a'), page('a'))
    await newerPublished('/x/', get)
    const calls = (get as unknown as { mock: { calls: [string, RequestInit?][] } }).mock.calls
    expect(calls.map((c) => c[0].replace(/\d+$/, 'N')).sort()).toEqual(['/x/index.html', '/x/index.html?fresh=N'])
    expect(calls.find((c) => c[0].includes('?fresh='))?.[1]).toEqual({ cache: 'no-store' })
  })
  it('しまってある版から開いていないときは、くらべない', async () => {
    controlled(false)
    const get = answers(page('a'), page('b'))
    expect(await newerPublished('/x/', get)).toBeNull()
    expect(get).not.toHaveBeenCalled()
  })
  it('自分たちのページでないもの（Wi-Fi のログイン画面など）・読めなかったときは、新しい版と言わない', async () => {
    controlled(true)
    expect(await newerPublished('/x/', answers(page('a'), '<html>Wi-Fi にログインしてください</html>'))).toBeNull()
    expect(await newerPublished('/x/', answers(page('a'), page('b'), false))).toBeNull()
    expect(await newerPublished('/x/', (async () => { throw new Error('offline') }) as unknown as typeof fetch)).toBeNull()
  })
})

describe('入れかえる', () => {
  it('「更新」で、アプリをはずして（updating）、新しい版を待って開きなおす', () => {
    const reopen = vi.fn()
    ;(window as { laraReopen?: unknown }).laraReopen = reopen
    const told = vi.fn()
    const off = updateStore.subscribe(told)
    expect(updateStore.updating()).toBe(false)
    startUpdate(); startUpdate()
    expect(updateStore.updating()).toBe(true)
    expect(told).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(100)
    expect(reopen).toHaveBeenCalledTimes(1)
    expect(reopen).toHaveBeenCalledWith(SWAP_WAIT_MS)
    off()
    delete (window as { laraReopen?: unknown }).laraReopen
  })
  it('試したあとしばらくは、同じ案内を出さない', () => {
    ;(window as { laraReopen?: unknown }).laraReopen = () => {}
    expect(triedLately()).toBe(false)
    const at = Date.now()
    startUpdate()
    expect(triedLately(at + 1000)).toBe(true)
    expect(triedLately(at + TRIED_QUIET_MS + 1)).toBe(false)
    delete (window as { laraReopen?: unknown }).laraReopen
  })
})
