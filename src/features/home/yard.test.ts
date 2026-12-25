// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { ITEMS } from './shells'
import { autoYard, fitAt, leftOf, moveTo, ownedYardItems, packYard, pieceAt, putAt, readYard, STARTER, turnPiece, writeYard, yardShown, YARD_SPECS, type YardPiece } from './yard'
import { GRASS, OUT_SPOTS, STROLL_POINTS, YARD, canStand, findOutsidePath, nearestFree, outsideBlocked, setYardBlocks, yardAt, yardCell, yardStand } from './shop3d/outside'
import { YARD_SHAPES } from './shop3d/yardPieces'

const D = '2027-04-01'
const all = Object.fromEntries(ITEMS.filter((i) => i.kind === 'yard').map((i) => [i.id, D]))
const at = (id: string, c: number, r: number): YardPiece => ({ id, c, r, turn: 0 })
const blocks = (list: readonly YardPiece[]) => list.filter((p) => !YARD_SPECS[p.id].walk).map((p) => ({ c: p.c, r: p.r, w: YARD_SPECS[p.id].w }))

describe('原っぱに物を置く: 決まり', () => {
  it('どの品にも、置き方の決まりと、3D の形がある。メモの「いくつまで」も合っている', () => {
    const ids = ITEMS.filter((i) => i.kind === 'yard').map((i) => i.id).sort()
    expect(Object.keys(YARD_SPECS).sort()).toEqual(ids)
    expect([...YARD_SHAPES].sort()).toEqual(ids)
    for (const i of ITEMS.filter((x) => x.kind === 'yard')) expect(i.note, i.id).toMatch(new RegExp(`原っぱに ${YARD_SPECS[i.id].many} ?(つ|こ)`))
  })

  it('ハイビスカスのなえは、はじめからみんな持っている。ほかは、手に入れてから', () => {
    expect(ownedYardItems({}).map((i) => i.id)).toEqual([STARTER])
    expect(ownedYardItems({ 'yard-bench': D }).map((i) => i.id)).toEqual([STARTER, 'yard-bench'])
  })

  it('空いているマスに置ける。重なる・はみ出す・数が多いのは、置けない', () => {
    const a = putAt([], STARTER, 3, 4, 0)
    if (typeof a === 'string') throw new Error(a)
    expect(a.piece).toEqual(at(STARTER, 3, 4))
    expect(leftOf(a.list, STARTER)).toBe(YARD_SPECS[STARTER].many - 1)
    expect(putAt(a.list, STARTER, 3, 4, 0)).toBe('room')
    const tent = putAt([], 'yard-tent', 5, 5, 0)
    if (typeof tent === 'string') throw new Error(tent)
    expect(putAt(tent.list, 'yard-tent', 0, 0, 0)).toBe('full')
    // 2 × 2 は、右下のかどを押しても、入る置き方をさがす
    expect(fitAt([], 'yard-tent', YARD.cols - 1, YARD.rows - 1)).toEqual([YARD.cols - 2, YARD.rows - 2])
    expect(pieceAt(tent.list, 6, 6)).toBe(tent.piece)
    expect(pieceAt(tent.list, 7, 6)).toBeUndefined()
  })

  it('動かす・まわす。自分のいたマスには、重ねて動かせる', () => {
    const list = [at('yard-tent', 2, 2), at(STARTER, 5, 2)]
    expect(moveTo(list, list[0], 3, 2)?.piece).toEqual(at('yard-tent', 3, 2))
    expect(moveTo(list, list[1], 2, 3)).toBeNull()
    let p = list[1]
    for (let i = 0; i < 4; i++) p = turnPiece(p)
    expect(p).toEqual(list[1])
  })

  it('買ったばかりの物は、まん中に近い空いているところへ。いっぱいなら置かない', () => {
    const a = autoYard([], 'yard-bench')!, b = autoYard(a.list, 'yard-bench')!
    expect(Math.abs(a.piece.c - YARD.cols / 2)).toBeLessThanOrEqual(1)
    expect(b.piece).not.toEqual(a.piece)
    const full = Array.from({ length: YARD.cols * YARD.rows }, (_, i) => at('yard-stone', i % YARD.cols, Math.floor(i / YARD.cols)))
    expect(autoYard(full, 'yard-bench')).toBeNull()
  })

  it('見せるときに、持っていない・知らない・重なった・はみ出した・多すぎる物を外す', () => {
    const y = { put: { '0,0': ['yard-tent', 0], '1,1': [STARTER, 0], '9,3': ['yard-pond', 0], '4,4': ['nope', 0], '5,5': ['haniwa', 0], '6,6': ['yard-kakashi', 1], '7,7': ['yard-kakashi', 0], '3,3': [STARTER, 2] } } as Parameters<typeof yardShown>[0]
    expect(yardShown(y, all).map((p) => `${p.id}@${p.c},${p.r}`)).toEqual(['yard-tent@0,0', `${STARTER}@3,3`, 'yard-kakashi@6,6'])
    expect(yardShown(y, {}).map((p) => p.id)).toEqual([STARTER, STARTER])
  })

  it('覚えた中身がこわれていても、読める', () => {
    localStorage.setItem('y', '{broken'); expect(readYard('y')).toEqual({ put: {} })
    localStorage.setItem('y', JSON.stringify({ put: { '1,2': [STARTER, 9], x: [STARTER, 0], '3,3': 'z' } })); expect(readYard('y')).toEqual({ put: { '1,2': [STARTER, 0] } })
    writeYard('y', packYard([at('yard-bench', 4, 4)])); expect(readYard('y')).toEqual({ put: { '4,4': ['yard-bench', 0] } })
    localStorage.removeItem('y')
  })
})

