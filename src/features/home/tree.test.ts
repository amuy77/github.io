import { describe, expect, it } from 'vitest'
import { TREE_AT, TREE_GIFTS, TREE_STAGES, treeLevel, treeNews, treeProgress, treeStage } from './tree'

describe('LaRa の木', () => {
  it('はじめのお客さんの 1 個で芽が出て、決めた数ごとに 葉・花・実・鳥 になる', () => {
    expect(treeStage(0)).toBe('seed')
    expect(treeStage(1)).toBe('sprout')
    TREE_AT.forEach((at, i) => {
      expect(treeStage(at - 1), String(at - 1)).toBe(TREE_STAGES[i])
      expect(treeStage(at), String(at)).toBe(TREE_STAGES[i + 1])
    })
    expect(treeStage(999_999)).toBe('bird')
  })
  it('来てくれた分だけ、いつも少しずつ育つ（段と進み具合は、もどらない）', () => {
    let last = -1
    for (let n = 0; n <= 1600; n++) {
      const p = treeProgress(n)
      expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1)
      const v = treeLevel(n) + (treeLevel(n) === TREE_AT.length ? 0 : p)
      expect(v).toBeGreaterThanOrEqual(last)
      last = v
    }
  })
  it('変な数でも、こわれない', () => {
    for (const n of [NaN, -3, Infinity * 0]) { expect(treeStage(n)).toBe('seed'); expect(treeProgress(n)).toBe(0) }
    expect(treeLevel(1.9)).toBe(1)
  })
  it('前に見たときから上がった段だけを、低い順に知らせる', () => {
    expect(treeNews(0, 0)).toEqual([])
    expect(treeNews(0, 1)).toEqual(['sprout'])
    expect(treeNews(50, 99)).toEqual([])
    expect(treeNews(50, 320)).toEqual(['leaf', 'flower'])
    expect(treeNews(320, 50)).toEqual([])
  })
  it('段が上がるたびに、贈りものがある', () => {
    for (const s of TREE_STAGES.slice(1)) expect(TREE_GIFTS[s as keyof typeof TREE_GIFTS]).toBeTruthy()
  })
})
