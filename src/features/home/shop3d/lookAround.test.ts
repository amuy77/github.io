import { describe, expect, it } from 'vitest'
import { ISLAND_BOX, LOOK, LOOK_HOME, PAN_BOX, ROOM_PIVOT, SHOP, WALLS_HOME, WALL_NAMES, allYaw, clampPitch, clampTarget, panTarget, clampZoom, farPitch, inShop, lookTurned, pitchPerPx, shopHides, turnAbout, twistStep, wallsCrossed, wallsFor, wrapAngle, yawPerPx, type Walls } from './lookAround'
import { DOOR_SPOT, ISLET, MAILBOX, OUT_SPOTS, ROOM, SAND } from './outside'

/** 注視点 (tx, tz) のまわりを、向き yaw・水平の距離 d で回るカメラの真下の点 */
const camAt = (yaw: number, d: number, tx = 0.1, tz = -0.3) => ({ x: tx + d * Math.sin(yaw), z: tz + d * Math.cos(yaw) })
/** 向きを少しずつ変えながら、壁の立て方を追いかける */
function turn(from: number, to: number, d: number, start: Walls = WALLS_HOME) {
  let w = start, flips = 0
  const n = 400
  for (let i = 0; i <= n; i++) {
    const next = wallsFor(camAt(from + ((to - from) * i) / n, d), w)
    flips += WALL_NAMES.filter((k) => next[k] !== w[k]).length
    w = next
  }
  return { walls: w, flips }
}

