// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startPlayLoop, type PlayLoop } from './playLoop'

const at = (state: 'visible' | 'hidden') => { Object.defineProperty(document, 'visibilityState', { value: state, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }
let loop: PlayLoop | null = null
beforeEach(() => { vi.useFakeTimers(); Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }) })
afterEach(() => { loop?.stop(); loop = null; vi.useRealTimers() })
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)

describe('遊んだ記録を、いつ合わせるか', () => {
  it('開いたときに読みに行く。遊んだら、4 秒休んでから 1 回だけ送る。合わせただけの合図（quiet）では送らない', async () => {
    const once = vi.fn(async () => true)
    loop = startPlayLoop(once)
    await tick(0)
    expect(once.mock.calls).toEqual([[true, false]])
    for (let i = 0; i < 5; i++) { window.dispatchEvent(new Event('lara-shells')); await tick(1000) }
    expect(once).toHaveBeenCalledTimes(1)
    await tick(4000)
    expect(once.mock.calls).toEqual([[true, false], [false, false]])
    window.dispatchEvent(new CustomEvent('lara-shells', { detail: { quiet: true } }))
    await tick(10_000)
    expect(once).toHaveBeenCalledTimes(2)
  })
  it('画面を閉じるときは、待たずに送る。戻ってきたときは、1 分たっていたら読みに行く', async () => {
    const once = vi.fn(async () => true)
    loop = startPlayLoop(once)
    await tick(0)
    window.dispatchEvent(new Event('lara-fish')); at('hidden'); await tick(0)
    expect(once).toHaveBeenLastCalledWith(false, false)
    at('visible'); await tick(0)
    expect(once).toHaveBeenCalledTimes(2)
    at('hidden'); await tick(61_000); at('visible'); await tick(0)
    expect(once).toHaveBeenLastCalledWith(true, false)
    expect(once).toHaveBeenCalledTimes(3)
  })
  it('合わせている途中に遊んだ分は、終わってから送る。止めたら、もう何もしない', async () => {
    let done = (_: boolean) => {}
    const once = vi.fn(() => new Promise<boolean>((ok) => { done = ok }))
    loop = startPlayLoop(once, 60_000)
    window.dispatchEvent(new Event('lara-room')); await tick(4000)
    expect(once).toHaveBeenCalledTimes(1)
    done(true); await tick(4000)
    expect(once).toHaveBeenCalledTimes(2)
    done(true); await tick(60_000)
    expect(once).toHaveBeenLastCalledWith(true, true)   // ほかの人が遊んだ分を見に行く
    const n = once.mock.calls.length
    loop.stop(); done(true)
    window.dispatchEvent(new Event('lara-room')); await tick(200_000)
    expect(once).toHaveBeenCalledTimes(n)
  })
  it('送っている途中に電波が戻ったら、終わってすぐ読みに行く（送るだけの回にすりかえない）', async () => {
    let done = (_: boolean) => {}
    const once = vi.fn((_pull: boolean, _watching: boolean) => new Promise<boolean>((ok) => { done = ok }))
    loop = startPlayLoop(once)
    done(true); await tick(0)
    window.dispatchEvent(new Event('lara-room')); await tick(4000)
    expect(once.mock.calls).toEqual([[true, false], [false, false]])
    window.dispatchEvent(new Event('online')); await tick(0)
    expect(once).toHaveBeenCalledTimes(2)
    done(true); await tick(0)
    expect(once.mock.calls.at(-1)).toEqual([true, false])
    expect(once).toHaveBeenCalledTimes(3)
    // 1 回だけ。続けて読みには行かない
    done(true); await tick(30_000)
    expect(once).toHaveBeenCalledTimes(3)
  })
})
