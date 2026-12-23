import { describe, expect, it } from 'vitest'
import { FRIENDS } from '@/characters'
import { DOOR_WAIT, FRIEND_PLAY, FRIEND_WITH, friendPath, palmSpot, pickOutPlay, spotNear } from './friendPlay'
import { DOOR_SPOT, OUT_PLAN, OUT_PLAN_RAIN, OUT_SPOTS, STROLL_POINTS, onPier, outsideBlocked, type OutActivity } from './outside'
import { NODES } from './shopLayout'

const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length] }
const LARA_AT: [number, number][] = [DOOR_SPOT, ...STROLL_POINTS, ...Object.values(OUT_SPOTS).filter((s) => s.id !== 'stroll').map((s) => s.at)]

describe('friendPlay: 友達の外遊び', () => {
  it('LaRa が外でする、どのことにも、いっしょにする遊びがある（散歩のときは、そばで遊ぶ）', () => {
    const all = new Set(Object.values(OUT_PLAN).flat().map(([a]) => a))
    for (const a of all) if (a !== 'stroll') expect(FRIEND_WITH[a], a).toBeTruthy()
  })
  it('いっしょにする場所には立てて、LaRa とぶつからない', () => {
    for (const [id, p] of Object.entries(FRIEND_WITH)) {
      expect(outsideBlocked(...p.at), id).toBe(false)
      expect(dist(p.at, OUT_SPOTS[id as OutActivity].at), id).toBeGreaterThan(0.65)
      expect(dist(p.at, OUT_SPOTS[id as OutActivity].at), id).toBeLessThan(3.4)
    }
  })
  it('LaRa がどこにいても: 現れる所・そばの遊び・ドアの待ち場所へ、歩いて行ける', () => {
    for (const at of LARA_AT) {
      const palm = palmSpot(at)
      expect(outsideBlocked(...palm), `palm ${at}`).toBe(false)
      expect(dist(palm, at), `palm ${at}`).toBeGreaterThan(2.5)
      for (const r of [0, 0.3, 0.6, 0.95]) {
        const near = spotNear(at, [at], () => r)
        expect(outsideBlocked(...near), `near ${at}`).toBe(false)
        expect(dist(near, at), `near ${at}`).toBeLessThan(2.6)
        if (!onPier(...at)) expect(onPier(...near), `pier ${at}`).toBe(false)
      }
      const road = friendPath(palm, [at, DOOR_WAIT.left, DOOR_WAIT.right, DOOR_SPOT])
      expect(road[road.length - 1]).toEqual(DOOR_SPOT)
      for (const q of road) expect(outsideBlocked(...q), `road ${q}`).toBe(false)
    }
    for (const w of Object.values(DOOR_WAIT)) { expect(outsideBlocked(...w)).toBe(false); expect(dist(w, DOOR_SPOT)).toBeGreaterThan(1) }
  })
  it('LaRa がしていることを、いっしょにするのが多め。同じことは続けない', () => {
    const lara = OUT_SPOTS.sea.at
    expect(pickOutPlay({ doing: 'sea', last: null, lara, dest: lara, random: () => 0.5 })).toMatchObject({ id: 'sea', pose: 'gaze' })
    expect(pickOutPlay({ doing: 'sea', last: null, lara, dest: lara, random: seq(0.9, 0.3, 0.1) }).id).not.toBe('sea')
    expect(pickOutPlay({ doing: 'sea', last: 'sea', lara, dest: lara, random: () => 0.5 }).id).not.toBe('sea')
    expect(pickOutPlay({ doing: 'terrace', last: null, lara, dest: OUT_SPOTS.terrace.at, random: () => 0 }).seat).toBeTruthy()
  })
  it('桟橋では、海に落ちない（走りまわらない・ころばない）', () => {
    const at = OUT_SPOTS.pier.at
    for (let i = 0; i < 40; i++) {
      const p = pickOutPlay({ doing: 'pier', last: 'pier', lara: at, dest: at })
      expect(onPier(...p.at)).toBe(true)
      expect(p.via).toBeUndefined(); expect(p.oops).toBeUndefined()
    }
  })
  it('雨の日は、傘をさしていてもできることだけ', () => {
    for (const [a] of OUT_PLAN_RAIN) for (let i = 0; i < 20; i++) {
      const at = a === 'stroll' ? STROLL_POINTS[0] : OUT_SPOTS[a].at
      const p = pickOutPlay({ doing: a, last: i % 2 ? a : null, lara: at, dest: at, rain: true })
      expect(['gaze', 'lookaround', 'stand']).toContain(p.pose); expect(p.via).toBeUndefined()
    }
  })
  it('走りまわる遊びは、立てる場所だけを通る', () => {
    for (const at of LARA_AT) for (let i = 0; i < 10; i++) for (const q of pickOutPlay({ doing: null, last: null, lara: at, dest: at }).via ?? []) expect(outsideBlocked(...q)).toBe(false)
  })
  it('お店の中の遊びの場所は、通り道の点にある', () => { for (const p of FRIEND_PLAY) expect(NODES[p.node], p.node).toBeTruthy() })
})

describe('友達のセリフ', () => {
  it('中でも外でも、どの場面にもセリフがあって、吹き出し 1 つは 22 文字まで', () => {
    for (const f of FRIENDS) {
      const { outside, ...inside } = f.lines!
      for (const [k, list] of [...Object.entries(inside), ...Object.entries(outside)]) {
        expect(list.length, `${f.id} ${k}`).toBeGreaterThan(0)
        for (const say of list) for (const text of say) expect(text.length, text).toBeLessThanOrEqual(22)
      }
    }
  })
})
