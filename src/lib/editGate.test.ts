// @vitest-environment happy-dom
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { patchData, useEditGate } from './query'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)) })

/** 日ごとの記録を開く画面。端末に残っていた中身（kept）は 1 時間前のもの */
async function open(read: (day: string) => Promise<string>, kept: Record<string, string> = {}, keptAgo = 3600_000) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
  for (const [day, v] of Object.entries(kept)) qc.setQueryData(['log', day], v, { updatedAt: Date.now() - keptAgo })
  const seen: string[] = []
  const Page = ({ day }: { day: string }) => { const q = useQuery({ queryKey: ['log', day], queryFn: () => read(day) }); const g = useEditGate(q, day); seen.push(g === 'open' ? `open:${q.data}` : g); return null }
  const root = createRoot(document.createElement('div'))
  const show = (day: string) => act(async () => { root.render(h(QueryClientProvider, { client: qc }, h(Page, { day }))) })
  await show('a')
  return { seen, last: () => seen.at(-1), show, qc }
}

describe('useEditGate', () => {
  it('古い中身では開かず、読み直してから開く', async () => {
    const t = await open(async () => 'new', { a: 'old' }); await settle()
    expect(t.seen).not.toContain('open:old')
    expect(t.last()).toBe('open:new')
  })
  it('読み直しに失敗したら、古い中身があっても開かない', async () => {
    const t = await open(async () => { throw new Error('x') }, { a: 'old' }); await settle()
    expect(t.seen.some((s) => s.startsWith('open'))).toBe(false)
    expect(t.last()).toBe('failed')
  })
  it('読んだばかりなら、待たずに開く', async () => {
    const t = await open(async () => 'new', { a: 'just now' }, 1000)
    expect(t.seen[0]).toBe('open:just now')
  })
  it('開いたあとで読み直しに失敗しても閉じない。ちがう日に移ったら、また確かめる', async () => {
    let down = false
    const t = await open(async (day) => { if (down) throw new Error('x'); return `${day}1` }, { b: 'old' }); await settle()
    down = true
    await act(async () => { await t.qc.invalidateQueries({ queryKey: ['log', 'a'] }) }); await settle()
    expect(t.last()).toBe('open:a1')
    await t.show('b'); await settle()
    expect(t.last()).toBe('failed')
  })
  it('前に見た日に戻ってきたとき、だいぶ前に読んだものなら、読み直してから開く', async () => {
    let n = 0
    const t = await open(async (day) => `${day}${++n}`); await settle()
    expect(t.last()).toBe('open:a1')
    await t.show('b'); await settle()
    t.qc.setQueryData(['log', 'a'], 'a-hours-ago', { updatedAt: Date.now() - 3600_000 })
    await t.show('a'); await settle()
    expect(t.seen).not.toContain('open:a-hours-ago')
    expect(t.last()).toBe('open:a3')
  })
  it('失敗したあと「もう一度」を押したら、読んでいるあいだは読みこみ中に戻る', async () => {
    let answer: (v: string) => void = () => {}, down = true
    const t = await open(() => (down ? Promise.reject(new Error('x')) : new Promise((ok) => { answer = ok })), { a: 'old' }); await settle()
    expect(t.last()).toBe('failed')
    down = false
    await act(async () => { void t.qc.refetchQueries({ queryKey: ['log', 'a'] }) }); await settle()
    expect(t.last()).toBe('wait')
    await act(async () => { answer('new') }); await settle()
    expect(t.last()).toBe('open:new')
  })
})

describe('patchData', () => {
  it('書きかえても、もどしても、「いつ読んだか」は進まない', () => {
    const qc = new QueryClient(), at = Date.now() - 3600_000
    qc.setQueryData(['r'], { star: 1 }, { updatedAt: at })
    const undo = patchData<{ star: number }>(qc, ['r'], (r) => ({ ...r, star: 3 }))
    expect([qc.getQueryData(['r']), qc.getQueryState(['r'])?.dataUpdatedAt]).toEqual([{ star: 3 }, at])
    undo()
    expect([qc.getQueryData(['r']), qc.getQueryState(['r'])?.dataUpdatedAt]).toEqual([{ star: 1 }, at])
    patchData(qc, ['none'], () => 'x')()
    expect(qc.getQueryData(['none'])).toBeUndefined()
  })
})
