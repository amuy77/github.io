import { describe, expect, it } from 'vitest'
import { BENCH, CHAIR, CHAIR2, DECK, DOOR_SPOT, FLOAT_AT, HAMMOCK, LANTERNS, OUT_NEEDS, OUT_PLAN, OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_SPOTS, PALMS, PIER, PIER_WATCH, ROD_BASE, ROOM, SHORE_Z, STARTENT, STOOLS, STROLL_POINTS, TABLE, TABLE2, TERRACE_LOOK, TERRACE_PLANT, findOutsidePath, groundY, inRoom, nearestFree, onPier, outsideBlocked, type OutActivity, BUSHES, FIELD, FOLLOW, GRASS, PARK, PARK_BENCH, PARK_FENCE, PARK_GATE, PARK_LAMP, PARK_SWING, PARK_TREES, SAND, SANDBOX, SAND_BUCKET, SAND_MOUND, SLIDE, SLIDE_AT } from './outside'
import { BRIDGE, DIG, FIELD as LAND, FRIEND_FLAGS, HILL, ISLET, ISLET_PALMS, ISLET_SIGN, LOOKOUT, LOOKOUT_TOP, SHIP, digStand, followAt, groundKind, hillY, inDig, onBridge, onIslet } from './outside'
import { CASTLE, FARM, KITE, ROCKS, ROLL, SAND_Z, TOWEL, TUNES, UMBRELLA } from './outside'
import { FRIEND_WITH } from './friendPlay'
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
  it('物のすぐそば（体がぎりぎり入る所）へも、物をよけて歩いて行く', () => {
    let n = 0
    // 砂浜と庭の、いろいろな所をタップしたつもりで
    for (let x = -4; x <= 12; x += 0.37) for (let z = 4.2; z <= 10.9; z += 0.29) {
      if (outsideBlocked(x, z) || nearestFree(x, z)[0] !== x) continue
      const path = findOutsidePath(DOOR_SPOT, [x, z]); n++
      expect(walkable(DOOR_SPOT, path), `${x.toFixed(2)},${z.toFixed(2)}`).toBe(true)
    }
    expect(n).toBeGreaterThan(300)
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

  describe('広い島と公園', () => {
    it('島は東と奥へ広がった: 草地は砂浜の中、歩ける範囲は草地と浜辺の中、カメラが追う範囲は歩ける範囲の中', () => {
      expect(SAND.x1 - SAND.x0).toBeGreaterThan(45)
      expect(GRASS.x1).toBeLessThan(SAND.x1); expect(GRASS.z0).toBeGreaterThan(SAND.z0)
      expect(FIELD.x1).toBeLessThan(GRASS.x1); expect(FIELD.z0).toBeGreaterThan(GRASS.z0)
      expect(FOLLOW.x0).toBeGreaterThan(FIELD.x0); expect(FOLLOW.x1).toBeLessThan(FIELD.x1)
      expect(FOLLOW.z0).toBeGreaterThan(FIELD.z0); expect(FOLLOW.z1).toBeLessThan(FIELD.z1)
      // 東の原っぱの端・奥の森のはずれまで歩けて、その先は海
      expect(outsideBlocked(FIELD.x1 - 0.5, 2)).toBe(false)
      expect(outsideBlocked(FIELD.x1 + 0.5, 2)).toBe(true)
      expect(outsideBlocked(22.4, FIELD.z0 + 0.5)).toBe(false)
      expect(outsideBlocked(22.4, FIELD.z0 - 0.5)).toBe(true)
      // 茂みは、よけて歩く
      for (const [x, z] of BUSHES) expect(outsideBlocked(x, z), `bush ${x},${z}`).toBe(true)
    })
    it('公園は、テラスとハンモックの右どなり。遊具・ベンチ・あかり・入口・さくは、公園の中におさまる', () => {
      expect(PARK.x0).toBeGreaterThan(HAMMOCK.post[0] + HAMMOCK.span + 1.5)
      expect(PARK.x1).toBeLessThan(FIELD.x1); expect(PARK.z0).toBeGreaterThan(FIELD.z0); expect(PARK.z1).toBeLessThan(FIELD.z1)
      const inPark = (x: number, z: number) => x >= PARK.x0 && x <= PARK.x1 && z >= PARK.z0 && z <= PARK.z1
      const pts: [string, number, number][] = [
        ['swing L', PARK_SWING.x - PARK_SWING.w / 2, PARK_SWING.z - 0.55], ['swing R', PARK_SWING.x + PARK_SWING.w / 2, PARK_SWING.z + 0.55],
        ['ladder', SLIDE.x - SLIDE.w / 2, SLIDE.ladder], ['slide end', SLIDE.x + SLIDE.w / 2, SLIDE.end],
        ['sandbox a', SANDBOX.x0, SANDBOX.z0], ['sandbox b', SANDBOX.x1, SANDBOX.z1],
        ['bench', PARK_BENCH.x, PARK_BENCH.z], ['lamp', ...PARK_LAMP],
        ...PARK_GATE.map(([x, z], i): [string, number, number] => [`gate${i}`, x, z]),
        ...PARK_FENCE.flatMap((f, i): [string, number, number][] => [[`fence${i}a`, f.x0, f.z0], [`fence${i}b`, f.x1, f.z1]]),
      ]
      for (const [name, x, z] of pts) expect(inPark(x, z), name).toBe(true)
      // 遊具どうしは重ならない（ブランコ・すべり台・砂場）
      expect(PARK_SWING.x + PARK_SWING.w / 2 + 0.6).toBeLessThan(SLIDE.x - SLIDE.w / 2)
      expect(SANDBOX.x1 + 0.6).toBeLessThan(SLIDE.x - SLIDE.w / 2)
      expect(PARK_SWING.z + 1.6).toBeLessThan(SANDBOX.z0)
    })
    it('遊具・ベンチ・あかり・木・入口の柱・さくは、よけて歩く。入口の柱の間と、砂場の中は通れる', () => {
      for (const dx of PARK_SWING.seats) expect(outsideBlocked(PARK_SWING.x + dx, PARK_SWING.z), `seat ${dx}`).toBe(true)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) expect(outsideBlocked(PARK_SWING.x + (sx * PARK_SWING.w) / 2, PARK_SWING.z + sz * 0.55)).toBe(true)
      for (let z = SLIDE.ladder; z <= SLIDE.end; z += 0.2) expect(outsideBlocked(SLIDE.x, z), `slide ${z}`).toBe(true)
      expect(outsideBlocked(PARK_BENCH.x, PARK_BENCH.z)).toBe(true)
      expect(outsideBlocked(...PARK_LAMP)).toBe(true)
      for (const [x, z] of PARK_TREES) expect(outsideBlocked(x, z), `tree ${x},${z}`).toBe(true)
      for (const [x, z] of PARK_GATE) expect(outsideBlocked(x, z)).toBe(true)
      for (const f of PARK_FENCE) expect(outsideBlocked((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2)).toBe(true)
      expect(outsideBlocked(PARK_GATE[0][0], (PARK_GATE[0][1] + PARK_GATE[1][1]) / 2), 'through the gate').toBe(false)
      expect(outsideBlocked(SANDBOX.x0 + 0.4, SANDBOX.z1 - 0.4), 'in the sandbox').toBe(false)
      expect(outsideBlocked(...SAND_MOUND)).toBe(true)
      expect(outsideBlocked(...SAND_BUCKET)).toBe(true)
    })
    it('ブランコ: 板の前に立ってから座る。座るのは板の上', () => {
      const s = OUT_SPOTS.parkswing
      expect(s.seat![0]).toBe(PARK_SWING.x + PARK_SWING.seats[0]); expect(s.seat![2]).toBe(PARK_SWING.z)
      expect(s.seat![1]).toBeCloseTo(PARK_SWING.seat - 0.14, 9)
      expect(s.at[0]).toBe(s.seat![0]); expect(s.at[1]).toBeGreaterThan(PARK_SWING.z)
      expect(PARK_SWING.h - PARK_SWING.seat).toBeGreaterThan(1.4)
    })
    it('すべり台: はしごの足元から上る。台は高く、すべり終わりは低い。降りてから、わきを通って、はしごへ戻れる', () => {
      const { foot, top, end, off, lane } = SLIDE_AT
      expect(OUT_SPOTS.slide.at).toEqual([foot[0], foot[2]])
      expect(OUT_SPOTS.slide.seat).toEqual(top)
      expect(top[1]).toBeCloseTo(SLIDE.h - 0.14, 9); expect(end[1]).toBeCloseTo(SLIDE.endH - 0.14, 9)
      expect(top[1]).toBeGreaterThan(end[1] + 0.8)
      // 台の上は台の中、すべり終わりはすべる面の端の手前
      expect(top[2]).toBeGreaterThan(SLIDE.top0); expect(top[2]).toBeLessThan(SLIDE.top1 + 0.2)
      expect(end[2]).toBeGreaterThan(SLIDE.top1 + 2); expect(end[2]).toBeLessThan(SLIDE.end)
      // 地面を歩くところ（降りたところ → わき → はしごの足元）は、どこも障害物にかからない
      const ground: [number, number][] = [[off[0], off[2]], ...lane.map(([x, , z]): [number, number] => [x, z]), [foot[0], foot[2]]]
      for (const [x, z] of ground) expect(outsideBlocked(x, z), `${x},${z}`).toBe(false)
      expect(walkable(ground[0], ground.slice(1))).toBe(true)
      for (const [, y] of [off, ...lane, foot]) expect(y).toBe(0)
    })
    it('砂場: 砂の山の前にしゃがむ（砂場の中）。公園で遊ぶのは、晴れた日の起きている時間だけ', () => {
      const [x, z] = OUT_SPOTS.sandbox.at
      expect(x).toBeGreaterThan(SANDBOX.x0); expect(x).toBeLessThan(SANDBOX.x1); expect(z).toBeGreaterThan(SANDBOX.z0); expect(z).toBeLessThan(SANDBOX.z1)
      expect(Math.hypot(SAND_MOUND[0] - x, SAND_MOUND[1] - z)).toBeLessThan(1.2)
      const park: OutActivity[] = ['parkswing', 'slide', 'sandbox']
      for (const plan of [OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_PLAN.sleep]) for (const [a] of plan) expect(park, a).not.toContain(a)
      for (const a of park) expect(OUT_PLAN.day.some(([b]) => b === a), a).toBe(true)
      for (const a of park) expect(OUT_NEEDS[a], a).toBeUndefined()
    })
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

  describe('見はらし台', () => {
    it('おかは、なだらか（どこを歩いても、すとんと落ちない）。てっぺんは平らで、台がのる', () => {
      expect(hillY(HILL.x, HILL.z)).toBe(HILL.h)
      for (const [x, z] of [[LOOKOUT.x0, LOOKOUT.z0], [LOOKOUT.x1, LOOKOUT.z0], [LOOKOUT.x0, LOOKOUT.z1], [LOOKOUT.x1, LOOKOUT.z1]]) expect(hillY(x, z), `${x},${z}`).toBeGreaterThan(HILL.h - 0.1)
      let steep = 0
      for (let x = HILL.x - HILL.rx; x < HILL.x + HILL.rx; x += 0.1) for (let z = HILL.z - HILL.rn; z < HILL.z + HILL.rs; z += 0.1) steep = Math.max(steep, Math.abs(hillY(x + 0.1, z) - hillY(x, z)), Math.abs(hillY(x, z + 0.1) - hillY(x, z)))
      expect(steep / 0.1, 'slope').toBeLessThan(1.1)
      // おかの外は、いつもの地面（公園の遊具・友だちの旗の足もとは、上がらない）
      for (const f of PARK_FENCE.slice(0, 2)) for (const x of [f.x0, f.x1]) expect(hillY(x, f.z1), `fence ${x}`).toBeLessThan(0.01)
      for (const x of FRIEND_FLAGS.x) expect(hillY(x, FRIEND_FLAGS.z)).toBe(0)
      for (const z of [-4, 0, 8]) expect(groundY(19.4, z)).toBe(0)
    })
    it('公園のまん中から、さくの間を通って、台の上まで歩いて行ける。登るほど高くなる', () => {
      const from: [number, number] = [19.4, -2.6], path = findOutsidePath(from, LOOKOUT.watch)
      expect(path[path.length - 1]).toEqual(LOOKOUT.watch); expect(walkable(from, path)).toBe(true)
      expect(groundY(...LOOKOUT.watch)).toBe(LOOKOUT_TOP)
      let y = -1
      for (let z = -4.6; z > LOOKOUT.watch[1]; z -= 0.1) { const h = groundY(19.1, z); expect(h, `z ${z}`).toBeGreaterThanOrEqual(y - 1e-6); y = h }
      expect(groundKind(...LOOKOUT.watch)).toBe('wood'); expect(groundKind(19.4, -5.6)).toBe('grass'); expect(groundKind(0, 9.5)).toBe('sand')
    })
    it('さくと、ぼうえんきょうは通りぬけない。奥の浜へは、まわって行ける', () => {
      expect(outsideBlocked(...LOOKOUT.scope)).toBe(true)
      for (const x of [LOOKOUT.x0 + 0.3, 19.4, LOOKOUT.x1 - 0.2]) expect(outsideBlocked(x, LOOKOUT.z0), `back ${x}`).toBe(true)
      for (const x of [LOOKOUT.x0, LOOKOUT.x1]) expect(outsideBlocked(x, -8.2), `side ${x}`).toBe(true)
      const beach: [number, number] = [22.6, FIELD.z0 + 0.3], round = findOutsidePath(LOOKOUT.watch, beach)
      expect(round[round.length - 1]).toEqual(beach); expect(walkable(LOOKOUT.watch, round)).toBe(true)
    })
    it('LaRa がながめる所と、LuRu がとなりにいる所は、重ならない。寝る時間・雨や雪の日には、行かない', () => {
      const f = FRIEND_WITH.lookout!.at
      expect(outsideBlocked(...f)).toBe(false)
      expect(Math.hypot(f[0] - LOOKOUT.watch[0], f[1] - LOOKOUT.watch[1])).toBeGreaterThan(0.7)
      expect(OUT_SPOTS.lookout.at).toEqual(LOOKOUT.watch)
      for (const plan of [OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_PLAN.sleep]) expect(plan.map(([a]) => a)).not.toContain('lookout')
      expect(OUT_PLAN.day.map(([a]) => a)).toContain('lookout')
    })
  })

  describe('すなのお城', () => {
    it('台とバケツは、砂浜の上。ほかの物とぶつからず、よけて歩く。見るところと、LuRu のとなりは、ドアから歩いて行けて、重ならない', () => {
      const x0 = CASTLE.x - CASTLE.w / 2, x1 = CASTLE.x + CASTLE.w / 2, z0 = CASTLE.z - CASTLE.d / 2, z1 = CASTLE.z + CASTLE.d / 2
      expect(z0).toBeGreaterThan(SAND_Z); expect(z1).toBeLessThan(SHORE_Z)
      for (const [x, z] of [[CASTLE.x, CASTLE.z], [x0 + 0.05, z0 + 0.05], [x1 - 0.05, z1 - 0.05], CASTLE.bucket]) expect(outsideBlocked(x, z)).toBe(true)
      // 岩・ヤシ・パラソル・タオル・拾いものと、はなれている
      const gap = (x: number, z: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
      for (const [x, z, r] of ROCKS) { expect(gap(x, z), `rock ${x}`).toBeGreaterThan(r); expect(Math.hypot(x - CASTLE.bucket[0], z - CASTLE.bucket[1])).toBeGreaterThan(r + 0.2) }
      for (const [x, z] of PALMS) expect(gap(x, z), `palm ${x}`).toBeGreaterThan(0.6)
      expect(gap(...UMBRELLA)).toBeGreaterThan(1); expect(gap(...TOWEL)).toBeGreaterThan(1)
      const mate = FRIEND_WITH.castle!.at
      for (const at of [CASTLE.watch, CASTLE.look, mate]) {
        expect(outsideBlocked(...at), `${at}`).toBe(false)
        const path = findOutsidePath(DOOR_SPOT, at); expect(path[path.length - 1]).toEqual(at); expect(walkable(DOOR_SPOT, path)).toBe(true)
        expect(gap(...at)).toBeGreaterThan(0.25)
      }
      for (const at of [CASTLE.watch, CASTLE.look]) expect(Math.hypot(at[0] - mate[0], at[1] - mate[1])).toBeGreaterThan(0.7)
      expect(walkable(CASTLE.watch, findOutsidePath(CASTLE.watch, CASTLE.look))).toBe(true)
    })
    it('ながめに行くのは、昼間だけ（寝る時間・雨や雪の日には、行かない）', () => {
      for (const plan of [OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_PLAN.sleep]) expect(plan.map(([a]) => a)).not.toContain('castle')
      expect(OUT_PLAN.day.map(([a]) => a)).toContain('castle')
    })
  })
  describe('星のテント', () => {
    it('テラスのおくの草地。ほかの物とぶつからず、よけて歩く。敷きものの手前へは、ドアから歩いて行けて、LuRu のとなりと重ならない', () => {
      const x0 = STARTENT.x - STARTENT.w, x1 = STARTENT.x + STARTENT.w, z0 = STARTENT.z - STARTENT.back, z1 = STARTENT.z + 0.2
      expect(z1).toBeLessThan(DECK.z0 - 1); expect(x1 + 0.6).toBeLessThan(PARK.x0)
      for (const [x, z] of [[STARTENT.x, STARTENT.z], [x0 + 0.05, STARTENT.z], [x1 - 0.05, STARTENT.z], [STARTENT.x, z0 + 0.1]]) expect(outsideBlocked(x, z), `${x},${z}`).toBe(true)
      const gap = (x: number, z: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
      for (const [x, z] of PALMS) expect(gap(x, z), `palm ${x}`).toBeGreaterThan(0.6)
      const mate = FRIEND_WITH.stars!
      for (const at of [STARTENT.watch, mate.at]) {
        expect(outsideBlocked(...at), `${at}`).toBe(false)
        for (const from of [DOOR_SPOT, OUT_SPOTS.castle.at, OUT_SPOTS.swing.at]) { const path = findOutsidePath(from, at); expect(path[path.length - 1]).toEqual(at); expect(walkable(from, path)).toBe(true) }
      }
      expect(Math.hypot(STARTENT.watch[0] - mate.at[0], STARTENT.watch[1] - mate.at[1])).toBeGreaterThan(0.7)
      // すわるところは、テントの口の前（中にめりこまない）
      for (const [x, z] of [STARTENT.seat, STARTENT.mate]) { expect(z).toBeGreaterThan(z1 + 0.5); expect(Math.abs(x - STARTENT.x)).toBeLessThan(STARTENT.w) }
      expect(Math.hypot(STARTENT.seat[0] - STARTENT.mate[0], STARTENT.seat[1] - STARTENT.mate[1])).toBeGreaterThan(0.7)
    })
    it('ながめに行くのは、晴れた日と、夜（寝る時間・雨や雪の日には、行かない）', () => {
      for (const plan of [OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_PLAN.sleep]) expect(plan.map(([a]) => a)).not.toContain('stars')
      for (const plan of [OUT_PLAN.day, OUT_PLAN.evening, OUT_PLAN.late]) expect(plan.map(([a]) => a)).toContain('stars')
    })
  })
  describe('貝がらの音あそび', () => {
    it('台は、砂浜の上。ほかの物とぶつからず、よけて歩く。台のうしろと、LuRu のとなりは、ドアから歩いて行けて、重ならない', () => {
      const x0 = TUNES.x - TUNES.w / 2, x1 = TUNES.x + TUNES.w / 2, z0 = TUNES.z - TUNES.d / 2, z1 = TUNES.z + TUNES.d / 2
      expect(z0).toBeGreaterThan(SAND_Z); expect(z1).toBeLessThan(SHORE_Z)
      for (const [x, z] of [[TUNES.x, TUNES.z], [x0 + 0.05, z0 + 0.05], [x1 - 0.05, z1 - 0.05]]) expect(outsideBlocked(x, z), `${x},${z}`).toBe(true)
      const gap = (x: number, z: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
      for (const [x, z, r] of ROCKS) expect(gap(x, z), `rock ${x}`).toBeGreaterThan(r)
      for (const [x, z] of PALMS) expect(gap(x, z), `palm ${x}`).toBeGreaterThan(0.6)
      expect(gap(...CASTLE.bucket)).toBeGreaterThan(1); expect(x0).toBeGreaterThan(CASTLE.x + CASTLE.w / 2 + 1)
      expect(z0).toBeGreaterThan(FARM.z0 + FARM.rows * FARM.d + 0.5)
      const mate = FRIEND_WITH.tunes!.at
      for (const at of [TUNES.watch, mate]) {
        expect(outsideBlocked(...at), `${at}`).toBe(false)
        for (const from of [DOOR_SPOT, OUT_SPOTS.castle.at, OUT_SPOTS.farm.at]) { const path = findOutsidePath(from, at); expect(path[path.length - 1]).toEqual(at); expect(walkable(from, path)).toBe(true) }
        expect(at[1], 'behind the stand, so the shells stay in view').toBeLessThan(z0)
      }
      expect(Math.hypot(TUNES.watch[0] - mate[0], TUNES.watch[1] - mate[1])).toBeGreaterThan(0.7)
    })
    it('鳴らしに行くのは、昼間と夕方だけ（寝る時間・雨や雪の日には、行かない）', () => {
      for (const plan of [OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_PLAN.sleep, OUT_PLAN.late]) expect(plan.map(([a]) => a)).not.toContain('tunes')
      for (const plan of [OUT_PLAN.morning, OUT_PLAN.day, OUT_PLAN.evening]) expect(plan.map(([a]) => a)).toContain('tunes')
    })
  })

  describe('ころころコース', () => {
    it('板は、砂浜の上の、音あそびの貝と、たこの台のあいだ。ほかの物とぶつからず、よけて歩く。板のとなりと、LuRu のところは、ドアから歩いて行けて、重ならない', () => {
      const x0 = ROLL.x - ROLL.w / 2, x1 = ROLL.x + ROLL.w / 2, z0 = ROLL.z - ROLL.d / 2, z1 = ROLL.z + ROLL.d / 2
      expect(z1).toBeLessThan(SHORE_Z)
      for (const [x, z] of [[ROLL.x, ROLL.z], [x0 + 0.05, z0 + 0.05], [x1 - 0.05, z1 - 0.05]]) expect(outsideBlocked(x, z), `${x},${z}`).toBe(true)
      const gap = (x: number, z: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
      for (const [x, z, r] of ROCKS) expect(gap(x, z), `rock ${x}`).toBeGreaterThan(r)
      for (const [x, z] of PALMS) expect(gap(x, z), `palm ${x}`).toBeGreaterThan(0.6)
      expect(x0).toBeGreaterThan(TUNES.x + TUNES.w / 2 + 0.6); expect(x1).toBeLessThan(KITE.x - KITE.w / 2 - 0.6)
      const mate = FRIEND_WITH.roll!.at
      for (const at of [ROLL.watch, mate]) {
        expect(outsideBlocked(...at), `${at}`).toBe(false)
        for (const from of [DOOR_SPOT, OUT_SPOTS.kite.at, OUT_SPOTS.farm.at]) { const path = findOutsidePath(from, at); expect(path[path.length - 1]).toEqual(at); expect(walkable(from, path)).toBe(true) }
      }
      expect(Math.hypot(ROLL.watch[0] - mate[0], ROLL.watch[1] - mate[1])).toBeGreaterThan(0.7)
    })
    it('玉をころがしに行くのは、昼間と夕方だけ（寝る時間・雨や雪の日には、行かない）', () => {
      for (const plan of [OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_PLAN.sleep, OUT_PLAN.late]) expect(plan.map(([a]) => a)).not.toContain('roll')
      for (const plan of [OUT_PLAN.morning, OUT_PLAN.day, OUT_PLAN.evening]) expect(plan.map(([a]) => a)).toContain('roll')
    })
  })
  describe('たこあげ', () => {
    it('たこの台は、東の砂浜の上。ほかの物とぶつからず、よけて歩く。台のとなりと、LuRu のところは、ドアから歩いて行けて、重ならない', () => {
      const x0 = KITE.x - KITE.w / 2, x1 = KITE.x + KITE.w / 2, z0 = KITE.z - KITE.d / 2, z1 = KITE.z + KITE.d / 2
      expect(z1).toBeLessThan(SHORE_Z)
      for (const [x, z] of [[KITE.x, KITE.z], [x0 + 0.05, z0 + 0.05], [x1 - 0.05, z1 - 0.05]]) expect(outsideBlocked(x, z), `${x},${z}`).toBe(true)
      const gap = (x: number, z: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
      for (const [x, z, r] of ROCKS) expect(gap(x, z), `rock ${x}`).toBeGreaterThan(r)
      for (const [x, z] of PALMS) expect(gap(x, z), `palm ${x}`).toBeGreaterThan(0.6)
      expect(x0).toBeGreaterThan(TUNES.x + TUNES.w / 2 + 1)
      const mate = FRIEND_WITH.kite!.at
      for (const at of [KITE.watch, mate]) {
        expect(outsideBlocked(...at), `${at}`).toBe(false)
        for (const from of [DOOR_SPOT, OUT_SPOTS.castle.at, OUT_SPOTS.farm.at]) { const path = findOutsidePath(from, at); expect(path[path.length - 1]).toEqual(at); expect(walkable(from, path)).toBe(true) }
      }
      expect(Math.hypot(KITE.watch[0] - mate[0], KITE.watch[1] - mate[1])).toBeGreaterThan(0.7)
    })
    it('空を見上げに行くのは、昼間と夕方だけ（寝る時間・雨や雪の日には、行かない）', () => {
      for (const plan of [OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_PLAN.sleep, OUT_PLAN.late]) expect(plan.map(([a]) => a)).not.toContain('kite')
      for (const plan of [OUT_PLAN.morning, OUT_PLAN.day, OUT_PLAN.evening]) expect(plan.map(([a]) => a)).toContain('kite')
    })
  })
  describe('もうひとつの小島', () => {
    it('お店の前から、浜と橋を通って、歩いて行って帰ってこられる。橋は、まん中が高い', () => {
      const go = findOutsidePath(DOOR_SPOT, OUT_SPOTS.islet.at), back = findOutsidePath(OUT_SPOTS.islet.at, DOOR_SPOT)
      expect(go[go.length - 1]).toEqual(OUT_SPOTS.islet.at); expect(walkable(DOOR_SPOT, go)).toBe(true)
      expect(back[back.length - 1]).toEqual(DOOR_SPOT); expect(walkable(OUT_SPOTS.islet.at, back)).toBe(true)
      const mid = (BRIDGE.x0 + BRIDGE.x1) / 2
      expect(groundY(mid, BRIDGE.z)).toBeCloseTo(BRIDGE.h + BRIDGE.arch); expect(groundY(BRIDGE.x0, BRIDGE.z)).toBeCloseTo(BRIDGE.h); expect(groundY(BRIDGE.x1, BRIDGE.z)).toBeCloseTo(BRIDGE.h)
      expect(groundKind(mid, BRIDGE.z)).toBe('wood'); expect(groundKind(DIG.x, DIG.z)).toBe('sand'); expect(groundY(DIG.x, DIG.z)).toBe(0)
    })
    it('海の上は歩けない（橋の外・小島のまわり）。船・木・立て札も通りぬけない', () => {
      const mid = (BRIDGE.x0 + BRIDGE.x1) / 2
      for (const z of [BRIDGE.z - 1, BRIDGE.z + 1]) { expect(onBridge(mid, z)).toBe(false); expect(outsideBlocked(mid, z), `sea ${z}`).toBe(true) }
      for (const [x, z] of [[ISLET.x - ISLET.rx - 0.2, ISLET.z], [ISLET.x, ISLET.z + ISLET.rz + 0.2], [ISLET.x, ISLET.z - ISLET.rz - 0.2], [SHIP.x, SHIP.z], ISLET_SIGN, ...ISLET_PALMS.map(([x, z]) => [x, z])] as [number, number][]) expect(outsideBlocked(x, z), `${x},${z}`).toBe(true)
    })
    it('砂のどこをほるときも、LaRa は砂の上のとなりに立てて、小島の中だけを歩いて行ける', () => {
      let from: [number, number] = [...OUT_SPOTS.islet.at]
      for (let a = 0; a < 24; a++) for (const d of [0, 0.5, 0.98]) {
        const x = DIG.x + Math.cos((a * Math.PI) / 12) * DIG.rx * d, z = DIG.z + Math.sin((a * Math.PI) / 12) * DIG.rz * d
        expect(inDig(x, z)).toBe(true); expect(onIslet(x, z)).toBe(true)
        const at = digStand(x, z), path = findOutsidePath(from, at)
        expect(outsideBlocked(...at), `stand ${at}`).toBe(false)
        const gap = Math.hypot(at[0] - x, at[1] - z); expect(gap).toBeGreaterThan(0.3); expect(gap).toBeLessThan(0.75)
        expect(path[path.length - 1]).toEqual(at); expect(walkable(from, path)).toBe(true)
        from = at
      }
    })
    it('LuRu がとなりにいる所は、LaRa と重ならない。寝る時間・雨や雪の日には、行かない', () => {
      for (const k of ['islet', 'ship'] as const) {
        const f = FRIEND_WITH[k]!.at
        expect(outsideBlocked(...f), k).toBe(false)
        expect(Math.hypot(f[0] - OUT_SPOTS[k].at[0], f[1] - OUT_SPOTS[k].at[1]), k).toBeGreaterThan(0.7)
        for (const plan of [OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_PLAN.sleep]) expect(plan.map(([a]) => a)).not.toContain(k)
        expect(OUT_PLAN.day.map(([a]) => a)).toContain(k)
      }
    })
    it('カメラは、小島へ行くと小島を、もどるとお店の前を、とぎれずに追いかける', () => {
      expect(Math.abs(followAt(DIG.x, DIG.z)[0] - ISLET.x)).toBeLessThan(1.5)
      let was = followAt(LAND.x0 + 2, BRIDGE.z)
      for (let x = LAND.x0 + 2; x > ISLET.x; x -= 0.1) { const at = followAt(x, BRIDGE.z); expect(Math.hypot(at[0] - was[0], at[1] - was[1]), `x ${x}`).toBeLessThan(0.6); was = at }
    })
  })
})
