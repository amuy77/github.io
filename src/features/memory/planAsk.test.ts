import { describe, expect, it } from 'vitest'
import type { LaraMemoryRow } from '@/lib/supabase/database.types'
import { planToAsk } from './planAsk'

const row = (id: string, day: string, kind: LaraMemoryRow['kind'] = 'plan'): LaraMemoryRow => ({ id, shop_id: 's', user_id: 'u', kind, text: id, created_at: `${day}T03:00:00Z`, updated_at: `${day}T03:00:00Z` })

describe('「あれ、どうなった？」と聞くこと', () => {
  const rows = [row('today', '2026-12-22'), row('new', '2026-12-20'), row('fact', '2026-12-01', 'shop'), row('old', '2026-12-10')]
  it('やりかけだけを、待たせているものから。おぼえたその日は聞かない', () => {
    expect(planToAsk(rows, '2026-12-22', {})?.id).toBe('old')
    expect(planToAsk([rows[0], rows[2]], '2026-12-22', {})).toBeNull()
  })
  it('1 日 1 つまで。同じことは 7 日あける', () => {
    expect(planToAsk(rows, '2026-12-22', { x: '2026-12-22' })).toBeNull()
    expect(planToAsk(rows, '2026-12-22', { old: '2026-12-16' })?.id).toBe('new')
    expect(planToAsk(rows, '2026-12-22', { old: '2026-12-15' })?.id).toBe('old')
  })
})
