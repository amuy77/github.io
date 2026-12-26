import { describe, expect, it } from 'vitest'
import { isSheetMoving, sheetMoves, sheetRests } from './sheetMotion'

describe('シートの動きの間、3D を休ませる', () => {
  it('動いているシートが 1 つでもあれば「動いている」。全部止まったら終わり', () => {
    const a = Symbol('a'), b = Symbol('b')
    expect(isSheetMoving(0)).toBe(false)
    sheetMoves(a, 0); sheetMoves(b, 0)
    expect(isSheetMoving(100)).toBe(true)
    sheetRests(a)
    expect(isSheetMoving(100)).toBe(true)
    sheetRests(b)
    expect(isSheetMoving(100)).toBe(false)
  })
  it('終わりの知らせが来なくても、1 秒たたないうちに終わりにする（3D が止まったままにならない）', () => {
    sheetMoves(Symbol('lost'), 0)
    expect(isSheetMoving(500)).toBe(true)
    expect(isSheetMoving(1000)).toBe(false)
  })
})
