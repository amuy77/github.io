import { describe, expect, it } from 'vitest'
import { BENCH, CHAIR, CHAIR2, DECK, DOOR_SPOT, FLOAT_AT, HAMMOCK, LANTERNS, OUT_NEEDS, OUT_PLAN, OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_SPOTS, PALMS, PIER, PIER_WATCH, ROD_BASE, ROOM, SHORE_Z, STOOLS, STROLL_POINTS, TABLE, TABLE2, TERRACE_LOOK, TERRACE_PLANT, findOutsidePath, groundY, inRoom, nearestFree, onPier, outsideBlocked, type OutActivity } from './outside'
import { TERRACE_ITEMS } from '../terrace'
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
  it('桟橋: 板の上は歩けて、少し高い。両わきと先は海。ドアから釣りを見る場所まで行って、帰ってこられる', () => {
    expect(outsideBlocked(...PIER_WATCH)).toBe(false)
    expect(onPier(...PIER_WATCH)).toBe(true)
    expect(groundY(...PIER_WATCH)).toBe(PIER.h)
    expect(groundY(PIER.x0 - 0.3, PIER.z1 - 1)).toBe(0)
    const mid = (PIER.x0 + PIER.x1) / 2
    for (let z = SHORE_Z; z < PIER.z1 - 0.6; z += 0.2) expect(outsideBlocked(mid, z), `pier ${z}`).toBe(false)
    // 桟橋の両わきと、先っぽの向こうは海
    for (const x of [PIER.x0 - 0.2, PIER.x1 + 0.2, PIER.x0 + 0.05, PIER.x1 - 0.05]) expect(outsideBlocked(x, PIER.z1 - 1), `side ${x}`).toBe(true)
    expect(outsideBlocked(mid, PIER.z1 + 0.1)).toBe(true)
    expect(outsideBlocked(mid, PIER.z1 - 0.1)).toBe(true)
    // 置き竿にはぶつからない。うきは海の上
    expect(outsideBlocked(...ROD_BASE)).toBe(true)
    expect(Math.hypot(PIER_WATCH[0] - ROD_BASE[0], PIER_WATCH[1] - ROD_BASE[1])).toBeGreaterThan(0.45)
    expect(onPier(...FLOAT_AT)).toBe(false)
    expect(FLOAT_AT[1]).toBeGreaterThan(PIER.z1 + 1.5)
    const there = findOutsidePath(DOOR_SPOT, PIER_WATCH)
    expect(there[there.length - 1]).toEqual(PIER_WATCH)
    expect(walkable(DOOR_SPOT, there)).toBe(true)
    const back = findOutsidePath(PIER_WATCH, DOOR_SPOT)
    expect(back[back.length - 1]).toEqual(DOOR_SPOT)
    expect(walkable(PIER_WATCH, back)).toBe(true)
    // 桟橋のすぐ横の海をタップしたら、桟橋の上か砂浜の、近い方へ
    const near = nearestFree(PIER.x1 + 0.6, PIER.z1 - 1)
    expect(outsideBlocked(...near)).toBe(false)
    expect(onPier(...near)).toBe(true)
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

  describe('テラスに増えていく家具', () => {
    const onDeck = (x: number, z: number, r = 0) => x - r >= DECK.x0 && x + r <= DECK.x1 && z - r >= DECK.z0 && z + r <= DECK.z1
    it('ランタン・鉢植え・ベンチ・2 つ目のテーブルは、デッキの上におさまる。ハンモックは、デッキの右どなりの柱とヤシの木の間', () => {
      for (const [x, z] of LANTERNS) expect(onDeck(x, z, 0.12), `lantern ${x},${z}`).toBe(true)
      expect(onDeck(...TERRACE_PLANT, 0.26)).toBe(true)
      expect(onDeck(BENCH.x - BENCH.w / 2, BENCH.z - BENCH.d / 2) && onDeck(BENCH.x + BENCH.w / 2, BENCH.z + BENCH.d / 2)).toBe(true)
      expect(onDeck(...TABLE2, 0.36)).toBe(true)
      for (const [x, z] of STOOLS) expect(onDeck(x, z, 0.2), `stool ${x},${z}`).toBe(true)
      expect(HAMMOCK.post[0]).toBeGreaterThan(DECK.x1)
      // 吊るす先は、本物のヤシの木
      expect(PALMS.some(([x, z]) => Math.abs(x - (HAMMOCK.post[0] + HAMMOCK.span)) < 0.01 && Math.abs(z - HAMMOCK.post[1]) < 0.01)).toBe(true)
      expect(HAMMOCK.tie - HAMMOCK.sag).toBeGreaterThan(0.4)
    })
    it('はじめからある家具（テーブル・椅子）とも、家具どうしでも重ならない', () => {
      const round: [string, number, number, number][] = [
        ['table', ...TABLE, 0.45], ['chair', ...CHAIR, 0.22], ['chair2', ...CHAIR2, 0.22], ['plant', ...TERRACE_PLANT, 0.26], ['table2', ...TABLE2, 0.36],
        ...LANTERNS.map(([x, z], i): [string, number, number, number] => [`lantern${i}`, x, z, 0.12]),
        ...STOOLS.map(([x, z], i): [string, number, number, number] => [`stool${i}`, x, z, 0.2]),
      ]
      for (let i = 0; i < round.length; i++) for (let j = i + 1; j < round.length; j++) {
        const [a, ax, az, ar] = round[i], [b, bx, bz, br] = round[j]
        expect(Math.hypot(ax - bx, az - bz), `${a} × ${b}`).toBeGreaterThan(ar + br)
      }
      // ベンチ（長方形）と丸いもの
      for (const [name, x, z, r] of round) {
        const dx = Math.max(BENCH.x - BENCH.w / 2 - x, 0, x - (BENCH.x + BENCH.w / 2)), dz = Math.max(BENCH.z - BENCH.d / 2 - z, 0, z - (BENCH.z + BENCH.d / 2))
        expect(Math.hypot(dx, dz), `bench × ${name}`).toBeGreaterThan(r)
      }
    })
    it('届く前から LaRa はその場所をよけて歩き、届いた家具を見せに行く場所には立てる（ドアから行って帰れる）', () => {
      for (const [x, z] of [...LANTERNS.map(([lx, lz]): [number, number] => [lx, lz]), TERRACE_PLANT, [BENCH.x, BENCH.z] as [number, number], TABLE2, ...STOOLS, [HAMMOCK.post[0] + HAMMOCK.span / 2, HAMMOCK.post[1]] as [number, number]]) {
        expect(outsideBlocked(x, z), `${x},${z}`).toBe(true)
      }
      expect(TERRACE_LOOK).toHaveLength(TERRACE_ITEMS.length)
      for (const g of TERRACE_LOOK) {
        expect(outsideBlocked(...g), `look ${g}`).toBe(false)
        const there = findOutsidePath(DOOR_SPOT, g)
        expect(there[there.length - 1]).toEqual(g)
        expect(walkable(DOOR_SPOT, there), `→ ${g}`).toBe(true)
        expect(walkable(g, findOutsidePath(g, DOOR_SPOT)), `${g} →`).toBe(true)
      }
      // デッキの上のテーブルの席（はじめからある LaRa の場所）へも、今までどおり行ける
      expect(walkable(DOOR_SPOT, findOutsidePath(DOOR_SPOT, OUT_SPOTS.terrace.at))).toBe(true)
    })
    it('ベンチとハンモックは、届いてから使う（届く数は家具の順のとおり）。雨や雪の日・寝る時間には使わない', () => {
      expect(OUT_NEEDS.bench).toBe(TERRACE_ITEMS.indexOf('bench') + 1)
      expect(OUT_NEEDS.hammock).toBe(TERRACE_ITEMS.indexOf('hammock') + 1)
      const needs = Object.keys(OUT_NEEDS) as OutActivity[]
      for (const plan of [OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_PLAN.sleep]) for (const [a] of plan) expect(needs, a).not.toContain(a)
      // どの時間帯にも、家具が何も届いていなくてもできることが残っている
      for (const [part, plan] of Object.entries(OUT_PLAN)) expect(plan.filter(([a]) => !needs.includes(a)).length, part).toBeGreaterThan(0)
      // 座る場所は、家具の上
      expect(OUT_SPOTS.bench.seat![0]).toBe(BENCH.x)
      expect(Math.abs(OUT_SPOTS.bench.seat![2] - BENCH.z)).toBeLessThan(BENCH.d / 2)
      expect(OUT_SPOTS.hammock.seat![0]).toBeGreaterThan(HAMMOCK.post[0] + HAMMOCK.span / 2)
      expect(OUT_SPOTS.hammock.seat![0]).toBeLessThan(HAMMOCK.post[0] + HAMMOCK.span - 0.3)
      expect(OUT_SPOTS.hammock.seat![2]).toBe(HAMMOCK.post[1])
    })
  })
})