describe('lookAround', () => {
  it('いつもの向き（パソコン・スマホ）では、手前と右の壁が外れて、奥と左の壁が立っている', () => {
    for (const [yaw, d] of [[0.62, 10.2], [0.62, 11.5], [0.36, 15], [0.36, 12], [0.36, 9]]) {
      expect(wallsFor(camAt(yaw, d), WALLS_HOME), `${yaw} ${d}`).toEqual(WALLS_HOME)
    }
  })
  it('カメラの手前に来た壁は下がり、向こう側の壁は立つ: どの向きからでも、カメラと部屋の間に壁が残らない', () => {
    for (const d of [8, 10.2, 15, 22]) for (let i = 0; i < 72; i++) {
      const yaw = (i / 72) * Math.PI * 2, cam = camAt(yaw, d)
      // どこから回ってきても同じになるよう、いつもの向きから少しずつ回す
      const w = turn(0.62, yaw > 0.62 ? yaw : yaw + Math.PI * 2, d).walls
      const label = `yaw ${yaw.toFixed(2)} d ${d}`
      if (cam.z > ROOM.z1) expect(w.front, label).toBe(false)
      if (cam.x > ROOM.x1) expect(w.right, label).toBe(false)
      if (cam.z < ROOM.z0) expect(w.back, label).toBe(false)
      if (cam.x < ROOM.x0) expect(w.left, label).toBe(false)
      // 部屋の向こう側にある壁は立っている（部屋の形がわかる）
      if (cam.z > ROOM.z1) expect(w.back, label).toBe(true)
      if (cam.x > ROOM.x1) expect(w.left, label).toBe(true)
      if (cam.z < ROOM.z0) expect(w.front, label).toBe(true)
      if (cam.x < ROOM.x0) expect(w.right, label).toBe(true)
    }
  })
  it('真後ろから見ると、奥の壁が下がって、玄関側の壁が立つ', () => {
    const w = turn(0.62, Math.PI, 10.2).walls
    expect(w.back).toBe(false)
    expect(w.front).toBe(true)
  })
  it('ひと回りする間に、それぞれの壁は 1 回下がって 1 回立つだけ（境目でぱたぱたしない）', () => {
    for (const d of [9, 10.2, 15]) {
      const { walls, flips } = turn(0.62, 0.62 + Math.PI * 2, d)
      expect(walls, `d ${d}`).toEqual(WALLS_HOME)
      expect(flips, `d ${d}`).toBe(8)
    }
    // 指がふるえて境目のあたりを行ったり来たりしても（±0.3 ほど）、1 回切り替わるだけ
    let w = WALLS_HOME, flips = 0
    for (let i = 0; i < 200; i++) {
      const next = wallsFor(camAt(1.2 + 0.03 * Math.sin(i * 0.7) + i * 0.002, 10.2), w)
      flips += WALL_NAMES.filter((k) => next[k] !== w[k]).length; w = next
    }
    expect(flips).toBeLessThanOrEqual(2)
  })
  it('真上の近くから見下ろすと、カメラが部屋の真上に来て、4 枚とも立つ', () => {
    let w: Walls = WALLS_HOME
    for (let d = 10; d >= 0; d -= 0.25) w = wallsFor(camAt(0.62, d, 0.6, 1.35), w)
    expect(w).toEqual({ front: true, right: true, back: true, left: true })
  })

  it('角度は −π〜π にそろう', () => {
    expect(wrapAngle(0.5)).toBeCloseTo(0.5)
    expect(wrapAngle(Math.PI * 2 + 0.5)).toBeCloseTo(0.5)
    expect(wrapAngle(-Math.PI * 2 - 0.5)).toBeCloseTo(-0.5)
    expect(Math.abs(wrapAngle(Math.PI * 3))).toBeCloseTo(Math.PI)
  })
  it('画面の幅いっぱいになぞると、スマホでは半周。広い画面では回りすぎない', () => {
    expect(390 * yawPerPx(390)).toBeCloseTo(Math.PI)
    expect(1280 * yawPerPx(1280)).toBeLessThan(Math.PI * 1.5)
    expect(1280 * yawPerPx(1280)).toBeGreaterThan(Math.PI)
    // 縦は、画面の高さの半分ほどで端から端まで
    expect((844 / 2) * pitchPerPx(844)).toBeGreaterThan(LOOK.pitchMax - LOOK.pitchMin)
  })
  it('見下ろす角・寄り具合・見ている場所は、範囲の中に収まる', () => {
    expect(1.02 + clampPitch(1.02, -5)).toBeCloseTo(LOOK.pitchMin)
    expect(1.02 + clampPitch(1.02, 5)).toBeCloseTo(LOOK.pitchMax)
    expect(clampPitch(1.02, 0.1)).toBeCloseTo(0.1)
    // 地面より下からは見ない・真上（向きが決まらない）にもならない
    expect(LOOK.pitchMax).toBeLessThan(Math.PI / 2)
    expect(LOOK.pitchMin).toBeGreaterThan(0.2)
    expect(clampZoom(0.01)).toBe(LOOK.zoomMin)
    expect(clampZoom(99)).toBe(LOOK.zoomMax)
    expect(clampZoom(1.2)).toBe(1.2)
    expect(clampTarget(99, 99)).toEqual([PAN_BOX.x1, PAN_BOX.z1])
    // 西は、小島まで見に行ける。海ばかりのところへは行かないように、小島へ向かって、だんだんせまくなる
    expect(clampTarget(-99, 99)).toEqual([ISLET.x, ISLET.z + 2]); expect(clampTarget(-99, -99)).toEqual([ISLET.x, ISLET.z - 1])
    expect(clampTarget(PAN_BOX.x0, 99)).toEqual([PAN_BOX.x0, PAN_BOX.z1])
    expect(clampTarget(0.1, -0.3)).toEqual([0.1, -0.3])
    // 見ている場所は島の上（砂浜の中）
    expect(PAN_BOX.x0).toBeGreaterThan(SAND.x0); expect(PAN_BOX.x1).toBeLessThan(SAND.x1)
    expect(PAN_BOX.z0).toBeGreaterThan(SAND.z0); expect(PAN_BOX.z1).toBeLessThan(SAND.z1)
  })
  it('ずらした分が無ければ、いつもの場所そのまま（いつもの場所が、島のふちより外の遊びでも）。ずらすと、島の上まで', () => {
    const out = PAN_BOX.z1 + 2   // たこ・ころころコース・桟橋の上の LaRa: 見ているところが、島のふちより手前
    expect(panTarget(21, out, 0, 0)).toEqual([21, out])
    // 奥へは、そのまま動ける。手前へは、いつもの場所より先へは行かない
    const [x, z] = panTarget(21, out, -3, -0.5)
    expect(x).toBeCloseTo(18); expect(z).toBeCloseTo(out - 0.5)
    expect(panTarget(21, out, 0, 5)).toEqual([21, out])
    // いつもの場所が島の上なら、島のふちまで（clampTarget と同じ）
    expect(panTarget(0.1, -0.3, 99, 99)).toEqual([PAN_BOX.x1, PAN_BOX.z1])
    for (const [px, pz] of [[2, 3], [-4, 1], [60, -60], [-60, 60]]) expect(panTarget(0.1, -0.3, px, pz)).toEqual(clampTarget(0.1 + px, -0.3 + pz))
  })
  it('「向きを戻す」は、いつもの向きから動いたときだけ出す', () => {
    expect(lookTurned(0, LOOK_HOME)).toBe(false)
    expect(lookTurned(0.05, { ...LOOK_HOME, pitch: 0.03, zoom: 1.03, panX: 0.2 })).toBe(false)
    expect(lookTurned(0.3, LOOK_HOME)).toBe(true)
    expect(lookTurned(-0.3, LOOK_HOME)).toBe(true)
    expect(lookTurned(Math.PI * 2, LOOK_HOME)).toBe(false)   // ちょうどひと回りして戻ってきた
    expect(lookTurned(0, { ...LOOK_HOME, pitch: -0.2 })).toBe(true)
    expect(lookTurned(0, { ...LOOK_HOME, zoom: 0.8 })).toBe(true)
    expect(lookTurned(0, { ...LOOK_HOME, zoom: 1.3 })).toBe(true)
    expect(lookTurned(0, { ...LOOK_HOME, panZ: 2 })).toBe(true)
  })

  // ---------- 外から見ているとき ----------
  /** LaRa を追いかけるカメラ: p の少し上（0.6）を、向き yaw・距離 r・見下ろす角 pitch で見る */
  const follow = (p: [number, number], yaw: number, r = 11.3, pitch = 0.94) => ({ x: p[0] + r * Math.sin(pitch) * Math.sin(yaw), y: 0.6 + r * Math.cos(pitch), z: p[1] + r * Math.sin(pitch) * Math.cos(yaw) })
  const chest = (p: [number, number]) => ({ x: p[0], y: 0.7, z: p[1] })

  it('お店の形: 壁の中と屋根の下は「中」、屋根の上・軒の外・地面の下は「外」', () => {
    const mx = (SHOP.x0 + SHOP.x1) / 2, mz = (SHOP.z0 + SHOP.z1) / 2
    expect(inShop({ x: mx, y: 1, z: mz })).toBe(true)
    expect(inShop({ x: mx, y: SHOP.wallH + SHOP.roofH - 0.2, z: mz })).toBe(true)     // 棟のすぐ下
    expect(inShop({ x: mx, y: SHOP.wallH + SHOP.roofH + 0.5, z: mz })).toBe(false)    // 棟の上
    expect(inShop({ x: SHOP.x1 - 0.3, y: SHOP.wallH + 1.5, z: mz })).toBe(false)      // 軒の近くは屋根が低い
    expect(inShop({ x: SHOP.x1 + 0.3, y: SHOP.wallH - 0.1, z: mz })).toBe(true)       // 軒の出
    expect(inShop({ x: SHOP.x1 + 0.3, y: 1, z: mz })).toBe(false)                     // 軒の下の外は、外
    expect(inShop({ x: SHOP.x1 + 2, y: 1, z: mz })).toBe(false)
    expect(inShop({ x: mx, y: -0.5, z: mz })).toBe(false)
  })
  it('いつもの向きでは、ドアの前・庭・浜辺・テラスにいる LaRa を、お店は隠さない', () => {
    for (const yaw of [0.62, 0.36]) {
      expect(shopHides(follow(DOOR_SPOT, yaw), chest(DOOR_SPOT)), `door ${yaw}`).toBe(false)
      for (const s of Object.values(OUT_SPOTS)) {
        if (s.id === 'stroll') continue
        expect(shopHides(follow(s.at, yaw), chest(s.at)), `${s.id} ${yaw}`).toBe(false)
      }
      // 外の郵便受けのバッジも見えている
      expect(shopHides(follow(DOOR_SPOT, yaw), { x: MAILBOX[0], y: 1.55, z: MAILBOX[1] })).toBe(false)
    }
  })
  it('裏へ回ると、ドアの前の LaRa はお店に隠れる。隠している壁（手前と向こう）がわかる', () => {
    const cam = follow(DOOR_SPOT, Math.PI), at = chest(DOOR_SPOT)
    expect(shopHides(cam, at)).toBe(true)
    expect(wallsCrossed(cam, at)).toContain('front')
    // 真横（右）から見ると隠れない
    expect(shopHides(follow(DOOR_SPOT, Math.PI / 2), at)).toBe(false)
    expect(wallsCrossed(follow(DOOR_SPOT, Math.PI / 2), at)).toEqual([])
    // テラスにいる LaRa を左から見ると、線は屋根を抜けて右の壁を横切る（左の壁の上は通りこす）
    const left = follow([DOOR_SPOT[0] + 4, 1], -Math.PI / 2, 14, 1.25)
    expect(shopHides(left, chest([DOOR_SPOT[0] + 4, 1]))).toBe(true)
    expect(wallsCrossed(left, chest([DOOR_SPOT[0] + 4, 1]))).toEqual(['right'])
    // 地面に近い低い目線なら、左右の壁を両方またぐ
    expect(wallsCrossed({ x: -8, y: 1.5, z: 1 }, chest([DOOR_SPOT[0] + 4, 1])).sort()).toEqual(['left', 'right'])
  })
  it('お店から遠い LaRa は、裏から見ても屋根の上に見える（隠れない）。壁の上を通る線は、壁を数えない', () => {
    const far: [number, number] = [2.5, 10.6]
    const cam = follow(far, Math.PI, 11.3, 0.6)   // 高いところから
    expect(shopHides(cam, chest(far))).toBe(false)
    expect(wallsCrossed(cam, chest(far))).toEqual([])
  })
  it('回す中心は部屋の真ん中。そこを軸に回すと、部屋までの距離は変わらず、1 周で元に戻る', () => {
    expect(ROOM_PIVOT.x).toBeGreaterThan(ROOM.x0); expect(ROOM_PIVOT.x).toBeLessThan(ROOM.x1)
    expect(ROOM_PIVOT.z).toBeGreaterThan(ROOM.z0); expect(ROOM_PIVOT.z).toBeLessThan(ROOM.z1)
    const [dx, dz] = [0.4, -1.1]
    for (const a of [0.3, 1.2, Math.PI, -2.4]) {
      const [x, z] = turnAbout(dx, dz, a)
      expect(Math.hypot(x, z)).toBeCloseTo(Math.hypot(dx, dz), 9)
    }
    expect(turnAbout(dx, dz, 0)).toEqual([dx, dz])
    const [x1, z1] = turnAbout(dx, dz, Math.PI * 2)
    expect(x1).toBeCloseTo(dx, 9); expect(z1).toBeCloseTo(dz, 9)
    // 回り方はカメラの向き yaw と同じ（+z の向きが +x へ）: カメラから見た注視点のずれ方が、どの向きでも同じになる
    const [x2, z2] = turnAbout(0, 1, Math.PI / 2)
    expect(x2).toBeCloseTo(1, 9); expect(z2).toBeCloseTo(0, 9)
  })
  it('スマホの遠めのカメラ（外）でも、いつもの向きではお店が LaRa を隠さず、裏へ回ると隠れる', () => {
    const phone = (p: [number, number], yaw: number) => follow(p, yaw, 16.7, 0.92)
    expect(shopHides(phone(DOOR_SPOT, 0.36), chest(DOOR_SPOT))).toBe(false)
    for (const s of Object.values(OUT_SPOTS)) {
      if (s.id === 'stroll') continue
      expect(shopHides(phone(s.at, 0.36), chest(s.at)), s.id).toBe(false)
    }
    expect(shopHides(phone(DOOR_SPOT, 0.36 + Math.PI), chest(DOOR_SPOT))).toBe(true)
  })
  it('カメラがお店の中に入るほど寄ったときも「隠れる」（屋根を外す）', () => {
    expect(shopHides({ x: 1, y: 3.6, z: 2 }, chest(DOOR_SPOT))).toBe(true)
  })
  it('ふだんの眺めでは、島ぜんたいが入るところまで引ける（遊びの画面は、今までどおり zoomMax まで）', () => {
    expect(clampZoom(99)).toBe(LOOK.zoomMax)
    expect(clampZoom(99, 4.4)).toBe(4.4)
    expect(clampZoom(3, 4.4)).toBe(3)
    expect(clampZoom(0.01, 4.4)).toBe(LOOK.zoomMin)
    // 島ぜんたいが zoomMax より近くで入る（とても広い画面）ときも、zoomMax までは引ける
    expect(clampZoom(99, 1.2)).toBe(LOOK.zoomMax)
  })
  it('遠くへ引くほど、真上から見下ろす角へ。zoomMax までは、いつもの角のまま', () => {
    const base = 0.95, max = 4.4
    for (const z of [LOOK.zoomMin, 1, LOOK.zoomMax]) expect(farPitch(base, z, max)).toBe(base)
    expect(farPitch(base, max, max)).toBeCloseTo(LOOK.pitchAll, 9)
    expect(farPitch(base, 99, max)).toBeCloseTo(LOOK.pitchAll, 9)
    // 途中は、なめらかに（行ったり来たりしない）
    let was = base
    for (let z = LOOK.zoomMax; z <= max; z += 0.1) { const p = farPitch(base, z, max); expect(p).toBeLessThanOrEqual(was + 1e-9); expect(p).toBeGreaterThanOrEqual(LOOK.pitchAll - 1e-9); was = p }
    // 遊びの画面（引けるのは zoomMax まで）・もう真上に近い角からは、変えない
    expect(farPitch(base, 3, LOOK.zoomMax)).toBe(base)
    expect(farPitch(0.45, 3, max)).toBe(0.45)
    expect(LOOK.pitchAll).toBeGreaterThanOrEqual(LOOK.pitchMin)
  })
  it('2 本の指のひねり: つまむときの小さなぶれでは回さない。こえたら、指についてくる', () => {
    const st = { sum: 0, on: false }
    expect(twistStep(st, 0.05)).toBe(0)
    expect(twistStep(st, 0.05)).toBe(0)
    expect(twistStep(st, -0.08)).toBe(0)   // 戻った分は、数えない
    expect(st.on).toBe(false)
    // こえた分だけ回りはじめる（がくっと飛ばない）
    expect(twistStep(st, 0.2)).toBeCloseTo(0.22 - LOOK.twistStart, 9)
    expect(st.on).toBe(true)
    // そのあとは、そのまま（逆へも）
    expect(twistStep(st, 0.03)).toBe(0.03)
    expect(twistStep(st, -0.4)).toBe(-0.4)
    // 逆向きも同じ
    const back = { sum: 0, on: false }
    expect(twistStep(back, -0.3)).toBeCloseTo(-(0.3 - LOOK.twistStart), 9)
  })
  it('島ぜんたい: 小島から原っぱ、奥の木立から桟橋の先まで。たて長の画面では、長い向きをたてに', () => {
    expect(ISLAND_BOX.x0).toBeLessThan(PAN_BOX.x0 + 1)
    expect(ISLAND_BOX.x1).toBeGreaterThanOrEqual(PAN_BOX.x1 - 1)
    expect(ISLAND_BOX.x1 - ISLAND_BOX.x0).toBeGreaterThan(ISLAND_BOX.z1 - ISLAND_BOX.z0)   // 東西に長い
    expect(allYaw(390 / 844)).toBeCloseTo(Math.PI / 2, 9)
    expect(allYaw(1280 / 800)).toBe(0)
    expect(LOOK.turnStep * 8).toBeCloseTo(Math.PI * 2, 9)
  })
})