describe('原っぱに物を置く: 歩く道', () => {
  afterEach(() => setYardBlocks([]))

  it('原っぱは草の上にあって、まわりは歩ける。何も置いていなければ、どのマスにも立てる', () => {
    expect(YARD.x0).toBeGreaterThan(GRASS.x0); expect(YARD.x0 + YARD.cols).toBeLessThan(GRASS.x1); expect(YARD.z0).toBeGreaterThan(GRASS.z0); expect(YARD.z0 + YARD.rows).toBeLessThan(GRASS.z1)
    for (let r = 0; r < YARD.rows; r++) for (let c = 0; c < YARD.cols; c++) {
      const [x, z] = yardAt(c, r)
      expect(yardCell(x, z)).toEqual([c, r]); expect(canStand(x, z), `${c},${r}`).toBe(true)
    }
    expect(yardCell(YARD.x0 - 0.1, 0)).toBeNull()
  })

  it('原っぱを全部うめても、LaRa のいつもの場所と散歩の場所には、歩いて行ける', () => {
    setYardBlocks(Array.from({ length: YARD.cols * YARD.rows }, (_, i) => ({ c: i % YARD.cols, r: Math.floor(i / YARD.cols), w: 1 })))
    for (const [x, z] of [...Object.values(OUT_SPOTS).filter((s) => s.id !== 'stroll').map((s) => s.at), ...STROLL_POINTS]) {
      expect(canStand(x, z), `${x},${z}`).toBe(true)
      const path = findOutsidePath([0, 9.6], [x, z]), end = path[path.length - 1]
      expect(Math.hypot(end[0] - x, end[1] - z), `${x},${z}`).toBeLessThan(0.4)
    }
  })

  it('さくですっかり囲んだ中には、入ろうとしない。中にいたら、外へ出てくる', () => {
    const ring: YardPiece[] = []
    for (let i = 2; i <= 6; i++) for (let j = 4; j <= 8; j++) if (i === 2 || i === 6 || j === 4 || j === 8) ring.push(at('yard-fence', i, j))
    setYardBlocks(blocks(ring))
    const mid = yardAt(4, 6), out = nearestFree(...mid)
    expect(outsideBlocked(...mid)).toBe(false)
    expect(canStand(...mid)).toBe(false)
    expect(canStand(...out)).toBe(true)
    const path = findOutsidePath(mid, [25.3, 1.2])
    expect(path[0]).toEqual(out)
    expect(path[path.length - 1]).toEqual([25.3, 1.2])
    // 1 か所あければ、入れる
    setYardBlocks(blocks(ring.filter((p) => !(p.c === 4 && p.r === 8))))
    expect(canStand(...mid)).toBe(true)
  })

  it('物はよけて歩く。飛び石と道の上は、そのまま歩ける。どの物のとなりにも、立つところがある', () => {
    setYardBlocks(blocks([at('yard-stone', 1, 1), at('yard-brick', 2, 1), at('yard-tent', 4, 4)]))
    expect(canStand(...yardAt(1, 1))).toBe(true); expect(canStand(...yardAt(2, 1))).toBe(true); expect(canStand(...yardAt(4, 4, 2))).toBe(false)
    for (const w of [1, 2] as const) {
      setYardBlocks([{ c: 4, r: 4, w }])
      const [x, z] = yardAt(4, 4, w), d = yardStand(w)
      for (const [dx, dz] of [[0, d], [d, 0], [0, -d], [-d, 0]]) expect(canStand(x + dx, z + dz), `${w}`).toBe(true)
    }
  })
})
