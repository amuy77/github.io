import { describe, expect, it } from 'vitest'
import { DECK, DOOR_SPOT, OUT_PLAN, OUT_SPOTS, ROOM, SHORE_Z, STROLL_POINTS, findOutsidePath, groundY, inRoom, nearestFree, outsideBlocked } from './outside'
import { NODES } from './shopLayout'

/** 道の各区間が障害物にかからないか（細かく区切って確かめる） */
function walkable(from: [number, number], path: [number, number][]) {
  let a = from
  for (const b of path) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05)
    for (let k = 1; k <= n; k++) if (outsideBlocked(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n)) return false
    a = b
  }
  return true
}

describe('outside', () => {
  it('ドアの前・外ですることの場所・散歩の行き先には立てる', () => {
    expect(outsideBlocked(...DOOR_SPOT)).toBe(false)
    for (const s of Object.values(OUT_SPOTS)) if (s.id !== 'stroll') expect(outsideBlocked(...s.at), s.id).toBe(false)
    for (const p of STROLL_POINTS) expect(outsideBlocked(...p), p.join(',')).toBe(false)
  })
  it('ドアからどこへでも、障害物を避けて行けて、帰ってこられる', () => {
    const goals = [...Object.values(OUT_SPOTS).filter((s) => s.id !== 'stroll').map((s) => s.at), ...STROLL_POINTS]
    for (const g of goals) {
      const there = findOutsidePath(DOOR_SPOT, g)
      expect(there[there.length - 1], `→ ${g}`).toEqual(g)
      expect(walkable(DOOR_SPOT, there), `→ ${g}`).toBe(true)
      const back = findOutsidePath(g, DOOR_SPOT)
      expect(back[back.length - 1]).toEqual(DOOR_SPOT)
      expect(walkable(g, back), `${g} →`).toBe(true)
    }
  })
  it('海や建物の中をタップしても、近くの立てる場所へ行く', () => {
    const sea = nearestFree(0, SHORE_Z + 3)
    expect(outsideBlocked(...sea)).toBe(false)
    const p = findOutsidePath(DOOR_SPOT, [0, 1])   // お店の中
    expect(outsideBlocked(...p[p.length - 1])).toBe(false)
  })
  it('お店の建物と、その裏・左には入らない。ドアの前は玄関マットのまっすぐ先', () => {
    expect(outsideBlocked((ROOM.x0 + ROOM.x1) / 2, (ROOM.z0 + ROOM.z1) / 2)).toBe(true)
    expect(outsideBlocked(ROOM.x0 - 2, 0)).toBe(true)
    expect(outsideBlocked(0, ROOM.z0 - 2)).toBe(true)
    expect(DOOR_SPOT[0]).toBe(NODES.door[0])
    expect(inRoom(NODES.door[0], NODES.door[2])).toBe(true)
    expect(inRoom(...DOOR_SPOT)).toBe(false)
  })
  it('デッキの上は少し高い', () => {
    expect(groundY((DECK.x0 + DECK.x1) / 2, (DECK.z0 + DECK.z1) / 2)).toBe(DECK.h)
    expect(groundY(0, 9)).toBe(0)
  })
  it('時間帯ごとの外の予定は、どれも存在する行動で重みが正', () => {
    for (const list of Object.values(OUT_PLAN)) for (const [a, w] of list) { expect(OUT_SPOTS[a], a).toBeDefined(); expect(w).toBeGreaterThan(0) }
  })
})
