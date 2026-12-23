// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { FLOOR_SLOTS } from '@/features/home/room'
import { BALL_R } from './laraFigure'
import { BALL_X, BALL_Z, NODES, shortestPath, SPOTS } from './shopLayout'
import { AT_FOOT, AT_YOU, ballAt, FOOT, HOP_SEC, hopAt, inTheWay, LEGS, noteRally, rollAt, YOU } from './ballPlay'

describe('ball play', () => {
  it('the ball goes from its place to the feet of LaRa, and on to you — and rolls back the same way', () => {
    expect(ballAt(0)).toEqual({ x: BALL_X, z: BALL_Z, turns: [0, 0] })
    expect(ballAt(AT_FOOT).x).toBeCloseTo(FOOT[0], 6); expect(ballAt(AT_FOOT).z).toBeCloseTo(FOOT[1], 6)
    expect(ballAt(AT_YOU).x).toBeCloseTo(YOU[0], 6); expect(ballAt(AT_YOU).z).toBeCloseTo(YOU[1], 6)
    expect(ballAt(AT_YOU).turns[1]).toBeCloseTo((AT_YOU - AT_FOOT) / BALL_R, 6)
  })

  it('rolls fast at first, slows down, and is on the floor at both ends', () => {
    expect(rollAt(0)).toEqual({ k: 0, up: 0 })
    expect(rollAt(1).k).toBe(1); expect(rollAt(1).up).toBeCloseTo(0, 6); expect(rollAt(3).k).toBe(1)
    let last = 0, step = Infinity
    for (let i = 1; i <= 20; i++) {
      const { k, up } = rollAt(i / 20)
      expect(k).toBeGreaterThan(last); expect(k - last).toBeLessThan(step + 1e-9)
      expect(up).toBeGreaterThanOrEqual(0); expect(up).toBeLessThan(0.35)
      step = k - last; last = k
    }
    expect(hopAt(0)).toBe(0); expect(hopAt(HOP_SEC / 2)).toBeCloseTo(0.2, 6)
  })

  it('LaRa faces you with the ball at her feet, and no furniture can stand in its way', () => {
    const [cx, , cz] = NODES[SPOTS.ballCatch.node], face = SPOTS.ballCatch.face as number
    expect(Math.hypot(FOOT[0] - cx, FOOT[1] - cz)).toBeCloseTo(0.5, 6)
    expect(Math.sin(face)).toBeCloseTo(LEGS[1].x, 3); expect(Math.cos(face)).toBeCloseTo(LEGS[1].z, 3)
    // 模様替えで家具を置ける所も、客席のスツールも、ころがる線から（ボールの半径 + 家具の半分ほど）離れている
    const things: [string, number, number, number][] = [
      ...FLOOR_SLOTS.map((s): [string, number, number, number] => [s.id, s.at[0], s.at[1], 0.4]),
      ['stool1', 0.6, 2.92, 0.24], ['stool2', 2.38, 3.32, 0.24], ['table2', 3.0, 3.2, 0.36], ['counter', 0.88, 0.75, 0],
    ]
    for (const l of LEGS) for (const [name, x, z, r] of things) {
      const dx = x - l.a[0], dz = z - l.a[1], along = Math.min(l.len, Math.max(0, dx * l.x + dz * l.z))
      expect(Math.hypot(dx - l.x * along, dz - l.z * along), name).toBeGreaterThan(BALL_R + r)
    }
    // どこからでも来られて、着いたときには、ボールの通り道からどいている
    for (const n of Object.keys(NODES)) expect(shortestPath(n, SPOTS.ballCatch.node).at(-1), n).toBe('catch')
    expect(shortestPath('door', 'catch').length).toBeGreaterThan(2)
    expect(inTheWay(cz)).toBe(false); expect(inTheWay(NODES.B[2])).toBe(true); expect(inTheWay(NODES.W[2])).toBe(false)
  })

  describe('the longest rally', () => {
    beforeEach(() => localStorage.clear())
    const play = (n: number) => Array.from({ length: n }, (_, i) => i + 1).filter((i) => noteRally('k', i))
    it('is told once, at the moment the old record is passed', () => {
      expect(play(6)).toEqual([])       // はじめてのラリー: まだ記録が無い
      expect(play(4)).toEqual([])       // 届かなかった
      expect(play(9)).toEqual([7])
      expect(localStorage.getItem('k')).toBe('9')
      expect(play(9)).toEqual([])       // 並んだだけ
      expect(play(10)).toEqual([10])
    })
    it('says nothing while rallies are still short', () => { play(2); expect(play(3)).toEqual([]) })
  })
})
