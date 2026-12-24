// @vitest-environment happy-dom
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useEditGate } from '@/lib/query'
import { useClip, useUpdateClip } from '@/features/clips/hooks'
import { useRecipe, useUpdateRecipe } from './hooks'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const api = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn() }))
vi.mock('@/lib/supabase/client', () => ({ isSupabaseConfigured: true, getSupabase: () => ({}) }))
vi.mock('./api', () => ({ getRecipe: api.get, updateRecipe: api.update }))
vi.mock('@/features/clips/api', () => ({ getClip: api.get, updateClip: api.update }))
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)) })

/** 一覧だけが残っている端末で、1 件をひらく（一覧は「いま書きかえた」ばかりで、新しそうに見える） */
async function open(kind: 'recipe' | 'clip') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
  qc.setQueryData([`${kind}s`], [{ id: '1', title: 'old', rating: 1 }])
  const seen: string[] = []
  let save: (v: { id: string; patch: { rating: number } }) => Promise<unknown> = async () => {}
  const Page = () => {
    const r = useRecipe(kind === 'recipe' ? '1' : undefined), c = useClip(kind === 'clip' ? '1' : undefined), q = kind === 'recipe' ? r : c
    const ur = useUpdateRecipe(), uc = useUpdateClip()
    save = (v) => (kind === 'recipe' ? ur : uc).mutateAsync(v)
    seen.push(`${useEditGate(q, '1')}:${q.data?.title}${q.data?.rating ?? ''}`)
    return null
  }
  const root = createRoot(document.createElement('div'))
  await act(async () => { root.render(h(QueryClientProvider, { client: qc }, h(Page))) })
  return { seen, last: () => seen.at(-1), save: (rating: number) => act(async () => { await save({ id: '1', patch: { rating } }).catch(() => {}) }) }
}

describe.each(['recipe', 'clip'] as const)('%s を 1 件ひらく', (kind) => {
  beforeEach(() => { api.get.mockReset(); api.update.mockReset() })
  it('一覧から借りた中身はすぐ見せるけれど、書く画面は、読み直してから開く', async () => {
    api.get.mockResolvedValue({ id: '1', title: 'new', rating: 2 })
    const t = await open(kind)
    expect(t.seen[0]).toBe('wait:old1')
    await settle()
    expect(t.last()).toBe('open:new2')
    expect(t.seen.some((s) => s.startsWith('open:old'))).toBe(false)
  })
  it('読めないときに★の保存も失敗したら、元に戻って、書く画面は開かないまま', async () => {
    api.get.mockRejectedValue(new Error('x'))
    api.update.mockImplementation(() => new Promise((_ok, no) => { setTimeout(() => no(new Error('x')), 20) }))
    const t = await open(kind); await settle()
    expect(t.last()).toBe('failed:old1')
    await t.save(3); await settle()
    expect(t.seen.some((s) => s.endsWith('old3'))).toBe(true)
    expect(t.last()).toBe('failed:old1')
    expect(t.seen.some((s) => s.startsWith('open'))).toBe(false)
  })
})
