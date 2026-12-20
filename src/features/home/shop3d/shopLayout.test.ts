import { describe, expect, it } from 'vitest'
import { EDGES, FURN_ACTIVITIES, NODES, PLAN, SPOTS, lifePart, pathLength, shortestPath } from './shopLayout'
import { ROOM } from './outside'
import { FLOOR_SLOTS, FURN_USE } from '@/features/home/room'

const isEdge = (a: string, b: string) => EDGES.some(([x, y]) => (x === a && y === b) || (x === b && y === a))

describe('shopLayout', () => {
  it('どの行動の場所も通り道の点にある', () => {
    for (const [act, spot] of Object.entries(SPOTS)) expect(NODES[spot.node], `${act} → ${spot.node}`).toBeDefined()
  })
  it('通り道のつながりは、両端とも点として存在する', () => {
    for (const [a, b] of EDGES) { expect(NODES[a], a).toBeDefined(); expect(NODES[b], b).toBeDefined() }
  })
  it('最短経路は、つながった点を順にたどる（どの 2 点の間も行ける）', () => {
    const names = Object.keys(NODES)
    for (const from of names) for (const to of names) {
      const p = shortestPath(from, to)
      expect(p[0]).toBe(from); expect(p[p.length - 1]).toBe(to)
      for (let i = 1; i < p.length; i++) expect(isEdge(p[i - 1], p[i]), `${from}→${to}: ${p[i - 1]}-${p[i]}`).toBe(true)
      expect(pathLength(p)).toBeGreaterThanOrEqual(0)
    }
  })
  it('模様替えの置き場所: LaRa が立つ点は通り道にあって、家具のすぐそば（家具には重ならない）。置き場所どうしも重ならない', () => {
    for (const sl of FLOOR_SLOTS) {
      const n = NODES[sl.node]
      expect(n, sl.id).toBeDefined()
      const d = Math.hypot(n[0] - sl.at[0], n[2] - sl.at[1])
      expect(d, `${sl.id}: stand point`).toBeGreaterThan(0.55)
      expect(d, `${sl.id}: stand point`).toBeLessThan(1.1)
      // 部屋の中（床の上）
      expect(sl.at[0]).toBeGreaterThan(ROOM.x0 + 0.4); expect(sl.at[0]).toBeLessThan(ROOM.x1 - 0.4)
      expect(sl.at[1]).toBeGreaterThan(ROOM.z0 + 0.4); expect(sl.at[1]).toBeLessThan(ROOM.z1 - 0.4)
      for (const o of FLOOR_SLOTS) if (o !== sl) expect(Math.hypot(o.at[0] - sl.at[0], o.at[1] - sl.at[1]), `${sl.id}-${o.id}`).toBeGreaterThan(1.1)
    }
    // 家具を使う行動は、どれも仕草が決まっている（場所は、置いた家具しだい）
    for (const use of Object.values(FURN_USE)) { expect(FURN_ACTIVITIES).toContain(use.act); expect(SPOTS[use.act], use.act).toBeDefined() }
    expect(new Set(Object.values(FURN_USE).map((u) => u.act)).size).toBe(FURN_ACTIVITIES.length)
  })
  it('同じ点なら動かない', () => { expect(shortestPath('counter', 'counter')).toEqual(['counter']) })
  it('時間割の重みは全部正で、行動が存在する', () => {
    for (const part of ['morning', 'day', 'evening', 'late', 'sleep'] as const) for (const [act, w] of PLAN[part]) { expect(SPOTS[act], act).toBeDefined(); expect(w).toBeGreaterThan(0) }
  })
  it('lifePart の境目（寝るのは 23 時〜6 時）', () => {
    expect(lifePart(23)).toBe('sleep'); expect(lifePart(5)).toBe('sleep'); expect(lifePart(6)).toBe('morning'); expect(lifePart(22)).toBe('late')
  })
})
