import { describe, expect, it } from 'vitest'
import { WORLD_DECOR_AT, worldCounts } from './world'

describe('worldCounts', () => {
  it('the plant grows a leaf per stamp, up to what the picture has', () => {
    expect(worldCounts(0).leaves).toBe(3)
    expect(worldCounts(1).leaves).toBe(4)
    expect(worldCounts(11).leaves).toBe(14)
    expect(worldCounts(500).leaves).toBe(14)
  })
  it('decorations arrive at 3, 10 and 20 stamps and never go away', () => {
    expect(WORLD_DECOR_AT).toEqual([3, 10, 20])
    expect([0, 2, 3, 9, 10, 19, 20, 99].map((n) => worldCounts(n).decor)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  })
  it('never shows a mail badge, and survives odd numbers', () => {
    expect(worldCounts(7).inbox).toBe(0)
    expect(worldCounts(-3)).toEqual(worldCounts(0))
    expect(worldCounts(4.9)).toEqual(worldCounts(4))
  })
})
