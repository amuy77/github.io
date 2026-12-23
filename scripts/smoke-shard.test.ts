import { describe, expect, it } from 'vitest'
import { pick, testLines } from './smoke-shard'

const lines = ['phone', 'desktop'].flatMap((p) => Array.from({ length: 193 }, (_, i) => `[${p}] › smoke.spec.ts:${i + 1}:1 › test ${i}`))

describe('画面テストの配り方', () => {
  it('どのテストも、ちょうど 1 台だけが受け持つ', () => {
    for (const of of [1, 2, 3, 8, 9]) {
      const all = Array.from({ length: of }, (_, i) => pick(lines, i + 1, of)).flat()
      expect(all.length).toBe(lines.length)
      expect(new Set(all)).toEqual(new Set(lines))
    }
  })
  it('台ごとの数はほぼ同じで、続けて書いてあるテストや、スマホと PC の同じテストは、別の台に行く', () => {
    const shards = Array.from({ length: 8 }, (_, i) => pick(lines, i + 1, 8))
    const n = shards.map((s) => s.length)
    expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(2)
    const where = (l: string) => shards.findIndex((s) => s.includes(l))
    expect(new Set(lines.slice(0, 8).map(where)).size).toBe(8)
    expect(where(lines[0])).not.toBe(where(lines[193]))
  })
  it('一覧の出力から、テストの行だけを拾う', () => {
    expect(testLines('Listing tests:\n  [phone] › smoke.spec.ts:3:1 › a › b\nTotal: 1 tests in 1 file\n')).toEqual(['[phone] › smoke.spec.ts:3:1 › a › b'])
  })
})
