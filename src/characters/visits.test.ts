// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { CLUB_VISIT_KEY, markVisited, planVisit, visitedOn } from '.'

const D = '2026-12-24'
describe('友達が遊びに来る日', () => {
  beforeEach(() => localStorage.clear())
  it('来るかどうかは日に 1 回だけ決める。来たら、その日はもう来ない', () => {
    expect(planVisit('luru', 0.6, D, undefined, () => 0.9)).toBe(false)
    expect(planVisit('luru', 0.6, D, undefined, () => 0.1)).toBe(false)   // 開き直しても、抽選し直さない
    expect(planVisit('luru', 0.6, '2026-12-25', undefined, () => 0.1)).toBe(true)
    markVisited('luru', '2026-12-25')
    expect(planVisit('luru', 0.6, '2026-12-25', undefined, () => 0.1)).toBe(false)
  })
  it('お店側と LaRa Club は、別々に覚える（同じスマホで両方開いても、まざらない）', () => {
    markVisited('luru', D, CLUB_VISIT_KEY)
    expect(visitedOn('luru', D, CLUB_VISIT_KEY)).toBe(true)
    expect(visitedOn('luru', D)).toBe(false)
    expect(planVisit('luru', 1, D)).toBe(true)
    expect(planVisit('luru', 1, D, CLUB_VISIT_KEY)).toBe(false)
  })
})
