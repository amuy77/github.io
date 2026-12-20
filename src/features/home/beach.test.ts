import { describe, expect, it } from 'vitest'
import { BEACH_SPOTS, beachSpot } from './beach'
import { BED, DECOR_AT, OUT_SPOTS, ROCKS, SAND_Z, SHORE_Z, TOWEL, UMBRELLA, findOutsidePath, nearestFree, outsideBlocked, DOOR_SPOT } from './shop3d/outside'

const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1])

describe('beachSpot — where the daily find lies on the sand', () => {
  it('every candidate is on the dry sand, clear of things, and LaRa can walk to it from the door', () => {
    for (const s of BEACH_SPOTS) {
      expect(s[1], `${s} is on the sand`).toBeGreaterThan(SAND_Z + 0.3)
      expect(s[1], `${s} is not in the water`).toBeLessThan(SHORE_Z - 0.9)
      expect(outsideBlocked(s[0], s[1]), `${s} is free`).toBe(false)
      // 拾うときに立つ場所（左どなり）も空いている
      const stand = nearestFree(s[0] - 0.5, s[1])
      expect(dist(stand, [s[0] - 0.5, s[1]]), `${s}: LaRa can stand next to it`).toBeLessThan(0.3)
      const path = findOutsidePath(DOOR_SPOT, stand)
      expect(dist(path[path.length - 1], stand), `${s}: the path ends there`).toBeLessThan(0.05)
      // パラソル・タオル・カタログの飾り・岩・花壇・LaRa がいつも立つ場所と重ならない
      for (const o of [UMBRELLA, TOWEL, ...Object.values(DECOR_AT).map(([x, z]) => [x, z] as [number, number]), ...ROCKS.map(([x, z]) => [x, z] as [number, number]), ...Object.values(OUT_SPOTS).filter((sp) => sp.id !== 'stroll').map((sp) => sp.at)]) expect(dist(s, o), `${s} keeps away from ${o}`).toBeGreaterThan(0.45)
      expect(s[1]).toBeGreaterThan(BED.z1)
    }
    // 候補どうしも離れている
    for (let i = 0; i < BEACH_SPOTS.length; i++) for (let j = i + 1; j < BEACH_SPOTS.length; j++) expect(dist(BEACH_SPOTS[i], BEACH_SPOTS[j])).toBeGreaterThan(0.6)
  })

  it('the same day and the same screen give the same place; it only ever picks a place that can be seen', () => {
    expect(beachSpot('2027-03-01', [0, 3, 4])).toEqual(beachSpot('2027-03-01', [0, 3, 4]))
    for (let d = 1; d <= 28; d++) {
      const at = beachSpot(`2027-03-${String(d).padStart(2, '0')}`, [5, 6, 7])
      expect([BEACH_SPOTS[5], BEACH_SPOTS[6], BEACH_SPOTS[7]]).toContainEqual(at)
    }
  })

  it('moves around from day to day', () => {
    const all = BEACH_SPOTS.map((_, i) => i)
    const seen = new Set(Array.from({ length: 60 }, (_, d) => beachSpot(`2027-${String(3 + Math.floor(d / 30)).padStart(2, '0')}-${String((d % 30) + 1).padStart(2, '0')}`, all).join(',')))
    expect(seen.size).toBeGreaterThan(5)
  })

  it('with nothing on screen (or nonsense), it still picks a real place', () => {
    expect(BEACH_SPOTS).toContainEqual(beachSpot('2027-03-01', []))
    expect(BEACH_SPOTS).toContainEqual(beachSpot('2027-03-01', [99, -1]))
  })
})
